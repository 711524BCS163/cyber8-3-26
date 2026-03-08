// ── SafeGuard Shield · Gmail ──────────────────────────────────────────────────
console.log('[SafeGuard] Gmail content script loaded');
const API      = "http://127.0.0.1:5051/analyze";
const URL_API  = "http://127.0.0.1:5051/check-url";
const SEEN_KEY = "ss_seen_gmail";
let seen = new Set();
let messageTimestamps = new Map(); // Track email timestamps to avoid duplicates

chrome.storage.local.get([SEEN_KEY], r => { if (r[SEEN_KEY]) seen = new Set(r[SEEN_KEY]); });
const saveSeen = () => chrome.storage.local.set({ [SEEN_KEY]: [...seen].slice(-500) });
const makeId   = (s, t) => btoa(unescape(encodeURIComponent(`${s}||${t.slice(0,80)}`))).slice(0,48);

function isEnabled() {
  return new Promise(res => chrome.storage.local.get(["ss_enabled","ss_gmail_enabled"], d => {
    res(d.ss_enabled !== false && d.ss_gmail_enabled !== false);
  }));
}

function getLatestEmail() {
  // Try multiple selectors as Gmail's DOM structure varies
  let emails = document.querySelectorAll('div[data-message-id]');
  if (!emails.length) emails = document.querySelectorAll('div[role="main"] [data-message-id]');
  if (!emails.length) emails = document.querySelectorAll('div.aKS');
  
  if (!emails.length) return null;
  const last   = emails[emails.length - 1];
  
  // Try multiple body selectors
  let bodyEl = last.querySelector('.a3s.aiL, .ii.gt .a3s, div[dir="ltr"] .a3s, .aO9Ve');
  if (!bodyEl) bodyEl = last.querySelector('div[role="region"]');
  
  const text   = bodyEl?.innerText?.trim();
  if (!text || text.length < 8) return null;
  
  // Get sender from multiple sources
  let fromEl = last.querySelector('span[email], span.gD, div[role="button"] span');
  let sender = fromEl?.getAttribute('name') || fromEl?.getAttribute('email') || fromEl?.innerText?.trim() || "Unknown";
  
  // Fallback for sender extraction
  if (sender === "Unknown") {
    const fromHeader = document.querySelector('span.hP, div.nH.oL span');
    sender = fromHeader?.innerText?.trim() || "Unknown";
  }
  
  const urls   = [...text.matchAll(/https?:\/\/[^\s]+/g)].map(m => m[0]);
  
  console.log('[SafeGuard] Email detected:', { text: text.slice(0, 50), sender, urlCount: urls.length });
  return { text, sender, urls };
}

async function checkEmail(email) {
  if (!(await isEnabled())) return;
  
  // Create a unique ID for THIS specific email occurrence (with timestamp)
  const baseId = makeId(email.sender, email.text);
  const now = Date.now();
  
  // Check if we've seen this exact same email in the last 1 second (less strict for faster detection)
  const lastTime = messageTimestamps.get(baseId) || 0;
  if (now - lastTime < 1000) {
    console.log('[SafeGuard] Duplicate email within 1 second, skipping');
    return;
  }
  
  // Update timestamp for this email
  messageTimestamps.set(baseId, now);
  // Clean up old entries to prevent memory leak
  if (messageTimestamps.size > 100) {
    const oldest = [...messageTimestamps.values()].sort()[0];
    for (const [key, time] of messageTimestamps) {
      if (time === oldest) messageTimestamps.delete(key);
    }
  }

  try {
    console.log('[SafeGuard] Sending to API for analysis (timeout: 3s)...');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    
    const res  = await fetch(API, { 
      method:"POST", 
      headers:{"Content-Type":"application/json"},
      body: JSON.stringify({ message: email.text, sender: email.sender, source: "gmail" }),
      signal: controller.signal
    });
    clearTimeout(timeout);
    
    const data = await res.json();
    console.log('[SafeGuard] Analysis result:', { is_scam: data.is_scam, confidence: data.confidence, risk_level: data.risk_level });
    
    if (data.is_scam) {
      console.log('[SafeGuard] 🚨 SCAM DETECTED - Sending alert popup IMMEDIATELY!');
      try {
        chrome.runtime.sendMessage({ type:"SCAM_DETECTED", payload: data }, (response) => {
          if (chrome.runtime.lastError) {
            console.error('[SafeGuard] Error sending message:', chrome.runtime.lastError.message);
          } else {
            console.log('[SafeGuard] ✅ Popup alert sent successfully!');
          }
        });
      } catch (msgErr) {
        console.error('[SafeGuard] Failed to send message to background:', msgErr);
      }
    } else {
      console.log('[SafeGuard] Email not detected as scam (confidence too low)');
    }
  } catch (err) {
    console.error('[SafeGuard] Error analyzing email:', err);
  }

  for (const url of email.urls || []) {
    try {
      const r = await fetch(URL_API, { method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ url }) });
      const d = await r.json();
      if (d.is_dangerous) {
        console.log('[SafeGuard] 🔗 DANGEROUS URL DETECTED - Sending alert!');
        chrome.runtime.sendMessage({ type:"URL_DANGEROUS", payload: d });
      }
    } catch (err) {
      console.error('[SafeGuard] Error checking URL:', err);
    }
  }
}

// Hash-based SPA navigation watch
let lastHash = location.hash;
setInterval(() => {
  if (location.hash !== lastHash) {
    lastHash = location.hash;
    console.log('[SafeGuard] Hash changed, checking for emails');
    setTimeout(() => { const e = getLatestEmail(); if (e) checkEmail(e); }, 1000);
  }
}, 600);

// Scan initial/existing emails on inbox open
function scanInitialEmails() {
  console.log('[SafeGuard] Scanning existing emails from last 10 minutes...');
  const emails = document.querySelectorAll('div[data-message-id], div[role="main"] [data-message-id], div.aKS');
  
  let scanned = 0;
  // Scan only the last 50 emails (last ~10 minutes typical inbox)
  const emailsToScan = Math.min(50, emails.length);
  for (let i = Math.max(0, emails.length - emailsToScan); i < emails.length; i++) {
    const email = emails[i];
    
    let bodyEl = email.querySelector('.a3s.aiL, .ii.gt .a3s, div[dir="ltr"] .a3s, .aO9Ve');
    if (!bodyEl) bodyEl = email.querySelector('div[role="region"]');
    
    const text   = bodyEl?.innerText?.trim();
    if (!text || text.length < 8) continue;
    
    let fromEl = email.querySelector('span[email], span.gD, div[role="button"] span');
    let sender = fromEl?.getAttribute('name') || fromEl?.getAttribute('email') || fromEl?.innerText?.trim() || "Unknown";
    
    if (sender === "Unknown") {
      const fromHeader = document.querySelector('span.hP, div.nH.oL span');
      sender = fromHeader?.innerText?.trim() || "Unknown";
    }
    
    const urls   = [...text.matchAll(/https?:\/\/[^\s]+/g)].map(m => m[0]);
    
    checkEmail({ text, sender, urls });
    scanned++;
  }
  console.log(`[SafeGuard] Scanned ${scanned} existing emails for scams`);
}

// Initial scan when inbox loads
const initEmailScan = setInterval(() => {
  const main = document.querySelector('[role="main"]');
  if (!main) return;
  clearInterval(initEmailScan);
  console.log('[SafeGuard] Email container detected, starting initial scan...');
  setTimeout(scanInitialEmails, 200); // Reduced from 500ms to 200ms
}, 500);

const init = setInterval(() => {
  const main = document.querySelector('[role="main"]');
  if (!main) return;
  clearInterval(init);
  console.log('[SafeGuard] Main email container found, starting aggressive observer');
  
  let lastEmailCount = 0;
  
  // Aggressive polling every 100ms to catch new emails instantly
  setInterval(() => {
    const emails = document.querySelectorAll('div[data-message-id], div[role="main"] [data-message-id], div.aKS');
    
    if (emails.length > lastEmailCount) {
      // New email(s) detected
      lastEmailCount = emails.length;
      const e = getLatestEmail(); 
      if (e) {
        console.log('[SafeGuard] ⚡ NEW EMAIL DETECTED - ANALYZING IMMEDIATELY');
        checkEmail(e); 
      }
    }
  }, 100); // Check every 100ms for ultra-fast detection
  
  // Also use MutationObserver as backup
  new MutationObserver(() => { 
    const e = getLatestEmail(); 
    if (e) {
      console.log('[SafeGuard] ⚡ MUTATION DETECTED - ANALYZING IMMEDIATELY');
      checkEmail(e); 
    }
  }).observe(main, { childList:true, subtree:true, characterData:false });
}, 1000);

// Show SafeGuard active indicator in top-right
function createStatusIndicator() {
  // Check if indicator already exists
  if (document.getElementById('ss-status-indicator')) return;
  
  const indicator = document.createElement('div');
  indicator.id = 'ss-status-indicator';
  indicator.style.cssText = `
    position:fixed;top:12px;right:12px;z-index:999999;
    background:#10b981;color:#fff;
    padding:6px 12px;border-radius:20px;
    font-size:12px;font-weight:700;
    font-family:system-ui,sans-serif;
    box-shadow:0 4px 12px rgba(16,185,129,0.3);
    display:flex;align-items:center;gap:6px;
    animation:ssSlideIn 0.3s ease-out;
  `;
  indicator.innerHTML = `
    <style>
      @keyframes ssSlideIn {
        from { opacity:0; transform:translateX(20px); }
        to { opacity:1; transform:translateX(0); }
      }
      #ss-status-indicator::before {
        content:'';display:inline-block;width:8px;height:8px;
        background:#fff;border-radius:50%;animation:ssPulse 2s infinite;
      }
      @keyframes ssPulse {
        0%,100%{opacity:1;transform:scale(1)}
        50%{opacity:0.5;transform:scale(1.2)}
      }
    </style>
    🛡️ SafeGuard Active
  `;
  document.body.appendChild(indicator);
  console.log('[SafeGuard] Status indicator added to top-right corner');
}

// Initialize status indicator when page loads
setTimeout(() => createStatusIndicator(), 1000);
