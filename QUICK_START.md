# Quick Start Guide

## Step 1: Start Backend Server

In Terminal 1:
```bash
cd /Users/prashantsingh/Documents/qrcode-attendence
source qrcode/bin/activate
python run_server.py
```

Wait until you see: `INFO: Application startup complete.`

## Step 2: Start Frontend Server

In Terminal 2 (NEW terminal window):
```bash
cd /Users/prashantsingh/Documents/qrcode-attendence
python3 -m http.server 3000
```

Or use the script:
```bash
./start_frontend.sh
```

## Step 3: Open in Browser

Open your browser and go to:
**http://localhost:3000/frontend/index.html**

## Troubleshooting

### If port 3000 is also busy:
Try port 5000:
```bash
python3 -m http.server 5000
```
Then use: http://localhost:5000/frontend/index.html

### Check Backend is Running:
Open: http://localhost:8000/api/health
Should show: `{"status":"healthy","message":"Attendance system is running"}`

### Check Backend API Docs:
Open: http://localhost:8000/docs

### Browser Console Errors:
- Press F12 to open developer tools
- Check the Console tab for errors
- Check the Network tab to see if API calls are failing

