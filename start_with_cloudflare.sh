#!/bin/bash
# Start the app with Cloudflare Tunnel (free, no signup needed)

echo "=========================================="
echo "Starting Attendance System with Cloudflare Tunnel"
echo "=========================================="
echo ""

# Check if cloudflared is installed
if ! command -v cloudflared &> /dev/null; then
    echo "❌ cloudflared is not installed!"
    echo ""
    echo "Install it with:"
    echo "  brew install cloudflared"
    echo ""
    echo "Or download from: https://github.com/cloudflare/cloudflared/releases"
    echo ""
    exit 1
fi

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
            echo "⚠️  Using existing server on port $port"
        fi
    fi
}

# Check ports
echo "Checking ports..."
kill_port 8005
kill_port 3005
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

# Check if servers are already running
BACKEND_RUNNING=false
FRONTEND_RUNNING=false

if lsof -ti:8005 > /dev/null 2>&1; then
    BACKEND_RUNNING=true
    echo "✅ Backend already running on port 8005"
else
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
fi

if lsof -ti:3005 > /dev/null 2>&1; then
    FRONTEND_RUNNING=true
    echo "✅ Frontend already running on port 3005"
else
    # Start frontend server in background
    echo "🌐 Starting frontend server..."
    python3 -m http.server 3005 > /tmp/frontend.log 2>&1 &
    FRONTEND_PID=$!
    echo "Frontend PID: $FRONTEND_PID"
    sleep 2
    
    # Check if frontend started successfully
    if ! kill -0 $FRONTEND_PID 2>/dev/null; then
        echo "❌ Frontend failed to start. Check /tmp/frontend.log"
        [ "$BACKEND_RUNNING" = false ] && kill $BACKEND_PID 2>/dev/null
        exit 1
    fi
fi

echo "✅ Servers ready!"
echo ""

# Start Cloudflare Tunnel
echo "🔒 Starting Cloudflare Tunnel..."
echo ""
echo "=========================================="
echo "Your HTTPS URL will appear below:"
echo "Use this URL on your mobile device"
echo "Example: https://random-name.trycloudflare.com/frontend/index.html"
echo "=========================================="
echo ""

# Cleanup function
cleanup() {
    echo ""
    echo "Stopping..."
    if [ "$BACKEND_RUNNING" = false ] && [ ! -z "$BACKEND_PID" ]; then
        kill $BACKEND_PID 2>/dev/null
    fi
    if [ "$FRONTEND_RUNNING" = false ] && [ ! -z "$FRONTEND_PID" ]; then
        kill $FRONTEND_PID 2>/dev/null
    fi
    pkill -f "cloudflared tunnel" 2>/dev/null
    exit
}

trap cleanup SIGINT SIGTERM

# Start Cloudflare Tunnel on port 8005 (backend serves frontend)
echo "💡 Tip: Backend now serves frontend, so tunnel port 8005"
echo ""
cloudflared tunnel --url http://localhost:8005

