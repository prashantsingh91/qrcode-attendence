import os
import shutil
from deepface import DeepFace
from PIL import Image
import numpy as np
from backend.exceptions import FaceRecognitionError
import cv2


def save_face_encoding(student_id: str, image_path: str, upload_dir: str = "backend/models") -> str:
    """Save face encoding for a student during registration."""
    try:
        # Ensure directory exists
        os.makedirs(upload_dir, exist_ok=True)
        
        # Verify image file exists
        if not os.path.exists(image_path):
            raise FaceRecognitionError("Image file not found")
        
        # Verify face is detected using OpenCV
        img = cv2.imread(image_path)
        if img is None:
            raise FaceRecognitionError("Invalid or corrupted image file")
        
        if img.size == 0:
            raise FaceRecognitionError("Image file is empty")
        
        # Use DeepFace to verify face exists
        try:
            faces = DeepFace.extract_faces(img_path=image_path, enforce_detection=True)
            if len(faces) == 0:
                raise FaceRecognitionError("No face detected in image. Please ensure your face is clearly visible.")
        except ValueError as ve:
            error_str = str(ve).lower()
            if "no face" in error_str or "face could not be detected" in error_str:
                raise FaceRecognitionError("No face detected in image. Please ensure your face is clearly visible and well-lit.")
            else:
                raise FaceRecognitionError(f"Error detecting face: {str(ve)}")
        except Exception as e:
            error_str = str(e).lower()
            if "no face" in error_str:
                raise FaceRecognitionError("No face detected in image. Please ensure your face is clearly visible.")
            raise FaceRecognitionError(f"Error processing image: {str(e)}")
        
        # Save the image as the face encoding reference
        encoding_path = os.path.join(upload_dir, f"{student_id}_face.jpg")
        shutil.copy(image_path, encoding_path)
        
        return encoding_path
    except FaceRecognitionError:
        raise
    except Exception as e:
        raise FaceRecognitionError(f"Error processing face: {str(e)}")


def verify_face(student_id: str, image_path: str, models_dir: str = "backend/models") -> dict:
    """Verify if the face matches the enrolled student."""
    try:
        encoding_path = os.path.join(models_dir, f"{student_id}_face.jpg")
        
        if not os.path.exists(encoding_path):
            raise FaceRecognitionError("Student face not enrolled")
        
        # Validate the uploaded image exists and is readable
        if not os.path.exists(image_path):
            raise FaceRecognitionError("Uploaded image file not found")
        
        # Verify image is readable using OpenCV
        img = cv2.imread(image_path)
        if img is None:
            raise FaceRecognitionError("Invalid or corrupted image file. Please try capturing again.")
        
        # Check if image has valid dimensions
        if img.size == 0:
            raise FaceRecognitionError("Image file is empty")
        
        # Try to detect face in the uploaded image first
        try:
            faces = DeepFace.extract_faces(img_path=image_path, enforce_detection=False)
            if len(faces) == 0:
                raise FaceRecognitionError("No face detected in the uploaded image. Please ensure your face is clearly visible.")
        except Exception as e:
            error_msg = str(e).lower()
            if "no face" in error_msg or "face could not be detected" in error_msg:
                raise FaceRecognitionError("No face detected in the uploaded image. Please ensure your face is clearly visible and try again.")
            # If it's a different error, continue with verification attempt
        
        # Verify face using DeepFace
        try:
            result = DeepFace.verify(
                img1_path=encoding_path,
                img2_path=image_path,
                model_name="VGG-Face",
                enforce_detection=False,  # Changed to False to handle edge cases better
                distance_metric="cosine"
            )
        except ValueError as ve:
            error_str = str(ve).lower()
            if "no face" in error_str or "face could not be detected" in error_str:
                raise FaceRecognitionError("No face detected in the image. Please ensure your face is clearly visible.")
            elif "img2_path" in error_str:
                raise FaceRecognitionError("Error processing uploaded image. Please try capturing again with better lighting.")
            else:
                raise FaceRecognitionError(f"Face verification error: {str(ve)}")
        
        verified = result["verified"]
        distance = result["distance"]
        threshold = result["threshold"]
        confidence = 1 - (distance / threshold) if threshold > 0 else 0
        confidence_percent = max(0, min(100, confidence * 100))
        
        return {
            "verified": verified,
            "confidence": f"{confidence_percent:.2f}%",
            "distance": distance,
            "threshold": threshold
        }
    except FaceRecognitionError:
        raise
    except Exception as e:
        error_msg = str(e).lower()
        if "no face" in error_msg:
            raise FaceRecognitionError("No face detected in the image. Please ensure your face is clearly visible.")
        elif "img2_path" in error_msg or "img1_path" in error_msg:
            raise FaceRecognitionError("Error processing image files. Please try again.")
        else:
            raise FaceRecognitionError(f"Face verification failed: {str(e)}")

