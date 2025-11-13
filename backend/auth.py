from datetime import datetime, timedelta
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
import bcrypt
from backend.exceptions import AuthenticationError

import os

SECRET_KEY = os.getenv("SECRET_KEY", "your-secret-key-change-in-production")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 30

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    # Bcrypt has a 72-byte limit, truncate if necessary (same as during hashing)
    password_bytes = plain_password.encode('utf-8')
    if len(password_bytes) > 72:
        password_bytes = password_bytes[:72]
        # Remove incomplete UTF-8 sequences
        while password_bytes and (password_bytes[-1] & 0xC0) == 0x80:
            password_bytes = password_bytes[:-1]
        plain_password = password_bytes.decode('utf-8', errors='ignore')
    
    # Ensure final password bytes are <= 72
    final_bytes = plain_password.encode('utf-8')
    if len(final_bytes) > 72:
        final_bytes = final_bytes[:72]
    
    # Use bcrypt directly for verification
    try:
        return bcrypt.checkpw(final_bytes, hashed_password.encode('utf-8'))
    except Exception:
        # Fallback to passlib if bcrypt fails
        return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    # Bcrypt has a 72-byte limit, truncate if necessary
    # Convert to bytes first to check actual byte length
    password_bytes = password.encode('utf-8')
    
    # If password exceeds 72 bytes, truncate it
    if len(password_bytes) > 72:
        # Truncate to exactly 72 bytes
        password_bytes = password_bytes[:72]
        # Remove any incomplete UTF-8 sequences at the end
        # UTF-8 continuation bytes have pattern 10xxxxxx (0x80-0xBF)
        while password_bytes and (password_bytes[-1] & 0xC0) == 0x80:
            password_bytes = password_bytes[:-1]
        # Decode back to string
        password = password_bytes.decode('utf-8', errors='ignore')
    
    # Final verification: ensure the password string encodes to <= 72 bytes
    # This handles edge cases where decoding/encoding changes the byte length
    encoded = password.encode('utf-8')
    while len(encoded) > 72:
        # Remove one character at a time until it fits
        password = password[:-1]
        encoded = password.encode('utf-8')
    
    # Use bcrypt directly to avoid passlib initialization issues
    # Ensure password is bytes and exactly <= 72 bytes
    final_password_bytes = password.encode('utf-8')
    if len(final_password_bytes) > 72:
        final_password_bytes = final_password_bytes[:72]
    
    # Hash using bcrypt directly
    salt = bcrypt.gensalt()
    hashed = bcrypt.hashpw(final_password_bytes, salt)
    # Return as string (bcrypt format compatible with passlib)
    return hashed.decode('utf-8')


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def decode_token(token: str) -> dict:
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return payload
    except JWTError:
        raise AuthenticationError("Invalid authentication credentials")

