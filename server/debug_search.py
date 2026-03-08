import sqlite3
import hashlib

def search():
    conn = sqlite3.connect(r'c:\Users\Someshwar M\OneDrive\Desktop\safeguard-shield\CyberShield\server\safeguard.db')
    cursor = conn.cursor()
    
    # Simple like search
    print("--- Searching for 'Patent' ---")
    cursor.execute("SELECT message_hash, message, is_scam, is_live, source, analysis_result FROM scam_messages WHERE message LIKE '%Patent%'")
    rows = cursor.fetchall()
    for row in rows:
        print(f"Hash: {row[0]}")
        print(f"Scam: {row[2]}, Live: {row[3]}")
        print(f"JSON: {row[5]}")
    
    # Show all is_live=0 counts to confirm training data state
    print("\n--- Training Data Summary (is_live=0) ---")
    cursor.execute("SELECT source, is_scam, COUNT(*) FROM scam_messages WHERE is_live = 0 GROUP BY source, is_scam")
    for row in cursor.fetchall():
        print(row)

    # Show all is_live=1 counts
    print("\n--- Live Data Summary (is_live=1) ---")
    cursor.execute("SELECT source, is_scam, COUNT(*) FROM scam_messages WHERE is_live = 1 GROUP BY source, is_scam")
    for row in cursor.fetchall():
        print(row)

if __name__ == "__main__":
    search()
