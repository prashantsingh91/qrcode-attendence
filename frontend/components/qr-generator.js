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

let adminToken = null;
let currentQRDataUrl = null;
let refreshTimerInterval = null;
let currentFormData = null; // Store form data for auto-refresh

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
        console.log('🔐 Attempting admin login to:', url);
        
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ password })
        });
        
        console.log('📡 Admin login response status:', response.status);
        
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
            adminToken = data.access_token;
            localStorage.setItem('adminToken', adminToken);
            showMessage(loginMessage, 'Login successful!', 'success');
            setTimeout(() => {
                showQRGeneratorPanel();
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
        
        console.log('📡 QR generation response status:', response.status);
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            const text = await response.text();
            console.error('❌ Failed to parse response:', text);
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
            
            // Update QR code display
            updateQRCodeDisplay(data);
            
            // Start auto-refresh timer
            startAutoRefreshTimer();
            
            // Show success message
            showMessage(adminMessage, 'QR code generated successfully! QR code will auto-refresh every 10 seconds.', 'success');
        } else {
            console.error('❌ QR generation error:', data);
            showMessage(adminMessage, data.detail || `QR generation failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('❌ Network error:', error);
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
    qrCodeDisplay.classList.add('hidden');
    qrGeneratorForm.classList.remove('hidden');
    qrGeneratorForm.reset();
    currentQRDataUrl = null;
    currentFormData = null;
});

// Logout
logoutBtn.addEventListener('click', () => {
    stopAutoRefreshTimer();
    adminToken = null;
    localStorage.removeItem('adminToken');
    loginSection.classList.remove('hidden');
    qrGeneratorPanel.classList.add('hidden');
    qrCodeDisplay.classList.add('hidden');
    qrGeneratorForm.classList.remove('hidden');
    qrGeneratorForm.reset();
    currentQRDataUrl = null;
    currentFormData = null;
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
    
    // Show refreshing message
    if (adminMessage) {
        showMessage(adminMessage, 'Auto-refreshing QR code...', 'info');
    }
    
    try {
        const url = `${API_BASE}/admin/qr/generate`;
        console.log('🔄 Auto-refreshing QR code:', url);
        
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
            console.error('❌ Failed to parse response:', text);
            showMessage(adminMessage, `Auto-refresh failed: ${response.status} ${response.statusText}`, 'error');
            return;
        }
        
        if (response.ok) {
            // Update display
            updateQRCodeDisplay(data);
            
            // Restart timer
            startAutoRefreshTimer();
            
            showMessage(adminMessage, 'QR code refreshed successfully!', 'success');
        } else {
            console.error('❌ QR auto-refresh error:', data);
            showMessage(adminMessage, data.detail || `Auto-refresh failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('❌ Network error during auto-refresh:', error);
        showMessage(adminMessage, `Auto-refresh error: ${error.message}`, 'error');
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

