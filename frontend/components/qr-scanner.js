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
        console.log('🔐 Attempting login to:', url);
        
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ email, password })
        });
        
        console.log('📡 Login response status:', response.status);
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            const text = await response.text();
            console.error('❌ Failed to parse response:', text);
            showMessage(loginMessage, `Login failed: ${response.status} ${response.statusText}`, 'error');
            return;
        }
        
        if (response.ok) {
            studentToken = data.access_token;
            localStorage.setItem('token', studentToken);
            showMessage(loginMessage, 'Login successful!', 'success');
            setTimeout(() => {
                showScannerSection();
            }, 500);
        } else {
            console.error('❌ Login error:', data);
            showMessage(loginMessage, data.detail || `Login failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('❌ Network error:', error);
        showMessage(loginMessage, `Network error: ${error.message}. Check console for details.`, 'error');
    }
});

// Start QR Scanner
startScannerBtn.addEventListener('click', () => {
    startQRScanner();
});

// Stop QR Scanner
stopScannerBtn.addEventListener('click', () => {
    isProcessingQR = false; // Reset processing flag
    stopQRScanner();
});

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

// Logout
logoutBtn.addEventListener('click', () => {
    studentToken = null;
    localStorage.removeItem('token');
    isProcessingQR = false; // Reset processing flag
    isScannerRunning = false; // Reset scanner flag
    stopQRScanner();
    stopFaceCapture();
    loginSection.classList.remove('hidden');
    scannerSection.classList.add('hidden');
    resetToScanner();
    showMessage(loginMessage, 'Logged out successfully', 'success');
});

function showScannerSection() {
    loginSection.classList.add('hidden');
    scannerSection.classList.remove('hidden');
    updateCurrentTime();
    setInterval(updateCurrentTime, 1000);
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
        if (!html5QrCode || !isScannerRunning) {
            resolve();
            return;
        }
        
        isScannerRunning = false;
        
        html5QrCode.stop().then(() => {
            html5QrCode.clear();
            html5QrCode = null;
            startScannerBtn.classList.remove('hidden');
            stopScannerBtn.classList.add('hidden');
            resolve();
        }).catch((err) => {
            console.error('Error stopping scanner:', err);
            // Clear anyway
            html5QrCode = null;
            startScannerBtn.classList.remove('hidden');
            stopScannerBtn.classList.add('hidden');
            resolve();
        });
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
        
        if (!qrData.lecture_id || !qrData.lecture_name) {
            throw new Error('Invalid QR code format: missing lecture_id or lecture_name');
        }
        
        // Check expiration
        if (qrData.expires_at) {
            const expiresAt = new Date(qrData.expires_at);
            if (isNaN(expiresAt.getTime())) {
                console.warn('Invalid expiration date format');
            } else if (expiresAt < new Date()) {
                expiredWarning.classList.remove('hidden');
                showMessage(message, 'This QR code has expired', 'error');
                return; // Don't proceed if expired
            } else {
                expiredWarning.classList.add('hidden');
            }
        } else {
            expiredWarning.classList.add('hidden');
        }
        
        // Successfully validated
        currentQRData = qrData;
        displayLectureName.textContent = qrData.lecture_name;
        displayLectureId.textContent = qrData.lecture_id;
        
        stopQRScanner();
        qrScannerContainer.classList.add('hidden');
        
        // Show lecture info briefly, then automatically start face capture
        lectureInfo.classList.remove('hidden');
        if (openingCameraMsg) {
            openingCameraMsg.classList.remove('hidden');
        }
        showMessage(message, 'QR code validated! Opening camera...', 'success');
        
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
        video.play();
    })
    .catch((error) => {
        console.error('Error accessing camera:', error);
        showMessage(message, 'Failed to access camera. Please allow camera permissions.', 'error');
        lectureInfo.classList.remove('hidden');
        faceCaptureSection.classList.add('hidden');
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
        
        // Show loading
        showMessage(message, 'Marking attendance...', 'success');
        
        try {
            const formData = new FormData();
            formData.append('file', blob, 'selfie.jpg');
            formData.append('lecture_id', currentQRData.lecture_id);
            formData.append('lecture_name', currentQRData.lecture_name);
            
            const url = `${API_BASE}/attendance`;
            console.log('📝 Marking attendance:', url);
            
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${studentToken}`
                },
                body: formData
            });
            
            console.log('📡 Attendance response status:', response.status);
            
            let data;
            try {
                data = await response.json();
            } catch (e) {
                const text = await response.text();
                console.error('❌ Failed to parse response:', text);
                showMessage(message, `Attendance failed: ${response.status} ${response.statusText}`, 'error');
                lectureInfo.classList.remove('hidden');
                return;
            }
            
            if (response.ok) {
                successMessage.textContent = `Attendance marked successfully for ${currentQRData.lecture_name}!`;
                successSection.classList.remove('hidden');
                lectureInfo.classList.add('hidden');
            } else {
                console.error('❌ Attendance error:', data);
                showMessage(message, data.detail || `Attendance failed: ${response.status}`, 'error');
                lectureInfo.classList.remove('hidden');
            }
        } catch (error) {
            console.error('❌ Network error:', error);
            showMessage(message, `Network error: ${error.message}. Check console for details.`, 'error');
            lectureInfo.classList.remove('hidden');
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
}

function showMessage(element, message, type) {
    element.textContent = message;
    element.classList.remove('hidden');
    element.className = `p-3 rounded-lg ${
        type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
    }`;
    
    setTimeout(() => {
        element.classList.add('hidden');
    }, 5000);
}

