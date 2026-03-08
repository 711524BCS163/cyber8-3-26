import sqlite3
import json

conn = sqlite3.connect('safeguard.db')
cursor = conn.cursor()

# Check cache
cursor.execute("SELECT id, message_hash, analysis_result FROM message_cache")
rows = cursor.fetchall()
for r in rows:
    try:
        json.loads(r[2])
    except Exception as e:
        print(f"CACHE err id={r[0]}: {e}")
        print(f"Content: {repr(r[2][:100])}...")

# Check main table
cursor.execute("SELECT id, message_hash, analysis_result FROM scam_messages")
rows = cursor.fetchall()
for r in rows:
    try:
        json.loads(r[2])
    except Exception as e:
        print(f"MAIN err id={r[0]}: {e}")
        print(f"Content: {repr(r[2][:100])}...")

conn.close()
