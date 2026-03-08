import sqlite3
import json
import hashlib
from pathlib import Path
from datetime import datetime
from typing import Optional, List, Dict, Tuple

DB_PATH = Path(__file__).parent / "safeguard.db"

class ScamDatabase:
    """Premium Database for Scam Message Storage & Deduplication"""
    
    def __init__(self):
        self.db_path = DB_PATH
        self._init_db()
    
    def _init_db(self):
        """Initialize database with tables"""
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            
            # Messages table with duplicate detection
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS scam_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                message_hash TEXT UNIQUE NOT NULL,
                message TEXT NOT NULL,
                sender TEXT NOT NULL,
                source TEXT NOT NULL,
                confidence REAL NOT NULL,
                risk_level TEXT NOT NULL,
                is_scam BOOLEAN NOT NULL,
                women_threat BOOLEAN DEFAULT 0,
                is_live BOOLEAN DEFAULT 0,
                reasons TEXT NOT NULL,
                analysis_result TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Migrate: Add column if it doesn't exist
            try:
                cursor.execute("ALTER TABLE scam_messages ADD COLUMN is_live BOOLEAN DEFAULT 0")
            except sqlite3.OperationalError:
                pass # Already exists
            
            # Create index for fast hash lookups
            cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_message_hash ON scam_messages(message_hash)
            """)
            
            # Create index for source-based queries
            cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_source ON scam_messages(source)
            """)
            
            # Create index for date-based queries
            cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_created_at ON scam_messages(created_at)
            """)
            
            # Cache table for fast lookups
            cursor.execute("""
            CREATE TABLE IF NOT EXISTS message_cache (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                message_hash TEXT UNIQUE NOT NULL,
                analysis_result TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """)
            
            # Create index for cache lookups
            cursor.execute("""
            CREATE INDEX IF NOT EXISTS idx_cache_hash ON message_cache(message_hash)
            """)
            
            conn.commit()
            conn.close()
            print("[DB] ✅ Database initialized successfully")
        except Exception as e:
            print(f"[DB] ❌ Database initialization error: {e}")
    
    @staticmethod
    def _hash_message(message: str, sender: str) -> str:
        """Generate unique hash for message (sender + message content)"""
        unique_key = f"{sender}||{message.strip().lower()}"
        return hashlib.sha256(unique_key.encode()).hexdigest()
    
    def check_duplicate(self, message: str, sender: str) -> Optional[Dict]:
        """Check if message already exists in database
        
        Returns:
            Dict with cached analysis if found, None otherwise
        """
        msg_hash = self._hash_message(message, sender)
        
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            
            # Check cache first (fastest)
            cursor.execute(
                "SELECT analysis_result FROM message_cache WHERE message_hash = ?",
                (msg_hash,)
            )
            cache_result = cursor.fetchone()
            
            if cache_result:
                print(f"[DB] ✅ Found in CACHE - Message hash: {msg_hash[:16]}...")
                conn.close()
                return json.loads(cache_result[0])
            
            # Check main database
            cursor.execute(
                "SELECT analysis_result FROM scam_messages WHERE message_hash = ?",
                (msg_hash,)
            )
            db_result = cursor.fetchone()
            
            if db_result:
                print(f"[DB] ✅ Found in DATABASE - Message hash: {msg_hash[:16]}...")
                # Add to cache for next time
                cursor.execute(
                    "INSERT OR IGNORE INTO message_cache (message_hash, analysis_result) VALUES (?, ?)",
                    (msg_hash, db_result[0])
                )
                conn.commit()
                conn.close()
                return json.loads(db_result[0])
            
            print(f"[DB] 🆕 NEW MESSAGE - Hash: {msg_hash[:16]}...")
            conn.close()
            return None
            
        except Exception as e:
            print(f"[DB] ⚠️ Duplicate check error: {e}")
            return None
    
    def set_live(self, msg_hash: str) -> bool:
        """Promote a message to 'live' status so it shows in the dashboard"""
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            cursor.execute("UPDATE scam_messages SET is_live = 1, updated_at = CURRENT_TIMESTAMP WHERE message_hash = ?", (msg_hash,))
            conn.commit()
            updated = cursor.rowcount > 0
            conn.close()
            if updated:
                print(f"[DB] 🔴 Message promoted to LIVE: {msg_hash[:16]}...")
            return updated
        except Exception as e:
            print(f"[DB] ❌ set_live error: {e}")
            return False
            
    def store_analysis(self, message: str, sender: str, source: str, analysis: Dict, is_live: bool = True) -> bool:
        """Store analysis result in database with deduplication"""
        msg_hash = self._hash_message(message, sender)
        
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            
            # Insert into main table (will ignore if hash already exists)
            cursor.execute("""
            INSERT OR IGNORE INTO scam_messages 
            (message_hash, message, sender, source, confidence, risk_level, 
             is_scam, women_threat, is_live, reasons, analysis_result)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                msg_hash,
                message,
                sender,
                source,
                analysis.get("confidence", 0),
                analysis.get("risk_level", "low"),
                analysis.get("is_scam", False),
                analysis.get("women_threat", False),
                1 if is_live else 0,
                json.dumps(analysis.get("reasons", [])),
                json.dumps(analysis)
            ))
            
            # Also add to cache
            cursor.execute(
                "INSERT OR IGNORE INTO message_cache (message_hash, analysis_result) VALUES (?, ?)",
                (msg_hash, json.dumps(analysis))
            )
            
            conn.commit()
            conn.close()
            print(f"[DB] 💾 Analysis stored successfully - Hash: {msg_hash[:16]}...")
            return True
            
        except sqlite3.IntegrityError:
            # Message already exists, which is fine
            print(f"[DB] ℹ️ Message already in database (dedup) - Hash: {msg_hash[:16]}...")
            return True
        except Exception as e:
            print(f"[DB] ❌ Storage error: {e}")
            return False
    
    def get_statistics(self) -> Dict:
        """Get database statistics"""
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            
            # Total messages
            cursor.execute("SELECT COUNT(*) FROM scam_messages WHERE is_live = 1")
            total = cursor.fetchone()[0]
            
            # Scams detected
            cursor.execute("SELECT COUNT(*) FROM scam_messages WHERE is_scam = 1 AND is_live = 1")
            scams = cursor.fetchone()[0]
            
            # Women threats
            cursor.execute("SELECT COUNT(*) FROM scam_messages WHERE women_threat = 1 AND is_live = 1")
            women_threats = cursor.fetchone()[0]
            
            # By Risk Level
            cursor.execute("SELECT risk_level, COUNT(*) FROM scam_messages WHERE is_live = 1 GROUP BY risk_level ORDER BY risk_level ASC")
            by_risk = dict(cursor.fetchall())
            
            # By Source
            cursor.execute("SELECT source, COUNT(*) FROM scam_messages WHERE is_live = 1 GROUP BY source ORDER BY source ASC")
            by_source = dict(cursor.fetchall())
            
            # Cache size
            cursor.execute("SELECT COUNT(*) FROM message_cache")
            cache_size = cursor.fetchone()[0]
            
            conn.close()
            
            return {
                "total_messages": total,
                "scams_detected": scams,
                "women_threats": women_threats,
                "by_risk_level": by_risk,
                "by_source": by_source,
                "cache_size": cache_size
            }
        except Exception as e:
            print(f"[DB] ❌ Stats error: {e}")
            return {}
    
    def get_recent_scams(self, limit: int = 10) -> List[Dict]:
        """Get recent scam detections"""
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            
            cursor.execute("""
            SELECT message, sender, source, risk_level, confidence, created_at
            FROM scam_messages 
            WHERE is_scam = 1 AND is_live = 1 AND LOWER(source) IN ('whatsapp', 'email', 'gmail', 'sms')
            ORDER BY created_at DESC
            LIMIT ?
            """, (limit,))
            
            results = []
            for row in cursor.fetchall():
                results.append({
                    "message": row[0][:100],
                    "sender": row[1],
                    "source": row[2],
                    "risk_level": row[3],
                    "confidence": row[4],
                    "timestamp": row[5]
                })
            
            conn.close()
            return results
        except Exception as e:
            print(f"[DB] ❌ Fetch recent error: {e}")
            return []
    
    def clear_old_entries(self, days: int = 90) -> bool:
        """Clean up old entries to maintain performance"""
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            
            # Delete messages older than specified days
            cursor.execute("""
            DELETE FROM scam_messages 
            WHERE created_at < datetime('now', '-' || ? || ' days')
            """, (days,))
            
            deleted = cursor.rowcount
            
            # Cleanup cache
            cursor.execute("""
            DELETE FROM message_cache 
            WHERE created_at < datetime('now', '-' || ? || ' days')
            """, (days,))
            
            conn.commit()
            conn.close()
            
            print(f"[DB] 🧹 Cleaned up {deleted} old entries")
            return True
        except Exception as e:
            print(f"[DB] ❌ Cleanup error: {e}")
            return False

    def get_training_data(self) -> List[Tuple[str, int]]:
        """Fetch all previously classified messages for ML training"""
        try:
            conn = sqlite3.connect(self.db_path)
            cursor = conn.cursor()
            
            # Fetch message and is_scam label (0 or 1)
            cursor.execute("SELECT message, is_scam FROM scam_messages")
            data = cursor.fetchall()
            conn.close()
            return data
        except Exception as e:
            print(f"[DB] ❌ Fetch training data error: {e}")
            return []

# Global database instance
db_instance = ScamDatabase()
