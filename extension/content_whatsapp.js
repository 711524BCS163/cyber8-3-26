// ── SafeGuard Shield · WhatsApp Web ──────────────────────────────────────────
console.log('[SafeGuard] WhatsApp content script loaded');
const API      = "http://127.0.0.1:5051/analyze";
const URL_API  = "http://127.0.0.1:5051/check-url";
const SEEN_KEY = "ss_seen_wa";
let seen = new Set();
let messageTimestamps = new Map(); // Track message timestamps to avoid duplicates

chrome.storage.local.get([SEEN_KEY], r => { if (r[SEEN_KEY]) seen = new Set(r[SEEN_KEY]); });
const saveSeen = () => chrome.storage.local.set({ [SEEN_KEY]: [...seen].slice(-500) });
const makeId   = (s, t) => btoa(unescape(encodeURIComponent(`${s}||${t.slice(0,80)}`))).slice(0,48);

function isEnabled() {
  return new Promise(res => chrome.storage.local.get(["ss_enabled","ss_wa_enabled"], d => {
    res(d.ss_enabled !== false && d.ss_wa_enabled !== false);
  }));
}

function getLatestMessage() {
  // Try multiple selectors as WhatsApp changes DOM frequently
  let bubbles = document.querySelectorAll('div.message-in .copyable-text');
  if (!bubbles.length) bubbles = document.querySelectorAll('[data-testid="msg-container"] span');
  if (!bubbles.length) bubbles = document.querySelectorAll('div[role="region"] .copyable-text');
  if (!bubbles.length) bubbles = document.querySelectorAll('div._ak3g span');
  
  if (!bubbles.length) return null;
  const last = bubbles[bubbles.length - 1];
  const text = last?.innerText?.trim();
  if (!text || text.length < 8) return null;
  
  // Get sender name from multiple possible sources
  const prePlain  = last.closest('[data-pre-plain-text]')?.getAttribute('data-pre-plain-text') || "";
  const nameMatch = prePlain.match(/\]\s(.+?):/);
  const headerEl  = document.querySelector('header [data-testid="conversation-info-header-chat-title"] span');
  const headerEl2 = document.querySelector('header .ggj6brxn');
  const sender    = nameMatch?.[1]?.trim() || headerEl?.innerText?.trim() || headerEl2?.innerText?.trim() || "Unknown";
  
  // Extract URLs
  const urls = [...text.matchAll(/https?:\/\/[^\s]+/g)].map(m => m[0]);
  
  console.log('[SafeGuard] Message detected:', { text: text.slice(0, 50), sender, urlCount: urls.length });
  return { text, sender, urls };
}

async function checkMessage(msg) {
  if (!(await isEnabled())) return;
  
  // Create a unique ID for THIS specific message occurrence (with timestamp)
  const baseId = makeId(msg.sender, msg.text);
  const now = Date.now();
  
  // Check if we've seen this exact same message in the last 1 second (less strict for faster detection)
  const lastTime = messageTimestamps.get(baseId) || 0;
  if (now - lastTime < 1000) {
    console.log('[SafeGuard] Duplicate message within 1 second, skipping');
    return;
  }
  
  // Update timestamp for this message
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
      body: JSON.stringify({ message: msg.text, sender: msg.sender, source: "whatsapp" }),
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
      console.log('[SafeGuard] Message not detected as scam (confidence too low)');
    }
  } catch (err) {
    console.error('[SafeGuard] Error analyzing message:', err);
  }

  // Check URLs in message
  for (const url of msg.urls || []) {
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

// Watch URL changes (SPA navigation)
let lastUrl = location.href;
new MutationObserver(() => {
  if (location.href !== lastUrl) {
    lastUrl = location.href;
    console.log('[SafeGuard] URL changed, checking for messages');
    setTimeout(() => { const m = getLatestMessage(); if (m) checkMessage(m); }, 800);
  }
}).observe(document.body, { childList:true, subtree:true });

// Scan initial/existing messages on chat open
function scanInitialMessages() {
  console.log('[SafeGuard] Scanning existing messages from last 10 minutes...');
  const bubbles = document.querySelectorAll('div.message-in .copyable-text, [data-testid="msg-container"] span, div[role="region"] .copyable-text, div._ak3g span');
  
  let scanned = 0;
  // Scan only the last 50 messages (last ~10 minutes typical chat)
  const messagesToScan = Math.min(50, bubbles.length);
  for (let i = Math.max(0, bubbles.length - messagesToScan); i < bubbles.length; i++) {
    const bubble = bubbles[i];
    const text = bubble?.innerText?.trim();
    if (!text || text.length < 8) continue;
    
    const prePlain  = bubble.closest('[data-pre-plain-text]')?.getAttribute('data-pre-plain-text') || "";
    const nameMatch = prePlain.match(/\]\s(.+?):/);
    const headerEl  = document.querySelector('header [data-testid="conversation-info-header-chat-title"] span');
    const headerEl2 = document.querySelector('header .ggj6brxn');
    const sender    = nameMatch?.[1]?.trim() || headerEl?.innerText?.trim() || headerEl2?.innerText?.trim() || "Unknown";
    
    const urls   = [...text.matchAll(/https?:\/\/[^\s]+/g)].map(m => m[0]);
    
    checkMessage({ text, sender, urls });
    scanned++;
  }
  console.log(`[SafeGuard] Scanned ${scanned} existing messages for scams`);
}

// Initial scan when chat loads
const initScan = setInterval(() => {
  const main = document.querySelector('#main');
  if (!main) return;
  clearInterval(initScan);
  console.log('[SafeGuard] Chat container detected, starting initial scan...');
  setTimeout(scanInitialMessages, 200); // Reduced from 500ms to 200ms
}, 500);

// Watch new messages in active chat - AGGRESSIVE POLLING
const init = setInterval(() => {
  const main = document.querySelector('#main');
  if (!main) return;
  clearInterval(init);
  console.log('[SafeGuard] Main chat container found, starting aggressive observer');
  
  let lastMessageCount = 0;
  
  // Aggressive polling every 100ms to catch new messages instantly
  setInterval(() => {
    const bubbles = document.querySelectorAll('div.message-in .copyable-text, [data-testid="msg-container"] span, div[role="region"] .copyable-text, div._ak3g span');
    
    if (bubbles.length > lastMessageCount) {
      // New message(s) detected
      lastMessageCount = bubbles.length;
      const m = getLatestMessage(); 
      if (m) {
        console.log('[SafeGuard] ⚡ NEW MESSAGE DETECTED - ANALYZING IMMEDIATELY');
        checkMessage(m); 
      }
    }
  }, 100); // Check every 100ms for ultra-fast detection
  
  // Also use MutationObserver as backup
  new MutationObserver(() => { 
    const m = getLatestMessage(); 
    if (m) {
      console.log('[SafeGuard] ⚡ MUTATION DETECTED - ANALYZING IMMEDIATELY');
      checkMessage(m); 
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
