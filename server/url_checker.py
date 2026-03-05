import re
import os
import asyncio
import httpx
from dotenv import load_dotenv

load_dotenv()

SAFE_BROWSING_KEY = os.getenv("GOOGLE_SAFE_BROWSING_KEY", "")
SAFE_BROWSING_URL = "https://safebrowsing.googleapis.com/v4/threatMatches:find"

SHORTENERS = re.compile(
    r"https?://(bit\.ly|tinyurl\.com|t\.co|rb\.gy|shorturl\.at|ow\.ly|goo\.gl|buff\.ly|adf\.ly)/",
    re.IGNORECASE,
)

SUSPICIOUS_PATTERNS = [
    r"https?://\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}",       # raw IP address
    r"(paypa1|amaz0n|g00gle|faceb00k|micros0ft)",            # typosquatting
    r"(free-gift|claim-prize|verify-account|login-secure)",  # phishing slugs
    r"\.xyz|\.tk|\.ml|\.ga|\.cf",                           # high-risk TLDs
]


class URLChecker:
    async def check(self, url: str) -> dict:
        if not url:
            return {"is_dangerous": False, "reason": "No URL provided"}

        reasons = []

        # 1. URL shortener check
        if SHORTENERS.search(url):
            reasons.append("URL shortener detected — destination unknown")

        # 2. Local pattern check
        for pat in SUSPICIOUS_PATTERNS:
            if re.search(pat, url, re.IGNORECASE):
                reasons.append("Suspicious URL pattern detected")
                break

        # 3. Google Safe Browsing (only if API key present)
        gsb_result = await self._google_safe_browsing(url)
        if gsb_result:
            reasons.append(f"Google Safe Browsing: {gsb_result}")

        is_dangerous = len(reasons) > 0
        return {
            "is_dangerous": is_dangerous,
            "url":          url,
            "reasons":      reasons,
            "suggestion":   "Do NOT visit this link. It may be a phishing or scam website." if is_dangerous else "URL appears safe.",
        }

    async def _google_safe_browsing(self, url: str) -> str:
        if not SAFE_BROWSING_KEY:
            return ""
        payload = {
            "client":     {"clientId": "safeguard-shield", "clientVersion": "1.0"},
            "threatInfo": {
                "threatTypes":      ["MALWARE", "SOCIAL_ENGINEERING", "UNWANTED_SOFTWARE"],
                "platformTypes":    ["ANY_PLATFORM"],
                "threatEntryTypes": ["URL"],
                "threatEntries":    [{"url": url}],
            },
        }
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                r = await client.post(f"{SAFE_BROWSING_URL}?key={SAFE_BROWSING_KEY}", json=payload)
                data = r.json()
                if data.get("matches"):
                    threat = data["matches"][0].get("threatType", "THREAT")
                    return threat
        except Exception:
            pass
        return ""
