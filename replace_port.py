import os
files = [
    r"c:\Users\Someshwar M\OneDrive\Desktop\safeguard-shield\CyberShield\extension\popup\popup.js",
    r"c:\Users\Someshwar M\OneDrive\Desktop\safeguard-shield\CyberShield\extension\popup\popup.html",
    r"c:\Users\Someshwar M\OneDrive\Desktop\safeguard-shield\CyberShield\extension\manifest.json",
    r"c:\Users\Someshwar M\OneDrive\Desktop\safeguard-shield\CyberShield\extension\content_whatsapp.js",
    r"c:\Users\Someshwar M\OneDrive\Desktop\safeguard-shield\CyberShield\extension\content_gmail.js",
    r"c:\Users\Someshwar M\OneDrive\Desktop\safeguard-shield\CyberShield\server\main.py",
    r"c:\Users\Someshwar M\OneDrive\Desktop\safeguard-shield\CyberShield\start.bat",
    r"c:\Users\Someshwar M\OneDrive\Desktop\safeguard-shield\CyberShield\start.sh",
    r"c:\Users\Someshwar M\OneDrive\Desktop\safeguard-shield\CyberShield\server\test_popup.py"
]
for f in files:
    if os.path.exists(f):
        with open(f, 'r', encoding='utf-8') as fs:
            content = fs.read()
        content = content.replace('5050', '5051')
        with open(f, 'w', encoding='utf-8') as fs:
            fs.write(content)
print("done")
