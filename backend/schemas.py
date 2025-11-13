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

