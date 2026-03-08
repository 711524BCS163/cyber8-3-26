import re
import json
import asyncio
from pathlib import Path
from typing import List, Tuple

# ── Load keyword lists ────────────────────────────────────────────────────────
DATA_DIR = Path(__file__).parent / "data"

def _load(fname):
    try:
        return json.loads((DATA_DIR / fname).read_text(encoding="utf-8"))
    except Exception:
        return {}

SCAM_KW    = _load("scam_keywords.json")
WOMEN_KW   = _load("women_safety.json")

# ── Weighted regex patterns ───────────────────────────────────────────────────
PATTERNS: List[Tuple[str, float, str]] = [
    (r"\b(send|share|provide).{0,30}(otp|password|cvv|ssn|bank|pin)\b",            0.90, "Urgent credential request"),
    (r"\b(you'?ve?\s+won|congratulations.*prize|winner\s+selected)\b",             0.75, "Prize/lottery claim"),
    (r"\b(claim\s+your\s+(prize|reward|cash)|collect\s+your\s+winnings)\b",        0.70, "Reward collection lure"),
    (r"\b(urgent|act\s+now|limited\s+time|expires?\s+in\s+\d+\s*hours?)\b",        0.40, "Urgency pressure tactic"),
    (r"\b(verify\s+your\s+account|confirm\s+your\s+(identity|details|info))\b",    0.55, "Account verification phish"),
    (r"\b(password|otp|one.?time.?pin|cvv|ssn|social\s+security)\b",               0.80, "Sensitive credential request"),
    (r"\bbit\.ly|tinyurl|t\.co/[a-z0-9]+|rb\.gy|shorturl\b",                      0.55, "URL shortener detected"),
    (r"\b(nigerian?\s+prince|inheritance\s+fund|secret\s+transfer)\b",             0.90, "Advance-fee scam"),
    (r"\b(free\s+(iphone|gift\s+card|amazon|netflix)|100%\s+free)\b",              0.60, "Free item bait"),
    (r"\b(your\s+(account|card)\s+(has\s+been\s+)?(suspended|blocked|locked))\b",  0.70, "Account threat scare"),
    (r"\b(invoice\s+attached|payment\s+due|overdue|pay\s+now\s+to\s+avoid)\b",     0.50, "Fake invoice/payment"),
    (r"\b(lottery|sweepstake|raffle|jackpot)\b",                                    0.55, "Lottery mention"),
    (r"\b(tax\s+refund|irs|income\s+tax\s+department|it\s+department)\b",          0.60, "Government impersonation"),
    (r"\b(bitcoin|crypto|nft|guaranteed\s+(profit|return)|invest\s+now)\b",        0.65, "Crypto/investment scam"),
    (r"\b(do\s+not\s+share|keep\s+(this\s+)?confidential|tell\s+no\s+one)\b",      0.50, "Secrecy instruction"),
    (r"\b(bank\s+(details|account|transfer)|wire\s+transfer|western\s+union)\b",   0.65, "Financial data request"),
    (r"[A-Z]{5,}",                                                                   0.20, "Excessive capitalisation"),
    (r"(!{2,}|\?{2,})",                                                              0.15, "Excessive punctuation"),
    (r"\$[\d,]+|\d+\s*(usd|gbp|eur|inr)\b",                                        0.25, "Large monetary amount"),
    # Women's safety patterns
    (r"\b(i\s+love\s+you|you'?re\s+perfect|soulmate|destiny).{0,60}(send|money|gift|wallet)\b", 0.85, "Romance scam pattern"),
    (r"\b(nude|photo|video).{0,40}(share|send|leak|viral|expose)\b",               0.90, "Sextortion threat"),
    (r"\b(work\s+from\s+home|no\s+experience|earn\s+\d+k|part.?time\s+job).{0,80}(advance|deposit|fee|pay\s+first)\b", 0.80, "Fake job offer"),
    (r"\b(nri|settled\s+abroad|green\s+card).{0,60}(marriage|matrimonial|alliance)\b", 0.65, "Matrimonial scam"),
]

WOMEN_PATTERNS: List[Tuple[str, float, str]] = [
    (r"\b(share\s+your\s+(location|address|photo|selfie))\b",  0.60, "Privacy violation attempt"),
    (r"\b(come\s+alone|don't\s+tell\s+anyone|meet\s+me\s+privately)\b", 0.70, "Unsafe meeting request"),
    (r"\b(you\s+are\s+selected\s+for\s+(modelling|acting|fashion))\b",  0.75, "Fake modelling scam"),
]

SUGGESTIONS = {
    "low":      ["Be cautious with this message.", "Avoid clicking any links."],
    "medium":   ["Do NOT click any links.", "Do NOT share personal details.", "Verify the sender through official channels."],
    "high":     ["⚠️ Do NOT respond to this message.", "Block and report this contact.", "Never share OTPs, passwords, or bank details.", "If you shared info already, contact your bank immediately."],
    "critical": ["🚨 This appears to be a serious scam attempt.", "Block this contact immediately and report as spam.", "Do NOT share ANY personal, financial, or private information.", "Call your bank NOW if money was already sent.", "Report to cybercrime.gov.in or call 1930 (Cyber Crime Helpline).", "For women's safety: call 181 (Women Helpline) or 1091."],
}

FRIENDLY_MSG = {
    "low":      "Heads up! This message looks a little suspicious.",
    "medium":   "This message has some warning signs — stay alert!",
    "high":     "This looks like it could be a scam. Please be careful!",
    "critical": "We strongly think this is a scam. Your safety matters — don't engage!",
}


class ScamDetector:
    async def analyze(self, message: str, sender: str, source: str) -> dict:
        # Run in thread pool so async endpoint isn't blocked
        return await asyncio.get_event_loop().run_in_executor(
            None, self._analyze_sync, message, sender, source
        )

    def _analyze_sync(self, message: str, sender: str, source: str) -> dict:
        text   = message.lower()
        weight = 0.0
        reasons: List[str] = []
        women_threat = False

        for pattern, w, label in PATTERNS:
            if re.search(pattern, text, re.IGNORECASE):
                weight += w
                reasons.append(label)

        for pattern, w, label in WOMEN_PATTERNS:
            if re.search(pattern, text, re.IGNORECASE):
                weight  += w
                reasons.append(label)
                women_threat = True

        # Multilingual keyword boost
        for lang, kw_list in SCAM_KW.items():
            for kw in kw_list:
                if kw.lower() in text:
                    weight  += 0.30
                    reasons.append(f"Scam keyword [{lang}]: {kw}")
                    break  # one boost per language

        for kw in WOMEN_KW.get("keywords", []):
            if kw.lower() in text:
                weight      += 0.35
                women_threat = True
                reasons.append(f"Women safety keyword: {kw}")
                break

        confidence  = min(round(weight / 3.0, 3), 1.0)
        risk_level  = (
            "critical" if confidence >= 0.65 else
            "high"     if confidence >= 0.40 else
            "medium"   if confidence >= 0.20 else
            "low"
        )
        is_scam = confidence >= 0.20

        return {
            "is_scam":       is_scam,
            "confidence":    confidence,
            "risk_level":    risk_level,
            "friendly_msg":  FRIENDLY_MSG[risk_level],
            "reasons":       list(dict.fromkeys(reasons))[:6],
            "suggestions":   SUGGESTIONS[risk_level],
            "women_threat":  women_threat,
            "sender":        sender,
            "source":        source,
        }
