// ── SafeGuard Shield · Background Service Worker ─────────────────────────────

chrome.runtime.onMessage.addListener((message, sender) => {
  console.log('[SafeGuard-BG] Message received:', message.type, sender.url);
  
  if (message.type === "SCAM_DETECTED") {
    const tabId = sender.tab?.id;
    if (!tabId) return;
    console.log('[SafeGuard-BG] Injecting alert to tab:', tabId);
    chrome.scripting.executeScript({
      target: { tabId },
      func:   injectAlert,
      args:   [message.payload],
    });
  }

  if (message.type === "URL_DANGEROUS") {
    const tabId = sender.tab?.id;
    if (!tabId) return;
    console.log('[SafeGuard-BG] Injecting URL alert to tab:', tabId);
    chrome.scripting.executeScript({
      target: { tabId },
      func:   injectUrlAlert,
      args:   [message.payload],
    });
  }
});

// ─── Runs inside the target page ─────────────────────────────────────────────
function injectAlert(data) {
  document.getElementById("ss-alert")?.remove();

  const RISK = {
    low:      { emoji: "💡", color: "#92400e", bg: "#fffbeb", border: "#f59e0b", badge: "#f59e0b" },
    medium:   { emoji: "👀", color: "#92400e", bg: "#fff7ed", border: "#f97316", badge: "#f97316" },
    high:     { emoji: "⚠️", color: "#7f1d1d", bg: "#fff1f2", border: "#f43f5e", badge: "#f43f5e" },
    critical: { emoji: "🛡️", color: "#fff",    bg: "#1e1b4b", border: "#818cf8", badge: "#a78bfa" },
  };
  const c = RISK[data.risk_level] || RISK.medium;
  const pct = Math.round(data.confidence * 100);
  const src = data.source === "whatsapp" ? "WhatsApp" : "Gmail";

  const suggHTML = data.suggestions.slice(0, 4)
    .map(s => `<li style="margin:5px 0;font-size:12.5px;line-height:1.6">${s}</li>`)
    .join("");
  const tagHTML = data.reasons.slice(0, 3)
    .map(r => `<span style="display:inline-block;padding:2px 9px;margin:2px 2px 0 0;border-radius:99px;
        background:${c.badge}22;color:${c.badge};font-size:11px;font-weight:700;border:1px solid ${c.badge}44">${r}</span>`)
    .join("");
  const womenBadge = data.women_threat
    ? `<span style="display:inline-block;padding:2px 10px;margin:0 0 8px 0;border-radius:99px;
        background:#fdf2f8;color:#db2777;font-size:11px;font-weight:700;border:1px solid #fbcfe8">
        🌸 Women's Safety Alert</span>` : "";
  const helpline = data.women_threat && data.risk_level === "critical"
    ? `<div style="margin-top:10px;padding:8px 12px;background:#fdf2f8;border-radius:8px;border:1px solid #fbcfe8">
        <div style="font-size:11.5px;font-weight:700;color:#db2777;margin-bottom:3px">Emergency Helplines</div>
        <div style="font-size:11.5px;color:#374151">Women: <b>181</b> &nbsp;|&nbsp; Cyber Crime: <b>1930</b> &nbsp;|&nbsp; Police: <b>100</b></div>
      </div>` : "";

  const el = document.createElement("div");
  el.id = "ss-alert";
  el.style.cssText = `
    position:fixed;bottom:24px;right:24px;z-index:2147483647;
    width:330px;border-radius:18px;overflow:hidden;
    background:${c.bg};border:2px solid ${c.border};
    box-shadow:0 12px 40px rgba(0,0,0,0.18),0 2px 8px rgba(0,0,0,0.10);
    font-family:'Segoe UI',system-ui,sans-serif;
    animation:ssIn .38s cubic-bezier(.34,1.56,.64,1) both;
  `;
  el.innerHTML = `
    <style>@keyframes ssIn{from{opacity:0;transform:translateY(48px) scale(.9)}to{opacity:1;transform:none}}</style>

    <div style="background:${c.border};padding:13px 16px;display:flex;align-items:center;gap:10px">
      <span style="font-size:22px">${c.emoji}</span>
      <div style="flex:1;min-width:0">
        <div style="color:#fff;font-weight:800;font-size:14.5px">SafeGuard Shield</div>
        <div style="color:#ffffffcc;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
          ${src} · <b>${data.risk_level.toUpperCase()}</b> risk · ${pct}% confidence
        </div>
      </div>
      <button onclick="document.getElementById('ss-alert').remove()"
        style="background:none;border:none;cursor:pointer;color:#fff;font-size:20px;padding:0;line-height:1">&times;</button>
    </div>

    <div style="padding:14px 16px 10px">
      ${womenBadge}
      <div style="font-size:13.5px;font-weight:600;color:${c.border};margin-bottom:8px">${data.friendly_msg}</div>
      <div style="font-size:12.5px;color:#374151;margin-bottom:8px">
        <b>From:</b> ${data.sender}
      </div>
      <div style="margin-bottom:10px">${tagHTML}</div>
      <div style="font-size:12.5px;font-weight:700;color:#111827;margin-bottom:3px">What you can do:</div>
      <ul style="margin:0;padding-left:16px;color:#374151">${suggHTML}</ul>
      ${helpline}
    </div>

    <div style="padding:8px 16px 14px;display:flex;justify-content:flex-end;gap:8px">
      <button onclick="document.getElementById('ss-alert').remove()"
        style="padding:6px 14px;border-radius:9px;border:1.5px solid ${c.border};
        background:transparent;color:${c.border};cursor:pointer;font-size:12px;font-weight:700">Dismiss</button>
      <button onclick="document.getElementById('ss-alert').remove()"
        style="padding:6px 16px;border-radius:9px;border:none;
        background:${c.border};color:#fff;cursor:pointer;font-size:12px;font-weight:700">Got it, thanks!</button>
    </div>
  `;
  document.body.appendChild(el);
  setTimeout(() => el?.remove(), 20000);
}

function injectUrlAlert(data) {
  document.getElementById("ss-url-alert")?.remove();
  const el = document.createElement("div");
  el.id = "ss-url-alert";
  el.style.cssText = `
    position:fixed;top:24px;right:24px;z-index:2147483647;width:310px;
    border-radius:14px;background:#fff1f2;border:2px solid #f43f5e;
    box-shadow:0 8px 32px rgba(0,0,0,0.16);
    font-family:'Segoe UI',system-ui,sans-serif;
    animation:ssIn .35s cubic-bezier(.34,1.56,.64,1) both;
  `;
  el.innerHTML = `
    <style>@keyframes ssIn{from{opacity:0;transform:translateY(-30px)}to{opacity:1;transform:none}}</style>
    <div style="background:#f43f5e;padding:10px 14px;display:flex;align-items:center;gap:8px">
      <span style="font-size:18px">🔗</span>
      <div style="flex:1;color:#fff;font-weight:700;font-size:13.5px">Dangerous Link Blocked</div>
      <button onclick="document.getElementById('ss-url-alert').remove()"
        style="background:none;border:none;cursor:pointer;color:#fff;font-size:18px">&times;</button>
    </div>
    <div style="padding:12px 14px;font-size:12.5px;color:#374151">
      <div style="margin-bottom:6px"><b>URL:</b> ${data.url?.slice(0, 60)}…</div>
      <div><b>Reason:</b> ${data.reasons?.[0] || "Suspicious link"}</div>
    </div>
  `;
  document.body.appendChild(el);
  setTimeout(() => el?.remove(), 12000);
}
