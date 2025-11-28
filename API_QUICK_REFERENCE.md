# API Quick Reference - Essential Endpoints for Integration

## 🔐 Authentication
- `POST /api/register` - Register student with face enrollment
- `POST /api/login` - Student login
- `POST /api/admin/login` - Admin login
- `GET /api/me` - Get current user info

## 👥 Student Management
- `GET /api/admin/users` - List all students (admin)
- `GET /api/admin/users/{student_id}` - Get student details (admin)
- `DELETE /api/admin/users/{student_id}` - Delete student (admin)
- `GET /api/students/{student_id}` - Get student info (public)

## 📚 Class Management
- `POST /api/admin/classes` - Create class (admin)
- `GET /api/admin/classes` - List all classes (admin)
- `GET /api/classes` - List active classes (public, shows registration status)
- `DELETE /api/admin/classes/{class_id}` - Delete class (admin)
- `PATCH /api/admin/classes/{class_id}/toggle-active` - Enable/disable class (admin)

## 📝 Class Registration
- `POST /api/classes/{class_id}/register` - Register student for class
- `DELETE /api/classes/{class_id}/unregister` - Unregister from class
- `GET /api/student/my-classes` - Get student's registered classes

## ✅ Attendance
- `POST /api/attendance` - Mark attendance (QR scan + face verification + geofencing)
- `GET /api/attendance/{student_id}` - Get student's attendance history
- `GET /api/student/my-attendance` - Get my attendance (authenticated)
- `DELETE /api/attendance/{student_id}` - Delete student's attendance
- `GET /api/admin/classes/{class_id}/attendance` - Get class attendance (admin)
- `DELETE /api/admin/attendance/{attendance_id}` - Delete single record (admin)
- `DELETE /api/admin/classes/{class_id}/attendance` - Delete all class attendance (admin)

## 📱 QR Code Management
- `POST /api/admin/qr/generate` - Generate legacy QR code (admin)
- `POST /api/admin/classes/{class_id}/qr/start` - Start QR session with auto-refresh (admin)
- `GET /api/admin/classes/{class_id}/qr` - Get current QR code (admin)
- `POST /api/admin/classes/{class_id}/qr/stop` - Stop QR session (admin)
- `GET /api/admin/classes/{class_id}/qr/status` - Check QR session status (admin)

## 🗺️ Geofencing
- `PATCH /api/admin/classes/{class_id}/geofence` - Configure geofence settings (admin)

## 💚 Health
- `GET /api/health` - Health check

---

## 🔑 Authentication Header Format
```
Authorization: Bearer <access_token>
```

## 📋 Key Request/Response Formats

### Mark Attendance (Most Complex)
**POST** `/api/attendance`
- **Content-Type:** `multipart/form-data`
- **Required:** `file` (photo), `class_id` or `lecture_id`
- **Optional:** `qr_expires_at`, `qr_timestamp`, `student_latitude`, `student_longitude`
- **Headers:** `Authorization: Bearer <token>` (optional if `token` in form)

### QR Session Start
**POST** `/api/admin/classes/{class_id}/qr/start`
```json
{
  "duration_minutes": 60,
  "refresh_interval_seconds": 10
}
```

### Geofence Update
**PATCH** `/api/admin/classes/{class_id}/geofence`
```json
{
  "enabled": true,
  "latitude": 37.7749,
  "longitude": -122.4194,
  "radius": 25.0
}
```

---

## 🚀 Minimum APIs for Basic Integration

If you only need core functionality:

1. **Student Registration:** `POST /api/register`
2. **Student Login:** `POST /api/login`
3. **Create Class:** `POST /api/admin/classes`
4. **Start QR Session:** `POST /api/admin/classes/{class_id}/qr/start`
5. **Mark Attendance:** `POST /api/attendance`
6. **Get Attendance:** `GET /api/student/my-attendance`

---

## 📖 Full Documentation
See `API_INTEGRATION_GUIDE.md` for complete details, examples, and error handling.

