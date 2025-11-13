#!/bin/bash
# Stop all running servers

echo "Stopping servers..."

# Stop backend (port 8000)
BACKEND_PID=$(lsof -ti:8000 2>/dev/null)
if [ ! -z "$BACKEND_PID" ]; then
    echo "Stopping backend (PID: $BACKEND_PID)..."
    kill $BACKEND_PID 2>/dev/null
    sleep 1
    echo "✅ Backend stopped"
else
    echo "Backend not running"
fi

# Stop frontend (port 3000)
FRONTEND_PID=$(lsof -ti:3000 2>/dev/null)
if [ ! -z "$FRONTEND_PID" ]; then
    echo "Stopping frontend (PID: $FRONTEND_PID)..."
    kill $FRONTEND_PID 2>/dev/null
    sleep 1
    echo "✅ Frontend stopped"
else
    echo "Frontend not running"
fi

# Stop ngrok
pkill -f "ngrok http" 2>/dev/null
if [ $? -eq 0 ]; then
    echo "✅ ngrok stopped"
else
    echo "ngrok not running"
fi

echo ""
echo "All servers stopped!"

