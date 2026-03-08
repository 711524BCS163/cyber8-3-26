# SafeGuard Shield - Popup Alert Connection Guide

## How to Test the Full Alert System

### Step 1: Reload the Extension
1. Go to `chrome://extensions`
2. Find **SafeGuard Shield** 
3. Click the **Reload** button (circular arrow icon)
4. Wait 2-3 seconds for it to fully reload

### Step 2: Open Developer Console
1. Go to WhatsApp Web (`https://web.whatsapp.com`) or Gmail (`https://mail.google.com`)
2. Press **F12** to open Developer Tools
3. Click the **Console** tab
4. Look for `[SafeGuard]` messages to track the flow

### Step 3: Send a Test Scam Message

Test messages that should trigger HIGH risk alerts:
- **"Send OTP immediately"** ← Best test message (Urgent credential request)
- **"Send your password now"** ← Also strong trigger
- **"Congratulations! You won a FREE IPHONE!"** ← Lottery scam
- **"Nigerian prince needs bank details"** ← Advance fee scam
- **"Your account has been suspended. Click here to verify"** ← Account phishing

### Step 4: Watch the Console for These Messages in Order:

```
✓ [SafeGuard] WhatsApp content script loaded
✓ [SafeGuard] Message detected: { text: 'Send OTP immediately', sender: 'Nidhiesh Kit', urlCount: 0 }
✓ [SafeGuard] Analysis result: { is_scam: true, confidence: 0.3, risk_level: "high" }
✓ [SafeGuard] Sending SCAM_DETECTED message to background worker
✓ [SafeGuard] Message sent successfully, popup should display
✓ [SafeGuard-BG] Message received: SCAM_DETECTED from https://web.whatsapp.com/
✓ [SafeGuard-BG] Injecting alert to tab: [tabId]
✓ [SafeGuard-BG] Alert injection succeeded
✓ [SafeGuard-INJECT] Creating alert popup
✓ [SafeGuard-INJECT] Alert popup created and displayed
```

### Step 5: See the Popup Alert

A beautiful popup should appear in the **bottom-right corner** with:
- 🛡️ Risk level badge (HIGH, CRITICAL, etc.)
- Sender name
- Confidence percentage
- Specific warnings
- Action recommendations
- Dismiss and Got it buttons

---

## Troubleshooting Checklist

### Popup Not Appearing?

**Check 1: Is the message being detected?**
- Look for `[SafeGuard] Message detected:` in console
- If NOT appearing → DOM selectors are broken, refresh page and try again

**Check 2: Is the API analyzing it correctly?**
- Look for `[SafeGuard] Analysis result:` log
- Check if `is_scam: true` is shown
- If `is_scam: false` → confidence too low, message needs to be more scammy

**Check 3: Is the message reaching the background worker?**
- Look for `[SafeGuard-BG] Message received: SCAM_DETECTED`
- If NOT appearing → message sending failed, check browser permissions

**Check 4: Is the alert being injected?**
- Look for `[SafeGuard-INJECT] Creating alert popup`
- If NOT appearing → background.js not injecting properly
- Try reloading extension

### Common Log Messages & What They Mean

| Log | Meaning |
|-----|---------|
| `[SafeGuard] Message detected` | ✓ Message found in DOM |
| `[SafeGuard] Analysis result: { is_scam: false }` | ✗ Not flagged as scam (confidence too low) |
| `[SafeGuard] Analysis result: { is_scam: true }` | ✓ API flagged as scam |
| `[SafeGuard] Sending SCAM_DETECTED message` | ✓ Sending to background worker |
| `[SafeGuard] Message sent successfully` | ✓ Background worker received it |
| `[SafeGuard-BG] Message received: SCAM_DETECTED` | ✓ Background worker got message |
| `[SafeGuard-BG] Injecting alert to tab` | ✓ Pushing popup to page |
| `[SafeGuard-INJECT] Alert popup created` | ✓ Popup rendering in DOM |

---

## Full Message Flow Diagram

```
1. User sends message in WhatsApp/Gmail
    ↓
2. Content script detects message (DOM selector)
    ↓
3. Content script calls API (/analyze)
    ↓
4. API returns { is_scam, confidence, risk_level, ... }
    ↓
5. if (is_scam === true) → send message to background worker
    ↓
6. Background worker listens for SCAM_DETECTED
    ↓
7. Background injects popup JavaScript into the page
    ↓
8. Popup renders in bottom-right corner with styling
    ↓
9. User sees alert with sender, confidence, actions
    ↓
10. Popup auto-dismisses after 15-25 seconds
```

---

## If Still Not Working

1. **Reload extension**: `chrome://extensions` → Reload button
2. **Hard refresh page**: `Ctrl+Shift+R` on WhatsApp Web or Gmail
3. **Clear seen messages**: Open DevTools Console → `localStorage.clear()`
4. **Check server health**: Visit `http://127.0.0.1:5050/docs` (should show API docs)
5. **Restart browser**: Close Chrome completely and reopen

## Test Directly with API

Try sending a request directly to test the analyzer:

```javascript
// In browser console on any page:
fetch('http://127.0.0.1:5050/analyze', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    message: 'Send OTP immediately',
    sender: 'Test User',
    source: 'whatsapp'
  })
}).then(r => r.json()).then(data => console.log(data));
```

This should return something like:
```json
{
  "is_scam": true,
  "confidence": 0.3,
  "risk_level": "high",
  "friendly_msg": "This message has some warning signs — stay alert!",
  "reasons": ["Urgent credential request", ...],
  "suggestions": ["Do NOT click any links.", ...],
  "sender": "Test User",
  "source": "whatsapp"
}
```

If this works but popup still doesn't show, the issue is in the message passing from content → background → inject.
