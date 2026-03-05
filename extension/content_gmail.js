// ── SafeGuard Shield · Gmail ──────────────────────────────────────────────────
console.log('[SafeGuard] Gmail content script loaded');
const API      = "http://127.0.0.1:5050/analyze";
const URL_API  = "http://127.0.0.1:5050/check-url";
const SEEN_KEY = "ss_seen_gmail";
let seen = new Set();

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
  const id = makeId(email.sender, email.text);
  if (seen.has(id)) return;
  seen.add(id); saveSeen();

  try {
    const res  = await fetch(API, { method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({ message: email.text, sender: email.sender, source: "gmail" }) });
    const data = await res.json();
    console.log('[SafeGuard] Analysis result:', { is_scam: data.is_scam, confidence: data.confidence });
    if (data.is_scam) chrome.runtime.sendMessage({ type:"SCAM_DETECTED", payload: data });
  } catch (err) {
    console.error('[SafeGuard] Error analyzing email:', err);
  }

  for (const url of email.urls || []) {
    try {
      const r = await fetch(URL_API, { method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ url }) });
      const d = await r.json();
      if (d.is_dangerous) chrome.runtime.sendMessage({ type:"URL_DANGEROUS", payload: d });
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

const init = setInterval(() => {
  const main = document.querySelector('[role="main"]');
  if (!main) return;
  clearInterval(init);
  console.log('[SafeGuard] Main email container found, starting observer');
  new MutationObserver(() => { 
    const e = getLatestEmail(); 
    if (e) checkEmail(e); 
  }).observe(main, { childList:true, subtree:true, characterData:true });
}, 1000);
