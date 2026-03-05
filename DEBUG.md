# SafeGuard Shield - Debugging Guide

## Quick Troubleshooting

If the extension is not detecting scams, follow these steps:

### 1. **Verify Server is Running** ✅
- Open `http://127.0.0.1:5050/docs` in your browser
- Should see FastAPI Swagger docs
- Check the startup window - should show "Uvicorn running on http://127.0.0.1:5050"

### 2. **Check Extension Permissions**
- Go to `chrome://extensions`
- Find "SafeGuard Shield"
- Ensure all permissions are granted
- Check that it says "enabled"

### 3. **Debug Console Logs** 📋
Open the browser's Developer Tools to see real-time logs:

**For WhatsApp Web:**
1. Open https://web.whatsapp.com
2. Press `F12` or right-click → "Inspect"
3. Go to **Console** tab
4. Look for messages like:
   - `[SafeGuard] WhatsApp content script loaded` ← Script is running
   - `[SafeGuard] Main chat container found` ← Observer is active
   - `[SafeGuard] Message detected` ← Message found
   - `[SafeGuard] Analysis result` ← API responded

**For Gmail:**
1. Open https://mail.google.com
2. Press `F12` or right-click → "Inspect"
3. Go to **Console** tab
4. Look for messages like:
   - `[SafeGuard] Gmail content script loaded`
   - `[SafeGuard] Main email container found`
   - `[SafeGuard] Email detected`
   - `[SafeGuard] Analysis result`

**For Background Service Worker:**
1. Go to `chrome://extensions`
2. Find SafeGuard Shield and click **"Service Worker" or "Details"**
3. Look for `[SafeGuard-BG]` messages
4. Should show:
   - `Message received: SCAM_DETECTED`
   - `Injecting alert to tab: [tabId]`

### 4. **Common Issues & Fixes**

| Issue | Solution |
|-------|----------|
| `[SafeGuard] WhatsApp content script loaded` NOT showing | Extension not loaded or not running on WhatsApp |
| `[SafeGuard] Message detected` not showing | DOM selectors outdated or messages too short (< 8 chars) |
| API not responding (fetch error) | Server is offline or blocked by CORS |
| Log shows `is_scam: false` for obvious scam | Keywords not detected or confidence too low |
| Alert popup not appearing | Background service worker not injecting script |

### 5. **Manual Testing**

Test the API directly to verify it's working:

**In a terminal or PowerShell:**
```powershell
# Test WhatsApp analysis
curl -X POST http://127.0.0.1:5050/analyze `
  -H "Content-Type: application/json" `
  -d '{"message":"😎 Congratulations! YOU HAVE WON A FREE IPHONE! Click here now: bit.ly/xxx","sender":"Unknown","source":"whatsapp"}'

# Test Gmail analysis
curl -X POST http://127.0.0.1:5050/analyze `
  -H "Content-Type: application/json" `
  -d '{"message":"Nigerian prince wants to send you $1M. Send bank details now!","sender":"prince@fake.com","source":"gmail"}'

# Check URL
curl -X POST http://127.0.0.1:5050/check-url `
  -H "Content-Type: application/json" `
  -d '{"url":"http://bit.ly/malicious"}'
```

If these return `"is_scam": true`, the backend is working. The issue is with **message detection**.

### 6. **Reload Extension**
1. Go to `chrome://extensions`
2. Click **Reload** button for SafeGuard Shield
3. Go back to WhatsApp/Gmail
4. Close and reopen the chat
5. Refresh the page: `Ctrl+Shift+R` (hard refresh)

### 7. **Check Popup Settings**
1. Click the 🛡️ SafeGuard Shield icon in Chrome toolbar
2. Verify toggles are **ON**:
   - Master toggle ✓
   - WhatsApp toggle ✓ (for WhatsApp)
   - Gmail toggle ✓ (for Gmail)
3. Server status should show "Server online ✓" in green

### 8. **Test with Sample Scam Text**

Go to a WhatsApp chat and paste one of these test messages:
- "Congratulations! You have won a FREE IPHONE XS MAX! Click https://bit.ly/claim"
- "Urgent: Your account has been suspended. Please verify now: confirm link"
- "Nigerian prince here. I need to transfer $5M USD. Wire transfer details plz"

Check console for logs. If API works (manual test above) but logs don't appear, the **DOM selectors are broken**.

---

## For Developers

### Understanding the Flow

1. **Content Script** (content_whatsapp.js / content_gmail.js)
   - Runs on web.whatsapp.com and mail.google.com
   - Finds new messages using DOM selectors
   - Sends message to API server for analysis
   - Sends SCAM_DETECTED message to background worker

2. **Background Worker** (background.js)
   - Listens for SCAM_DETECTED messages
   - Injects alert popup into the page
   - Displays user-friendly warning

3. **Server** (main.py)
   - Receives POST requests with message text
   - Analyzes using regex patterns + keywords
   - Returns scam confidence & risk level

### DOM Selector Testing

If alerts don't show for valid scams, selectors might be broken. Test this in console:

```javascript
// WhatsApp - test selectors
document.querySelectorAll('div.message-in .copyable-text').length
document.querySelectorAll('[data-testid="msg-container"] span').length
document.querySelectorAll('div[role="region"] .copyable-text').length

// Gmail - test selectors
document.querySelectorAll('div[data-message-id]').length
document.querySelectorAll('.a3s.aiL, .ii.gt .a3s').length
```

If all return 0, the selectors need updating for the current DOM structure.

---

## Need Help?

Check the **Console logs** for exact error messages and include them when reporting issues.
