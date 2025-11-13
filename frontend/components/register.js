// Use centralized config (will be loaded via script tag before this file)
// API_BASE is defined in config.js and available globally
const API_BASE = window.API_BASE || '/api';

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
            return Promise.reject(new Error('getUserMedia is not supported in this browser'));
        }
        
        return new Promise(function(resolve, reject) {
            getUserMedia.call(navigator, constraints, resolve, reject);
        });
    };
}

let stream = null;
let capturedImage = null;

const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const preview = document.getElementById('preview');
const startCameraBtn = document.getElementById('startCamera');
const captureBtn = document.getElementById('captureBtn');
const registerForm = document.getElementById('registerForm');
const messageDiv = document.getElementById('message');

startCameraBtn.addEventListener('click', async () => {
    try {
        // Use the polyfilled getUserMedia
        stream = await navigator.mediaDevices.getUserMedia({
            video: { 
                facingMode: 'user',
                width: { ideal: 1280 },
                height: { ideal: 720 }
            },
            audio: false
        });
        
        // Set video source
        if (video.srcObject !== undefined) {
            video.srcObject = stream;
        } else {
            // Fallback for older browsers
            video.src = window.URL.createObjectURL(stream);
        }
        
        video.classList.remove('hidden');
        preview.classList.add('hidden');
        startCameraBtn.disabled = true;
        captureBtn.disabled = false;
        
        // Play video to start preview
        video.play().catch(err => {
            console.error('Error playing video:', err);
        });
    } catch (error) {
        let errorMsg = 'Error accessing camera: ';
        if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
            errorMsg += 'Camera permission denied. Please allow camera access in your browser settings and ensure you are using HTTPS (or localhost).';
        } else if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
            errorMsg += 'No camera found. Please ensure your device has a camera.';
        } else if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
            errorMsg += 'Camera is already in use by another application.';
        } else if (error.message && error.message.includes('not supported')) {
            errorMsg += 'Camera access requires HTTPS. Please access via HTTPS or use localhost.';
        } else {
            errorMsg += error.message || 'Unknown error occurred';
        }
        showMessage(errorMsg, 'error');
        console.error('Camera error:', error);
    }
});

captureBtn.addEventListener('click', () => {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);
    
    capturedImage = canvas.toDataURL('image/jpeg');
    
    const img = document.createElement('img');
    img.src = capturedImage;
    img.className = 'w-full h-64 object-cover rounded-lg';
    preview.innerHTML = '';
    preview.appendChild(img);
    preview.classList.remove('hidden');
    video.classList.add('hidden');
    
    if (stream) {
        stream.getTracks().forEach(track => track.stop());
        stream = null;
    }
    
    startCameraBtn.disabled = false;
    captureBtn.disabled = true;
});

registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    if (!capturedImage) {
        showMessage('Please capture your selfie first', 'error');
        return;
    }
    
    const formData = new FormData();
    formData.append('student_id', document.getElementById('studentId').value);
    formData.append('name', document.getElementById('name').value);
    formData.append('email', document.getElementById('email').value);
    formData.append('password', document.getElementById('password').value);
    
    const blob = await dataURLtoBlob(capturedImage);
    formData.append('file', blob, 'selfie.jpg');
    
    try {
        const url = `${API_BASE}/register`;
        console.log('📝 Attempting registration to:', url);
        
        const response = await fetch(url, {
            method: 'POST',
            body: formData
        });
        
        console.log('📡 Registration response status:', response.status);
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            const text = await response.text();
            console.error('❌ Failed to parse response:', text);
            showMessage(`Registration failed: ${response.status} ${response.statusText}`, 'error');
            return;
        }
        
        if (response.ok) {
            showMessage('Registration successful! Redirecting to login...', 'success');
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 2000);
        } else {
            console.error('❌ Registration error:', data);
            showMessage(data.detail || `Registration failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('❌ Network error:', error);
        showMessage(`Network error: ${error.message}. Check console for details.`, 'error');
    }
});

function dataURLtoBlob(dataurl) {
    const arr = dataurl.split(',');
    const mime = arr[0].match(/:(.*?);/)[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while (n--) {
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], { type: mime });
}

function showMessage(message, type) {
    messageDiv.textContent = message;
    messageDiv.classList.remove('hidden');
    messageDiv.className = `p-3 rounded-lg ${
        type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
    }`;
    
    setTimeout(() => {
        messageDiv.classList.add('hidden');
    }, 5000);
}

