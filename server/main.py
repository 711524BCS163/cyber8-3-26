from fastapi import FastAPI, Request, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.security import HTTPBasic, HTTPBasicCredentials
from detector_v2 import EnhancedScamDetector
from url_checker import URLChecker
from database import db_instance
import json
import os
import secrets

app = FastAPI(title="SafeGuard Shield API", version="2.0.0 Premium")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Chrome extension origin
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

# Ensure static directory exists
os.makedirs("static/admin/css", exist_ok=True)
os.makedirs("static/admin/js", exist_ok=True)

# Mount static files to serve frontend assets
app.mount("/static", StaticFiles(directory="static"), name="static")

detector    = EnhancedScamDetector()
url_checker = URLChecker()

# Security Config
security = HTTPBasic()

# In-memory user credentials (Replace with secure DB storage in production!)
ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "admin123"

def verify_credentials(credentials: HTTPBasicCredentials = Depends(security)):
    correct_username = secrets.compare_digest(credentials.username, ADMIN_USERNAME)
    correct_password = secrets.compare_digest(credentials.password, ADMIN_PASSWORD)
    
    if not (correct_username and correct_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Basic"},
        )
    return credentials.username


@app.get("/")
async def root():
    return RedirectResponse(url="/admin")


@app.get("/health")
def health():
    return {
        "status": "ok",
        "version": "2.0.0 Premium",
        "database": "connected",
        "detector": "Enhanced AI-powered"
    }


@app.get("/stats")
def stats(username: str = Depends(verify_credentials)):
    """Get database statistics"""
    stats = db_instance.get_statistics()
    return stats

# Admin Dashboard Frontend Routes
@app.get("/admin")
async def admin_login():
    """Serves the login page."""
    return FileResponse("static/admin/login.html")

@app.get("/admin/dashboard")
async def admin_dashboard(username: str = Depends(verify_credentials)):
    """Serves the main dashboard page after successful authentication."""
    return FileResponse("static/admin/index.html")


@app.get("/recent-scams")
def recent_scams(limit: int = 10, username: str = Depends(verify_credentials)):
    """Get recent scam detections"""
    recent = db_instance.get_recent_scams(limit)
    return {
        "total": len(recent),
        "scams": recent
    }


@app.post("/analyze")
async def analyze(request: Request):
    """Analyze message with database deduplication"""
    data    = await request.json()
    message = data.get("message", "")
    sender  = data.get("sender", "Unknown")
    source  = data.get("source", "unknown")
    
    if not message or len(message.strip()) < 5:
        return {
            "is_scam": False,
            "confidence": 0,
            "risk_level": "low",
            "friendly_msg": "Message too short to analyze",
            "reasons": [],
            "suggestions": [],
            "women_threat": False,
            "sender": sender,
            "source": source,
            "error": "Message too short"
        }
    
    result = await detector.analyze(message, sender, source)
    return result


@app.post("/check-url")
async def check_url(request: Request):
    """Check URL safety"""
    data   = await request.json()
    url    = data.get("url", "")
    result = await url_checker.check(url)
    return result


@app.post("/cleanup")
def cleanup_database(days: int = 90):
    """Clean up old database entries"""
    success = db_instance.clear_old_entries(days)
    return {
        "success": success,
        "message": f"Cleaned entries older than {days} days"
    }


if __name__ == "__main__":
    import uvicorn
    print("\n" + "="*70)
    print("🛡️  SafeGuard Shield API v2.0.0 (Premium Edition)")
    print("="*70)
    print("📊 Database: Connected & Ready")
    print("🤖 Detector: Enhanced AI-Powered (Deduplication Enabled)")
    print("🔗 URL Checker: Active")
    print("="*70 + "\n")
    
    uvicorn.run("main:app", host="127.0.0.1", port=5051, reload=True)
