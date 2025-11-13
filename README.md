# QR Code Attendance System

A face recognition-based attendance system built with FastAPI backend and vanilla HTML/JavaScript frontend. Students can register with their face and mark attendance using selfie verification.

## Features

- Student registration with face enrollment
- Face recognition using DeepFace
- Attendance marking with selfie verification
- Mobile-friendly camera interface
- Web and mobile platform support
- JWT-based authentication

## Tech Stack

### Backend
- FastAPI - Modern Python web framework
- DeepFace - Face recognition library
- SQLAlchemy - Database ORM
- SQLite - Database (default, can be changed)

### Frontend
- Vanilla HTML/CSS/JavaScript
- TailwindCSS - Utility-first CSS framework
- Framer Motion - Animation library
- Camera API for mobile/web camera access

## Quick Start

1. **Activate Virtual Environment**
   ```bash
   source qrcode/bin/activate
   ```

2. **Install Dependencies** (if not already installed)
   ```bash
   pip install -r requirements.txt
   ```

3. **Run the Backend Server**
   ```bash
   python run_server.py
   ```
   Or using uvicorn directly:
   ```bash
   uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
   ```

4. **Open the Frontend**
   - **Option A:** Open `frontend/index.html` directly in your browser
   - **Option B (Recommended):** Use a simple HTTP server:
     ```bash
     python3 -m http.server 8080
     ```
     Then open: `http://localhost:8080/frontend/index.html`

5. **Access Points**
   - Frontend: http://localhost:8080/frontend/index.html (or file://)
   - Backend API: http://localhost:8000
   - API Documentation: http://localhost:8000/docs

## Detailed Usage Guide

For complete instructions on how to use the application, see [USAGE.md](USAGE.md)

**Quick Overview:**
1. **Register**: Students register with their details and take a selfie for face enrollment
2. **Login**: Students login with email and password  
3. **Mark Attendance**: Students take a selfie which is verified against their enrolled face

## API Endpoints

- `POST /api/register` - Register a new student
- `POST /api/login` - Login and get access token
- `POST /api/attendance` - Mark attendance with face verification
- `GET /api/attendance/{student_id}` - Get attendance history
- `GET /api/students/{student_id}` - Get student information
- `GET /api/health` - Health check

## Notes

- First-time DeepFace usage will download model files automatically
- Ensure camera permissions are granted in the browser
- For production, change the SECRET_KEY in `backend/auth.py`
- Database file (`attendance.db`) will be created automatically

