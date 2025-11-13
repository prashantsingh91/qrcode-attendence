# Deployment Guide

## Quick Start for Mobile Access (Now)

### Option 1: ngrok (Recommended for Testing)

```bash
./start_with_ngrok.sh
```

This will:
- Start backend on port 8000
- Start frontend on port 3000
- Start ngrok tunnel
- Give you an HTTPS URL like `https://abc123.ngrok.io`

**Access from phone:** `https://abc123.ngrok.io/frontend/index.html`

### Option 2: Cloudflare Tunnel (Free, More Stable)

```bash
# Install cloudflared
brew install cloudflared

# Start tunnel
cloudflared tunnel --url http://localhost:3000
```

---

## Deployment Options for Production (~10 users)

### Option 1: Railway (Easiest, Free Tier Available)

**Pros:**
- Free tier available
- Automatic HTTPS
- Easy database setup
- Simple deployment

**Steps:**
1. Sign up at https://railway.app
2. Connect your GitHub repo
3. Railway auto-detects FastAPI
4. Add PostgreSQL database (free tier)
5. Set environment variables:
   - `SECRET_KEY` (generate a secure key)
   - `ADMIN_PASSWORD` (your admin password)
   - `DATABASE_URL` (auto-set by Railway)
   - `ALLOWED_ORIGINS` (your Railway frontend URL)

**Cost:** Free for small usage, ~$5/month for more

---

### Option 2: Render (Free Tier Available)

**Pros:**
- Free tier
- Automatic HTTPS
- Easy setup

**Steps:**
1. Sign up at https://render.com
2. Create new Web Service
3. Connect GitHub repo
4. Set build command: `pip install -r requirements.txt`
5. Set start command: `uvicorn backend.main:app --host 0.0.0.0 --port $PORT`
6. Add PostgreSQL database
7. Set environment variables

**Cost:** Free tier available, scales as needed

---

### Option 3: Fly.io (Good Performance)

**Pros:**
- Global edge network
- Good performance
- Free tier

**Steps:**
1. Install flyctl: `brew install flyctl`
2. Sign up: `flyctl auth signup`
3. Deploy: `flyctl launch`
4. Follow prompts

---

### Option 4: DigitalOcean App Platform

**Pros:**
- Simple deployment
- Automatic HTTPS
- Good documentation

**Cost:** ~$5/month minimum

---

### Option 5: Self-Hosted VPS (Most Control)

**Pros:**
- Full control
- Can use your own domain
- Cost-effective for multiple apps

**Requirements:**
- VPS (DigitalOcean, Linode, AWS EC2, etc.)
- Domain name (optional but recommended)
- SSL certificate (Let's Encrypt - free)

**Steps:**
1. Set up VPS (Ubuntu 22.04 recommended)
2. Install Python, nginx, certbot
3. Clone your repo
4. Set up nginx reverse proxy
5. Get SSL certificate with Let's Encrypt
6. Set up systemd service for backend
7. Configure firewall

---

## Recommended: Railway for Quick Deployment

For ~10 users, Railway is the easiest:

1. **Backend Deployment:**
   - Connect GitHub repo
   - Railway auto-detects FastAPI
   - Add PostgreSQL database
   - Set environment variables

2. **Frontend Deployment:**
   - Option A: Deploy frontend separately on Railway
   - Option B: Serve frontend from backend (already configured)
   - Option C: Use Netlify/Vercel for frontend (free)

3. **Environment Variables:**
   ```
   SECRET_KEY=your-secure-random-key
   ADMIN_PASSWORD=your-secure-admin-password
   DATABASE_URL=postgresql://... (auto-set by Railway)
   ALLOWED_ORIGINS=https://your-app.railway.app
   FRONTEND_URL=https://your-app.railway.app
   ```

4. **Access:**
   - Railway provides HTTPS automatically
   - Share the URL with your 10 users
   - Camera will work on mobile!

---

## Environment Variables Reference

Create a `.env` file (or set in deployment platform):

```env
# Security
SECRET_KEY=generate-a-secure-random-key-here
ADMIN_PASSWORD=your-secure-admin-password

# Database (for production, use PostgreSQL)
DATABASE_URL=postgresql://user:password@host/dbname

# CORS (comma-separated)
ALLOWED_ORIGINS=https://your-domain.com,https://www.your-domain.com

# Frontend URL
FRONTEND_URL=https://your-domain.com
```

---

## Quick Deployment Checklist

- [ ] Choose deployment platform
- [ ] Set up database (PostgreSQL recommended)
- [ ] Set environment variables
- [ ] Deploy backend
- [ ] Deploy frontend (or serve from backend)
- [ ] Test HTTPS access
- [ ] Test camera on mobile
- [ ] Share URL with users

---

## For Now: Use ngrok

While preparing for deployment, use ngrok for immediate HTTPS access:

```bash
./start_with_ngrok.sh
```

This gives you HTTPS immediately so camera works on mobile!

