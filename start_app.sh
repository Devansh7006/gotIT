#!/usr/bin/env bash
set -e

echo "================================================================"
echo "   gotIT* -- GLA University Lost & Found (Production Server)    "
echo "   Palette: Mindly Olive & Warm Cream (#283618 / #F7F4EE)       "
echo "================================================================"

DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
cd "$DIR"

echo "[1/2] Checking dependencies..."
pip show fastapi >/dev/null 2>&1 || pip install -r requirements.txt

echo "[2/2] Launching production server on http://127.0.0.1:8000..."
echo " * Server: http://127.0.0.1:8000"
echo " * Classic Standalone: http://127.0.0.1:8000/classic"
echo " * API Documentation: http://127.0.0.1:8000/docs"
echo " * Demo User: devansh | PIN: 1234"

python3 -m uvicorn main:app --host 127.0.0.1 --port 8000
