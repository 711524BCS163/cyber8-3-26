// ── SafeGuard Shield · Background Service Worker ─────────────────────────────

console.log('[SafeGuard-BG] Service worker initialized');

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('[SafeGuard-BG] Message received:', message.type, 'from', sender.url);

  if (message.type === "SCAM_DETECTED") {
    const tabId = sender.tab?.id;
    console.log('[SafeGuard-BG] SCAM_DETECTED - tabId:', tabId, 'payload:', message.payload);

    if (!tabId) {
      console.error('[SafeGuard-BG] No tabId found, cannot inject alert');
      sendResponse({ success: false, error: "No tabId" });
      return true;
    }

    console.log('[SafeGuard-BG] ⚡ INJECTING ALERT TO TAB IMMEDIATELY:', tabId);
    chrome.scripting.executeScript({
      target: { tabId },
      func: injectAlert,
      args: [message.payload]
    }, (results) => {
      if (chrome.runtime.lastError) {
        console.error('[SafeGuard-BG] Injection error:', chrome.runtime.lastError);
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        console.log('[SafeGuard-BG] ✅ Alert injection succeeded - popup should appear NOW');
        sendResponse({ success: true });
      }
    });
    return true; // Will respond asynchronously
  }

  if (message.type === "URL_DANGEROUS") {
    const tabId = sender.tab?.id;
    console.log('[SafeGuard-BG] URL_DANGEROUS - tabId:', tabId);

    if (!tabId) {
      console.error('[SafeGuard-BG] No tabId found for URL alert');
      sendResponse({ success: false, error: "No tabId" });
      return true;
    }

    console.log('[SafeGuard-BG] ⚡ INJECTING URL ALERT TO TAB IMMEDIATELY:', tabId);
    chrome.scripting.executeScript({
      target: { tabId },
      func: injectUrlAlert,
      args: [message.payload]
    }, (results) => {
      if (chrome.runtime.lastError) {
        console.error('[SafeGuard-BG] URL Alert injection error:', chrome.runtime.lastError);
        sendResponse({ success: false, error: chrome.runtime.lastError.message });
      } else {
        console.log('[SafeGuard-BG] ✅ URL alert injection succeeded - popup should appear NOW');
        sendResponse({ success: true });
      }
    });
    return true; // Will respond asynchronously
  }

  sendResponse({ success: false, error: "Unknown message type" });
  return false;
});

// ─── Runs inside the target page ─────────────────────────────────────────────
function injectAlert(data) {
  // IMPORTANT: Only show popup if message is ACTUALLY a scam
  if (!data.is_scam) {
    console.log('[SafeGuard-INJECT] Safe message detected, popup NOT shown');
    return;
  }

  console.log('[SafeGuard-INJECT] Creating alert popup for:', data.friendly_msg);

  const RISK = {
    low: { emoji: "💡", color: "#fbbf24", bg: "#1e1b4b", border: "#fbbf24", badge: "#fbbf24" },
    medium: { emoji: "⚠️", color: "#f97316", bg: "#1e1b4b", border: "#f97316", badge: "#f97316" },
    high: { emoji: "🔥", color: "#f43f5e", bg: "#1e1b4b", border: "#f43f5e", badge: "#f43f5e" },
    critical: { emoji: "⛔", color: "#ff006e", bg: "#0a0e27", border: "#ff006e", badge: "#ff006e" },
  };
  const c = RISK[data.risk_level] || RISK.medium;
  const pct = Math.round(data.confidence * 100);
  const src = data.source === "whatsapp" ? "WhatsApp" : "Gmail";

  // Generate "DON'Ts" instructions - only 3 from suggestions + custom don'ts
  const donts = [
    "❌ Do NOT share passwords, OTPs, or PINs",
    "❌ Do NOT click suspicious links",
    "❌ Do NOT send money or personal info"
  ];
  const dontsHTML = donts
    .map(d => `<li style="margin:0 0 8px 0;padding:10px 12px;font-size:13px;line-height:1.6;color:#ff6b9d;font-weight:700;border-left:3px solid #ff6b9d;background:rgba(255,107,157,0.12);border-radius:6px">${d}</li>`)
    .join("");

  // Generate malicious keywords/patterns with scores
  const keywordsHTML = (data.pattern_details || []).slice(0, 4)
    .map(p => `<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;margin:0 0 8px 0;background:linear-gradient(135deg,rgba(${parseInt(c.border.slice(1, 3), 16)},${parseInt(c.border.slice(3, 5), 16)},${parseInt(c.border.slice(5, 7), 16)},0.25),rgba(${parseInt(c.border.slice(1, 3), 16)},${parseInt(c.border.slice(3, 5), 16)},${parseInt(c.border.slice(5, 7), 16)},0.12));border-radius:8px;border-left:4px solid ${c.border};border-top:1px solid ${c.border}55;box-shadow:0 0 12px ${c.border}44, inset 0 0 5px ${c.border}22">
      <span style="color:#e0f4ff;font-size:13px;font-weight:700;font-family:'Courier New',monospace"><b style="color:${c.border};text-shadow:0 0 8px ${c.border}66">⚡</b> ${p.matched_text || p.label}</span>
      <span style="background:linear-gradient(135deg,${c.border},${c.color});color:#000;padding:5px 11px;border-radius:6px;font-size:12px;font-weight:950;box-shadow:0 0 12px ${c.border}77;text-shadow:0 1px 3px rgba(0,0,0,0.3)">${Math.round(p.score * 100)}%</span>
    </div>`)
    .join("");

  const womenBadge = data.women_threat
    ? `<span style="display:inline-block;padding:8px 16px;margin:0 0 14px 0;border-radius:10px;
        background:linear-gradient(135deg,#ec489944,#ec489922);color:#fca5d0;font-size:12px;font-weight:800;border:2px solid #ec4899;box-shadow:0 0 20px #ec489955, inset 0 0 10px #ec489922;text-transform:uppercase;letter-spacing:.5px">
        🌸 WOMEN'S SAFETY CRITICAL</span>` : "";

  const helpline = data.women_threat && data.risk_level === "critical"
    ? `<div style="margin-top:14px;padding:14px;background:linear-gradient(135deg,#1e293b,#0f172a);border-radius:10px;border:2px solid #ec4899;box-shadow:0 0 20px #ec489955, inset 0 0 15px #ec489922">
        <div style="font-size:11px;font-weight:800;color:#f472b6;margin-bottom:8px;text-transform:uppercase;letter-spacing:.5px">🆘 Emergency Helplines (India)</div>
        <div style="font-size:13px;color:#e0f4ff;line-height:1.9;font-weight:600"><span style="color:#f472b6">Women: 181</span> • <span style="color:#f472b6">Cyber: 1930</span> • <span style="color:#f472b6">Police: 100</span></div>
      </div>` : "";

  // Remove any existing alerts
  document.querySelectorAll('[id^="ss-alert"]').forEach(el => el.remove());

  const el = document.createElement("div");
  el.id = "ss-alert-" + Date.now();
  el.style.cssText = `
    position:fixed;bottom:24px;right:24px;z-index:999999999;
    width:480px;border-radius:18px;overflow:hidden;
    background:linear-gradient(135deg,${c.bg},#0a0e27);border:3px solid ${c.border};
    box-shadow:0 0 80px ${c.border}77, 0 0 0 2px ${c.border}33, 0 0 30px ${c.border}55, inset 0 0 30px ${c.border}11;
    font-family:'Segoe UI', 'Helvetica Neue', system-ui, sans-serif;
    animation:ssIn 0.6s cubic-bezier(0.34, 1.56, 0.64, 1) both;
    backdrop-filter:blur(8px);
  `;
  el.innerHTML = `
    <style>
      @keyframes ssIn {
        from { 
          opacity:0;
          transform:translateY(120px) scale(0.7) rotateX(15deg);
        }
        to { 
          opacity:1;
          transform:translateY(0) scale(1) rotateX(0deg);
        }
      }
      @keyframes riskGlow {
        0%, 100% { 
          box-shadow: 0 0 25px ${c.border}88, inset 0 0 12px ${c.border}33, 0 0 0 1px ${c.border}44;
          filter: brightness(1.05);
        }
        50% { 
          box-shadow: 0 0 45px ${c.border}bb, inset 0 0 20px ${c.border}66, 0 0 0 1px ${c.border}66;
          filter: brightness(1.15);
        }
      }
      #${el.id} .risk-meter {
        animation: riskGlow 2.5s ease-in-out infinite;
      }
    </style>

    <div style="background:linear-gradient(90deg,${c.border},${c.color});padding:20px 24px;display:flex;align-items:center;gap:16px;position:relative;border-bottom:2px solid ${c.border}66; box-shadow: 0 0 20px ${c.border}55;backdrop-filter:blur(10px)">
      <div style="position:absolute;top:0;left:0;right:0;height:4px;background:linear-gradient(90deg,transparent,${c.border},${c.color},transparent);opacity:0.8"></div>
      <span style="font-size:40px;filter:drop-shadow(0 0 12px ${c.border}77)">${c.emoji}</span>
      <div style="flex:1;min-width:0">
        <div style="color:#fff;font-weight:950;font-size:18px;text-transform:uppercase;letter-spacing:.8px;text-shadow:0 3px 12px rgba(0,0,0,0.6)">🚨 THREAT DETECTED</div>
        <div style="color:#ffffff99;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:4px;text-transform:uppercase;letter-spacing:.4px;font-weight:700">
          ${src} • <span style="color:${c.border};font-weight:900">${data.risk_level.toUpperCase()}</span> RISK
        </div>
      </div>
      <button class="ss-close-btn" data-alert-id="${el.id}"
        style="background:linear-gradient(135deg,${c.border}33,${c.border}11);border:2px solid ${c.border};cursor:pointer;color:${c.border};font-size:32px;padding:4px 8px;line-height:1;width:44px;height:44px;display:flex;align-items:center;justify-content:center;border-radius:10px;backdrop-filter:blur(12px);transition:all 0.3s;flex-shrink:0;font-weight:900;box-shadow:0 0 15px ${c.border}44">×</button>
    </div>

    <div style="padding:24px;background:linear-gradient(to bottom,rgba(${parseInt(c.border.slice(1, 3), 16)},${parseInt(c.border.slice(3, 5), 16)},${parseInt(c.border.slice(5, 7), 16)},0.08),transparent)">
      ${womenBadge}
      
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:20px">
        <div class="risk-meter" style="background:linear-gradient(135deg,rgba(${parseInt(c.border.slice(1, 3), 16)},${parseInt(c.border.slice(3, 5), 16)},${parseInt(c.border.slice(5, 7), 16)},0.25),rgba(${parseInt(c.border.slice(1, 3), 16)},${parseInt(c.border.slice(3, 5), 16)},${parseInt(c.border.slice(5, 7), 16)},0.1));border:2.5px solid ${c.border}88;border-radius:12px;padding:16px;text-align:center;box-shadow:inset 0 0 15px ${c.border}33">
          <div style="font-size:10.5px;color:${c.border};font-weight:900;text-transform:uppercase;margin-bottom:8px;letter-spacing:.5px;text-shadow:0 0 8px ${c.border}66">RISK SCORE</div>
          <div style="font-family:'Courier New','Orbitron',monospace;font-size:38px;font-weight:900;color:${c.border};text-shadow:0 0 20px ${c.border}88, 0 0 40px ${c.border}55;letter-spacing:2px">${pct}%</div>
          <div style="font-size:11px;color:${c.border};margin-top:6px;font-weight:800;text-transform:uppercase;letter-spacing:.3px">${data.risk_level.toUpperCase()} SEVERITY</div>
          <div style="font-size:9px;color:${c.border}77;margin-top:4px;font-weight:600">⚡ ACTION NEEDED</div>
        </div>
        <div style="background:linear-gradient(135deg,rgba(255,20,100,0.22),rgba(255,0,110,0.12));border:2.5px solid #ff006e88;border-radius:12px;padding:16px;text-align:center;box-shadow:0 0 20px #ff006e66, inset 0 0 15px #ff006e22">
          <div style="font-size:10.5px;color:#ff6b9d;font-weight:900;text-transform:uppercase;margin-bottom:8px;letter-spacing:.5px;text-shadow:0 0 8px #ff006e77">THREAT STATUS</div>
          <div style="font-family:'Courier New','Orbitron',monospace;font-size:32px;font-weight:900;color:#ff006e;text-shadow:0 0 20px #ff006e88, 0 0 40px #ff006e55;letter-spacing:1px">⚠️ DANGER</div>
          <div style="font-size:11px;color:#ff6b9d;margin-top:6px;font-weight:800;text-transform:uppercase;letter-spacing:.3px">UNSAFE</div>
          <div style="font-size:9px;color:#ff6b9d88;margin-top:4px;font-weight:600">DO NOT ENGAGE</div>
        </div>
      </div>
      
      <div style="font-size:14.5px;font-weight:800;color:${c.border};margin-bottom:16px;line-height:1.6;text-transform:uppercase;letter-spacing:.5px;text-shadow:0 2px 8px rgba(0,0,0,0.4);padding:14px;background:linear-gradient(135deg,rgba(${parseInt(c.border.slice(1, 3), 16)},${parseInt(c.border.slice(3, 5), 16)},${parseInt(c.border.slice(5, 7), 16)},0.15),transparent);border-left:4px solid ${c.border};border-radius:8px">${data.friendly_msg}</div>
      
      ${keywordsHTML ? `<div style="margin-bottom:18px">
        <div style="font-size:11.5px;font-weight:900;color:${c.border};margin-bottom:10px;text-transform:uppercase;letter-spacing:.5px;text-shadow:0 2px 6px rgba(0,0,0,0.3)">🔍 MALICIOUS WORDS DETECTED</div>
        <div style="display:flex;flex-direction:column;gap:6px">
          ${keywordsHTML}
        </div>
      </div>` : ''}
      
      <div style="font-size:12.5px;color:#e0f4ff;margin-bottom:14px;padding:13px;background:rgba(${parseInt(c.border.slice(1, 3), 16)},${parseInt(c.border.slice(3, 5), 16)},${parseInt(c.border.slice(5, 7), 16)},0.15);border-radius:9px;border-left:4px solid ${c.border};line-height:1.7;box-shadow:inset 0 0 10px ${c.border}22">
        <b style="color:${c.border};font-size:11px;text-transform:uppercase;display:block;margin-bottom:7px;letter-spacing:.4px">📨 From:</b> <span style="word-break:break-all;font-size:12.5px;font-weight:600;color:#a5f3fc;font-family:'Courier New',monospace">${data.sender}</span>
      </div>
      
      <div style="font-size:13px;font-weight:900;color:#ff6b9d;margin-bottom:12px;text-transform:uppercase;letter-spacing:.5px;text-shadow:0 2px 6px rgba(0,0,0,0.4)">⛔ CRITICAL DON'Ts - NEVER DO THIS:</div>
      <ul style="margin:0;padding-left:0;color:#ff6b9d;font-size:13px;line-height:1.7;font-weight:700;list-style:none">${dontsHTML}</ul>
      
      ${helpline}
    </div>
  `;

  // Ensure body exists
  if (!document.body) {
    console.warn('[SafeGuard-INJECT] Body not ready, waiting...');
    setTimeout(() => injectAlert(data), 100);
    return;
  }

  document.body.appendChild(el);
  console.log('[SafeGuard-INJECT] Alert popup created and displayed');

  // Add event listener for close button (CSP-compliant)
  const closeBtn = el.querySelector('.ss-close-btn');
  if (closeBtn) {
    closeBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      console.log('[SafeGuard-INJECT] Close button clicked - removing popup');
      el.remove();
      return false;
    });

    // Hover effects
    closeBtn.addEventListener('mouseover', function () {
      this.style.background = 'rgba(255,255,255,0.25)';
      this.style.transform = 'scale(1.1)';
    });

    closeBtn.addEventListener('mouseout', function () {
      this.style.background = 'rgba(255,255,255,0.15)';
      this.style.transform = 'scale(1)';
    });

    console.log('[SafeGuard-INJECT] ✅ Close button event listener attached');
  }
}

function injectUrlAlert(data) {
  console.log('[SafeGuard-INJECT] Creating URL alert popup:', data.url);

  // Remove any existing URL alerts
  document.querySelectorAll('[id^="ss-url-alert"]').forEach(el => el.remove());

  const el = document.createElement("div");
  el.id = "ss-url-alert-" + Date.now();
  el.style.cssText = `
    position:fixed;top:20px;right:20px;z-index:999999999;width:420px;
    border-radius:14px;background:linear-gradient(135deg,#0a0e27,#1a1f3a);border:2.5px solid #ff006e;
    box-shadow:0 25px 80px rgba(255, 0, 110, 0.3), 0 0 0 1px #ff006e44, 0 0 40px #ff006e33;
    font-family:'Segoe UI', 'Helvetica Neue', system-ui, sans-serif;
    animation:ssInTop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  `;
  el.innerHTML = `
    <style>
      @keyframes ssInTop {
        from { 
          opacity:0;
          transform:translateY(-120px) scale(0.8) rotateY(10deg);
        }
        to { 
          opacity:1;
          transform:translateY(0) scale(1) rotateY(0deg);
        }
      }
      @keyframes dangerPulse {
        0%, 100% { box-shadow: 0 0 20px #ff006e66, inset 0 0 10px #ff006e22; }
        50% { box-shadow: 0 0 30px #ff006e99, inset 0 0 15px #ff006e44; }
      }
      #${el.id} button {
        transition: all 0.25s ease;
      }
      #${el.id} button:hover {
        transform: scale(1.08);
        filter: brightness(1.2);
      }
      #${el.id} button:active {
        transform: scale(0.95);
      }
      #${el.id} .danger-header {
        animation: dangerPulse 1.5s ease-in-out infinite;
      }
    </style>
    
    <div class="danger-header" style="background:linear-gradient(90deg,#ff006e,#ff1493);padding:16px 18px;display:flex;align-items:center;gap:14px;position:relative">
      <div style="position:absolute;top:0;left:0;right:0;height:2px;background:linear-gradient(90deg,transparent,#ff006e,transparent)"></div>
      <span style="font-size:32px;filter:drop-shadow(0 0 8px #ff006e44)">🔗</span>
      <div style="flex:1">
        <div style="color:#fff;font-weight:900;font-size:16px;text-transform:uppercase;letter-spacing:.5px">⚠️ MALICIOUS LINK</div>
        <div style="color:#ffffff99;font-size:11.5px;margin-top:3px;text-transform:uppercase;letter-spacing:.3px">Click blocked for security</div>
      </div>
      <button class="ss-url-close-btn"
        style="background:rgba(255,255,255,0.2);border:1.5px solid rgba(255,255,255,0.4);cursor:pointer;color:#fff;font-size:26px;padding:4px;line-height:1;width:32px;height:32px;display:flex;align-items:center;justify-content:center;border-radius:8px;backdrop-filter:blur(10px)">×</button>
    </div>
    
    <div style="padding:18px;background:linear-gradient(to bottom,rgba(255,0,110,0.08),transparent)">
      <div style="background:linear-gradient(135deg,rgba(255,0,110,0.15),rgba(255,0,110,0.05));border:1.5px solid #ff006e55;border-radius:10px;padding:12px;margin-bottom:14px">
        <div style="font-size:10px;color:#ff69b4;font-weight:600;text-transform:uppercase;margin-bottom:6px;letter-spacing:.3px">🚨 Suspicious URL Detected:</div>
        <div style="font-size:12px;color:#e0f4ff;word-break:break-all;font-family:monospace;background:rgba(0,0,0,0.3);padding:8px;border-radius:6px;border-left:3px solid #ff006e">${(data.url || 'Unknown').slice(0, 100)}${(data.url || '').length > 100 ? '…' : ''}</div>
      </div>
      
      <div style="font-size:12.5px;color:#e0f4ff;margin-bottom:12px">
        <div style="font-weight:700;margin-bottom:6px;color:#ff69b4;text-transform:uppercase;letter-spacing:.3px">⚡ Why It's Blocked:</div>
        <div style="line-height:1.6;background:rgba(255,0,110,0.1);padding:8px 10px;border-radius:6px;border-left:3px solid #ff006e">${data.reasons?.[0] || 'Suspicious or malicious link detected'}</div>
      </div>
      
      <div style="background:linear-gradient(135deg,rgba(239,68,68,0.15),rgba(220,38,38,0.05));padding:12px;border-radius:8px;font-size:12.5px;color:#fca5a5;line-height:1.7;border:1.5px solid #dc262644">
        <div style="font-weight:700;margin-bottom:6px;color:#ff6b6b;text-transform:uppercase;letter-spacing:.3px">🔒 Safety Tips:</div>
        ✓ Never click links from unknown senders<br>
        ✓ Verify sender identity before opening URLs<br>
        ✓ Report suspicious messages to support<br>
        ✓ Stay vigilant against phishing attacks
      </div>
    </div>
  `;

  // Ensure body exists
  if (!document.body) {
    console.warn('[SafeGuard-INJECT] Body not ready, waiting...');
    setTimeout(() => injectUrlAlert(data), 100);
    return;
  }

  document.body.appendChild(el);
  console.log('[SafeGuard-INJECT] URL alert popup created and displayed');

  const closeBtn = el.querySelector('.ss-url-close-btn');
  if (closeBtn) {
    closeBtn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      el.remove();
    });
  }
}
