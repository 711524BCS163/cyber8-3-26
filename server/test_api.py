import requests
url = "http://127.0.0.1:5051/analyze"
data = {
    "message": "send otp immediately",
    "sender": "Soundar Kit",
    "source": "whatsapp"
}
try:
    response = requests.post(url, json=data)
    print("STATUS:", response.status_code)
    print("RESPONSE:", response.text)
except Exception as e:
    print("ERROR:", e)
