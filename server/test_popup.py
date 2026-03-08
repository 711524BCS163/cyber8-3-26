#!/usr/bin/env python3
"""Test detector with various scam messages to verify popup data"""
import requests
import json

test_cases = [
    {"msg": "Send otp immediately", "sender": "unknown", "type": "Credential scam"},
    {"msg": "Verify your bank account now", "sender": "fake_bank@gmail.com", "type": "Bank phishing"},
    {"msg": "You won a prize! Click here", "sender": "winner_bot", "type": "Prize scam"},
    {"msg": "This looks safe", "sender": "friend@gmail.com", "type": "Normal message"},
]

for test in test_cases:
    response = requests.post('http://127.0.0.1:5051/analyze', json={
        'message': test['msg'],
        'sender': test['sender'],
        'source': 'whatsapp'
    })
    
    data = response.json()
    print(f"\n{'='*70}")
    print(f"TEST: {test['type']}")
    print(f"Message: {test['msg']}")
    print(f"{'='*70}")
    print(f"Is Malicious: {'YES ⚠️ DANGEROUS' if data['is_scam'] else 'NO ✅ SAFE'}")
    risk_pct = int(data['confidence']*100)
    risk_label = f"{risk_pct}% ({data['risk_level'].upper()})"
    print(f"Risk Score: {risk_label}")
    print(f"Patterns Found: {len(data['pattern_details'])} malicious patterns")
    
    if data['pattern_details']:
        print(f"\n▸ Damaging Patterns in Popup:")
        for p in data['pattern_details'][:3]:
            print(f"  🚩 '{p['matched_text']}' → {int(p['score']*100)}% risk")
    
    print(f"\n▸ Safe Message: {data['friendly_msg'][:70]}...")
    print(f"\n▸ Critical Don'Ts:")
    print(f"  ❌ Do NOT share passwords, OTPs, or PINs")
    print(f"  ❌ Do NOT click suspicious links")
    print(f"  ❌ Do NOT send money or personal info")
