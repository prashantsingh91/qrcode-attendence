#!/bin/bash
# Start the app with ngrok for HTTPS access

echo "=========================================="
echo "Starting Attendance System with ngrok"
echo "=========================================="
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

# Function to check if port is in use
check_port() {
    lsof -ti:$1 > /dev/null 2>&1
}

# Function to kill process on port
kill_port() {
    local port=$1
    local pid=$(lsof -ti:$port 2>/dev/null)
    if [ ! -z "$pid" ]; then
        echo "⚠️  Port $port is already in use (PID: $pid)"
        read -p "Kill existing process? (y/n) " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            kill $pid 2>/dev/null
            sleep 1
            echo "✅ Killed process on port $port"
        else
            echo "❌ Cannot start - port $port is in use"
            exit 1
        fi
    fi
}

# Check and handle ports
echo "Checking ports..."
kill_port 8000
kill_port 3000
echo ""

# Check if virtual environment is activated
if [ -z "$VIRTUAL_ENV" ]; then
    echo "Activating virtual environment..."
    source qrcode/bin/activate
fi

# Get the local IP address
LOCAL_IP=$(ifconfig | grep "inet " | grep -v 127.0.0.1 | awk '{print $2}' | head -1)
echo "📍 Local IP: $LOCAL_IP"
echo ""

# Start backend in background
echo "🚀 Starting backend server..."
cd "$(dirname "$0")"
python run_server.py > /tmp/backend.log 2>&1 &
BACKEND_PID=$!
echo "Backend PID: $BACKEND_PID"
sleep 3

# Check if backend started successfully
if ! kill -0 $BACKEND_PID 2>/dev/null; then
    echo "❌ Backend failed to start. Check /tmp/backend.log"
    exit 1
fi

# Start frontend server in background
echo "🌐 Starting frontend server..."
python3 -m http.server 3000 > /tmp/frontend.log 2>&1 &
FRONTEND_PID=$!
echo "Frontend PID: $FRONTEND_PID"
sleep 2

# Check if frontend started successfully
if ! kill -0 $FRONTEND_PID 2>/dev/null; then
    echo "❌ Frontend failed to start. Check /tmp/frontend.log"
    kill $BACKEND_PID 2>/dev/null
    exit 1
fi

echo "✅ Both servers started successfully!"
echo ""

# Start ngrok
echo "🔒 Starting ngrok tunnel..."
echo ""
echo "=========================================="
echo "Your HTTPS URL will appear below:"
echo "Use this URL on your mobile device"
echo "=========================================="
echo ""

# Cleanup function
cleanup() {
    echo ""
    echo "Stopping servers..."
    kill $BACKEND_PID $FRONTEND_PID 2>/dev/null
    pkill -f "ngrok http" 2>/dev/null
    exit
}

trap cleanup SIGINT SIGTERM

# Start ngrok (this will block)
ngrok http 3000

