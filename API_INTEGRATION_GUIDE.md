# QR Code Attendance System - API Integration Guide

This document outlines all APIs that should be exposed for integrating this QR Code Attendance System with external applications.

## Base URL
```
http://localhost:8005/api
```
(Replace with your production URL)

## Authentication

All authenticated endpoints require a Bearer token in the Authorization header:
```
Authorization: Bearer <access_token>
```

---

## 1. Authentication APIs

### 1.1 Student Registration
**POST** `/api/register`

Register a new student with face enrollment.

**Request (multipart/form-data):**
- `student_id` (string, required): Unique student identifier
- `name` (string, required): Student's full name
- `email` (string, required): Student's email address
- `password` (string, required): Student's password
- `file` (file, required): Image file for face enrollment

**Response:** `StudentResponse`
```json
{
  "id": 1,
  "student_id": "STU001",
  "name": "John Doe",
  "email": "john@example.com",
  "created_at": "2024-01-01T00:00:00",
  "is_active": true
}
```

---

### 1.2 Student Login
**POST** `/api/login`

Authenticate a student and get access token.

**Request (JSON):**
```json
{
  "email": "john@example.com",
  "password": "password123"
}
```

**Response:** `TokenResponse`
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer"
}
```

---

### 1.3 Admin Login
**POST** `/api/admin/login`

Authenticate an admin user and get access token.

**Request (JSON):**
```json
{
  "password": "admin_password"
}
```

**Response:** `TokenResponse`
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "bearer"
}
```

---

### 1.4 Get Current User
**GET** `/api/me`

Get current authenticated student's information.

**Headers:**
- `Authorization: Bearer <token>`

**Response:** `StudentResponse`

---

## 2. Student Management APIs

### 2.1 Get All Students (Admin)
**GET** `/api/admin/users`

Get all registered students with attendance statistics.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:** `List[StudentDetailResponse]`
```json
[
  {
    "id": 1,
    "student_id": "STU001",
    "name": "John Doe",
    "email": "john@example.com",
    "password_hash": "...",
    "face_encoding_path": "/path/to/encoding",
    "created_at": "2024-01-01T00:00:00",
    "is_active": true,
    "attendance_count": 15
  }
]
```

---

### 2.2 Get Student by ID (Admin)
**GET** `/api/admin/users/{student_id}`

Get detailed information about a specific student.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:** `StudentDetailResponse`

---

### 2.3 Get Student by ID (Public)
**GET** `/api/students/{student_id}`

Get basic student information.

**Response:** `StudentResponse`

---

### 2.4 Delete Student (Admin)
**DELETE** `/api/admin/users/{student_id}`

Delete a student and all associated data.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:**
```json
{
  "message": "Student deleted successfully"
}
```

---

## 3. Class Management APIs

### 3.1 Create Class (Admin)
**POST** `/api/admin/classes`

Create a new class.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Request (JSON):**
```json
{
  "class_id": "CS101",
  "class_name": "Introduction to Computer Science",
  "description": "Basic programming concepts"
}
```

**Response:** `ClassResponse`
```json
{
  "id": 1,
  "class_id": "CS101",
  "class_name": "Introduction to Computer Science",
  "description": "Basic programming concepts",
  "is_active": true,
  "created_at": "2024-01-01T00:00:00",
  "updated_at": null,
  "registration_count": 0,
  "geofence_enabled": false,
  "geofence_latitude": null,
  "geofence_longitude": null,
  "geofence_radius": 25.0
}
```

---

### 3.2 Get All Classes (Admin)
**GET** `/api/admin/classes`

Get all classes with registration statistics.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:** `List[ClassResponse]`

---

### 3.3 Get All Classes (Public)
**GET** `/api/classes`

Get all active classes. If student is authenticated, shows registration status.

**Headers (optional):**
- `Authorization: Bearer <student_token>`

**Response:** `List[StudentClassResponse]`
```json
[
  {
    "id": 1,
    "class_id": "CS101",
    "class_name": "Introduction to Computer Science",
    "description": "Basic programming concepts",
    "is_active": true,
    "is_registered": true,
    "registered_at": "2024-01-01T00:00:00"
  }
]
```

---

### 3.4 Delete Class (Admin)
**DELETE** `/api/admin/classes/{class_id}`

Delete a class and all associated data.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:**
```json
{
  "message": "Class deleted successfully"
}
```

---

### 3.5 Toggle Class Active Status (Admin)
**PATCH** `/api/admin/classes/{class_id}/toggle-active`

Enable or disable a class.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:** `ClassResponse`

---

## 4. Class Registration APIs

### 4.1 Register Student for Class
**POST** `/api/classes/{class_id}/register`

Register a student for a class.

**Headers:**
- `Authorization: Bearer <student_token>`

**Response:** `ClassRegistrationResponse`
```json
{
  "id": 1,
  "student_id": "STU001",
  "class_id": "CS101",
  "registered_at": "2024-01-01T00:00:00",
  "is_active": true,
  "class_name": "Introduction to Computer Science"
}
```

---

### 4.2 Unregister Student from Class
**DELETE** `/api/classes/{class_id}/unregister`

Unregister a student from a class.

**Headers:**
- `Authorization: Bearer <student_token>`

**Response:**
```json
{
  "message": "Successfully unregistered from class"
}
```

---

### 4.3 Get Student's Classes
**GET** `/api/student/my-classes`

Get all classes a student is registered for.

**Headers:**
- `Authorization: Bearer <student_token>`

**Response:** `List[ClassRegistrationResponse]`

---

## 5. Attendance APIs

### 5.1 Mark Attendance
**POST** `/api/attendance`

Mark attendance using QR code scan and face recognition.

**⚠️ Important: QR Code Flow**
The QR code itself is **NOT** sent to this endpoint. Instead:
1. **Admin generates QR code** using `POST /api/admin/classes/{class_id}/qr/start` (see section 6.2)
2. **QR code contains JSON data** that looks like:
   ```json
   {
     "class_id": "CS101",
     "class_name": "Introduction to Computer Science",
     "timestamp": "2024-01-01T10:00:00",
     "expires_at": "2024-01-01T10:00:10"
   }
   ```
3. **Student scans QR code** using their mobile device camera/app
4. **QR scanner extracts JSON data** from the scanned QR code
5. **Student sends extracted data** to this endpoint along with their photo

**Request (multipart/form-data):**
- `file` (file, required): Photo of student for face verification
- `student_id` (string, optional): Student ID (if not using token)
- `token` (string, optional): Auth token (alternative to Authorization header)
- `class_id` (string, required): Class ID extracted from scanned QR code
- `class_name` (string, optional): Class name extracted from scanned QR code
- `lecture_id` (string, optional): Legacy lecture ID (for backward compatibility)
- `lecture_name` (string, optional): Legacy lecture name (for backward compatibility)
- `qr_expires_at` (string, required): QR code expiration timestamp from QR code JSON (ISO format)
- `qr_timestamp` (string, optional): QR code generation timestamp from QR code JSON (ISO format)
- `student_latitude` (string, optional): Student's GPS latitude (required if geofencing enabled)
- `student_longitude` (string, optional): Student's GPS longitude (required if geofencing enabled)

**Headers (optional):**
- `Authorization: Bearer <student_token>`

**Example Request:**
After scanning a QR code, the client extracts the JSON data and sends:
```
POST /api/attendance
Content-Type: multipart/form-data

file: [photo.jpg]
class_id: CS101
class_name: Introduction to Computer Science
qr_expires_at: 2024-01-01T10:00:10
qr_timestamp: 2024-01-01T10:00:00
student_latitude: 37.7749
student_longitude: -122.4194
```

**Response:** `AttendanceResponse`
```json
{
  "id": 1,
  "student_id": "STU001",
  "timestamp": "2024-01-01T10:00:00",
  "verified": true,
  "confidence_score": "0.95",
  "lecture_id": "CS101",
  "lecture_name": "Introduction to Computer Science"
}
```

**Error Responses:**
- `400`: QR code expired, duplicate attendance, missing location data
- `403`: Not registered for class, outside geofence
- `422`: Face verification failed

**Validation Order:**
1. Student authentication & registration check
2. **QR code expiration validation** (checks `qr_expires_at`)
3. Geofencing validation (if enabled)
4. Duplicate attendance check
5. Face verification

---

### 5.2 Get Student Attendance History
**GET** `/api/attendance/{student_id}`

Get all attendance records for a student.

**Response:** `List[AttendanceResponse]`

---

### 5.3 Get My Attendance (Student)
**GET** `/api/student/my-attendance`

Get current student's attendance history.

**Headers:**
- `Authorization: Bearer <student_token>`

**Response:** `List[AttendanceResponse]`

---

### 5.4 Delete Student Attendance
**DELETE** `/api/attendance/{student_id}`

Delete all attendance records for a student.

**Response:**
```json
{
  "message": "Attendance deleted successfully"
}
```

---

### 5.5 Get Class Attendance (Admin)
**GET** `/api/admin/classes/{class_id}/attendance`

Get all attendance records for a specific class.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:** `List[LectureAttendanceResponse]`
```json
[
  {
    "id": 1,
    "student_id": "STU001",
    "student_name": "John Doe",
    "timestamp": "2024-01-01T10:00:00",
    "verified": true,
    "confidence_score": "0.95"
  }
]
```

---

### 5.6 Delete Single Attendance Record (Admin)
**DELETE** `/api/admin/attendance/{attendance_id}`

Delete a specific attendance record.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:**
```json
{
  "message": "Attendance record deleted successfully"
}
```

---

### 5.7 Delete All Class Attendance (Admin)
**DELETE** `/api/admin/classes/{class_id}/attendance`

Delete all attendance records for a class.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:**
```json
{
  "message": "All attendance records deleted successfully",
  "deleted_count": 15
}
```

---

## 6. QR Code Management APIs

### 6.1 Generate Legacy QR Code (Admin)
**POST** `/api/admin/qr/generate`

Generate a QR code for a lecture (legacy endpoint).

**Headers:**
- `Authorization: Bearer <admin_token>`

**Request (JSON):**
```json
{
  "lecture_id": "LEC001",
  "lecture_name": "Introduction to CS",
  "expires_in_minutes": 60
}
```

**Response:** `QRGenerateResponse`
```json
{
  "qr_code_data_url": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "lecture_id": "LEC001",
  "lecture_name": "Introduction to CS",
  "expires_at": "2024-01-01T11:00:00",
  "qr_data": "{\"lecture_id\":\"LEC001\",\"lecture_name\":\"Introduction to CS\",\"expires_at\":\"2024-01-01T11:00:00\"}"
}
```

---

### 6.2 Start Class QR Session (Admin)
**POST** `/api/admin/classes/{class_id}/qr/start`

Start a QR code session for a class with auto-refresh.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Request (JSON):**
```json
{
  "duration_minutes": 60,
  "refresh_interval_seconds": 10
}
```

**Response:** `ClassQRCodeResponse`
```json
{
  "qr_code_data_url": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "class_id": "CS101",
  "class_name": "Introduction to Computer Science",
  "session_id": "uuid-here",
  "expires_at": "2024-01-01T10:00:10",
  "session_ends_at": "2024-01-01T11:00:00",
  "refresh_interval_seconds": 10,
  "qr_data": "{\"class_id\":\"CS101\",\"class_name\":\"Introduction to Computer Science\",\"expires_at\":\"2024-01-01T10:00:10\"}"
}
```

---

### 6.3 Get Current QR Code (Admin)
**GET** `/api/admin/classes/{class_id}/qr`

Get the current QR code for an active session.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:** `ClassQRCodeResponse`

---

### 6.4 Stop QR Session (Admin)
**POST** `/api/admin/classes/{class_id}/qr/stop`

Stop an active QR code session.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:**
```json
{
  "message": "QR session stopped successfully"
}
```

---

### 6.5 Get QR Session Status (Admin)
**GET** `/api/admin/classes/{class_id}/qr/status`

Check if a QR session is active for a class.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Response:** `ClassQRSessionStatus`
```json
{
  "class_id": "CS101",
  "is_active": true,
  "session_ends_at": "2024-01-01T11:00:00",
  "refresh_interval_seconds": 10
}
```

---

## 7. Geofencing APIs

### 7.1 Update Class Geofence Settings (Admin)
**PATCH** `/api/admin/classes/{class_id}/geofence`

Configure geofencing for a class.

**Headers:**
- `Authorization: Bearer <admin_token>`

**Request (JSON):**
```json
{
  "enabled": true,
  "latitude": 37.7749,
  "longitude": -122.4194,
  "radius": 25.0
}
```

**Response:** `ClassResponse` (with updated geofence settings)

**Note:** When geofencing is enabled, students must be within the specified radius (in meters) to mark attendance.

---

## 8. Health & Status APIs

### 8.1 Health Check
**GET** `/api/health`

Check if the API is running.

**Response:**
```json
{
  "status": "healthy",
  "message": "Attendance system is running"
}
```

---

## Integration Workflow Examples

### Example 1: Complete Attendance Flow

1. **Student Registration:**
   ```bash
   POST /api/register
   Form-data: student_id, name, email, password, file (photo)
   ```

2. **Student Login:**
   ```bash
   POST /api/login
   Body: { "email": "...", "password": "..." }
   ```

3. **Get Available Classes:**
   ```bash
   GET /api/classes
   Headers: Authorization: Bearer <token>
   ```

4. **Register for Class:**
   ```bash
   POST /api/classes/{class_id}/register
   Headers: Authorization: Bearer <token>
   ```

5. **Admin Starts QR Session:**
   ```bash
   POST /api/admin/classes/{class_id}/qr/start
   Headers: Authorization: Bearer <admin_token>
   Body: { "duration_minutes": 60, "refresh_interval_seconds": 10 }
   
   Response includes:
   - qr_code_data_url: "data:image/png;base64,..." (display this image)
   - qr_data: "{\"class_id\":\"CS101\",...}" (this is embedded in QR code)
   ```

6. **Student Scans QR Code:**
   - Admin displays the QR code image (`qr_code_data_url`) on screen/projector
   - Student uses mobile app/camera to scan the QR code
   - QR scanner extracts JSON data from QR code:
     ```json
     {
       "class_id": "CS101",
       "class_name": "Introduction to Computer Science",
       "timestamp": "2024-01-01T10:00:00",
       "expires_at": "2024-01-01T10:00:10"
     }
     ```

7. **Student Marks Attendance:**
   ```bash
   POST /api/attendance
   Form-data: 
     - file: [photo.jpg]
     - class_id: CS101 (from scanned QR JSON)
     - class_name: Introduction to Computer Science (from scanned QR JSON)
     - qr_expires_at: 2024-01-01T10:00:10 (from scanned QR JSON)
     - qr_timestamp: 2024-01-01T10:00:00 (from scanned QR JSON)
     - student_latitude: 37.7749
     - student_longitude: -122.4194
   Headers: Authorization: Bearer <token>
   ```

8. **View Attendance:**
   ```bash
   GET /api/student/my-attendance
   Headers: Authorization: Bearer <token>
   ```

---

### Example 2: Admin Management Flow

1. **Admin Login:**
   ```bash
   POST /api/admin/login
   Body: { "password": "admin_password" }
   ```

2. **Create Class:**
   ```bash
   POST /api/admin/classes
   Headers: Authorization: Bearer <admin_token>
   Body: { "class_id": "CS101", "class_name": "...", "description": "..." }
   ```

3. **Configure Geofencing:**
   ```bash
   PATCH /api/admin/classes/{class_id}/geofence
   Headers: Authorization: Bearer <admin_token>
   Body: { "enabled": true, "latitude": 37.7749, "longitude": -122.4194, "radius": 25.0 }
   ```

4. **View All Students:**
   ```bash
   GET /api/admin/users
   Headers: Authorization: Bearer <admin_token>
   ```

5. **View Class Attendance:**
   ```bash
   GET /api/admin/classes/{class_id}/attendance
   Headers: Authorization: Bearer <admin_token>
   ```

---

## Error Handling

All endpoints return standard HTTP status codes:

- `200`: Success
- `201`: Created
- `400`: Bad Request (invalid input, expired QR, duplicate attendance)
- `401`: Unauthorized (missing/invalid token)
- `403`: Forbidden (not registered, outside geofence)
- `404`: Not Found (student/class not found)
- `422`: Unprocessable Entity (face verification failed)
- `500`: Internal Server Error

Error response format:
```json
{
  "detail": "Error message here"
}
```

---

## Security Considerations

1. **Authentication:** Always use HTTPS in production. Tokens expire after a set time (default: 30 minutes).

2. **Face Recognition:** Face encodings are stored securely. Failed verification attempts don't block retries.

3. **Geofencing:** Location data is validated server-side. Students must enable location permissions.

4. **QR Code Expiration:** QR codes expire based on refresh interval. Old QR codes cannot be reused.

5. **Rate Limiting:** Consider implementing rate limiting for production use.

---

## Required Environment Variables

- `DATABASE_URL`: PostgreSQL connection string
- `SECRET_KEY`: JWT secret key for token signing
- `ADMIN_PASSWORD`: Admin password hash
- `CORS_ORIGINS`: Allowed CORS origins (comma-separated)

---

## Notes

1. **QR Code Format:** QR codes contain JSON data with class/lecture info and expiration timestamp. The QR code image is generated by admin endpoints and displayed to students. Students scan the QR code to extract the JSON data, which is then sent to `/api/attendance`.

2. **QR Code Generation:** QR codes are generated by:
   - `POST /api/admin/classes/{class_id}/qr/start` - For class-based sessions with auto-refresh
   - `POST /api/admin/qr/generate` - For legacy lecture-based QR codes
   
   The response includes:
   - `qr_code_data_url`: Base64-encoded PNG image (display this to students)
   - `qr_data`: JSON string containing the data (this is what students scan)

3. **QR Code Data Structure:** When a student scans a QR code, they extract this JSON:
   ```json
   {
     "class_id": "CS101",
     "class_name": "Introduction to Computer Science",
     "timestamp": "2024-01-01T10:00:00",
     "expires_at": "2024-01-01T10:00:10"
   }
   ```
   This data is then sent to `/api/attendance` as form fields (`class_id`, `class_name`, `qr_expires_at`, etc.)

4. **Face Recognition:** Uses DeepFace library. First enrollment photo is used as reference.

5. **Geofencing:** Uses Haversine formula for distance calculation. Minimum radius: ~5 meters (GPS accuracy limit).

6. **Session Management:** QR sessions are stored in-memory. Restarting server stops all sessions.

7. **Database:** Uses SQLAlchemy ORM with PostgreSQL. Tables are auto-created on startup.

---

## Support

For integration support, refer to:
- Swagger UI: `http://localhost:8005/docs`
- ReDoc: `http://localhost:8005/redoc`

