# Quick HTTPS Setup for Mobile Camera Access

## Option 1: Cloudflare Tunnel (Recommended - No Signup!)

**Pros:**
- ✅ Free
- ✅ No account/signup needed
- ✅ Works immediately
- ✅ Stable HTTPS URLs

**Setup:**
```bash
# Install cloudflared
brew install cloudflared

# Run the script
./start_with_cloudflare.sh
```

You'll get an HTTPS URL like: `https://random-name.trycloudflare.com`

---

## Option 2: ngrok (Requires Free Account)

**Setup:**
1. Sign up at: https://dashboard.ngrok.com/signup (free)
2. Get your authtoken from: https://dashboard.ngrok.com/get-started/your-authtoken
3. Configure ngrok:
   ```bash
   ngrok config add-authtoken YOUR_AUTHTOKEN_HERE
   ```
4. Run:
   ```bash
   ./start_ngrok_only.sh
   ```

---

## Option 3: localtunnel (No Signup)

**Setup:**
```bash
# Install
npm install -g localtunnel

# Start tunnel
lt --port 3000
```

---

## Which to Use?

- **Right now (testing):** Use Cloudflare Tunnel - no signup needed
- **For production:** Deploy to Railway/Render (automatic HTTPS)

---

## Access from Mobile

Once you have the HTTPS URL:
1. Open on your phone: `https://your-url/frontend/index.html`
2. Camera will work! 📸

