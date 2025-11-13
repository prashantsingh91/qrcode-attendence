from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, Header, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from typing import Optional
import os
import shutil
import json
import base64
import io
from datetime import timedelta, datetime
import qrcode

from backend.database.database import get_db, engine, Base
from backend.models.models import Student, Attendance
from backend.schemas import (
    StudentCreate,
    StudentResponse,
    StudentLogin,
    TokenResponse,
    AttendanceResponse,
    AdminLogin,
    StudentDetailResponse,
    QRGenerateRequest,
    QRGenerateResponse
)
from backend.auth import (
    verify_password,
    get_password_hash,
    create_access_token,
    decode_token,
    ACCESS_TOKEN_EXPIRE_MINUTES
)
from backend.face_recognition import save_face_encoding, verify_face
from backend.exceptions import StudentNotFoundError, FaceRecognitionError, AuthenticationError
from backend.config import settings

# Create database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(title="QR Code Attendance System", version="1.0.0")

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create uploads directory
UPLOAD_DIR = "frontend/uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

# Mount static files
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")
app.mount("/models", StaticFiles(directory="backend/models"), name="models")

# Serve frontend files
FRONTEND_DIR = "frontend"
app.mount("/frontend", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")

# Mount components directory at root level so relative paths in HTML work
COMPONENTS_DIR = os.path.join(FRONTEND_DIR, "components")
if os.path.exists(COMPONENTS_DIR):
    app.mount("/components", StaticFiles(directory=COMPONENTS_DIR), name="components")

# Serve root HTML files
from fastapi.responses import FileResponse
@app.get("/")
async def read_root():
    return FileResponse(os.path.join(FRONTEND_DIR, "index.html"))

@app.get("/index.html")
async def read_index():
    return FileResponse(os.path.join(FRONTEND_DIR, "index.html"))

@app.get("/register.html")
async def read_register():
    return FileResponse(os.path.join(FRONTEND_DIR, "register.html"))

@app.get("/login.html")
async def read_login():
    return FileResponse(os.path.join(FRONTEND_DIR, "login.html"))

@app.get("/attendance.html")
async def read_attendance():
    return FileResponse(os.path.join(FRONTEND_DIR, "attendance.html"))

@app.get("/admin.html")
async def read_admin():
    return FileResponse(os.path.join(FRONTEND_DIR, "admin.html"))

@app.get("/qr-generator.html")
async def read_qr_generator():
    return FileResponse(os.path.join(FRONTEND_DIR, "qr-generator.html"))

@app.get("/scan-attendance.html")
async def read_scan_attendance():
    return FileResponse(os.path.join(FRONTEND_DIR, "scan-attendance.html"))

# Admin password from settings
ADMIN_PASSWORD = settings.admin_password


def get_current_student(token: str = Depends(lambda: None), db: Session = Depends(get_db)) -> Optional[Student]:
    """Get current authenticated student."""
    if not token:
        return None
    try:
        payload = decode_token(token)
        email = payload.get("sub")
        if email is None:
            return None
    except Exception:
        return None
    
    student = db.query(Student).filter(Student.email == email).first()
    return student


@app.post("/api/register", response_model=StudentResponse, status_code=201)
async def register_student(
    student_id: str = Form(...),
    name: str = Form(...),
    email: str = Form(...),
    password: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """Register a new student with face enrollment."""
    # Check if student already exists
    existing_student = db.query(Student).filter(
        (Student.email == email) | (Student.student_id == student_id)
    ).first()
    
    if existing_student:
        raise HTTPException(status_code=400, detail="Student already registered")
    
    # Save uploaded image
    file_path = os.path.join(UPLOAD_DIR, f"temp_{student_id}_{file.filename}")
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    try:
        # Save face encoding
        encoding_path = save_face_encoding(student_id, file_path)
        
        # Create student record
        student = Student(
            student_id=student_id,
            name=name,
            email=email,
            password_hash=get_password_hash(password),
            face_encoding_path=encoding_path
        )
        
        db.add(student)
        db.commit()
        db.refresh(student)
        
        # Clean up temp file
        if os.path.exists(file_path):
            os.remove(file_path)
        
        return student
    except FaceRecognitionError as e:
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(status_code=422, detail=str(e.detail))
    except Exception as e:
        if os.path.exists(file_path):
            os.remove(file_path)
        raise HTTPException(status_code=500, detail=f"Registration failed: {str(e)}")


@app.post("/api/login", response_model=TokenResponse, status_code=200)
async def login_student(credentials: StudentLogin, db: Session = Depends(get_db)):
    """Authenticate student and return access token."""
    student = db.query(Student).filter(Student.email == credentials.email).first()
    
    if not student or not verify_password(credentials.password, student.password_hash):
        raise AuthenticationError("Invalid email or password")
    
    if not student.is_active:
        raise AuthenticationError("Student account is inactive")
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": student.email}, expires_delta=access_token_expires
    )
    
    return {"access_token": access_token, "token_type": "bearer"}


@app.post("/api/attendance", response_model=AttendanceResponse, status_code=201)
async def mark_attendance(
    file: UploadFile = File(...),
    student_id: Optional[str] = Form(None),
    token: Optional[str] = Form(None),
    lecture_id: Optional[str] = Form(None),
    lecture_name: Optional[str] = Form(None),
    authorization: Optional[str] = Header(None),
    db: Session = Depends(get_db)
):
    """Mark attendance using face recognition."""
    # Get token from Authorization header or form
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    # Determine student_id from token or form
    if auth_token:
        try:
            payload = decode_token(auth_token)
            email = payload.get("sub")
            student = db.query(Student).filter(Student.email == email).first()
            if student:
                student_id = student.student_id
        except Exception:
            pass
    
    if not student_id or student_id.strip() == "":
        raise HTTPException(status_code=400, detail="Student ID or authentication token required")
    
    # Verify student exists
    student = db.query(Student).filter(Student.student_id == student_id).first()
    if not student:
        raise StudentNotFoundError()
    
    # Check if attendance already marked for this lecture today (if lecture_id provided)
    if lecture_id:
        from datetime import date as date_class
        today_start = datetime.combine(date_class.today(), datetime.min.time())
        existing_attendance = db.query(Attendance).filter(
            Attendance.student_id == student_id,
            Attendance.lecture_id == lecture_id,
            Attendance.timestamp >= today_start
        ).first()
        
        if existing_attendance:
            raise HTTPException(
                status_code=400, 
                detail=f"Attendance already marked for {lecture_name or lecture_id} today"
            )
    
    # Save uploaded image
    timestamp_str = str(int(__import__("time").time()))
    # Ensure filename has .jpg extension for better compatibility
    filename = file.filename or "image.jpg"
    if not filename.lower().endswith(('.jpg', '.jpeg', '.png')):
        filename = filename.rsplit('.', 1)[0] + '.jpg'
    file_path = os.path.join(UPLOAD_DIR, f"attendance_{student_id}_{timestamp_str}_{filename}")
    
    # Save the file
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
    
    # Verify file was saved correctly
    if not os.path.exists(file_path) or os.path.getsize(file_path) == 0:
        raise HTTPException(status_code=400, detail="Failed to save uploaded image")
    
    try:
        # Verify face
        verification_result = verify_face(student_id, file_path)
        
        # Create attendance record
        attendance = Attendance(
            student_id=student_id,
            verified=verification_result["verified"],
            confidence_score=verification_result["confidence"],
            image_path=file_path,
            lecture_id=lecture_id,
            lecture_name=lecture_name
        )
        
        db.add(attendance)
        db.commit()
        db.refresh(attendance)
        
        if not verification_result["verified"]:
            raise FaceRecognitionError(
                f"Face verification failed. Confidence: {verification_result['confidence']}"
            )
        
        return attendance
    except FaceRecognitionError as e:
        raise HTTPException(status_code=422, detail=str(e.detail))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Attendance marking failed: {str(e)}")


@app.get("/api/attendance/{student_id}", response_model=list[AttendanceResponse], status_code=200)
async def get_attendance_history(
    student_id: str,
    db: Session = Depends(get_db)
):
    """Get attendance history for a student."""
    attendances = db.query(Attendance).filter(
        Attendance.student_id == student_id
    ).order_by(Attendance.timestamp.desc()).all()
    
    return attendances


@app.delete("/api/attendance/{student_id}", status_code=200)
async def clear_attendance_history(
    student_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Clear attendance history for a student."""
    # Verify authentication if token is provided
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if auth_token:
        try:
            payload = decode_token(auth_token)
            email = payload.get("sub")
            student = db.query(Student).filter(Student.email == email).first()
            if student and student.student_id != student_id:
                raise AuthenticationError("You can only clear your own attendance history")
        except Exception:
            pass  # Continue without auth check if token is invalid
    
    # Delete all attendance records for the student
    deleted_count = db.query(Attendance).filter(
        Attendance.student_id == student_id
    ).delete()
    
    db.commit()
    
    return {"message": f"Deleted {deleted_count} attendance record(s)", "deleted_count": deleted_count}


@app.get("/api/students/{student_id}", response_model=StudentResponse, status_code=200)
async def get_student(student_id: str, db: Session = Depends(get_db)):
    """Get student information."""
    student = db.query(Student).filter(Student.student_id == student_id).first()
    if not student:
        raise StudentNotFoundError()
    return student


@app.get("/api/me", response_model=StudentResponse, status_code=200)
async def get_current_student_info(
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get current logged-in student information."""
    # Get token from Authorization header or query parameter
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Authentication token required")
    
    try:
        payload = decode_token(auth_token)
        email = payload.get("sub")
        if not email:
            raise AuthenticationError("Invalid token")
        
        student = db.query(Student).filter(Student.email == email).first()
        if not student:
            raise StudentNotFoundError()
        
        return student
    except Exception as e:
        if isinstance(e, (AuthenticationError, StudentNotFoundError)):
            raise
        raise AuthenticationError("Invalid authentication token")


@app.post("/api/admin/login", response_model=TokenResponse, status_code=200)
async def admin_login(credentials: AdminLogin):
    """Admin login endpoint."""
    if credentials.password != ADMIN_PASSWORD:
        raise AuthenticationError("Invalid admin password")
    
    access_token_expires = timedelta(hours=24)  # Admin tokens last longer
    access_token = create_access_token(
        data={"sub": "admin", "role": "admin"}, expires_delta=access_token_expires
    )
    
    return {"access_token": access_token, "token_type": "bearer"}


def verify_admin_token(token: str):
    """Verify admin token."""
    try:
        payload = decode_token(token)
        if payload.get("role") != "admin":
            raise AuthenticationError("Admin access required")
        return payload
    except Exception:
        raise AuthenticationError("Invalid admin token")


@app.post("/api/admin/qr/generate", response_model=QRGenerateResponse, status_code=200)
async def generate_qr_code(
    request: QRGenerateRequest,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None
):
    """Generate QR code for lecture attendance (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    # Calculate expiration time
    expires_at = None
    if request.expires_in_minutes:
        expires_at = datetime.now() + timedelta(minutes=request.expires_in_minutes)
    
    # Create QR code data payload
    qr_data = {
        "lecture_id": request.lecture_id,
        "lecture_name": request.lecture_name,
        "timestamp": datetime.now().isoformat(),
        "expires_at": expires_at.isoformat() if expires_at else None
    }
    
    # Convert to JSON string
    qr_data_json = json.dumps(qr_data)
    
    # Generate QR code with higher error correction for better mobile scanning
    qr = qrcode.QRCode(
        version=None,  # Auto-determine version based on data size
        error_correction=qrcode.constants.ERROR_CORRECT_M,  # Medium error correction (better than L)
        box_size=12,  # Larger box size for better mobile scanning
        border=4,  # Border around QR code
    )
    qr.add_data(qr_data_json)
    qr.make(fit=True)
    
    # Create image with better quality
    img = qr.make_image(fill_color="black", back_color="white")
    
    # Ensure image is large enough for mobile scanning (minimum 300x300 recommended)
    if img.size[0] < 300:
        # Scale up if too small
        from PIL import Image
        scale_factor = 300 / img.size[0]
        new_size = (int(img.size[0] * scale_factor), int(img.size[1] * scale_factor))
        img = img.resize(new_size, Image.Resampling.LANCZOS)
    
    # Convert to base64 data URL
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    img_bytes = buffer.getvalue()
    img_base64 = base64.b64encode(img_bytes).decode("utf-8")
    data_url = f"data:image/png;base64,{img_base64}"
    
    return QRGenerateResponse(
        qr_code_data_url=data_url,
        lecture_id=request.lecture_id,
        lecture_name=request.lecture_name,
        expires_at=expires_at,
        qr_data=qr_data_json
    )


@app.get("/api/admin/users", response_model=list[StudentDetailResponse], status_code=200)
async def get_all_users(
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get all registered users (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    # Get all students with attendance count
    students = db.query(Student).all()
    result = []
    for student in students:
        attendance_count = db.query(Attendance).filter(
            Attendance.student_id == student.student_id
        ).count()
        
        student_dict = {
            "id": student.id,
            "student_id": student.student_id,
            "name": student.name,
            "email": student.email,
            "password_hash": student.password_hash,
            "face_encoding_path": student.face_encoding_path,
            "created_at": student.created_at,
            "is_active": student.is_active,
            "attendance_count": attendance_count
        }
        result.append(student_dict)
    
    return result


@app.get("/api/admin/users/{student_id}", response_model=StudentDetailResponse, status_code=200)
async def get_user_details(
    student_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get detailed user information including password hash (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    student = db.query(Student).filter(Student.student_id == student_id).first()
    if not student:
        raise StudentNotFoundError()
    
    attendance_count = db.query(Attendance).filter(
        Attendance.student_id == student_id
    ).count()
    
    return {
        "id": student.id,
        "student_id": student.student_id,
        "name": student.name,
        "email": student.email,
        "password_hash": student.password_hash,
        "face_encoding_path": student.face_encoding_path,
        "created_at": student.created_at,
        "is_active": student.is_active,
        "attendance_count": attendance_count
    }


@app.delete("/api/admin/users/{student_id}", status_code=200)
async def delete_user(
    student_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Delete a user and all their data (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    student = db.query(Student).filter(Student.student_id == student_id).first()
    if not student:
        raise StudentNotFoundError()
    
    # Delete attendance records
    attendance_count = db.query(Attendance).filter(
        Attendance.student_id == student_id
    ).delete()
    
    # Delete face encoding file if exists
    if student.face_encoding_path and os.path.exists(student.face_encoding_path):
        try:
            os.remove(student.face_encoding_path)
        except Exception:
            pass
    
    # Delete student
    db.delete(student)
    db.commit()
    
    return {
        "message": f"User {student_id} deleted successfully",
        "deleted_attendance_records": attendance_count
    }


@app.get("/api/health", status_code=200)
async def health_check():
    """Health check endpoint."""
    return {"status": "healthy", "message": "Attendance system is running"}


# Debug catch-all route (must be last)
@app.api_route("/{path:path}", methods=["GET", "POST", "PUT", "DELETE", "PATCH"], include_in_schema=False)
async def catch_all(path: str, request: Request):
    """Catch-all route for debugging unmatched requests."""
    # Don't catch static file paths
    if path.startswith(("frontend/", "uploads/", "models/")):
        raise HTTPException(status_code=404, detail="Static file not found")
    
    return {
        "detail": f"Route not found: {request.method} {request.url.path}",
        "path": path,
        "full_url": str(request.url),
        "hint": "Check that API routes start with /api/"
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        app, 
        host=settings.host, 
        port=settings.port
    )

