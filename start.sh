#!/bin/bash
echo ""
echo "=========================================="
echo "  SafeGuard Shield - Starting API Server"
echo "=========================================="
echo ""

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR/server"

# Create and activate virtual environment
if [ ! -d "venv" ]; then
  echo "[INFO] Creating virtual environment..."
  python3 -m venv venv
fi

source venv/bin/activate

echo "[INFO] Installing dependencies..."
pip install -r requirements.txt -q

echo "[INFO] Starting FastAPI server on http://127.0.0.1:5051"
echo "[INFO] Open chrome://extensions and load the /extension folder"
echo "[INFO] Keep this terminal open while using SafeGuard Shield"
echo ""

python -m uvicorn main:app --host 127.0.0.1 --port 5051
