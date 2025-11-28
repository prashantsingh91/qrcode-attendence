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
import uuid
import asyncio
from threading import Lock

from backend.database.database import get_db, engine, Base
from backend.models.models import Student, Attendance, Class, ClassRegistration
from backend.geolocation import is_within_geofence, calculate_distance
from backend.schemas import (
    StudentCreate,
    StudentResponse,
    StudentLogin,
    TokenResponse,
    AttendanceResponse,
    AdminLogin,
    StudentDetailResponse,
    QRGenerateRequest,
    QRGenerateResponse,
    LectureAttendanceResponse,
    ClassCreate,
    ClassResponse,
    ClassRegistrationResponse,
    StudentClassResponse,
    ClassQRSessionStart,
    ClassQRCodeResponse,
    ClassQRSessionStatus,
    GeofenceUpdate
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

# QR Code Session Storage (in-memory)
# Structure: {class_id: {session_id, class_name, session_ends_at, refresh_interval_seconds, current_qr_expires_at, refresh_task}}
qr_sessions: dict[str, dict] = {}
qr_sessions_lock = Lock()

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

@app.get("/classes.html")
async def read_classes():
    return FileResponse(os.path.join(FRONTEND_DIR, "classes.html"))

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
        data={"sub": student.email, "role": "student", "student_id": student.student_id}, expires_delta=access_token_expires
    )
    
    return {"access_token": access_token, "token_type": "bearer"}


@app.post("/api/attendance", response_model=AttendanceResponse, status_code=201)
async def mark_attendance(
    file: UploadFile = File(...),
    student_id: Optional[str] = Form(None),
    token: Optional[str] = Form(None),
    lecture_id: Optional[str] = Form(None),
    lecture_name: Optional[str] = Form(None),
    class_id: Optional[str] = Form(None),
    class_name: Optional[str] = Form(None),
    qr_expires_at: Optional[str] = Form(None),
    qr_timestamp: Optional[str] = Form(None),
    student_latitude: Optional[str] = Form(None),
    student_longitude: Optional[str] = Form(None),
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
    
    # Use class_id if provided, otherwise use lecture_id
    final_class_id = class_id or lecture_id
    
    # Check if student is registered for the class (if class_id is provided)
    if final_class_id:
        # Verify class exists
        class_obj = db.query(Class).filter(Class.class_id == final_class_id).first()
        if not class_obj:
            raise HTTPException(status_code=404, detail=f"Class {final_class_id} not found")
        
        # Check if student is registered for this class
        registration = db.query(ClassRegistration).filter(
            ClassRegistration.student_id == student_id,
            ClassRegistration.class_id == final_class_id,
            ClassRegistration.is_active == True
        ).first()
        
        if not registration:
            final_name = class_name or lecture_name or final_class_id
            raise HTTPException(
                status_code=403,
                detail=f"You are not registered for {final_name}. Please register for the class first."
            )
    
    # Validate QR code expiration FIRST (before geofencing and duplicate checks)
    # If QR code is expired, there's no point checking other validations
    if qr_expires_at:
        try:
            # Parse expiration timestamp
            expires_at_str = qr_expires_at.replace('Z', '+00:00')
            expires_at = datetime.fromisoformat(expires_at_str)
            
            # Get current time (handle timezone-aware vs naive)
            if expires_at.tzinfo:
                from datetime import timezone
                current_time = datetime.now(timezone.utc) if expires_at.tzinfo == timezone.utc else datetime.now(expires_at.tzinfo)
            else:
                current_time = datetime.now()
            
            # Check if QR code has expired
            if current_time > expires_at:
                raise HTTPException(
                    status_code=400,
                    detail="QR code has expired. Please scan a fresh QR code."
                )
            
            # Additional validation: Check if QR code timestamp indicates it's too old
            # This prevents using screenshots of old QR codes
            if qr_timestamp:
                try:
                    qr_time_str = qr_timestamp.replace('Z', '+00:00')
                    qr_time = datetime.fromisoformat(qr_time_str)
                    
                    # Calculate the expected refresh interval
                    if expires_at.tzinfo:
                        expected_refresh_interval = (expires_at - qr_time).total_seconds()
                    else:
                        expected_refresh_interval = (expires_at.replace(tzinfo=None) - qr_time.replace(tzinfo=None)).total_seconds()
                    
                    # Calculate how old the QR code is
                    if current_time.tzinfo and qr_time.tzinfo:
                        time_diff = (current_time - qr_time).total_seconds()
                    else:
                        time_diff = (current_time.replace(tzinfo=None) - qr_time.replace(tzinfo=None)).total_seconds()
                    
                    # Allow small buffer (5 seconds) but reject if significantly older than refresh interval
                    max_allowed_age = expected_refresh_interval + 5
                    if time_diff > max_allowed_age:
                        raise HTTPException(
                            status_code=400,
                            detail="QR code is too old. Please scan a fresh QR code."
                        )
                except (ValueError, AttributeError) as e:
                    # If timestamp parsing fails, log but continue (for backward compatibility)
                    print(f"Warning: Could not parse QR timestamp: {e}")
                    
        except HTTPException:
            raise  # Re-raise HTTP exceptions
        except (ValueError, AttributeError) as e:
            # If expiration parsing fails, log but don't block (for backward compatibility)
            print(f"Warning: Could not parse QR expiration: {e}")
    
    # Check geofencing if enabled (only if QR code is valid)
    # This check happens after QR expiration validation
    if final_class_id:
        class_obj = db.query(Class).filter(Class.class_id == final_class_id).first()
        if class_obj and class_obj.geofence_enabled:
            if not class_obj.geofence_latitude or not class_obj.geofence_longitude:
                raise HTTPException(
                    status_code=400,
                    detail="Geofencing is enabled for this class but location is not set. Please contact administrator."
                )
            
            # Validate student location is provided
            if not student_latitude or not student_longitude:
                raise HTTPException(
                    status_code=400,
                    detail="Geofencing is enabled for this class but your location could not be determined. Please enable location access."
                )
            
            try:
                student_lat = float(student_latitude)
                student_lon = float(student_longitude)
                class_lat = float(class_obj.geofence_latitude)
                class_lon = float(class_obj.geofence_longitude)
                radius = float(class_obj.geofence_radius or 25.0)
            except (ValueError, TypeError) as e:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid location data: {str(e)}"
                )
            
            # Check if student is within geofence
            if not is_within_geofence(student_lat, student_lon, class_lat, class_lon, radius):
                distance = calculate_distance(student_lat, student_lon, class_lat, class_lon)
                raise HTTPException(
                    status_code=403,
                    detail=f"You are not in the class location. You are {distance:.1f} meters away. Required: within {radius:.1f} meters. Please be present at the classroom to mark attendance."
                )
    
    # Check if attendance already marked for this class/lecture today
    # This check happens after QR expiration and geofencing checks
    # Only count verified attendance as duplicates (failed verification attempts don't block retries)
    if final_class_id:
        from datetime import date as date_class
        today_start = datetime.combine(date_class.today(), datetime.min.time())
        existing_attendance = db.query(Attendance).filter(
            Attendance.student_id == student_id,
            Attendance.class_id == final_class_id,
            Attendance.timestamp >= today_start,
            Attendance.verified == True  # Only verified attendance counts as duplicate
        ).first()
        
        if existing_attendance:
            final_name = class_name or lecture_name or final_class_id
            raise HTTPException(
                status_code=400, 
                detail=f"Attendance already marked for {final_name} today"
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
        
        # final_class_id already defined above
        final_lecture_name = class_name or lecture_name or final_class_id
        
        # Create attendance record
        attendance = Attendance(
            student_id=student_id,
            verified=verification_result["verified"],
            confidence_score=verification_result["confidence"],
            image_path=file_path,
            lecture_id=final_class_id or lecture_id,
            lecture_name=final_lecture_name,
            class_id=final_class_id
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


@app.get("/api/student/my-attendance", response_model=list[AttendanceResponse], status_code=200)
async def get_my_attendance(
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get attendance history for the logged-in student."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Student authentication required")
    
    try:
        payload = decode_token(auth_token)
        # Check role if present, otherwise assume student (for backward compatibility)
        role = payload.get("role")
        if role and role != "student":
            raise AuthenticationError("Student access required")
        
        # Get student_id from token or lookup by email
        student_id = payload.get("student_id")
        if not student_id:
            # Fallback: get student_id from email
            email = payload.get("sub")
            student = db.query(Student).filter(Student.email == email).first()
            if not student:
                raise AuthenticationError("Student not found")
            student_id = student.student_id
    except AuthenticationError:
        raise
    except Exception as e:
        raise AuthenticationError(f"Invalid token: {str(e)}")
    
    # Get attendance history for this student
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


@app.get("/api/admin/lecture/{lecture_id}/attendance", response_model=list[LectureAttendanceResponse], status_code=200)
async def get_lecture_attendance(
    lecture_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get attendance records for a specific lecture (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    # Get all attendance records for this lecture
    attendance_records = db.query(Attendance).filter(
        Attendance.lecture_id == lecture_id
    ).order_by(Attendance.timestamp.desc()).all()
    
    # Join with Student table to get student names
    result = []
    for attendance in attendance_records:
        student = db.query(Student).filter(
            Student.student_id == attendance.student_id
        ).first()
        
        student_name = student.name if student else "Unknown"
        
        result.append({
            "id": attendance.id,
            "student_id": attendance.student_id,
            "student_name": student_name,
            "timestamp": attendance.timestamp,
            "verified": attendance.verified,
            "confidence_score": attendance.confidence_score
        })
    
    return result


@app.get("/api/admin/classes/{class_id}/attendance", response_model=list[LectureAttendanceResponse], status_code=200)
async def get_class_attendance(
    class_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get all attendance records for a class (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    # Verify class exists
    class_obj = db.query(Class).filter(Class.class_id == class_id).first()
    if not class_obj:
        raise HTTPException(status_code=404, detail="Class not found")
    
    # Get all attendance records for this class
    attendance_records = db.query(Attendance).filter(
        Attendance.class_id == class_id
    ).order_by(Attendance.timestamp.desc()).all()
    
    # Join with Student table to get student names
    result = []
    for attendance in attendance_records:
        student = db.query(Student).filter(
            Student.student_id == attendance.student_id
        ).first()
        
        student_name = student.name if student else "Unknown"
        
        result.append({
            "id": attendance.id,
            "student_id": attendance.student_id,
            "student_name": student_name,
            "timestamp": attendance.timestamp,
            "verified": attendance.verified,
            "confidence_score": attendance.confidence_score
        })
    
    return result


@app.delete("/api/admin/attendance/{attendance_id}", status_code=200)
async def delete_attendance_record(
    attendance_id: int,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Delete an individual attendance record (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    # Find attendance record
    attendance = db.query(Attendance).filter(Attendance.id == attendance_id).first()
    if not attendance:
        raise HTTPException(status_code=404, detail="Attendance record not found")
    
    # Delete image file if exists
    if attendance.image_path and os.path.exists(attendance.image_path):
        try:
            os.remove(attendance.image_path)
        except Exception:
            pass
    
    # Delete attendance record
    db.delete(attendance)
    db.commit()
    
    return {"message": "Attendance record deleted successfully"}


@app.delete("/api/admin/classes/{class_id}/attendance", status_code=200)
async def delete_class_attendance(
    class_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Delete all attendance records for a class (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    # Verify class exists
    class_obj = db.query(Class).filter(Class.class_id == class_id).first()
    if not class_obj:
        raise HTTPException(status_code=404, detail="Class not found")
    
    # Get all attendance records for this class
    attendance_records = db.query(Attendance).filter(
        Attendance.class_id == class_id
    ).all()
    
    # Delete image files
    deleted_count = 0
    for attendance in attendance_records:
        if attendance.image_path and os.path.exists(attendance.image_path):
            try:
                os.remove(attendance.image_path)
            except Exception:
                pass
        deleted_count += 1
    
    # Delete all attendance records
    db.query(Attendance).filter(Attendance.class_id == class_id).delete()
    db.commit()
    
    return {
        "message": f"All attendance records for {class_obj.class_name} deleted successfully",
        "deleted_count": deleted_count
    }


# ==================== CLASS MANAGEMENT ENDPOINTS ====================

@app.get("/api/classes", response_model=list[StudentClassResponse], status_code=200)
async def get_all_classes(
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get all available classes. If student is logged in, shows registration status."""
    # Check if student is logged in
    student_id = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
        try:
            payload = decode_token(auth_token)
            role = payload.get("role")
            if not role or role == "student":
                # Get student_id from token or lookup by email
                student_id_from_token = payload.get("student_id")
                if student_id_from_token:
                    student_id = student_id_from_token
                else:
                    # Fallback: get student_id from email
                    email = payload.get("sub")
                    student = db.query(Student).filter(Student.email == email).first()
                    if student:
                        student_id = student.student_id
        except Exception:
            pass  # Not a student token, continue without student context
    
    # Get all active classes
    classes = db.query(Class).filter(Class.is_active == True).all()
    
    result = []
    for class_obj in classes:
        is_registered = False
        registered_at = None
        
        if student_id:
            # Check if student is registered
            registration = db.query(ClassRegistration).filter(
                ClassRegistration.student_id == student_id,
                ClassRegistration.class_id == class_obj.class_id,
                ClassRegistration.is_active == True
            ).first()
            
            if registration:
                is_registered = True
                registered_at = registration.registered_at
        
        result.append({
            "id": class_obj.id,
            "class_id": class_obj.class_id,
            "class_name": class_obj.class_name,
            "description": class_obj.description,
            "is_active": class_obj.is_active,
            "is_registered": is_registered,
            "registered_at": registered_at
        })
    
    return result


@app.get("/api/student/my-classes", response_model=list[ClassRegistrationResponse], status_code=200)
async def get_my_classes(
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get classes that the logged-in student is registered for."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Student authentication required")
    
    try:
        payload = decode_token(auth_token)
        # Check role if present, otherwise assume student (for backward compatibility)
        role = payload.get("role")
        if role and role != "student":
            raise AuthenticationError("Student access required")
        
        # Get student_id from token or lookup by email
        student_id = payload.get("student_id")
        if not student_id:
            # Fallback: get student_id from email
            email = payload.get("sub")
            student = db.query(Student).filter(Student.email == email).first()
            if not student:
                raise AuthenticationError("Student not found")
            student_id = student.student_id
    except AuthenticationError:
        raise
    except Exception as e:
        raise AuthenticationError(f"Invalid token: {str(e)}")
    
    # Get student's registrations
    registrations = db.query(ClassRegistration).filter(
        ClassRegistration.student_id == student_id,
        ClassRegistration.is_active == True
    ).all()
    
    result = []
    for reg in registrations:
        class_obj = db.query(Class).filter(Class.class_id == reg.class_id).first()
        result.append({
            "id": reg.id,
            "student_id": reg.student_id,
            "class_id": reg.class_id,
            "registered_at": reg.registered_at,
            "is_active": reg.is_active,
            "class_name": class_obj.class_name if class_obj else None
        })
    
    return result


@app.post("/api/classes/{class_id}/register", response_model=ClassRegistrationResponse, status_code=201)
async def register_for_class(
    class_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Register student for a class."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Student authentication required")
    
    try:
        payload = decode_token(auth_token)
        # Check role if present, otherwise assume student (for backward compatibility)
        role = payload.get("role")
        if role and role != "student":
            raise AuthenticationError("Student access required")
        
        # Get student_id from token or lookup by email
        student_id = payload.get("student_id")
        if not student_id:
            # Fallback: get student_id from email
            email = payload.get("sub")
            student = db.query(Student).filter(Student.email == email).first()
            if not student:
                raise AuthenticationError("Student not found")
            student_id = student.student_id
    except AuthenticationError:
        raise
    except Exception as e:
        raise AuthenticationError(f"Invalid token: {str(e)}")
    
    # Check if class exists and is active
    class_obj = db.query(Class).filter(Class.class_id == class_id).first()
    if not class_obj:
        raise HTTPException(status_code=404, detail="Class not found")
    
    if not class_obj.is_active:
        raise HTTPException(status_code=400, detail="Class is not active")
    
    # Check if already registered
    existing_registration = db.query(ClassRegistration).filter(
        ClassRegistration.student_id == student_id,
        ClassRegistration.class_id == class_id
    ).first()
    
    if existing_registration:
        if existing_registration.is_active:
            raise HTTPException(status_code=400, detail="Already registered for this class")
        else:
            # Reactivate registration
            existing_registration.is_active = True
            existing_registration.registered_at = datetime.now()
            db.commit()
            db.refresh(existing_registration)
            return {
                "id": existing_registration.id,
                "student_id": existing_registration.student_id,
                "class_id": existing_registration.class_id,
                "registered_at": existing_registration.registered_at,
                "is_active": existing_registration.is_active,
                "class_name": class_obj.class_name
            }
    
    # Create new registration
    registration = ClassRegistration(
        student_id=student_id,
        class_id=class_id,
        is_active=True
    )
    db.add(registration)
    db.commit()
    db.refresh(registration)
    
    return {
        "id": registration.id,
        "student_id": registration.student_id,
        "class_id": registration.class_id,
        "registered_at": registration.registered_at,
        "is_active": registration.is_active,
        "class_name": class_obj.class_name
    }


@app.delete("/api/classes/{class_id}/unregister", status_code=200)
async def unregister_from_class(
    class_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Unregister student from a class."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Student authentication required")
    
    try:
        payload = decode_token(auth_token)
        # Check role if present, otherwise assume student (for backward compatibility)
        role = payload.get("role")
        if role and role != "student":
            raise AuthenticationError("Student access required")
        
        # Get student_id from token or lookup by email
        student_id = payload.get("student_id")
        if not student_id:
            # Fallback: get student_id from email
            email = payload.get("sub")
            student = db.query(Student).filter(Student.email == email).first()
            if not student:
                raise AuthenticationError("Student not found")
            student_id = student.student_id
    except AuthenticationError:
        raise
    except Exception as e:
        raise AuthenticationError(f"Invalid token: {str(e)}")
    
    # Find registration
    registration = db.query(ClassRegistration).filter(
        ClassRegistration.student_id == student_id,
        ClassRegistration.class_id == class_id,
        ClassRegistration.is_active == True
    ).first()
    
    if not registration:
        raise HTTPException(status_code=404, detail="Not registered for this class")
    
    # Deactivate registration
    registration.is_active = False
    db.commit()
    
    return {"message": f"Successfully unregistered from class {class_id}"}


# ==================== ADMIN CLASS MANAGEMENT ENDPOINTS ====================

@app.post("/api/admin/classes", response_model=ClassResponse, status_code=201)
async def create_class(
    class_data: ClassCreate,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Create a new class (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    # Check if class_id already exists
    existing_class = db.query(Class).filter(Class.class_id == class_data.class_id).first()
    if existing_class:
        raise HTTPException(status_code=400, detail="Class ID already exists")
    
    # Create new class
    new_class = Class(
        class_id=class_data.class_id,
        class_name=class_data.class_name,
        description=class_data.description,
        is_active=True
    )
    db.add(new_class)
    db.commit()
    db.refresh(new_class)
    
    registration_count = db.query(ClassRegistration).filter(
        ClassRegistration.class_id == new_class.class_id,
        ClassRegistration.is_active == True
    ).count()
    
    return {
        "id": new_class.id,
        "class_id": new_class.class_id,
        "class_name": new_class.class_name,
        "description": new_class.description,
        "is_active": new_class.is_active,
        "created_at": new_class.created_at,
        "updated_at": new_class.updated_at,
        "registration_count": registration_count,
        "geofence_enabled": new_class.geofence_enabled,
        "geofence_latitude": new_class.geofence_latitude,
        "geofence_longitude": new_class.geofence_longitude,
        "geofence_radius": new_class.geofence_radius
    }


@app.get("/api/admin/classes", response_model=list[ClassResponse], status_code=200)
async def get_all_classes_admin(
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Get all classes with registration counts (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    classes = db.query(Class).all()
    result = []
    
    for class_obj in classes:
        registration_count = db.query(ClassRegistration).filter(
            ClassRegistration.class_id == class_obj.class_id,
            ClassRegistration.is_active == True
        ).count()
        
        result.append({
            "id": class_obj.id,
            "class_id": class_obj.class_id,
            "class_name": class_obj.class_name,
            "description": class_obj.description,
            "is_active": class_obj.is_active,
            "created_at": class_obj.created_at,
            "updated_at": class_obj.updated_at,
            "registration_count": registration_count,
            "geofence_enabled": class_obj.geofence_enabled,
            "geofence_latitude": class_obj.geofence_latitude,
            "geofence_longitude": class_obj.geofence_longitude,
            "geofence_radius": class_obj.geofence_radius
        })
    
    return result


@app.delete("/api/admin/classes/{class_id}", status_code=200)
async def delete_class(
    class_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Delete a class (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    class_obj = db.query(Class).filter(Class.class_id == class_id).first()
    if not class_obj:
        raise HTTPException(status_code=404, detail="Class not found")
    
    # Delete class (cascade will handle registrations)
    db.delete(class_obj)
    db.commit()
    
    return {"message": f"Class {class_id} deleted successfully"}


@app.patch("/api/admin/classes/{class_id}/toggle-active", response_model=ClassResponse, status_code=200)
async def toggle_class_active(
    class_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Toggle class active status (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    class_obj = db.query(Class).filter(Class.class_id == class_id).first()
    if not class_obj:
        raise HTTPException(status_code=404, detail="Class not found")
    
    class_obj.is_active = not class_obj.is_active
    db.commit()
    db.refresh(class_obj)
    
    registration_count = db.query(ClassRegistration).filter(
        ClassRegistration.class_id == class_obj.class_id,
        ClassRegistration.is_active == True
    ).count()
    
    return {
        "id": class_obj.id,
        "class_id": class_obj.class_id,
        "class_name": class_obj.class_name,
        "description": class_obj.description,
        "is_active": class_obj.is_active,
        "created_at": class_obj.created_at,
        "updated_at": class_obj.updated_at,
        "registration_count": registration_count,
        "geofence_enabled": class_obj.geofence_enabled,
        "geofence_latitude": class_obj.geofence_latitude,
        "geofence_longitude": class_obj.geofence_longitude,
        "geofence_radius": class_obj.geofence_radius
    }


@app.patch("/api/admin/classes/{class_id}/geofence", status_code=200)
async def update_class_geofence(
    class_id: str,
    geofence_data: GeofenceUpdate,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Update geofence settings for a class (admin only)."""
    # Get token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    class_obj = db.query(Class).filter(Class.class_id == class_id).first()
    if not class_obj:
        raise HTTPException(status_code=404, detail="Class not found")
    
    # Validate geofence data
    if geofence_data.enabled:
        if geofence_data.latitude is None or geofence_data.longitude is None:
            raise HTTPException(
                status_code=400,
                detail="Latitude and longitude are required when geofencing is enabled"
            )
        
        # Validate latitude range (-90 to 90)
        if not -90 <= geofence_data.latitude <= 90:
            raise HTTPException(status_code=400, detail="Latitude must be between -90 and 90")
        
        # Validate longitude range (-180 to 180)
        if not -180 <= geofence_data.longitude <= 180:
            raise HTTPException(status_code=400, detail="Longitude must be between -180 and 180")
        
        # Validate radius (minimum 5 meters, maximum 1000 meters)
        radius = geofence_data.radius or 25.0
        if radius < 5.0:
            raise HTTPException(status_code=400, detail="Radius must be at least 5 meters")
        if radius > 1000.0:
            raise HTTPException(status_code=400, detail="Radius cannot exceed 1000 meters")
    
    # Update geofence settings
    class_obj.geofence_enabled = geofence_data.enabled
    if geofence_data.enabled:
        class_obj.geofence_latitude = geofence_data.latitude
        class_obj.geofence_longitude = geofence_data.longitude
        class_obj.geofence_radius = geofence_data.radius or 25.0
    
    db.commit()
    db.refresh(class_obj)
    
    return {
        "message": f"Geofencing {'enabled' if geofence_data.enabled else 'disabled'} for class {class_id}",
        "geofence_enabled": class_obj.geofence_enabled,
        "geofence_latitude": class_obj.geofence_latitude,
        "geofence_longitude": class_obj.geofence_longitude,
        "geofence_radius": class_obj.geofence_radius
    }


# Helper function to generate QR code for a class
def generate_class_qr_code(class_id: str, class_name: str, expires_at: datetime) -> tuple[str, str]:
    """Generate QR code for a class session. Returns (data_url, qr_data_json)."""
    qr_data = {
        "class_id": class_id,
        "class_name": class_name,
        "timestamp": datetime.now().isoformat(),
        "expires_at": expires_at.isoformat()
    }
    
    qr_data_json = json.dumps(qr_data)
    
    # Generate QR code
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=12,
        border=4,
    )
    qr.add_data(qr_data_json)
    qr.make(fit=True)
    
    # Create image
    img = qr.make_image(fill_color="black", back_color="white")
    
    # Scale up if too small
    if img.size[0] < 300:
        from PIL import Image
        scale_factor = 300 / img.size[0]
        new_size = (int(img.size[0] * scale_factor), int(img.size[1] * scale_factor))
        img = img.resize(new_size, Image.Resampling.LANCZOS)
    
    # Convert to base64
    buffer = io.BytesIO()
    img.save(buffer, format="PNG")
    img_bytes = buffer.getvalue()
    img_base64 = base64.b64encode(img_bytes).decode("utf-8")
    data_url = f"data:image/png;base64,{img_base64}"
    
    return data_url, qr_data_json


# Background task to refresh QR codes
async def refresh_qr_code_task(class_id: str, refresh_interval: int):
    """Background task to refresh QR codes periodically."""
    while True:
        await asyncio.sleep(refresh_interval)
        
        with qr_sessions_lock:
            session = qr_sessions.get(class_id)
            if not session:
                break  # Session ended
            
            # Check if session should end
            if datetime.now() >= session["session_ends_at"]:
                # Session expired, remove it
                del qr_sessions[class_id]
                break
            
            # Generate new QR code
            current_time = datetime.now()
            qr_expires_at = current_time + timedelta(seconds=refresh_interval)
            
            data_url, qr_data_json = generate_class_qr_code(
                class_id, 
                session["class_name"], 
                qr_expires_at
            )
            
            session["current_qr_data_url"] = data_url
            session["current_qr_data"] = qr_data_json
            session["current_qr_expires_at"] = qr_expires_at


@app.post("/api/admin/classes/{class_id}/qr/start", response_model=ClassQRCodeResponse, status_code=200)
async def start_class_qr_session(
    class_id: str,
    request: ClassQRSessionStart,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None,
    db: Session = Depends(get_db)
):
    """Start a QR code session for a class (admin only)."""
    # Verify admin token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    # Verify class exists
    class_obj = db.query(Class).filter(Class.class_id == class_id).first()
    if not class_obj:
        raise HTTPException(status_code=404, detail="Class not found")
    
    if not class_obj.is_active:
        raise HTTPException(status_code=400, detail="Class is not active")
    
    # Stop existing session if any
    with qr_sessions_lock:
        if class_id in qr_sessions:
            # Cancel existing refresh task
            existing_task = qr_sessions[class_id].get("refresh_task")
            if existing_task:
                existing_task.cancel()
            del qr_sessions[class_id]
        
        # Create new session
        session_id = str(uuid.uuid4())
        session_ends_at = datetime.now() + timedelta(minutes=request.duration_minutes)
        current_time = datetime.now()
        qr_expires_at = current_time + timedelta(seconds=request.refresh_interval_seconds)
        
        # Generate initial QR code
        data_url, qr_data_json = generate_class_qr_code(class_id, class_obj.class_name, qr_expires_at)
        
        # Start background refresh task
        refresh_task = asyncio.create_task(refresh_qr_code_task(class_id, request.refresh_interval_seconds))
        
        qr_sessions[class_id] = {
            "session_id": session_id,
            "class_name": class_obj.class_name,
            "session_ends_at": session_ends_at,
            "refresh_interval_seconds": request.refresh_interval_seconds,
            "current_qr_data_url": data_url,
            "current_qr_data": qr_data_json,
            "current_qr_expires_at": qr_expires_at,
            "refresh_task": refresh_task
        }
    
    return ClassQRCodeResponse(
        qr_code_data_url=data_url,
        class_id=class_id,
        class_name=class_obj.class_name,
        session_id=session_id,
        expires_at=qr_expires_at,
        session_ends_at=session_ends_at,
        refresh_interval_seconds=request.refresh_interval_seconds,
        qr_data=qr_data_json
    )


@app.get("/api/admin/classes/{class_id}/qr", response_model=ClassQRCodeResponse, status_code=200)
async def get_class_qr_code(
    class_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None
):
    """Get current QR code for a class session (admin only)."""
    # Verify admin token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    with qr_sessions_lock:
        session = qr_sessions.get(class_id)
        if not session:
            raise HTTPException(status_code=404, detail="No active QR session for this class")
        
        # Check if session expired
        if datetime.now() >= session["session_ends_at"]:
            # Clean up expired session
            if session.get("refresh_task"):
                session["refresh_task"].cancel()
            del qr_sessions[class_id]
            raise HTTPException(status_code=404, detail="QR session has expired")
        
        return ClassQRCodeResponse(
            qr_code_data_url=session["current_qr_data_url"],
            class_id=class_id,
            class_name=session["class_name"],
            session_id=session["session_id"],
            expires_at=session["current_qr_expires_at"],
            session_ends_at=session["session_ends_at"],
            refresh_interval_seconds=session["refresh_interval_seconds"],
            qr_data=session["current_qr_data"]
        )


@app.post("/api/admin/classes/{class_id}/qr/stop", status_code=200)
async def stop_class_qr_session(
    class_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None
):
    """Stop QR code session for a class (admin only)."""
    # Verify admin token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    with qr_sessions_lock:
        session = qr_sessions.get(class_id)
        if not session:
            raise HTTPException(status_code=404, detail="No active QR session for this class")
        
        # Cancel refresh task
        if session.get("refresh_task"):
            session["refresh_task"].cancel()
        
        # Remove session
        del qr_sessions[class_id]
    
    return {"message": "QR session stopped successfully"}


@app.get("/api/admin/classes/{class_id}/qr/status", response_model=ClassQRSessionStatus, status_code=200)
async def get_class_qr_status(
    class_id: str,
    authorization: Optional[str] = Header(None),
    token: Optional[str] = None
):
    """Get QR session status for a class (admin only)."""
    # Verify admin token
    auth_token = None
    if authorization and authorization.startswith("Bearer "):
        auth_token = authorization.split(" ")[1]
    elif token:
        auth_token = token
    
    if not auth_token:
        raise AuthenticationError("Admin authentication required")
    
    verify_admin_token(auth_token)
    
    with qr_sessions_lock:
        session = qr_sessions.get(class_id)
        if not session:
            return ClassQRSessionStatus(
                class_id=class_id,
                is_active=False
            )
        
        # Check if expired
        if datetime.now() >= session["session_ends_at"]:
            # Clean up
            if session.get("refresh_task"):
                session["refresh_task"].cancel()
            del qr_sessions[class_id]
            return ClassQRSessionStatus(
                class_id=class_id,
                is_active=False
            )
        
        return ClassQRSessionStatus(
            class_id=class_id,
            is_active=True,
            session_ends_at=session["session_ends_at"],
            refresh_interval_seconds=session["refresh_interval_seconds"]
        )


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

