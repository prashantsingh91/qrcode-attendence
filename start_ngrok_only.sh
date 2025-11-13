#!/bin/bash
# Start ngrok tunnel for existing servers

echo "=========================================="
echo "Starting ngrok tunnel"
echo "=========================================="
echo ""
echo "Make sure your servers are already running:"
echo "  - Backend: http://localhost:8000"
echo "  - Frontend: http://localhost:3000"
echo ""

# Check if ngrok is installed
if ! command -v ngrok &> /dev/null; then
    echo "❌ ngrok is not installed!"
    echo ""
    echo "Install it with:"
    echo "  brew install ngrok"
    echo "Or download from: https://ngrok.com/download"
    echo ""
    exit 1
fi

# Check if frontend is running
if ! lsof -ti:3000 > /dev/null 2>&1; then
    echo "⚠️  Frontend server (port 3000) is not running!"
    echo "Start it with: python3 -m http.server 3000"
    echo ""
    read -p "Continue anyway? (y/n) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Check if backend is running
if ! lsof -ti:8000 > /dev/null 2>&1; then
    echo "⚠️  Backend server (port 8000) is not running!"
    echo "Start it with: python run_server.py"
    echo ""
fi

echo "🔒 Starting ngrok tunnel..."
echo ""
echo "=========================================="
echo "Your HTTPS URL will appear below:"
echo "Use this URL on your mobile device"
echo "Example: https://abc123.ngrok.io/frontend/index.html"
echo "=========================================="
echo ""

# Cleanup function
cleanup() {
    echo ""
    echo "Stopping ngrok..."
    pkill -f "ngrok http" 2>/dev/null
    exit
}

trap cleanup SIGINT SIGTERM

# Start ngrok (this will block)
ngrok http 3000

