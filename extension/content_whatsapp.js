// ── SafeGuard Shield · WhatsApp Web ──────────────────────────────────────────
console.log('[SafeGuard] WhatsApp content script loaded');
const API      = "http://127.0.0.1:5050/analyze";
const URL_API  = "http://127.0.0.1:5050/check-url";
const SEEN_KEY = "ss_seen_wa";
let seen = new Set();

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
  const id = makeId(msg.sender, msg.text);
  if (seen.has(id)) return;
  seen.add(id); saveSeen();

  try {
    const res  = await fetch(API, { method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({ message: msg.text, sender: msg.sender, source: "whatsapp" }) });
    const data = await res.json();
    console.log('[SafeGuard] Analysis result:', { is_scam: data.is_scam, confidence: data.confidence });
    if (data.is_scam) chrome.runtime.sendMessage({ type:"SCAM_DETECTED", payload: data });
  } catch (err) {
    console.error('[SafeGuard] Error analyzing message:', err);
  }

  // Check URLs in message
  for (const url of msg.urls || []) {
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

// Watch URL changes (SPA navigation)
let lastUrl = location.href;
new MutationObserver(() => {
  if (location.href !== lastUrl) {
    lastUrl = location.href;
    console.log('[SafeGuard] URL changed, checking for messages');
    setTimeout(() => { const m = getLatestMessage(); if (m) checkMessage(m); }, 800);
  }
}).observe(document.body, { childList:true, subtree:true });

// Watch new messages in active chat
const init = setInterval(() => {
  const main = document.querySelector('#main');
  if (!main) return;
  clearInterval(init);
  console.log('[SafeGuard] Main chat container found, starting observer');
  new MutationObserver(() => { 
    const m = getLatestMessage(); 
    if (m) checkMessage(m); 
  }).observe(main, { childList:true, subtree:true, characterData:true });
}, 1000);
