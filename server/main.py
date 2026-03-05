from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from detector import ScamDetector
from url_checker import URLChecker

app = FastAPI(title="SafeGuard Shield API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Chrome extension origin
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

detector    = ScamDetector()
url_checker = URLChecker()


@app.get("/health")
def health():
    return {"status": "ok", "version": "1.0.0"}


@app.post("/analyze")
async def analyze(request: Request):
    data    = await request.json()
    message = data.get("message", "")
    sender  = data.get("sender", "Unknown")
    source  = data.get("source", "unknown")
    result  = await detector.analyze(message, sender, source)
    return result


@app.post("/check-url")
async def check_url(request: Request):
    data   = await request.json()
    url    = data.get("url", "")
    result = await url_checker.check(url)
    return result


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=5050, reload=True)
