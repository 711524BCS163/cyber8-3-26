import re
import json
import asyncio
from pathlib import Path
from typing import List, Tuple, Dict
from database import db_instance
from firebase_db import sync_scam_to_cloud
import threading
import hashlib
try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.naive_bayes import MultinomialNB
    from sklearn.pipeline import make_pipeline
    import numpy as np
    ML_AVAILABLE = True
except ImportError:
    ML_AVAILABLE = False
    print("[DETECTOR] ⚠️ scikit-learn not available. ML features disabled.")

# ── Load keyword lists ────────────────────────────────────────────────────────
DATA_DIR = Path(__file__).parent / "data"

def _load(fname):
    try:
        return json.loads((DATA_DIR / fname).read_text(encoding="utf-8"))
    except Exception:
        return {}

SCAM_KW    = _load("scam_keywords.json")
WOMEN_KW   = _load("women_safety.json")

# ── Weighted regex patterns with AI-like reasoning ───────────────────────────
PATTERNS: List[Tuple[str, float, str]] = [
    (r"\b(send|share|provide).{0,30}(otp|password|cvv|ssn|bank|pin)\b",            0.92, "Urgent credential request"),
    (r"\b(you'?ve?\s+won|congratulations.*prize|winner\s+selected)\b",             0.78, "Prize/lottery claim"),
    (r"\b(claim\s+your\s+(prize|reward|cash)|collect\s+your\s+winnings)\b",        0.75, "Reward collection lure"),
    (r"\b(urgent|act\s+now|limited\s+time|expires?\s+in\s+\d+\s*hours?)\b",        0.45, "Urgency pressure tactic"),
    (r"\b(verify\s+your\s+account|confirm\s+your\s+(identity|details|info))\b",    0.60, "Account verification phish"),
    (r"\b(password|otp|one.?time.?pin|cvv|ssn|social\s+security)\b",               0.85, "Sensitive credential request"),
    (r"\bbit\.ly|tinyurl|t\.co/[a-z0-9]+|rb\.gy|shorturl\b",                      0.60, "URL shortener detected"),
    (r"\b(nigerian?\s+prince|inheritance\s+fund|secret\s+transfer)\b",             0.95, "Advance-fee scam"),
    (r"\b(free\s+(iphone|gift\s+card|amazon|netflix)|100%\s+free)\b",              0.65, "Free item bait"),
    (r"\b(your\s+(account|card)\s+(has\s+been\s+)?(suspended|blocked|locked))\b",  0.75, "Account threat scare"),
    (r"\b(invoice\s+attached|payment\s+due|overdue|pay\s+now\s+to\s+avoid)\b",     0.55, "Fake invoice/payment"),
    (r"\b(lottery|sweepstake|raffle|jackpot)\b",                                    0.58, "Lottery mention"),
    (r"\b(tax\s+refund|irs|income\s+tax\s+department|it\s+department)\b",          0.65, "Government impersonation"),
    (r"\b(bitcoin|crypto|nft|guaranteed\s+(profit|return)|invest\s+now)\b",        0.70, "Crypto/investment scam"),
    (r"\b(do\s+not\s+share|keep\s+(this\s+)?confidential|tell\s+no\s+one)\b",      0.55, "Secrecy instruction"),
    (r"\b(bank\s+(details|account|transfer)|wire\s+transfer|western\s+union)\b",   0.70, "Financial data request"),
    (r"[A-Z]{5,}",                                                                   0.18, "Excessive capitalisation"),
    (r"(!{2,}|\?{2,})",                                                              0.12, "Excessive punctuation"),
    (r"\$[\d,]+|\d+\s*(usd|gbp|eur|inr)\b",                                        0.28, "Large monetary amount"),
    # Email-specific phishing patterns
    (r"\b(unauthorized\s+(login|access|device)|sign-in\s+attempt)\b",              0.80, "Fake security alert"),
    (r"\b(account\s+will\s+be\s+(suspended|closed|deleted|disabled))\b",           0.85, "Account suspension threat"),
    (r"\b(invoice.{0,15}attached|view\s+your\s+(document|bill|statement))\b",      0.65, "Malicious attachment lure"),
    (r"\b(verify\s+your\s+(identity|email|account|info))\b",                       0.70, "Credential harvesting"),
    (r"\b(action\s+required|immediate\s+action|update\s+payment\s+(info|details))\b", 0.75, "Urgent payment update"),
    (r"\b(mailbox\s+is\s+full|storage\s+(limit|full|exceeded))\b",                 0.70, "Email quota scam"),
    # Women's safety patterns
    (r"\b(i\s+love\s+you|you'?re\s+perfect|soulmate|destiny).{0,60}(send|money|gift|wallet)\b", 0.88, "Romance scam pattern"),
    (r"\b(nude|photo|video).{0,40}(share|send|leak|viral|expose)\b",               0.95, "Sextortion threat"),
    (r"\b(work\s+from\s+home|no\s+experience|earn\s+\d+k|part.?time\s+job).{0,80}(advance|deposit|fee|pay\s+first)\b", 0.85, "Fake job offer"),
    (r"\b(nri|settled\s+abroad|green\s+card).{0,60}(marriage|matrimonial|alliance)\b", 0.70, "Matrimonial scam"),
]

WOMEN_PATTERNS: List[Tuple[str, float, str]] = [
    (r"\b(share\s+your\s+(location|address|photo|selfie))\b",  0.65, "Privacy violation attempt"),
    (r"\b(come\s+alone|don't\s+tell\s+anyone|meet\s+me\s+privately)\b", 0.75, "Unsafe meeting request"),
    (r"\b(you\s+are\s+selected\s+for\s+(modelling|acting|fashion))\b",  0.80, "Fake modelling scam"),
    (r"\b(meet\s+offline|personal\s+meeting|face\s+to\s+face).{0,40}(money|payment|gift)\b", 0.78, "Offline meeting fraud"),
]

SUGGESTIONS = {
    "low":      ["Be cautious with this message.", "Avoid clicking any suspicious links."],
    "medium":   ["Do NOT click any links from unknown sources.", "Do NOT reply with personal information.", "Verify sender identity through official channels."],
    "high":     ["⚠️ Do NOT respond to this message.", "Block this contact immediately.", "Never share OTPs, passwords, or banking details.", "If information was already shared, contact your bank NOW."],
    "critical": ["🚨 This is a serious scam attempt.", "Block and report this contact as spam immediately.", "Do NOT share ANY personal, financial, or private information.", "If money was sent, contact your bank NOW.", "Report to cybercrime.gov.in or call 1930 (Cyber Crime Helpline India).", "For women's safety concerns: call 181 (Women Helpline) or 1091."],
}

FRIENDLY_MSG = {
    "low":      "Heads up! This message looks a little suspicious.",
    "medium":   "This message has some warning signs — stay alert!",
    "high":     "This looks like it could be a scam. Please be careful!",
    "critical": "We strongly think this is a scam. Your safety matters — don't engage!",
}


class EnhancedScamDetector:
    """AI-Enhanced Scam Detection with Database Integration"""
    
    def __init__(self):
        self.db = db_instance
        self.pattern_cache = {}
        self.ml_model = None
        self.ml_ready = False
        
        if ML_AVAILABLE:
            # Train the ML model in background to not block startup
            threading.Thread(target=self._train_ml_model, daemon=True).start()
            
    def _train_ml_model(self):
        """Train the model dynamically on collected database messages"""
        print("[DETECTOR] 🤖 Preparing ML Model...")
        training_data = self.db.get_training_data()
        
        if len(training_data) < 10:
            print("[DETECTOR] ⚠️ Not enough data to train ML model (Need >= 10 messages). Falling back to rules.")
            return
            
        texts = [row[0] for row in training_data]
        labels = [row[1] for row in training_data]
        
        # Ensure we have both scam and non-scam labels for training
        if len(set(labels)) < 2:
            print("[DETECTOR] ⚠️ Cannot train: Data must contain both scam (1) and non-scam (0) examples.")
            return
            
        print(f"[DETECTOR] 🧠 Training Scikit-Learn model on {len(texts)} messages...")
        try:
            self.ml_model = make_pipeline(TfidfVectorizer(), MultinomialNB())
            self.ml_model.fit(texts, labels)
            self.ml_ready = True
            print("[DETECTOR] ✅ ML Model trained and ready to assist predictions!")
        except Exception as e:
            print(f"[DETECTOR] ❌ ML Model training failed: {e}")
    
    async def analyze(self, message: str, sender: str, source: str) -> Dict:
        """Analyze message with database deduplication"""
        print(f"\n[DETECTOR] 📨 Analyzing message from {sender} (source: {source})")
        
        # Check if already analyzed
        cached = self.db.check_duplicate(message, sender)
        
        # Calculate hash for unique cloud storage
        msg_hash = hashlib.sha256(f"{sender}||{message.strip().lower()}".encode()).hexdigest()
        
        if cached:
            # If it's a scam, sync to cloud even if it's a cache hit
            # This ensures that old scams caught before Firebase was added are uploaded
            if cached.get("is_scam", False):
                print(f"[DETECTOR] 📍 Promoting cached scam to LIVE and syncing to cloud...")
                self.db.set_live(msg_hash)
                threading.Thread(target=sync_scam_to_cloud, args=(message, sender, source, cached, msg_hash), daemon=True).start()
                
            if source.lower() in ['whatsapp', 'email', 'sms']:
                print(f"[DETECTOR] ⚡ FAST CACHE HIT for {source}. Bypassing ML model!")
                # Add flag to indicate it came from the fast DB cache
                cached['from_database_cache'] = True
                
            print(f"[DETECTOR] ⚡ Returning cached analysis (avoiding re-processing)")
            return cached
        
        # Run analysis in thread pool
        result = await asyncio.get_event_loop().run_in_executor(
            None, self._analyze_sync, message, sender, source, msg_hash
        )
        
        # Store result in database for future lookups
        self.db.store_analysis(message, sender, source, result)
        
        return result
    
    def _analyze_sync(self, message: str, sender: str, source: str, msg_hash: str = None) -> Dict:
        """Synchronous analysis with AI-like scoring"""
        print(f"[DETECTOR] 🔍 Running deep analysis...")
        
        text = message.lower()
        weight = 0.0
        reasons: List[str] = []
        women_threat = False
        pattern_matches = []
        
        # ── Pattern matching with logging
        malicious_keywords = []
        print(f"[DETECTOR] 📋 Checking {len(PATTERNS)} scam patterns...")
        for pattern, w, label in PATTERNS:
            try:
                matches = re.finditer(pattern, text, re.IGNORECASE)
                for match in matches:
                    weight += w
                    matched_text = match.group(0)
                    pattern_matches.append({"label": label, "score": round(w, 2), "matched_text": matched_text})
                    malicious_keywords.append(matched_text)
                    reasons.append(label)
                    print(f"[DETECTOR]   ✓ {label} (+{w}) - '{matched_text}'")
            except Exception as e:
                print(f"[DETECTOR]   ⚠️ Pattern error: {e}")
        
        # ── Women's safety patterns
        print(f"[DETECTOR] 👩 Checking {len(WOMEN_PATTERNS)} women safety patterns...")
        for pattern, w, label in WOMEN_PATTERNS:
            try:
                matches = re.finditer(pattern, text, re.IGNORECASE)
                for match in matches:
                    weight += w
                    matched_text = match.group(0)
                    pattern_matches.append({"label": label, "score": round(w, 2), "matched_text": matched_text})
                    malicious_keywords.append(matched_text)
                    reasons.append(label)
                    women_threat = True
                    print(f"[DETECTOR]   ✓ {label} (+{w}) - '{matched_text}' [WOMEN SAFETY]")
            except Exception as e:
                print(f"[DETECTOR]   ⚠️ Women pattern error: {e}")
        
        # ── Keyword matching with language detection
        print(f"[DETECTOR] 🌐 Checking multilingual keywords...")
        keyword_boost = 0
        for lang, kw_list in SCAM_KW.items():
            for kw in kw_list:
                if kw.lower() in text:
                    keyword_boost = 0.30
                    weight += keyword_boost
                    reasons.append(f"Scam keyword [{lang}]: {kw}")
                    print(f"[DETECTOR]   ✓ Keyword [{lang}]: {kw} (+{keyword_boost})")
                    break
        
        # ── Women keywords
        print(f"[DETECTOR] 👩 Checking women safety keywords...")
        for kw in WOMEN_KW.get("keywords", []):
            if kw.lower() in text:
                keyword_boost = 0.35
                weight += keyword_boost
                women_threat = True
                reasons.append(f"Women safety keyword: {kw}")
                print(f"[DETECTOR]   ✓ Women keyword: {kw} (+{keyword_boost})")
                break
        
        # ── Advanced AI-like scoring
        print(f"[DETECTOR] 🧠 Computing final confidence score...")
        
        
        # Base heuristic confidence calculation
        heuristic_confidence = min(round(weight / 3.0, 3), 1.0)
        
        # ── ML Model Prediction blending
        ml_confidence = 0.0
        ml_prediction = 0
        
        if self.ml_ready and self.ml_model:
            try:
                # Predict probability [prob_non_scam, prob_scam]
                probs = self.ml_model.predict_proba([text])[0]
                ml_confidence = float(probs[1]) # Convert numpy float to native float
                ml_prediction = int(self.ml_model.predict([text])[0]) # Convert numpy int to native int
                
                print(f"[DETECTOR] 🤖 ML Model probability of scam: {ml_confidence:.1%}")
                
                # Blend the ML prediction with the heuristic confidence
                # Give 40% weight to heuristic and 60% weight to ML
                confidence = (heuristic_confidence * 0.4) + (ml_confidence * 0.6)
                reasons.append(f"ML Model analyzed text with probability {ml_confidence:.1%}")
                
            except Exception as e:
                print(f"[DETECTOR] ⚠️ ML prediction error: {e}")
                confidence = heuristic_confidence
        else:
            confidence = heuristic_confidence
        
        # Context-aware adjustments
        urgency_score = self._calculate_urgency(text)
        if urgency_score > 0.5:
            print(f"[DETECTOR]   📍 High urgency detected: +{urgency_score * 0.1}")
            confidence = min(confidence + (urgency_score * 0.1), 1.0)
        
        # Sender reputation (simple heuristic)
        sender_score = self._evaluate_sender_credibility(sender)
        if sender_score < 0.3:
            print(f"[DETECTOR]   ⚠️ Suspicious sender pattern: +0.05")
            confidence = min(confidence + 0.05, 1.0)
        
        # Determine risk level - STRICTER THRESHOLDS
        risk_level = (
            "critical" if confidence >= 0.70 else
            "high"     if confidence >= 0.50 else
            "medium"   if confidence >= 0.30 else
            "low"
        )
        
        # Only mark as SCAM if confidence is significant enough
        is_scam = confidence >= 0.30
        
        print(f"[DETECTOR] ✅ Analysis complete:")
        print(f"[DETECTOR]   Confidence: {confidence:.1%}")
        print(f"[DETECTOR]   Risk Level: {risk_level.upper()}")
        print(f"[DETECTOR]   Is Scam: {'YES' if is_scam else 'NO'}")
        print(f"[DETECTOR]   Women Threat: {'YES' if women_threat else 'NO'}")
        print(f"[DETECTOR]   Malicious Keywords Found: {malicious_keywords}")
        
        result_dict = {
            "is_scam":       is_scam,
            "confidence":    confidence,
            "risk_level":    risk_level,
            "friendly_msg":  FRIENDLY_MSG[risk_level],
            "reasons":       list(dict.fromkeys(reasons))[:6],
            "suggestions":   SUGGESTIONS[risk_level],
            "women_threat":  women_threat,
            "sender":        sender,
            "source":        source,
            "malicious_keywords": list(set(malicious_keywords)),
            "pattern_details": pattern_matches,
            "from_database_cache": False,
            "analysis_depth": {
                "patterns_matched": len(pattern_matches),
                "urgency_score": self._calculate_urgency(text),
                "sender_credibility": self._evaluate_sender_credibility(sender),
            }
        }
        
        # Fire-and-forget Firebase cloud sync if this is a newly detected scam
        if is_scam:
            threading.Thread(target=sync_scam_to_cloud, args=(message, sender, source, result_dict, msg_hash), daemon=True).start()
            
        return result_dict
    
    def _calculate_urgency(self, text: str) -> float:
        """Calculate urgency score (0-1)"""
        urgency_patterns = [
            r"\b(now|immediately|urgent|asap|hurry)\b",
            r"\b(limited\s+time|expires?\s+(today|soon|in\s+\d+))\b",
            r"(!{2,}|\?{3,})",
        ]
        
        score = 0.0
        for pattern in urgency_patterns:
            if re.search(pattern, text, re.IGNORECASE):
                score += 0.2
        
        return min(score, 1.0)
    
    def _evaluate_sender_credibility(self, sender: str) -> float:
        """Evaluate sender trustworthiness (1=trusted, 0=suspicious)"""
        # Lowercase for comparison
        sender_lower = sender.lower()
        
        # Known suspicious patterns
        suspicious = [
            r"\bno\s*reply\b", r"\bunknown\b", r"\banonymous\b",
            r"\bprince\b", r"\bnigerian\b", r"\bafrican\b",
        ]
        
        for pattern in suspicious:
            if re.search(pattern, sender_lower):
                return 0.1
        
        # Known trusted patterns
        trusted = [
            r"\bbank\b", r"\bofficial\b", r"\bsupport\b", 
            r"\bverified\b", r"\badmin\b"
        ]
        
        for pattern in trusted:
            if re.search(pattern, sender_lower):
                return 0.8
        
        # Default for regular contacts
        return 0.5
