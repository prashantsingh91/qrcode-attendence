from pydantic import BaseModel, EmailStr
from datetime import datetime
from typing import Optional


class StudentCreate(BaseModel):
    student_id: str
    name: str
    email: EmailStr
    password: str


class StudentResponse(BaseModel):
    id: int
    student_id: str
    name: str
    email: str
    created_at: datetime
    is_active: bool

    class Config:
        from_attributes = True


class StudentLogin(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str


class AttendanceCreate(BaseModel):
    student_id: Optional[str] = None


class AttendanceResponse(BaseModel):
    id: int
    student_id: str
    timestamp: datetime
    verified: bool
    confidence_score: Optional[str] = None
    lecture_id: Optional[str] = None
    lecture_name: Optional[str] = None

    class Config:
        from_attributes = True


class AdminLogin(BaseModel):
    password: str


class StudentDetailResponse(BaseModel):
    id: int
    student_id: str
    name: str
    email: str
    password_hash: str  # Include password hash for admin view
    face_encoding_path: Optional[str] = None
    created_at: datetime
    is_active: bool
    attendance_count: int = 0

    class Config:
        from_attributes = True


class QRGenerateRequest(BaseModel):
    lecture_id: str
    lecture_name: str
    expires_in_minutes: Optional[int] = 60  # Default 1 hour expiration


class QRGenerateResponse(BaseModel):
    qr_code_data_url: str  # Base64 encoded image
    lecture_id: str
    lecture_name: str
    expires_at: Optional[datetime] = None
    qr_data: str  # The encoded JSON data for debugging


class LectureAttendanceResponse(BaseModel):
    id: int
    student_id: str
    student_name: str
    timestamp: datetime
    verified: bool
    confidence_score: Optional[str] = None

    class Config:
        from_attributes = True


# Class Management Schemas
class ClassCreate(BaseModel):
    class_id: str
    class_name: str
    description: Optional[str] = None


class ClassResponse(BaseModel):
    id: int
    class_id: str
    class_name: str
    description: Optional[str] = None
    is_active: bool
    created_at: datetime
    updated_at: Optional[datetime] = None
    registration_count: Optional[int] = 0  # Number of registered students
    geofence_enabled: Optional[bool] = False
    geofence_latitude: Optional[float] = None
    geofence_longitude: Optional[float] = None
    geofence_radius: Optional[float] = 25.0

    class Config:
        from_attributes = True


class GeofenceUpdate(BaseModel):
    enabled: bool
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    radius: Optional[float] = 25.0


class ClassRegistrationResponse(BaseModel):
    id: int
    student_id: str
    class_id: str
    registered_at: datetime
    is_active: bool
    class_name: Optional[str] = None  # Include class name for convenience

    class Config:
        from_attributes = True


class StudentClassResponse(BaseModel):
    """Response showing a class with registration status for a student"""
    id: int
    class_id: str
    class_name: str
    description: Optional[str] = None
    is_active: bool
    is_registered: bool  # Whether student is registered
    registered_at: Optional[datetime] = None  # When student registered

    class Config:
        from_attributes = True


# Class QR Code Session Schemas
class ClassQRSessionStart(BaseModel):
    duration_minutes: int  # How long the session should run
    refresh_interval_seconds: int  # How many seconds between QR refreshes


class ClassQRCodeResponse(BaseModel):
    qr_code_data_url: str  # Base64 encoded image
    class_id: str
    class_name: str
    session_id: str
    expires_at: datetime  # When this specific QR code expires
    session_ends_at: datetime  # When the entire session ends
    refresh_interval_seconds: int
    qr_data: str  # The encoded JSON data


class ClassQRSessionStatus(BaseModel):
    class_id: str
    is_active: bool
    session_ends_at: Optional[datetime] = None
    refresh_interval_seconds: Optional[int] = None

