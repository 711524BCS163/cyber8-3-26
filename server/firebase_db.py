import firebase_admin
from firebase_admin import credentials, firestore
from pathlib import Path
import json
from datetime import datetime

# Path to the service account key
CRED_PATH = Path(__file__).parent / "firebase-credentials.json"
FIREBASE_AVAILABLE = False
db = None

def init_firebase():
    global FIREBASE_AVAILABLE, db
    try:
        if CRED_PATH.exists():
            print(f"[FIREBASE] 🔧 Initializing with credentials from: {CRED_PATH}")
            if not firebase_admin._apps:
                cred = credentials.Certificate(str(CRED_PATH))
                firebase_admin.initialize_app(cred)
            db = firestore.client()
            FIREBASE_AVAILABLE = True
            print("[FIREBASE] ✅ Successfully connected to Firebase Firestore!")
        else:
            print("[FIREBASE] ⚠️ No 'firebase-credentials.json' found in server directory. Cloud sync disabled.")
    except Exception as e:
        print(f"[FIREBASE] ❌ Initialization Error: {e}")

# Initialize on import
init_firebase()

def sync_scam_to_cloud(message: str, sender: str, source: str, result: dict, msg_hash: str = None):
    """
    Sync a detected scam to Firebase Firestore.
    Runs asynchronously if Firebase is available.
    """
    if not FIREBASE_AVAILABLE or not db:
        return
        
    try:
        # Create a document in the 'scam_reports' collection
        # Use provided hash as ID to ensure uniqueness in the cloud
        if msg_hash:
            doc_ref = db.collection('scam_reports').document(msg_hash)
        else:
            doc_ref = db.collection('scam_reports').document()
        
        # Clean up data for Firestore
        data = {
            "message": message,
            "sender": sender,
            "source": source,
            "is_scam": result.get("is_scam", False),
            "confidence": result.get("confidence", 0.0),
            "risk_level": result.get("risk_level", "unknown"),
            "reasons": result.get("reasons", []),
            "women_threat": result.get("women_threat", False),
            "timestamp": datetime.utcnow()
        }
        
        doc_ref.set(data)
        print(f"[FIREBASE] ☁️ Automatically synced high-risk scam to cloud: {doc_ref.id}")
        
    except Exception as e:
        print(f"[FIREBASE] ❌ Failed to sync to cloud: {e}")
