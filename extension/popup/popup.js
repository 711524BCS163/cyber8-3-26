// ── SafeGuard Shield · Popup Logic ───────────────────────────────────────────

const KEYS = {
  master: "ss_enabled",
  wa:     "ss_wa_enabled",
  gmail:  "ss_gmail_enabled",
  url:    "ss_url_enabled",
  women:  "ss_women_enabled",
  lang:   "ss_lang",
  count:  "ss_today_count",
};

// Load saved settings
chrome.storage.local.get(Object.values(KEYS), (data) => {
  const def = v => v !== false; // default true
  document.getElementById("masterToggle").checked = def(data[KEYS.master]);
  document.getElementById("waToggle").checked     = def(data[KEYS.wa]);
  document.getElementById("gmailToggle").checked  = def(data[KEYS.gmail]);
  document.getElementById("urlToggle").checked    = def(data[KEYS.url]);
  document.getElementById("womenToggle").checked  = def(data[KEYS.women]);
  document.getElementById("langSelect").value     = data[KEYS.lang] || "en";
  document.getElementById("statCount").textContent = data[KEYS.count] || 0;

  updateMasterDot(def(data[KEYS.master]));
});

// Save on toggle
function bind(id, key) {
  document.getElementById(id).addEventListener("change", e => {
    chrome.storage.local.set({ [key]: e.target.checked });
    if (id === "masterToggle") updateMasterDot(e.target.checked);
  });
}
bind("masterToggle", KEYS.master);
bind("waToggle",     KEYS.wa);
bind("gmailToggle",  KEYS.gmail);
bind("urlToggle",    KEYS.url);
bind("womenToggle",  KEYS.women);

document.getElementById("langSelect").addEventListener("change", e => {
  chrome.storage.local.set({ [KEYS.lang]: e.target.value });
});

function updateMasterDot(on) {
  const dot = document.getElementById("masterDot");
  dot.classList.toggle("off", !on);
}

// Server health check
async function checkServer() {
  const dot  = document.getElementById("serverDot");
  const text = document.getElementById("serverText");
  try {
    const r = await fetch("http://127.0.0.1:5050/health", { signal: AbortSignal.timeout(2500) });
    if (r.ok) {
      dot.classList.remove("offline");
      text.textContent = "Server online ✓";
      text.style.color = "#059669";
    } else throw new Error();
  } catch {
    dot.classList.add("offline");
    text.textContent = "Server offline";
    text.style.color = "#ef4444";
  }
}
checkServer();
