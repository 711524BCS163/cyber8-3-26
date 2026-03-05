# 🛡️ SafeGuard Shield

AI-powered scam detection Chrome extension for **WhatsApp Web** and **Gmail**.  
Friendly alerts · Women's Safety · Multilingual · Privacy-first · < 5 sec detection

---

## 🚀 Quick Start

### 1. Start the server
**Windows:** Double-click `start.bat`  
**Mac/Linux:**
```bash
chmod +x start.sh && ./start.sh
```

### 2. Load the extension in Chrome
1. Go to `chrome://extensions`
2. Enable **Developer Mode** (top-right toggle)
3. Click **Load unpacked** → select the `extension/` folder
4. Pin the 🛡️ icon to your Chrome toolbar

### 3. Verify
Open `http://127.0.0.1:5050/docs` — you should see the API docs.

---

## 📁 Folder Structure

```
safeguard-shield/
├── extension/              ← Load this in Chrome
│   ├── manifest.json
│   ├── background.js
│   ├── content_whatsapp.js
│   ├── content_gmail.js
│   ├── popup/
│   │   ├── popup.html      ← Chrome toolbar popup
│   │   └── popup.js
│   ├── rules/
│   │   └── blocked_sites.json
│   └── icons/
├── server/                 ← Python FastAPI backend
│   ├── main.py
│   ├── detector.py
│   ├── url_checker.py
│   ├── data/
│   │   ├── scam_keywords.json
│   │   └── women_safety.json
│   ├── requirements.txt
│   └── .env.example
├── start.bat               ← Windows launcher
├── start.sh                ← Mac/Linux launcher
└── README.md
```

---

## 🌸 Women's Safety
Detects romance scams, sextortion, fake job offers, matrimonial fraud.  
Critical alerts show: **Women Helpline: 181 | Cyber Crime: 1930 | Police: 100**

## 🌍 Languages Supported
English, Tamil, Hindi, Telugu, Bengali, Malayalam, Hinglish

## 🔒 Privacy
All analysis runs on `127.0.0.1` — your machine only. Nothing is stored or sent to any cloud.

## 📱 Mobile (Android)
Install **Kiwi Browser** → Enable Extensions → Load unpacked `extension.zip`  
Change API_URL in content scripts to your PC's local IP (e.g. `192.168.1.X:5050`)
