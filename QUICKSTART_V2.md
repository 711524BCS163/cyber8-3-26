# 🚀 SafeGuard Shield v2.0 - Quick Start & Verification

## ⚡ Start the Server

```bash
cd server
python main.py
```

**Expected Output:**
```
======================================================================
🛡️  SafeGuard Shield API v2.0.0 (Premium Edition)
======================================================================
📊 Database: Connected & Ready
🤖 Detector: Enhanced AI-Powered (Deduplication Enabled)
🔗 URL Checker: Active
======================================================================

INFO:     Application startup complete [Press Enter for startup completion message]
INFO:     Uvicorn running on http://127.0.0.1:5050
```

✅ When you see this, the server is ready!

---

## 🧪 Test Duplicate Detection

### Test 1: Analyze a Scam Message (First Time)

```bash
curl -X POST http://127.0.0.1:5050/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Congratulations! You won $1,000,000! Click this link immediately to claim: bit.ly/prize",
    "sender": "lottery@unknown.com",
    "source": "gmail"
  }'
```

**Console Output (First Time):**
```
[DETECTOR] 📨 Analyzing message from lottery@unknown.com (source: gmail)
[DETECTOR] 🔍 Running deep analysis...
[DETECTOR] 📋 Checking 22 scam patterns...
[DETECTOR]   ✓ Prize/lottery claim (+0.78)
[DETECTOR]   ✓ Free item bait (+0.65)
[DETECTOR]   ✓ URL shortener detected (+0.60)
[DB] 🆕 NEW MESSAGE - Hash: a1b2c3d4...
[DETECTOR] ✅ Analysis complete:
[DETECTOR]   Confidence: 82.4%
[DETECTOR]   Risk Level: CRITICAL
[DETECTOR]   Is Scam: YES
[DB] 💾 Analysis stored successfully - Hash: a1b2c3d4...
```

**Response (Time ~150-200ms):**
```json
{
  "is_scam": true,
  "confidence": 0.824,
  "risk_level": "critical",
  "friendly_msg": "We strongly think this is a scam. Your safety matters — don't engage!",
  "reasons": [
    "Prize/lottery claim",
    "URL shortener detected",
    "Free item bait",
    "Large monetary amount"
  ],
  "suggestions": [
    "🚨 This appears to be a serious scam attempt.",
    "Block this contact immediately and report as spam.",
    "Do NOT share ANY personal, financial, or private information."
  ],
  "women_threat": false
}
```

### Test 2: Same Message Again (Duplicate)

Send the **exact same message** with the **same sender**:

```bash
curl -X POST http://127.0.0.1:5050/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Congratulations! You won $1,000,000! Click this link immediately to claim: bit.ly/prize",
    "sender": "lottery@unknown.com",
    "source": "gmail"
  }'
```

**Console Output (Duplicate):**
```
[DETECTOR] 📨 Analyzing message from lottery@unknown.com (source: gmail)
[DB] ✅ Found in CACHE - Message hash: a1b2c3d4...
[DETECTOR] ⚡ Returning cached analysis (avoiding re-processing)
```

**Response (Time ~10-15ms):**
- **SAME JSON** returned instantly
- **20x faster!** ⚡

### Test 3: Similar Message (Different Sender)

Change only the sender:

```bash
curl -X POST http://127.0.0.1:5050/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Congratulations! You won $1,000,000! Click this link immediately to claim: bit.ly/prize",
    "sender": "different_sender@example.com",
    "source": "gmail"
  }'
```

**Result:**
```
[DB] 🆕 NEW MESSAGE - Hash: b2c3d4e5...
```
- Different hash (different sender)
- Treated as new message
- Full analysis runs

---

## 📊 View Statistics

```bash
curl http://127.0.0.1:5050/stats
```

**Response:**
```json
{
  "total_messages": 3,
  "scams_detected": 2,
  "women_threats": 0,
  "by_risk_level": {
    "critical": 2,
    "high": 0,
    "medium": 0,
    "low": 1
  },
  "by_source": {
    "gmail": 2,
    "whatsapp": 1
  },
  "cache_size": 3,
  "db_file": "C:\\...\\server\\safeguard.db"
}
```

---

## ✅ Health Check

```bash
curl http://127.0.0.1:5050/health
```

**Response:**
```json
{
  "status": "ok",
  "version": "2.0.0 Premium",
  "database": "connected",
  "detector": "Enhanced AI-powered"
}
```

---

## 🔍 Check Database File

After running tests, database file should exist:

```bash
# On Windows
dir server\safeguard.db

# On Linux/Mac
ls -lh server/safeguard.db
```

**Output (size grows with each message):**
```
-rw-r--r--  1 user  group  20K Mar  6 10:30 safeguard.db
```

---

## 📋 View Recent Scams

```bash
curl "http://127.0.0.1:5050/recent-scams?limit=5"
```

**Response:**
```json
{
  "total": 3,
  "scams": [
    {
      "message": "Congratulations! You won $1,000,000! Click...",
      "sender": "lottery@unknown.com",
      "source": "gmail",
      "risk_level": "critical",
      "confidence": 0.824,
      "timestamp": "2026-03-06 10:30:45"
    }
  ]
}
```

---

## 🧹 Cleanup Old Entries (Optional)

```bash
curl -X POST http://127.0.0.1:5050/cleanup \
  -H "Content-Type: application/json" \
  -d '{"days": 90}'
```

---

## 🐛 Troubleshooting

### Issue: "Module not found: database"
**Solution:** Ensure you're in `server/` directory and database.py is there
```bash
ls server/database.py  # Should exist
```

### Issue: Database file not created
**Solution:** Make first API call to `/analyze` endpoint
```bash
# This will auto-create database
curl -X POST http://127.0.0.1:5050/analyze -H "Content-Type: application/json" -d '{"message":"test","sender":"test","source":"test"}'
```

### Issue: Duplicate not being detected
**Solution:** Check that sender AND message are EXACTLY the same
- Different sender = different hash
- Different message = different hash
- Case-sensitive content

### Issue: Slow performance first time
**Solution:** Normal! First detection runs full analysis (100-300ms)
```
First request: 150-200ms
Duplicate: 10-15ms ⚡
```

---

## 📈 Performance Verification

### Measure Speed

**First Request (Full Analysis):**
```bash
time curl -X POST http://127.0.0.1:5050/analyze \
  -H "Content-Type: application/json" \
  -d '{"message":"Send OTP now!","sender":"unknown","source":"whatsapp"}'

# Should show: ~150-300ms total
```

**Second Request (Cached):**
```bash
time curl -X POST http://127.0.0.1:5050/analyze \
  -H "Content-Type: application/json" \
  -d '{"message":"Send OTP now!","sender":"unknown","source":"whatsapp"}'

# Should show: ~10-15ms total
# 20x faster! ⚡
```

---

## 🎯 Full End-to-End Test

### Step 1: Start Server
```bash
cd server && python main.py
```

### Step 2: Test First Message (New)
```bash
curl -X POST http://127.0.0.1:5050/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Send your password to verify account!",
    "sender": "suspicious@phishing.com",
    "source": "gmail"
  }'
# Expected: Full analysis, confidence ~90%, CRITICAL
# Time: ~150ms
```

### Step 3: Test Duplicate (Cached)
```bash
curl -X POST http://127.0.0.1:5050/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Send your password to verify account!",
    "sender": "suspicious@phishing.com",
    "source": "gmail"
  }'
# Expected: Same result instantly
# Time: ~10-15ms
# Logs: [DB] ✅ Found in CACHE
```

### Step 4: Test Different Sender (New)
```bash
curl -X POST http://127.0.0.1:5050/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Send your password to verify account!",
    "sender": "different@example.com",
    "source": "gmail"
  }'
# Expected: Full analysis again (different sender)
# Time: ~150ms
# Logs: [DB] 🆕 NEW MESSAGE
```

### Step 5: Check Stats
```bash
curl http://127.0.0.1:5050/stats
# Should show:
# - total_messages: 2
# - scams_detected: 2
# - cache_size: 2
```

✅ **All working correctly!**

---

## 🎉 Success Indicators

You'll see these in console logs:

✅ `[DB] ✅ Found in CACHE` → Duplicate detected (10-15ms)
✅ `[DB] ✅ Found in DATABASE` → In DB (50-100ms)
✅ `[DB] 🆕 NEW MESSAGE` → New message (100-300ms)
✅ `[DB] 💾 Analysis stored successfully` → Saved to database
✅ `[DETECTOR] ✅ Analysis complete` → Analysis done

---

## 📚 Next Steps

1. **Start server** → `python server/main.py`
2. **Test duplicate detection** → Send same message twice
3. **Verify database** → Check `server/safeguard.db` exists
4. **Monitor logs** → Watch console for [DB] and [DETECTOR] messages
5. **Open extension** → Messages should show alerts instantly

---

**Ready?** Start the server and test! 🚀
