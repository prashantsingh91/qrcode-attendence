// Use centralized config (will be loaded via script tag before this file)
// API_BASE is defined in config.js and available globally
const API_BASE = window.API_BASE || '/api';

const loginSection = document.getElementById('loginSection');
const qrGeneratorPanel = document.getElementById('qrGeneratorPanel');
const adminLoginForm = document.getElementById('adminLoginForm');
const loginMessage = document.getElementById('loginMessage');
const adminMessage = document.getElementById('adminMessage');
const qrGeneratorForm = document.getElementById('qrGeneratorForm');
const qrCodeDisplay = document.getElementById('qrCodeDisplay');
const qrCodeImage = document.getElementById('qrCodeImage');
const displayLectureName = document.getElementById('displayLectureName');
const displayLectureId = document.getElementById('displayLectureId');
const expiresAtDisplay = document.getElementById('expiresAtDisplay');
const downloadBtn = document.getElementById('downloadBtn');
const generateNewBtn = document.getElementById('generateNewBtn');
const logoutBtn = document.getElementById('logoutBtn');
const refreshTimer = document.getElementById('refreshTimer');
const timerCountdown = document.getElementById('timerCountdown');
const attendanceListSection = document.getElementById('attendanceListSection');
const attendanceList = document.getElementById('attendanceList');
const attendanceCount = document.getElementById('attendanceCount');

let adminToken = null;
let currentQRDataUrl = null;
let refreshTimerInterval = null;
let currentFormData = null; // Store form data for auto-refresh
let currentLectureId = null; // Store current lecture ID for attendance fetching
let attendanceRefreshInterval = null; // Interval for refreshing attendance list

// Check if admin is already logged in
window.addEventListener('DOMContentLoaded', () => {
    const storedToken = localStorage.getItem('adminToken');
    if (storedToken) {
        adminToken = storedToken;
        showQRGeneratorPanel();
    }
});

// Admin login
adminLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const password = document.getElementById('adminPassword').value;
    
    try {
        const url = `${API_BASE}/admin/login`;
        console.log('Attempting admin login to:', url);
        
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ password })
        });
        
        console.log('Admin login response status:', response.status);
        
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
            adminToken = data.access_token;
            localStorage.setItem('adminToken', adminToken);
            showMessage(loginMessage, 'Login successful!', 'success');
            setTimeout(() => {
                showQRGeneratorPanel();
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

// Generate QR Code
qrGeneratorForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const lectureId = document.getElementById('lectureId').value.trim();
    const lectureName = document.getElementById('lectureName').value.trim();
    const expiresIn = parseInt(document.getElementById('expiresIn').value) || null;
    
    if (!lectureId || !lectureName) {
        showMessage(adminMessage, 'Please fill in all required fields', 'error');
        return;
    }
    
    try {
        const url = `${API_BASE}/admin/qr/generate`;
        console.log('📝 Generating QR code:', url);
        
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify({
                lecture_id: lectureId,
                lecture_name: lectureName,
                expires_in_minutes: expiresIn
            })
        });
        
        console.log('QR generation response status:', response.status);
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            const text = await response.text();
            console.error('Failed to parse response:', text);
            showMessage(adminMessage, `QR generation failed: ${response.status} ${response.statusText}`, 'error');
            return;
        }
        
        if (response.ok) {
            // Store form data for auto-refresh
            currentFormData = {
                lecture_id: lectureId,
                lecture_name: lectureName,
                expires_in_minutes: expiresIn
            };
            
            // Store current lecture ID for attendance fetching
            currentLectureId = lectureId;
            
            // Update QR code display
            updateQRCodeDisplay(data);
            
            // Show attendance section
            attendanceListSection.classList.remove('hidden');
            
            // Start auto-refresh timer
            startAutoRefreshTimer();
            
            // Start attendance refresh interval
            startAttendanceRefresh();
            
            // Load initial attendance
            loadAttendance();
            
            // Show success message
            showMessage(adminMessage, 'QR code generated successfully! QR code will auto-refresh every 10 seconds.', 'success');
        } else {
            console.error('QR generation error:', data);
            showMessage(adminMessage, data.detail || `QR generation failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('Network error:', error);
        showMessage(adminMessage, `Network error: ${error.message}. Check console for details.`, 'error');
    }
});

// Download QR Code
downloadBtn.addEventListener('click', () => {
    if (!currentQRDataUrl) return;
    
    // Create a temporary link element
    const link = document.createElement('a');
    link.href = currentQRDataUrl;
    link.download = `qr-code-${displayLectureId.textContent}-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showMessage(adminMessage, 'QR code downloaded!', 'success');
});

// Generate New QR Code
generateNewBtn.addEventListener('click', () => {
    stopAutoRefreshTimer();
    stopAttendanceRefresh();
    qrCodeDisplay.classList.add('hidden');
    attendanceListSection.classList.add('hidden');
    qrGeneratorForm.classList.remove('hidden');
    qrGeneratorForm.reset();
    currentQRDataUrl = null;
    currentFormData = null;
    currentLectureId = null;
});

// Logout
logoutBtn.addEventListener('click', () => {
    stopAutoRefreshTimer();
    stopAttendanceRefresh();
    adminToken = null;
    localStorage.removeItem('adminToken');
    loginSection.classList.remove('hidden');
    qrGeneratorPanel.classList.add('hidden');
    qrCodeDisplay.classList.add('hidden');
    attendanceListSection.classList.add('hidden');
    qrGeneratorForm.classList.remove('hidden');
    qrGeneratorForm.reset();
    currentQRDataUrl = null;
    currentFormData = null;
    currentLectureId = null;
    showMessage(loginMessage, 'Logged out successfully', 'success');
});

function showQRGeneratorPanel() {
    loginSection.classList.add('hidden');
    qrGeneratorPanel.classList.remove('hidden');
}

function updateQRCodeDisplay(data) {
    currentQRDataUrl = data.qr_code_data_url;
    qrCodeImage.src = data.qr_code_data_url;
    displayLectureName.textContent = data.lecture_name;
    displayLectureId.textContent = data.lecture_id;
    
    // Display QR code data for debugging
    const qrCodeDataDisplay = document.getElementById('qrCodeDataDisplay');
    if (qrCodeDataDisplay && data.qr_data) {
        try {
            const formattedData = JSON.stringify(JSON.parse(data.qr_data), null, 2);
            qrCodeDataDisplay.textContent = formattedData;
        } catch (e) {
            qrCodeDataDisplay.textContent = data.qr_data;
        }
    }
    
    if (data.expires_at) {
        const expiresAt = new Date(data.expires_at);
        expiresAtDisplay.textContent = `Expires at: ${expiresAt.toLocaleString()}`;
    } else {
        expiresAtDisplay.textContent = 'No expiration';
    }
    
    qrCodeDisplay.classList.remove('hidden');
    qrGeneratorForm.classList.add('hidden');
}

function startAutoRefreshTimer() {
    // Clear any existing timer
    stopAutoRefreshTimer();
    
    // Show timer
    if (refreshTimer) {
        refreshTimer.classList.remove('hidden');
    }
    
    let secondsRemaining = 10;
    
    // Update countdown immediately
    if (timerCountdown) {
        timerCountdown.textContent = secondsRemaining;
    }
    
    // Start countdown
    refreshTimerInterval = setInterval(() => {
        secondsRemaining--;
        
        if (timerCountdown) {
            timerCountdown.textContent = secondsRemaining;
            
            // Change color when getting close to refresh
            if (secondsRemaining <= 3) {
                refreshTimer.classList.remove('bg-blue-100', 'text-blue-800');
                refreshTimer.classList.add('bg-orange-100', 'text-orange-800');
            } else {
                refreshTimer.classList.remove('bg-orange-100', 'text-orange-800');
                refreshTimer.classList.add('bg-blue-100', 'text-blue-800');
            }
        }
        
        if (secondsRemaining <= 0) {
            stopAutoRefreshTimer();
            autoRefreshQRCode();
        }
    }, 1000);
}

function stopAutoRefreshTimer() {
    if (refreshTimerInterval) {
        clearInterval(refreshTimerInterval);
        refreshTimerInterval = null;
    }
    
    // Reset timer display
    if (timerCountdown) {
        timerCountdown.textContent = '10';
    }
    
    if (refreshTimer) {
        refreshTimer.classList.add('hidden');
        refreshTimer.classList.remove('bg-orange-100', 'text-orange-800');
        refreshTimer.classList.add('bg-blue-100', 'text-blue-800');
    }
}

async function autoRefreshQRCode() {
    if (!currentFormData || !adminToken) {
        console.error('Cannot auto-refresh: missing form data or token');
        return;
    }
    
    try {
        const url = `${API_BASE}/admin/qr/generate`;
        console.log('Auto-refreshing QR code:', url);
        
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify({
                lecture_id: currentFormData.lecture_id,
                lecture_name: currentFormData.lecture_name,
                expires_in_minutes: currentFormData.expires_in_minutes
            })
        });
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            const text = await response.text();
            console.error('Failed to parse response:', text);
            return;
        }
        
        if (response.ok) {
            // Update display
            updateQRCodeDisplay(data);
            
            // Restart timer
            startAutoRefreshTimer();
            
            // Also refresh attendance list
            loadAttendance();
        }
    } catch (error) {
        console.error('Network error during auto-refresh:', error);
    }
}

// Load attendance for current lecture
async function loadAttendance() {
    if (!currentLectureId || !adminToken) {
        return;
    }
    
    try {
        const url = `${API_BASE}/admin/lecture/${encodeURIComponent(currentLectureId)}/attendance`;
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${adminToken}`
            }
        });
        
        if (response.status === 401) {
            // Token expired
            localStorage.removeItem('adminToken');
            adminToken = null;
            showQRGeneratorPanel();
            showMessage(loginMessage, 'Session expired. Please login again.', 'error');
            return;
        }
        
        if (!response.ok) {
            console.error('Failed to load attendance:', response.status);
            return;
        }
        
        const attendanceRecords = await response.json();
        displayAttendance(attendanceRecords);
    } catch (error) {
        console.error('Error loading attendance:', error);
    }
}

// Display attendance records
function displayAttendance(records) {
    if (!records || records.length === 0) {
        attendanceList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">No attendance records yet</p>';
        attendanceCount.textContent = '0 students';
        return;
    }
    
    attendanceCount.textContent = `${records.length} ${records.length === 1 ? 'student' : 'students'}`;
    
    attendanceList.innerHTML = records.map(record => {
        const timestamp = new Date(record.timestamp);
        const timeStr = timestamp.toLocaleString();
        const verifiedBadge = record.verified 
            ? '<span class="px-2 py-1 bg-green-100 text-green-800 text-xs font-medium border border-green-300">Verified</span>'
            : '<span class="px-2 py-1 bg-yellow-100 text-yellow-800 text-xs font-medium border border-yellow-300">Pending</span>';
        
        return `
            <div class="border border-gray-200 p-3 bg-gray-50 hover:bg-gray-100 transition-colors">
                <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                    <div class="flex-1">
                        <div class="flex items-center gap-2 mb-1">
                            <span class="font-semibold text-slate-800">${record.student_name}</span>
                            ${verifiedBadge}
                        </div>
                        <div class="text-xs text-gray-600">
                            <span class="font-mono">${record.student_id}</span>
                            <span class="mx-2">•</span>
                            <span>${timeStr}</span>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// Start attendance refresh interval (every 10 seconds)
function startAttendanceRefresh() {
    stopAttendanceRefresh(); // Clear any existing interval
    attendanceRefreshInterval = setInterval(() => {
        loadAttendance();
    }, 10000); // Refresh every 10 seconds
}

// Stop attendance refresh interval
function stopAttendanceRefresh() {
    if (attendanceRefreshInterval) {
        clearInterval(attendanceRefreshInterval);
        attendanceRefreshInterval = null;
    }
}

function showMessage(element, message, type) {
    element.textContent = message;
    element.classList.remove('hidden');
    element.className = `p-3 rounded-lg ${
        type === 'success' ? 'bg-green-100 text-green-800' : 
        type === 'error' ? 'bg-red-100 text-red-800' : 
        'bg-blue-100 text-blue-800'
    }`;
    
    if (type !== 'info') {
        setTimeout(() => {
            element.classList.add('hidden');
        }, 5000);
    }
}

