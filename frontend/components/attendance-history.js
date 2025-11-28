// Use centralized config (will be loaded via script tag before this file)
// API_BASE is defined in config.js and available globally
const API_BASE = window.API_BASE || '/api';

// Elements
const historyTab = document.getElementById('historyTab');
const historyContent = document.getElementById('historyContent');
const attendanceHistoryList = document.getElementById('attendanceHistoryList');
const historyMessage = document.getElementById('historyMessage');
const logoutBtn3 = document.getElementById('logoutBtn3');

let studentToken = null;

// Initialize
window.addEventListener('DOMContentLoaded', () => {
    // Get token from global or localStorage
    if (typeof window !== 'undefined' && window.getStudentToken) {
        studentToken = window.getStudentToken();
    } else {
        const storedToken = localStorage.getItem('token');
        if (storedToken) {
            studentToken = storedToken;
        }
    }
    
    // Tab switching
    if (historyTab) {
        historyTab.addEventListener('click', () => {
            showHistoryTab();
        });
    }
    
    // Logout button in history section
    if (logoutBtn3) {
        logoutBtn3.addEventListener('click', () => {
            if (window.logoutStudent) {
                window.logoutStudent();
            } else {
                // Fallback logout
                studentToken = null;
                localStorage.removeItem('token');
                window.location.href = 'index.html';
            }
        });
    }
});

function showHistoryTab() {
    // Get all tab elements
    const scannerTab = document.getElementById('scannerTab');
    const classesTab = document.getElementById('classesTab');
    const scannerContent = document.getElementById('scannerContent');
    const classesContent = document.getElementById('classesContent');
    
    if (scannerTab && classesTab && historyTab && scannerContent && classesContent && historyContent) {
        // Update tab styles
        historyTab.classList.add('text-slate-800', 'border-b-2', 'border-slate-800');
        historyTab.classList.remove('text-gray-600');
        scannerTab.classList.remove('text-slate-800', 'border-b-2', 'border-slate-800');
        scannerTab.classList.add('text-gray-600');
        classesTab.classList.remove('text-slate-800', 'border-b-2', 'border-slate-800');
        classesTab.classList.add('text-gray-600');
        
        // Show/hide content sections
        scannerContent.classList.add('hidden');
        classesContent.classList.add('hidden');
        historyContent.classList.remove('hidden');
        
        // Load attendance history
        loadAttendanceHistory();
    }
}

// Load attendance history
async function loadAttendanceHistory() {
    // Refresh token before making request
    if (!studentToken) {
        if (typeof window !== 'undefined' && window.getStudentToken) {
            studentToken = window.getStudentToken();
        } else {
            studentToken = localStorage.getItem('token');
        }
    }
    
    if (!studentToken) {
        if (attendanceHistoryList) {
            attendanceHistoryList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">Please login to view your attendance history.</p>';
        }
        return;
    }
    
    if (attendanceHistoryList) {
        attendanceHistoryList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">Loading...</p>';
    }
    
    try {
        const response = await fetch(`${API_BASE}/student/my-attendance`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${studentToken}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('token');
            studentToken = null;
            if (typeof window !== 'undefined' && window.setStudentToken) {
                window.setStudentToken(null);
            }
            if (attendanceHistoryList) {
                attendanceHistoryList.innerHTML = '<p class="text-sm text-red-600 text-center py-4">Session expired. Please refresh the page and login again.</p>';
            }
            showMessage(historyMessage, 'Session expired. Please login again.', 'error');
            return;
        }
        
        if (!response.ok) {
            let errorMessage = 'Failed to load attendance history';
            try {
                const data = await response.json();
                errorMessage = data.detail || errorMessage;
            } catch (e) {
                const text = await response.text();
                errorMessage = `Error ${response.status}: ${text.substring(0, 100)}`;
            }
            if (attendanceHistoryList) {
                attendanceHistoryList.innerHTML = `<p class="text-sm text-red-600 text-center py-4">${errorMessage}</p>`;
            }
            showMessage(historyMessage, errorMessage, 'error');
            return;
        }
        
        const history = await response.json();
        displayAttendanceHistory(history);
    } catch (error) {
        console.error('Error loading attendance history:', error);
        if (attendanceHistoryList) {
            attendanceHistoryList.innerHTML = '<p class="text-sm text-red-600 text-center py-4">Error loading attendance history. Please try again.</p>';
        }
        showMessage(historyMessage, 'Error loading attendance history: ' + error.message, 'error');
    }
}

// Display attendance history
function displayAttendanceHistory(history) {
    if (!attendanceHistoryList) return;
    
    if (!history || history.length === 0) {
        attendanceHistoryList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">No attendance records found.</p>';
        return;
    }
    
    attendanceHistoryList.innerHTML = history.map(record => {
        const timestamp = new Date(record.timestamp);
        const dateStr = timestamp.toLocaleDateString();
        const timeStr = timestamp.toLocaleTimeString();
        const verifiedBadge = record.verified 
            ? '<span class="px-2 py-1 bg-green-100 text-green-800 text-xs font-medium border border-green-300 rounded">Verified</span>'
            : '<span class="px-2 py-1 bg-red-100 text-red-800 text-xs font-medium border border-red-300 rounded">Failed</span>';
        
        return `
            <div class="border border-gray-300 p-4 bg-white hover:bg-gray-50 transition-colors">
                <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div class="flex-1">
                        <div class="flex items-center gap-3 mb-2">
                            <h3 class="font-semibold text-slate-800">${record.lecture_name || record.class_name || 'Attendance'}</h3>
                            ${verifiedBadge}
                        </div>
                        <div class="text-xs text-gray-600 space-y-1">
                            ${record.lecture_id || record.class_id ? `
                                <p><span class="font-mono">${record.lecture_id || record.class_id}</span></p>
                            ` : ''}
                            <p>Date: ${dateStr} at ${timeStr}</p>
                            ${record.confidence_score ? `<p>Confidence: ${record.confidence_score}</p>` : ''}
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

function showMessage(element, message, type) {
    if (!element) return;
    
    element.textContent = message;
    element.classList.remove('hidden');
    
    // Set colors based on type
    element.className = 'p-3 text-sm rounded-lg';
    if (type === 'success') {
        element.classList.add('bg-green-100', 'text-green-800', 'border', 'border-green-300');
    } else if (type === 'error') {
        element.classList.add('bg-red-100', 'text-red-800', 'border', 'border-red-300');
    } else if (type === 'info') {
        element.classList.add('bg-blue-100', 'text-blue-800', 'border', 'border-blue-300');
    } else {
        element.classList.add('bg-gray-100', 'text-gray-800', 'border', 'border-gray-300');
    }
    
    // Auto-hide after 5 seconds
    setTimeout(() => {
        element.classList.add('hidden');
    }, 5000);
}

