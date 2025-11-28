// Use centralized config (will be loaded via script tag before this file)
// API_BASE is defined in config.js and available globally
const API_BASE = window.API_BASE || '/api';

const loginSection = document.getElementById('loginSection');
const scannerSection = document.getElementById('scannerSection');
const loginForm = document.getElementById('loginForm');
const loginMessage = document.getElementById('loginMessage');
const message = document.getElementById('message');
const qrScannerContainer = document.getElementById('qrScannerContainer');
const lectureInfo = document.getElementById('lectureInfo');
const faceCaptureSection = document.getElementById('faceCaptureSection');
const successSection = document.getElementById('successSection');

const startScannerBtn = document.getElementById('startScannerBtn');
const stopScannerBtn = document.getElementById('stopScannerBtn');
const scanAnotherBtn = document.getElementById('scanAnotherBtn');
const scanAnotherSuccessBtn = document.getElementById('scanAnotherSuccessBtn');
const logoutBtn = document.getElementById('logoutBtn');

const displayLectureName = document.getElementById('displayLectureName');
const displayLectureId = document.getElementById('displayLectureId');
const currentTime = document.getElementById('currentTime');
const expiredWarning = document.getElementById('expiredWarning');
const successMessage = document.getElementById('successMessage');

const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const captureBtn = document.getElementById('captureBtn');
const cancelCaptureBtn = document.getElementById('cancelCaptureBtn');

let studentToken = null;
let currentQRData = null;
let html5QrCode = null;
let stream = null;
let isProcessingQR = false; // Flag to prevent multiple simultaneous scans
let isScannerRunning = false; // Flag to track scanner state

// Make studentToken accessible globally
if (typeof window !== 'undefined') {
    window.getStudentToken = () => {
        // Always check localStorage first, then return current token
        const storedToken = localStorage.getItem('token');
        if (storedToken) {
            studentToken = storedToken;
        }
        return studentToken;
    };
    window.setStudentToken = (token) => {
        studentToken = token;
        if (token) {
            localStorage.setItem('token', token);
        } else {
            localStorage.removeItem('token');
        }
    };
}

// Polyfill for older browsers/mobile
if (!navigator.mediaDevices) {
    navigator.mediaDevices = {};
}

if (!navigator.mediaDevices.getUserMedia) {
    navigator.mediaDevices.getUserMedia = function(constraints) {
        const getUserMedia = navigator.getUserMedia || 
                           navigator.webkitGetUserMedia || 
                           navigator.mozGetUserMedia || 
                           navigator.msGetUserMedia;
        
        if (!getUserMedia) {
            return Promise.reject(new Error('getUserMedia is not supported'));
        }
        
        return new Promise(function(resolve, reject) {
            getUserMedia.call(navigator, constraints, resolve, reject);
        });
    };
}

// Check if student is already logged in
window.addEventListener('DOMContentLoaded', () => {
    const storedToken = localStorage.getItem('token');
    if (storedToken) {
        studentToken = storedToken;
        // Update global token
        if (typeof window !== 'undefined' && window.setStudentToken) {
            window.setStudentToken(studentToken);
        }
        // Ensure clean state when showing scanner section
        isProcessingQR = false;
        isScannerRunning = false;
        currentQRData = null;
        html5QrCode = null;
        stream = null;
        showScannerSection();
    }
    
    // Note: QR code scanning is done via camera only, no URL parameters
});

// Student login
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    try {
        const url = `${API_BASE}/login`;
        console.log('Attempting login to:', url);
        
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        });
        
        console.log('Login response status:', response.status);
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            const text = await response.text();
            console.error('Failed to parse response:', text);
            showMessage(loginMessage, `Login failed: ${response.status} ${response.statusText}`, 'error');
            return;
        }
        
        if (response.ok) {
            studentToken = data.access_token;
            localStorage.setItem('token', studentToken);
            // Update global token
            if (typeof window !== 'undefined' && window.setStudentToken) {
                window.setStudentToken(studentToken);
            }
            // Reset all state on successful login
            isProcessingQR = false;
            isScannerRunning = false;
            currentQRData = null;
            html5QrCode = null;
            stream = null;
            // Reset UI
            resetToScanner();
            showMessage(loginMessage, 'Login successful!', 'success');
            setTimeout(() => {
                showScannerSection();
            }, 500);
        } else {
            console.error('Login error:', data);
            showMessage(loginMessage, data.detail || `Login failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('Network error:', error);
        showMessage(loginMessage, `Network error: ${error.message}. Check console for details.`, 'error');
    }
});

// Start QR Scanner
if (startScannerBtn) {
    startScannerBtn.addEventListener('click', () => {
        startQRScanner();
    });
}

// Scanner tab click handler - use the global function
const scannerTabElement = document.getElementById('scannerTab');
if (scannerTabElement) {
    scannerTabElement.addEventListener('click', () => {
        if (typeof window !== 'undefined' && window.showScannerTab) {
            window.showScannerTab();
        }
    });
}

// Stop QR Scanner
if (stopScannerBtn) {
    stopScannerBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        e.stopPropagation();
        console.log('Stop scanner button clicked');
        isProcessingQR = false; // Reset processing flag
        await stopQRScanner();
        console.log('Scanner stopped');
    });
}

// Scan Another QR Code
scanAnotherBtn.addEventListener('click', () => {
    resetToScanner();
});

scanAnotherSuccessBtn.addEventListener('click', () => {
    resetToScanner();
});

// Cancel Face Capture
cancelCaptureBtn.addEventListener('click', () => {
    stopFaceCapture();
    faceCaptureSection.classList.add('hidden');
    // Show scan another button
    if (scanAnotherBtn) {
        scanAnotherBtn.classList.remove('hidden');
    }
    lectureInfo.classList.remove('hidden');
});

// Capture Face
captureBtn.addEventListener('click', () => {
    captureAndSubmit();
});

// Logout function
function logoutStudent() {
    // Clear all state
    studentToken = null;
    localStorage.removeItem('token');
    currentQRData = null;
    
    // Reset all flags
    isProcessingQR = false;
    isScannerRunning = false;
    
    // Stop all active processes
    stopQRScanner();
    stopFaceCapture();
    
    // Reset UI completely
    if (qrScannerContainer) qrScannerContainer.classList.remove('hidden');
    if (lectureInfo) lectureInfo.classList.add('hidden');
    if (faceCaptureSection) faceCaptureSection.classList.add('hidden');
    if (successSection) successSection.classList.add('hidden');
    if (expiredWarning) expiredWarning.classList.add('hidden');
    if (openingCameraMsg) openingCameraMsg.classList.add('hidden');
    if (scanAnotherBtn) scanAnotherBtn.classList.add('hidden');
    if (startScannerBtn) startScannerBtn.classList.remove('hidden');
    if (stopScannerBtn) stopScannerBtn.classList.add('hidden');
    
    // Show login section, hide scanner section
    if (loginSection) loginSection.classList.remove('hidden');
    if (scannerSection) scannerSection.classList.add('hidden');
    
    // Clear message
    if (loginMessage) {
        loginMessage.textContent = '';
        loginMessage.classList.add('hidden');
    }
    if (message) {
        message.textContent = '';
        message.classList.add('hidden');
    }
    
    if (loginMessage) showMessage(loginMessage, 'Logged out successfully', 'success');
}

// Make logout globally accessible
if (typeof window !== 'undefined') {
    window.logoutStudent = logoutStudent;
}

// Logout button
if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
        logoutStudent();
    });
}

function showScannerSection() {
    loginSection.classList.add('hidden');
    scannerSection.classList.remove('hidden');
    updateCurrentTime();
    setInterval(updateCurrentTime, 1000);
}

// Make showScannerTab available globally for tab switching
if (typeof window !== 'undefined') {
    window.showScannerTab = function() {
        const scannerTab = document.getElementById('scannerTab');
        const classesTab = document.getElementById('classesTab');
        const historyTab = document.getElementById('historyTab');
        const scannerContent = document.getElementById('scannerContent');
        const classesContent = document.getElementById('classesContent');
        const historyContent = document.getElementById('historyContent');
        
        if (scannerTab && classesTab && historyTab && scannerContent && classesContent && historyContent) {
            // Update tab styles
            scannerTab.classList.add('text-slate-800', 'border-b-2', 'border-slate-800');
            scannerTab.classList.remove('text-gray-600');
            classesTab.classList.remove('text-slate-800', 'border-b-2', 'border-slate-800');
            classesTab.classList.add('text-gray-600');
            historyTab.classList.remove('text-slate-800', 'border-b-2', 'border-slate-800');
            historyTab.classList.add('text-gray-600');
            
            // Show/hide content sections
            scannerContent.classList.remove('hidden');
            classesContent.classList.add('hidden');
            historyContent.classList.add('hidden');
        }
    };
}

function updateCurrentTime() {
    currentTime.textContent = new Date().toLocaleString();
}

function startQRScanner() {
    // Prevent starting if already running or processing
    if (isScannerRunning || isProcessingQR) {
        console.log('Scanner already running or processing, skipping start');
        return;
    }
    
    // Clean up any existing scanner
    if (html5QrCode) {
        stopQRScanner();
        // Wait a bit for cleanup
        setTimeout(() => {
            startQRScannerInternal();
        }, 100);
        return;
    }
    
    startQRScannerInternal();
}

function startQRScannerInternal() {
    if (isScannerRunning) {
        return;
    }
    
    try {
        html5QrCode = new Html5Qrcode("qr-reader");
        isScannerRunning = true;
        
        html5QrCode.start(
            { facingMode: "environment" }, // Use back camera
            {
                fps: 10,
                qrbox: { width: 250, height: 250 }
            },
            (decodedText, decodedResult) => {
                // Prevent processing if already processing another QR code
                if (isProcessingQR) {
                    console.log('Already processing a QR code, ignoring this scan');
                    return;
                }
                
                // Prevent processing if scanner is not running (might be in transition)
                if (!isScannerRunning) {
                    console.log('Scanner not running, ignoring scan');
                    return;
                }
                
                console.log('QR Code scanned successfully!');
                console.log('Decoded text:', decodedText);
                console.log('Decoded text type:', typeof decodedText);
                console.log('Decoded text length:', decodedText?.length);
                console.log('QR Code result:', decodedResult);
                
                if (!decodedText) {
                    console.error('Decoded text is empty or undefined');
                    showMessage(message, 'QR code scanned but contains no data. Please try scanning again.', 'error');
                    return;
                }
                
                // Set flag to prevent multiple scans immediately
                isProcessingQR = true;
                
                // Mark scanner as not running to prevent new scans
                isScannerRunning = false;
                
                // Stop scanner first, then process (with a small delay to ensure clean state)
                setTimeout(() => {
                    stopQRScanner().then(() => {
                        processQRData(decodedText);
                    }).catch((err) => {
                        console.error('Error stopping scanner:', err);
                        // Process anyway
                        processQRData(decodedText);
                    });
                }, 100); // Small delay to ensure scanner state is stable
            },
            (errorMessage) => {
                // Ignore scanning errors (these are normal during scanning)
                // Only log if it's not a common scanning error
                if (errorMessage && !errorMessage.includes('NotFoundException') && !errorMessage.includes('No QR code')) {
                    console.debug('QR scanning:', errorMessage);
                }
            }
        ).catch((err) => {
            console.error('Failed to start QR scanner:', err);
            isScannerRunning = false;
            html5QrCode = null;
            showMessage(message, 'Failed to start camera. Please allow camera permissions and try again.', 'error');
        });
        
        startScannerBtn.classList.add('hidden');
        stopScannerBtn.classList.remove('hidden');
    } catch (err) {
        console.error('Error in startQRScannerInternal:', err);
        isScannerRunning = false;
        html5QrCode = null;
        showMessage(message, 'Failed to start QR scanner. Please try again.', 'error');
    }
}

function stopQRScanner() {
    return new Promise((resolve) => {
        // Always reset flags
        isScannerRunning = false;
        isProcessingQR = false;
        
        // If scanner exists, try to stop it
        if (html5QrCode) {
            html5QrCode.stop().then(() => {
                html5QrCode.clear();
                html5QrCode = null;
                // Update UI
                if (startScannerBtn) startScannerBtn.classList.remove('hidden');
                if (stopScannerBtn) stopScannerBtn.classList.add('hidden');
                resolve();
            }).catch((err) => {
                console.error('Error stopping scanner:', err);
                // Clear anyway even if stop fails
                try {
                    if (html5QrCode) {
                        html5QrCode.clear();
                    }
                } catch (clearErr) {
                    console.error('Error clearing scanner:', clearErr);
                }
                html5QrCode = null;
                // Update UI
                if (startScannerBtn) startScannerBtn.classList.remove('hidden');
                if (stopScannerBtn) stopScannerBtn.classList.add('hidden');
                resolve();
            });
        } else {
            // No scanner instance, just update UI
            if (startScannerBtn) startScannerBtn.classList.remove('hidden');
            if (stopScannerBtn) stopScannerBtn.classList.add('hidden');
            resolve();
        }
    });
}

function processQRData(qrDataString) {
    // Reset processing flag at the end
    const resetProcessingFlag = () => {
        setTimeout(() => {
            isProcessingQR = false;
        }, 1000);
    };
    
    try {
        // Validate input
        if (!qrDataString) {
            resetProcessingFlag();
            throw new Error('No QR code data received');
        }
        
        if (typeof qrDataString !== 'string') {
            console.error('QR data is not a string:', typeof qrDataString, qrDataString);
            throw new Error('QR code data is in an invalid format');
        }
        
        // Clean the input - remove any whitespace and check if it's a URL
        let cleanedData = qrDataString.trim();
        
        if (!cleanedData || cleanedData.length === 0) {
            throw new Error('QR code data is empty');
        }
        
        console.log('Processing QR data:', cleanedData.substring(0, 200)); // Log first 200 chars
        console.log('Full QR data length:', cleanedData.length);
        
        // If it looks like a URL, try to extract JSON from it
        if (cleanedData.startsWith('http://') || cleanedData.startsWith('https://')) {
            console.error('QR code contains URL instead of JSON data');
            showMessage(message, 'Invalid QR code: This QR code appears to be a URL. Please scan the correct attendance QR code generated from the admin panel.', 'error');
            return;
        }
        
        // Check if it starts with { (JSON object)
        if (!cleanedData.trim().startsWith('{')) {
            console.error('QR code does not start with {, received:', cleanedData.substring(0, 50));
            throw new Error(`QR code format is invalid. Expected JSON starting with '{', but got: ${cleanedData.substring(0, 50)}...`);
        }
        
        // Try to parse as JSON - handle various formats
        let qrData;
        try {
            qrData = JSON.parse(cleanedData);
        } catch (parseError) {
            // If direct parse fails, try to extract JSON from the string
            // Sometimes QR codes might have extra text around JSON
            const jsonMatch = cleanedData.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                qrData = JSON.parse(jsonMatch[0]);
            } else {
                throw new Error('QR code does not contain valid JSON data');
            }
        }
        
        // Validate QR code structure
        if (!qrData || typeof qrData !== 'object') {
            throw new Error('QR code data is not a valid object');
        }
        
        // Support both class-based and lecture-based QR codes
        let lectureId, lectureName;
        if (qrData.class_id && qrData.class_name) {
            // Class-based QR code
            lectureId = qrData.class_id;
            lectureName = qrData.class_name;
            console.log('Detected class-based QR code:', lectureId, lectureName);
        } else if (qrData.lecture_id && qrData.lecture_name) {
            // Lecture-based QR code (legacy)
            lectureId = qrData.lecture_id;
            lectureName = qrData.lecture_name;
            console.log('Detected lecture-based QR code:', lectureId, lectureName);
        } else {
            throw new Error('Invalid QR code format: missing class_id/class_name or lecture_id/lecture_name');
        }
        
        // Check expiration - but don't block scanning
        // Let backend handle expiration validation when submitting attendance
        if (qrData.expires_at) {
            const expiresAt = new Date(qrData.expires_at);
            if (isNaN(expiresAt.getTime())) {
                console.warn('Invalid expiration date format');
                expiredWarning.classList.add('hidden');
            } else if (expiresAt < new Date()) {
                // Show warning but allow proceeding - backend will validate
                expiredWarning.classList.remove('hidden');
                console.warn('QR code appears expired, but allowing scan - backend will validate');
            } else {
                expiredWarning.classList.add('hidden');
            }
        } else {
            expiredWarning.classList.add('hidden');
        }
        
        // Successfully validated - store both formats for compatibility
        // Store the scanned QR data with current timestamp to lock it in
        // Once scanned, this QR data is valid for capture regardless of QR refresh
        const scannedAt = new Date().toISOString();
        
        // Capture GPS location when QR is scanned (async, will be available later)
        let studentLatitude = null;
        let studentLongitude = null;
        
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(
                (position) => {
                    studentLatitude = position.coords.latitude;
                    studentLongitude = position.coords.longitude;
                    console.log('Location captured:', studentLatitude, studentLongitude);
                    // Update currentQRData with location
                    if (currentQRData) {
                        currentQRData.student_latitude = studentLatitude;
                        currentQRData.student_longitude = studentLongitude;
                    }
                },
                (error) => {
                    console.warn('Geolocation error:', error.message);
                    // Continue without location - backend will handle validation
                },
                {
                    enableHighAccuracy: true,
                    timeout: 10000,
                    maximumAge: 0
                }
            );
        }
        
        currentQRData = {
            ...qrData,
            lecture_id: lectureId,  // Map class_id to lecture_id for attendance API
            lecture_name: lectureName,  // Map class_name to lecture_name for attendance API
            class_id: qrData.class_id || lectureId,  // Preserve class_id if present
            class_name: qrData.class_name || lectureName,  // Preserve class_name if present
            expires_at: qrData.expires_at,  // Preserve expiration timestamp
            timestamp: qrData.timestamp,  // Preserve QR generation timestamp
            scanned_at: scannedAt,  // Record when this QR was scanned (locks it in)
            student_latitude: studentLatitude,
            student_longitude: studentLongitude
        };
        displayLectureName.textContent = lectureName;
        displayLectureId.textContent = lectureId;
        
        stopQRScanner();
        qrScannerContainer.classList.add('hidden');
        
        // Show lecture info briefly, then automatically start face capture
        lectureInfo.classList.remove('hidden');
        if (openingCameraMsg) {
            openingCameraMsg.classList.remove('hidden');
        }
        // Don't overwrite persistent error messages
        if (!persistentErrorMessage) {
            showMessage(message, 'QR code validated! Opening camera...', 'success');
        }
        
        // Automatically start face capture after 1.5 seconds (give time to see lecture info)
        setTimeout(() => {
            if (openingCameraMsg) {
                openingCameraMsg.classList.add('hidden');
            }
            startFaceCapture();
        }, 1500);
        
        // Reset flag after successful processing starts
        resetProcessingFlag();
        
    } catch (error) {
        console.error('Failed to process QR data:', error);
        console.error('Error type:', typeof error);
        console.error('Error message:', error?.message);
        console.error('Error stack:', error?.stack);
        console.error('QR data received:', qrDataString);
        console.error('QR data type:', typeof qrDataString);
        
        // Handle different error types
        let errorMsg = 'Unknown error';
        if (error && typeof error === 'object') {
            errorMsg = error.message || error.toString() || 'Invalid QR code format';
        } else if (error) {
            errorMsg = String(error);
        }
        
        showMessage(message, `Invalid QR code: ${errorMsg}. Please scan a valid attendance QR code generated from the admin panel.`, 'error');
        
        // Reset flag on error
        resetProcessingFlag();
    }
}

function startFaceCapture() {
    // Hide lecture info and show camera
    lectureInfo.classList.add('hidden');
    faceCaptureSection.classList.remove('hidden');
    
    // Check if getUserMedia is available
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        showMessage(message, 'Camera access is not supported in your browser. Please use a modern browser with camera support.', 'error');
        lectureInfo.classList.remove('hidden');
        faceCaptureSection.classList.add('hidden');
        return;
    }
    
    // Show loading message (but don't overwrite persistent error messages)
    if (!persistentErrorMessage) {
        showMessage(message, 'Requesting camera access...', 'info');
    }
    
    navigator.mediaDevices.getUserMedia({ 
        video: { 
            facingMode: 'user', // Front camera for selfie
            width: { ideal: 640 },
            height: { ideal: 480 }
        } 
    })
    .then((mediaStream) => {
        stream = mediaStream;
        video.srcObject = stream;
        
        // Wait for video to be ready
        video.onloadedmetadata = () => {
            video.play().then(() => {
                // Don't overwrite persistent error messages
                if (!persistentErrorMessage) {
                    showMessage(message, 'Camera ready. Position your face in the frame.', 'success');
                }
            }).catch((playError) => {
                console.error('Error playing video:', playError);
                showMessage(message, 'Camera started but failed to play. Please try again.', 'error', true); // Persist camera errors too
            });
        };
        
        video.onerror = (error) => {
            console.error('Video error:', error);
            showMessage(message, 'Error with camera video stream. Please try again.', 'error', true); // Persist camera errors
            stopFaceCapture();
            lectureInfo.classList.remove('hidden');
            faceCaptureSection.classList.add('hidden');
        };
    })
    .catch((error) => {
        console.error('Error accessing camera:', error);
        let errorMessage = 'Failed to access camera. ';
        
        // Provide specific error messages based on error type
        if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
            errorMessage += 'Camera permission was denied. Please allow camera access in your browser settings and try again.';
        } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
            errorMessage += 'No camera found. Please ensure a camera is connected and try again.';
        } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
            errorMessage += 'Camera is already in use by another application. Please close other apps using the camera and try again.';
        } else if (error.name === 'OverconstrainedError' || error.name === 'ConstraintNotSatisfiedError') {
            errorMessage += 'Camera does not support the required settings. Please try again.';
        } else if (error.name === 'SecurityError') {
            errorMessage += 'Camera access blocked due to security restrictions. Please use HTTPS or localhost.';
        } else {
            errorMessage += `Error: ${error.message || error.name || 'Unknown error'}. Please check your camera permissions and try again.`;
        }
        
        showMessage(message, errorMessage, 'error');
        lectureInfo.classList.remove('hidden');
        faceCaptureSection.classList.add('hidden');
        
        // Show a retry button
        if (scanAnotherBtn) {
            scanAnotherBtn.classList.remove('hidden');
            scanAnotherBtn.textContent = 'Retry Camera';
            // Store original onclick handler
            const originalOnClick = scanAnotherBtn.onclick;
            scanAnotherBtn.onclick = () => {
                scanAnotherBtn.classList.add('hidden');
                scanAnotherBtn.textContent = 'Scan Another QR Code';
                // Restore original handler
                scanAnotherBtn.onclick = originalOnClick;
                startFaceCapture();
            };
        }
        
        // Also show cancel button if available
        if (cancelCaptureBtn) {
            cancelCaptureBtn.classList.remove('hidden');
        }
    });
}

function stopFaceCapture() {
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
    }
    if (video.srcObject) {
        video.srcObject = null;
    }
}

function captureAndSubmit() {
    // Draw video frame to canvas
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0);
    
    // Convert to blob
    canvas.toBlob(async (blob) => {
        if (!blob) {
            showMessage(message, 'Failed to capture image', 'error');
            return;
        }
        
        stopFaceCapture();
        faceCaptureSection.classList.add('hidden');
        
        // Show loading (but don't overwrite persistent error messages)
        // Only show loading if there's no persistent error
        if (!persistentErrorMessage) {
            showMessage(message, 'Marking attendance...', 'success');
        }
        
        // Get current location if not already captured
        let studentLatitude = currentQRData.student_latitude;
        let studentLongitude = currentQRData.student_longitude;
        
        // If location not captured during QR scan, try to get it now
        if (!studentLatitude || !studentLongitude) {
            if (navigator.geolocation) {
                try {
                    const position = await new Promise((resolve, reject) => {
                        navigator.geolocation.getCurrentPosition(
                            resolve,
                            reject,
                            {
                                enableHighAccuracy: true,
                                timeout: 10000,
                                maximumAge: 0
                            }
                        );
                    });
                    studentLatitude = position.coords.latitude;
                    studentLongitude = position.coords.longitude;
                } catch (error) {
                    console.warn('Could not get location:', error.message);
                    // Continue without location - backend will handle validation
                }
            }
        }
        
        try {
            const formData = new FormData();
            formData.append('file', blob, 'selfie.jpg');
            // Send both lecture and class fields for compatibility
            formData.append('lecture_id', currentQRData.lecture_id);
            formData.append('lecture_name', currentQRData.lecture_name);
            // Also send class_id and class_name if present
            if (currentQRData.class_id) {
                formData.append('class_id', currentQRData.class_id);
            }
            if (currentQRData.class_name) {
                formData.append('class_name', currentQRData.class_name);
            }
            // Send QR code expiration and timestamp for validation
            if (currentQRData.expires_at) {
                formData.append('qr_expires_at', currentQRData.expires_at);
            }
            if (currentQRData.timestamp) {
                formData.append('qr_timestamp', currentQRData.timestamp);
            }
            // Send geolocation if available
            if (studentLatitude !== null && studentLongitude !== null) {
                formData.append('student_latitude', studentLatitude.toString());
                formData.append('student_longitude', studentLongitude.toString());
            }
            
            const url = `${API_BASE}/attendance`;
            console.log('📝 Marking attendance:', url);
            
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${studentToken}`
                },
                body: formData
            });
            
            console.log('Attendance response status:', response.status);
            
            let data;
            try {
                data = await response.json();
            } catch (e) {
                const text = await response.text();
                console.error('Failed to parse response:', text);
                showMessage(message, `Attendance failed: ${response.status} ${response.statusText}`, 'error');
                lectureInfo.classList.remove('hidden');
                return;
            }
            
            if (response.ok) {
                successMessage.textContent = `Attendance marked successfully for ${currentQRData.lecture_name}!`;
                successSection.classList.remove('hidden');
                lectureInfo.classList.add('hidden');
                faceCaptureSection.classList.add('hidden');
            } else {
                console.error('Attendance error:', data);
                const errorMsg = data.detail || `Attendance failed: ${response.status}`;
                
                // Show error message that persists until user clicks retry
                showMessage(message, errorMsg, 'error', true); // true = persist message
                
                // Show appropriate UI based on error type
                if (errorMsg.includes('already marked') || errorMsg.includes('Attendance already')) {
                    // For duplicate attendance, show success section with info message
                    successMessage.textContent = `You have already marked attendance for ${currentQRData.lecture_name} today.`;
                    successSection.classList.remove('hidden');
                    lectureInfo.classList.add('hidden');
                    faceCaptureSection.classList.add('hidden');
                    // Show scan another button
                    if (scanAnotherBtn) {
                        scanAnotherBtn.classList.remove('hidden');
                    }
                } else if (errorMsg.includes('not registered') || errorMsg.includes('not registered for')) {
                    // Student is not registered for this class
                    const className = currentQRData.lecture_name || currentQRData.class_name || 'this class';
                    lectureInfo.classList.remove('hidden');
                    faceCaptureSection.classList.add('hidden');
                    // Show scan another button
                    if (scanAnotherBtn) {
                        scanAnotherBtn.classList.remove('hidden');
                    }
                    // Offer to go to class registration
                    setTimeout(() => {
                        if (confirm(`You are not registered for ${className}.\n\nWould you like to go to class registration?`)) {
                            if (typeof window !== 'undefined' && window.showClassesTab) {
                                window.showClassesTab();
                            }
                        }
                    }, 1000);
                } else if (errorMsg.includes('not in the class location') || errorMsg.includes('not in the class')) {
                    // Student is not within geofence - error message persists
                    lectureInfo.classList.remove('hidden');
                    faceCaptureSection.classList.add('hidden');
                    // Show scan another button
                    if (scanAnotherBtn) {
                        scanAnotherBtn.classList.remove('hidden');
                    }
                } else if (errorMsg.includes('location could not be determined') || errorMsg.includes('location access')) {
                    // Location permission/access issue - error message persists
                    lectureInfo.classList.remove('hidden');
                    faceCaptureSection.classList.add('hidden');
                    // Show scan another button
                    if (scanAnotherBtn) {
                        scanAnotherBtn.classList.remove('hidden');
                    }
                } else if (errorMsg.includes('expired') || errorMsg.includes('QR code')) {
                    // QR code expired or invalid - error message persists
                    lectureInfo.classList.remove('hidden');
                    faceCaptureSection.classList.add('hidden');
                    // Show scan another button
                    if (scanAnotherBtn) {
                        scanAnotherBtn.classList.remove('hidden');
                    }
                } else {
                    // For other errors, show lecture info and allow retry - error message persists
                    lectureInfo.classList.remove('hidden');
                    faceCaptureSection.classList.add('hidden');
                    // Show scan another button
                    if (scanAnotherBtn) {
                        scanAnotherBtn.classList.remove('hidden');
                    }
                }
            }
        } catch (error) {
            console.error('Network error:', error);
            showMessage(message, `Network error: ${error.message}. Check console for details.`, 'error', true); // Persist error message
            lectureInfo.classList.remove('hidden');
            // Show scan another button
            if (scanAnotherBtn) {
                scanAnotherBtn.classList.remove('hidden');
            }
        }
    }, 'image/jpeg', 0.9);
}

function resetToScanner() {
    isProcessingQR = false; // Reset processing flag
    stopQRScanner();
    stopFaceCapture();
    currentQRData = null;
    qrScannerContainer.classList.remove('hidden');
    lectureInfo.classList.add('hidden');
    faceCaptureSection.classList.add('hidden');
    successSection.classList.add('hidden');
    expiredWarning.classList.add('hidden');
    if (openingCameraMsg) {
        openingCameraMsg.classList.add('hidden');
    }
    if (scanAnotherBtn) {
        scanAnotherBtn.classList.add('hidden');
    }
    // Clear any persistent error messages when resetting to scanner
    if (message) {
        message.classList.add('hidden');
    }
    // Clear persistent error tracking
    persistentErrorMessage = null;
    if (persistentMessageTimeout) {
        clearTimeout(persistentMessageTimeout);
        persistentMessageTimeout = null;
    }
}

// Track if there's a persistent error message
let persistentErrorMessage = null;
let persistentMessageTimeout = null;

function showMessage(element, message, type, persist = false) {
    // Clear any existing timeout if we're showing a new message
    if (persistentMessageTimeout) {
        clearTimeout(persistentMessageTimeout);
        persistentMessageTimeout = null;
    }
    
    element.textContent = message;
    element.classList.remove('hidden');
    element.className = `p-3 rounded-lg ${
        type === 'success' ? 'bg-green-100 text-green-800' : 
        type === 'info' ? 'bg-blue-100 text-blue-800' :
        'bg-red-100 text-red-800'
    }`;
    
    // Track persistent error messages
    if (persist && type === 'error') {
        persistentErrorMessage = message;
    } else {
        persistentErrorMessage = null;
    }
    
    // Only auto-hide if persist is false (for success/info messages)
    // Error messages should persist until user clicks a button
    if (!persist) {
        persistentMessageTimeout = setTimeout(() => {
            // Only hide if this is still the current message (not overwritten)
            if (element.textContent === message && !persistentErrorMessage) {
                element.classList.add('hidden');
            }
            persistentMessageTimeout = null;
        }, 5000);
    }
    // If persist is true, message stays visible until explicitly hidden
}

