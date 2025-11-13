from fastapi import HTTPException, status


class AttendanceException(HTTPException):
    def __init__(self, detail: str, status_code: int = status.HTTP_400_BAD_REQUEST):
        super().__init__(status_code=status_code, detail=detail)


class StudentNotFoundError(AttendanceException):
    def __init__(self, detail: str = "Student not found"):
        super().__init__(detail=detail, status_code=status.HTTP_404_NOT_FOUND)


class FaceRecognitionError(AttendanceException):
    def __init__(self, detail: str = "Face recognition failed"):
        super().__init__(detail=detail, status_code=status.HTTP_422_UNPROCESSABLE_ENTITY)


class AuthenticationError(AttendanceException):
    def __init__(self, detail: str = "Authentication failed"):
        super().__init__(detail=detail, status_code=status.HTTP_401_UNAUTHORIZED)

