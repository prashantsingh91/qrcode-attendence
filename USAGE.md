# How to Use the Attendance System

## Prerequisites
- Python 3.13 (or compatible version)
- Web browser with camera access
- Virtual environment activated

## Step 1: Start the Backend Server

1. **Activate the virtual environment:**
   ```bash
   source qrcode/bin/activate
   ```

2. **Start the FastAPI server:**
   ```bash
   python run_server.py
   ```
   
   Or alternatively:
   ```bash
   uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
   ```

3. **Verify the server is running:**
   - You should see: `INFO: Uvicorn running on http://0.0.0.0:8000`
   - Open http://localhost:8000/docs in your browser to see the API documentation
   - Open http://localhost:8000/api/health to verify the server is healthy

## Step 2: Open the Frontend

### Option A: Direct File Access (Simple)
1. Open `frontend/index.html` directly in your web browser
2. **Note:** For CORS to work properly, you may need to use Option B

### Option B: Using a Simple HTTP Server (Recommended)
1. Open a new terminal window
2. Navigate to the project directory:
   ```bash
   cd /Users/prashantsingh/Documents/qrcode-attendence
   ```
3. Start a simple HTTP server:
   ```bash
   # Python 3
   python3 -m http.server 8080
   ```
4. Open your browser and go to: `http://localhost:8080/frontend/index.html`

## Step 3: Using the Application

### 1. Register a New Student

1. Click on **"Register"** from the home page
2. Fill in the form:
   - **Student ID**: Unique identifier (e.g., "STU001")
   - **Full Name**: Your name
   - **Email**: Your email address
   - **Password**: Choose a secure password
3. **Take a Selfie:**
   - Click **"Start Camera"** (allow camera permissions when prompted)
   - Position your face in front of the camera
   - Click **"Capture"** to take the photo
   - Review the captured image
4. Click **"Register"** to submit
5. Wait for confirmation - you'll be redirected to the login page

**Important:** Make sure your face is clearly visible and well-lit for better recognition accuracy.

### 2. Login

1. Click on **"Login"** from the home page
2. Enter your:
   - **Email**: The email you used during registration
   - **Password**: Your password
3. Click **"Login"**
4. You'll be redirected to the attendance page

### 3. Mark Attendance

1. Click on **"Mark Attendance"** from the home page (or after login)
2. **If logged in:** Your Student ID will be automatically detected
   **If not logged in:** Enter your Student ID manually
3. **Take a Selfie:**
   - Click **"Start Camera"**
   - Position your face in front of the camera (same as registration)
   - Click **"Capture"**
4. Click **"Mark Attendance"**
5. The system will:
   - Verify your face matches the enrolled face
   - Show a confidence score
   - Record your attendance with timestamp
6. Your attendance history will be displayed below

## Troubleshooting

### Camera Not Working
- **Check browser permissions:** Make sure your browser has camera access
- **Use HTTPS or localhost:** Some browsers require HTTPS for camera access
- **Try a different browser:** Chrome, Firefox, or Safari

### Face Recognition Fails
- **Lighting:** Ensure good lighting on your face
- **Face Position:** Look directly at the camera
- **Distance:** Stay at a reasonable distance (not too close or far)
- **Same Person:** Make sure you're the same person who registered

### Server Errors
- **Check if server is running:** Look for the uvicorn process
- **Check port 8000:** Make sure nothing else is using port 8000
- **Check logs:** Look at the terminal where the server is running

### CORS Errors
- Use Option B (HTTP server) instead of opening files directly
- Make sure the backend is running on port 8000
- Check browser console for specific error messages

## API Endpoints

You can also interact with the API directly:

- **POST** `/api/register` - Register a new student
- **POST** `/api/login` - Login and get access token
- **POST** `/api/attendance` - Mark attendance
- **GET** `/api/attendance/{student_id}` - Get attendance history
- **GET** `/api/students/{student_id}` - Get student information
- **GET** `/api/health` - Health check

Visit http://localhost:8000/docs for interactive API documentation.

## Mobile Usage

The application is mobile-friendly! You can:

1. **Find your computer's IP address:**
   ```bash
   # On Mac/Linux
   ifconfig | grep "inet "
   
   # On Windows
   ipconfig
   ```

2. **Access from your phone:**
   - Make sure your phone is on the same Wi-Fi network
   - Open browser on phone and go to: `http://YOUR_IP:8080/frontend/index.html`
   - The backend should be accessible at: `http://YOUR_IP:8000`

3. **Update API URL in frontend:**
   - Edit `frontend/components/register.js`, `login.js`, and `attendance.js`
   - Change `const API_BASE = 'http://localhost:8000/api';` to `const API_BASE = 'http://YOUR_IP:8000/api';`

## First Time Setup Notes

- **DeepFace Models:** On first use, DeepFace will download model files (~500MB). This happens automatically but may take a few minutes.
- **Database:** The SQLite database (`attendance.db`) will be created automatically in the project root.
- **Face Images:** Enrolled face images are stored in `backend/models/` directory.

## Security Notes

- **Change SECRET_KEY:** Before production use, change the `SECRET_KEY` in `backend/auth.py`
- **Use HTTPS:** For production, use HTTPS instead of HTTP
- **Database:** Consider using PostgreSQL or MySQL for production instead of SQLite

