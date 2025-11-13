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
let currentStudentId = null;

const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const preview = document.getElementById('preview');
const startCameraBtn = document.getElementById('startCamera');
const captureBtn = document.getElementById('captureBtn');
const attendanceForm = document.getElementById('attendanceForm');
const messageDiv = document.getElementById('message');
const attendanceHistory = document.getElementById('attendanceHistory');
const historyList = document.getElementById('historyList');
const studentIdInput = document.getElementById('studentId');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');

// Load student info if logged in
async function loadCurrentStudent() {
    const token = localStorage.getItem('token');
    if (!token) {
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/me?token=${encodeURIComponent(token)}`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.ok) {
            const student = await response.json();
            currentStudentId = student.student_id;
            
            // Hide Student ID field when logged in and show student info instead
            const studentIdContainer = studentIdInput ? studentIdInput.closest('div') : null;
            if (studentIdContainer) {
                // Hide the input field
                studentIdContainer.style.display = 'none';
                
                // Create a display element showing student info
                const studentInfoDiv = document.createElement('div');
                studentInfoDiv.className = 'bg-blue-50 border border-blue-200 rounded-lg p-3 mb-4';
                studentInfoDiv.innerHTML = `
                    <div class="flex items-center justify-between">
                        <div>
                            <p class="text-sm font-medium text-gray-700">Student ID: <span class="text-blue-600 font-semibold">${student.student_id}</span></p>
                            <p class="text-xs text-gray-500 mt-1">Logged in as ${student.name}</p>
                        </div>
                    </div>
                `;
                // Insert before the form (or after the title)
                const form = document.getElementById('attendanceForm');
                if (form && form.parentNode) {
                    form.parentNode.insertBefore(studentInfoDiv, form);
                }
            }
            
            // Load attendance history
            loadAttendanceHistory(student.student_id);
        } else {
            // Token might be invalid, clear it
            localStorage.removeItem('token');
        }
    } catch (error) {
        console.error('Error loading student info:', error);
        // Don't show error to user, just continue without auto-fill
    }
}

// Load student info on page load
loadCurrentStudent();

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

attendanceForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    if (!capturedImage) {
        showMessage('Please capture your selfie first', 'error');
        return;
    }
    
    const studentId = studentIdInput ? studentIdInput.value.trim() : '';
    const token = localStorage.getItem('token');
    
    // Use currentStudentId if available (from logged in user)
    const finalStudentId = studentId || currentStudentId;
    
    if (!finalStudentId && !token) {
        showMessage('Please enter Student ID or login first', 'error');
        return;
    }
    
    // Disable submit button to prevent double submission
    const submitBtn = document.getElementById('submitBtn') || attendanceForm.querySelector('button[type="submit"]');
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Processing...';
    }
    
    const formData = new FormData();
    if (finalStudentId) {
        formData.append('student_id', finalStudentId);
    }
    if (token) {
        formData.append('token', token);
    }
    
    const blob = await dataURLtoBlob(capturedImage);
    formData.append('file', blob, 'attendance.jpg');
    
    try {
        console.log('Sending attendance request...');
        const response = await fetch(`${API_BASE}/attendance`, {
            method: 'POST',
            body: formData
        });
        
        console.log('Response status:', response.status);
        
        let data;
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
            data = await response.json();
        } else {
            const text = await response.text();
            console.error('Non-JSON response:', text);
            showMessage('Server error: ' + text.substring(0, 100), 'error');
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = 'Mark Attendance';
            }
            return;
        }
        
        console.log('Response data:', data);
        
        if (response.ok) {
            const recordedStudentId = finalStudentId || data.student_id;
            showMessage(`Attendance marked successfully! Confidence: ${data.confidence_score || 'N/A'}`, 'success');
            capturedImage = null;
            preview.innerHTML = '<p class="text-gray-500">Camera preview will appear here</p>';
            
            if (recordedStudentId) {
                loadAttendanceHistory(recordedStudentId);
            }
        } else {
            const errorMsg = data.detail || data.message || 'Attendance marking failed';
            console.error('Error response:', errorMsg);
            showMessage(errorMsg, 'error');
        }
    } catch (error) {
        console.error('Fetch error:', error);
        showMessage('Error: ' + error.message, 'error');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Mark Attendance';
        }
    }
});

async function loadAttendanceHistory(studentId) {
    if (!studentId) {
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/attendance/${studentId}`);
        if (response.ok) {
            const history = await response.json();
            displayHistory(history);
        }
    } catch (error) {
        console.error('Error loading history:', error);
    }
}

function displayHistory(history) {
    if (history.length === 0) {
        attendanceHistory.classList.add('hidden');
        return;
    }
    
    attendanceHistory.classList.remove('hidden');
    historyList.innerHTML = history.map(record => `
        <div class="bg-gray-50 p-3 rounded-lg">
            <div class="flex justify-between items-center">
                <span class="text-sm font-medium">${new Date(record.timestamp).toLocaleString()}</span>
                <span class="text-xs px-2 py-1 rounded ${
                    record.verified ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                }">
                    ${record.verified ? 'Verified' : 'Failed'}
                </span>
            </div>
            ${record.confidence_score ? `<p class="text-xs text-gray-600 mt-1">Confidence: ${record.confidence_score}</p>` : ''}
        </div>
    `).join('');
}

// Clear history button handler
if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', async () => {
        if (!currentStudentId) {
            const studentId = studentIdInput ? studentIdInput.value.trim() : '';
            if (!studentId) {
                showMessage('Student ID is required to clear history', 'error');
                return;
            }
            currentStudentId = studentId;
        }
        
        // Confirm before clearing
        if (!confirm('Are you sure you want to clear all attendance history? This action cannot be undone.')) {
            return;
        }
        
        const token = localStorage.getItem('token');
        
        try {
            const url = `${API_BASE}/attendance/${currentStudentId}`;
            const options = {
                method: 'DELETE',
                headers: {}
            };
            
            if (token) {
                options.headers['Authorization'] = `Bearer ${token}`;
            }
            
            const response = await fetch(url, options);
            
            if (response.ok) {
                const result = await response.json();
                showMessage(result.message || 'Attendance history cleared successfully', 'success');
                // Clear the history display
                historyList.innerHTML = '';
                attendanceHistory.classList.add('hidden');
            } else {
                const data = await response.json();
                showMessage(data.detail || 'Failed to clear history', 'error');
            }
        } catch (error) {
            console.error('Error clearing history:', error);
            showMessage('Error clearing history: ' + error.message, 'error');
        }
    });
}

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
    if (!messageDiv) {
        console.error('Message div not found!');
        alert(message); // Fallback to alert
        return;
    }
    
    messageDiv.textContent = message;
    messageDiv.classList.remove('hidden');
    messageDiv.className = `p-3 rounded-lg ${
        type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
    }`;
    
    // Scroll to message
    messageDiv.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    
    setTimeout(() => {
        if (messageDiv) {
            messageDiv.classList.add('hidden');
        }
    }, 8000); // Increased timeout to 8 seconds
}

