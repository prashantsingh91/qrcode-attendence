// Use centralized config (will be loaded via script tag before this file)
// API_BASE is defined in config.js and available globally
const API_BASE = window.API_BASE || '/api';

const loginSection = document.getElementById('loginSection');
const adminPanel = document.getElementById('adminPanel');
const adminLoginForm = document.getElementById('adminLoginForm');
const loginMessage = document.getElementById('loginMessage');
const adminMessage = document.getElementById('adminMessage');
const usersList = document.getElementById('usersList');
const userCount = document.getElementById('userCount');
const refreshBtn = document.getElementById('refreshBtn');
const logoutBtn = document.getElementById('logoutBtn');

// Class management elements
const usersTab = document.getElementById('usersTab');
const classesTab = document.getElementById('classesTab');
const usersSection = document.getElementById('usersSection');
const classesSection = document.getElementById('classesSection');
const classesList = document.getElementById('classesList');
const classCount = document.getElementById('classCount');
const createClassBtn = document.getElementById('createClassBtn');
const createClassForm = document.getElementById('createClassForm');
const classForm = document.getElementById('classForm');
const cancelCreateClassBtn = document.getElementById('cancelCreateClassBtn');

// Check if already logged in
const adminToken = localStorage.getItem('adminToken');
if (adminToken) {
    showAdminPanel();
    loadUsers();
}

// Tab switching
if (usersTab) {
    usersTab.addEventListener('click', () => {
        showUsersTab();
    });
}

if (classesTab) {
    classesTab.addEventListener('click', () => {
        showClassesTab();
    });
}

// Create class button
if (createClassBtn) {
    createClassBtn.addEventListener('click', () => {
        createClassForm.classList.remove('hidden');
    });
}

// Cancel create class
if (cancelCreateClassBtn) {
    cancelCreateClassBtn.addEventListener('click', () => {
        createClassForm.classList.add('hidden');
        classForm.reset();
    });
}

// Create class form submission
if (classForm) {
    classForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        await createClass();
    });
}

adminLoginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const password = document.getElementById('adminPassword').value;
    
    try {
        const response = await fetch(`${API_BASE}/admin/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ password })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            localStorage.setItem('adminToken', data.access_token);
            showMessage('Login successful!', 'success', loginMessage);
            setTimeout(() => {
                showAdminPanel();
                loadUsers();
            }, 500);
        } else {
            showMessage(data.detail || 'Invalid password', 'error', loginMessage);
        }
    } catch (error) {
        showMessage('Error: ' + error.message, 'error', loginMessage);
    }
});

if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('adminToken');
        showLoginSection();
    });
}

if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
        if (!classesSection.classList.contains('hidden')) {
            loadClasses();
        } else {
            loadUsers();
        }
    });
}

function showLoginSection() {
    loginSection.classList.remove('hidden');
    adminPanel.classList.add('hidden');
}

function showAdminPanel() {
    loginSection.classList.add('hidden');
    adminPanel.classList.remove('hidden');
}

async function loadUsers() {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showLoginSection();
        return;
    }
    
    try {
        showMessage('Loading users...', 'info', adminMessage);
        const response = await fetch(`${API_BASE}/admin/users`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            return;
        }
        
        // Read response body once
        const responseText = await response.text();
        
        if (!response.ok) {
            let errorMessage = 'Failed to load users';
            try {
                // Try to parse as JSON
                const data = JSON.parse(responseText);
                errorMessage = data.detail || errorMessage;
            } catch (e) {
                // If JSON parsing fails, use text as error message
                errorMessage = `Error ${response.status}: ${responseText.substring(0, 100)}`;
            }
            showMessage(errorMessage, 'error', adminMessage);
            return;
        }
        
        // Parse JSON for successful response
        const users = JSON.parse(responseText);
        displayUsers(users);
        userCount.textContent = users.length;
        adminMessage.classList.add('hidden');
    } catch (error) {
        console.error('Error loading users:', error);
        showMessage('Error loading users: ' + error.message, 'error', adminMessage);
    }
}

function displayUsers(users) {
    if (users.length === 0) {
        usersList.innerHTML = '<p class="text-gray-500 text-center py-8">No users registered yet.</p>';
        return;
    }
    
    usersList.innerHTML = users.map(user => {
        // Construct face image URL - face_encoding_path is relative to backend/models
        let faceImageUrl = null;
        if (user.face_encoding_path) {
            const filename = user.face_encoding_path.split('/').pop() || user.face_encoding_path.split('\\').pop();
            // Use same hostname and protocol as API
            const hostname = window.location.hostname;
            const protocol = window.location.protocol;
            
            // If localhost, use port 8005, otherwise use same hostname
            if (hostname === 'localhost' || hostname === '127.0.0.1') {
                faceImageUrl = `${protocol}//${hostname}:8005/models/${filename}`;
            } else if (hostname.includes('.') && !hostname.match(/^\d+\.\d+\.\d+\.\d+$/)) {
                faceImageUrl = `${protocol}//${hostname}/models/${filename}`;
            } else {
                faceImageUrl = `${protocol}//${hostname}:8005/models/${filename}`;
            }
        }
        
        return `
            <div class="border border-gray-300 p-5 hover:shadow-md transition-shadow bg-white">
                <div class="flex flex-col md:flex-row gap-5">
                    <div class="flex-shrink-0">
                        ${faceImageUrl ? `
                            <img src="${faceImageUrl}" alt="Student Photo" 
                                 class="w-32 h-32 object-cover border-2 border-gray-300"
                                 onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'100\' height=\'100\'%3E%3Crect width=\'100\' height=\'100\' fill=\'%23ddd\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' dy=\'.3em\' fill=\'%23999\'%3ENo Image%3C/text%3E%3C/svg%3E'">
                        ` : `
                            <div class="w-32 h-32 bg-gray-200 border-2 border-gray-300 flex items-center justify-center">
                                <span class="text-gray-500 text-xs">No Photo Available</span>
                            </div>
                        `}
                    </div>
                    <div class="flex-grow">
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                            <div>
                                <span class="text-xs font-medium text-gray-600 uppercase tracking-wide">Student ID</span>
                                <p class="font-semibold text-slate-800 mt-1">${user.student_id}</p>
                            </div>
                            <div>
                                <span class="text-xs font-medium text-gray-600 uppercase tracking-wide">Full Name</span>
                                <p class="font-semibold text-slate-800 mt-1">${user.name}</p>
                            </div>
                            <div>
                                <span class="text-xs font-medium text-gray-600 uppercase tracking-wide">Email Address</span>
                                <p class="text-slate-800 mt-1">${user.email}</p>
                            </div>
                            <div>
                                <span class="text-xs font-medium text-gray-600 uppercase tracking-wide">Password Hash</span>
                                <p class="text-xs text-gray-600 font-mono break-all mt-1">${user.password_hash}</p>
                            </div>
                            <div>
                                <span class="text-xs font-medium text-gray-600 uppercase tracking-wide">Registration Date</span>
                                <p class="text-slate-800 mt-1">${new Date(user.created_at).toLocaleString()}</p>
                            </div>
                            <div>
                                <span class="text-xs font-medium text-gray-600 uppercase tracking-wide">Account Status</span>
                                <span class="inline-block mt-1 px-2.5 py-1 text-xs font-medium ${
                                    user.is_active ? 'bg-green-100 text-green-800 border border-green-300' : 'bg-red-100 text-red-800 border border-red-300'
                                }">
                                    ${user.is_active ? 'Active' : 'Inactive'}
                                </span>
                            </div>
                            <div>
                                <span class="text-xs font-medium text-gray-600 uppercase tracking-wide">Attendance Count</span>
                                <p class="font-semibold text-slate-800 mt-1">${user.attendance_count} records</p>
                            </div>
                        </div>
                        <div class="mt-4 pt-4 border-t border-gray-200">
                            <button onclick="deleteUser('${user.student_id}')" 
                                    class="bg-red-700 hover:bg-red-800 text-white font-medium py-2 px-4 text-sm transition-colors duration-200">
                                Remove Student Record
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

async function deleteUser(studentId) {
    if (!confirm(`Are you sure you want to delete user "${studentId}"? This will delete all their attendance records and cannot be undone!`)) {
        return;
    }
    
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showMessage('Not authenticated', 'error', adminMessage);
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/admin/users/${studentId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            return;
        }
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage(data.message || 'User deleted successfully', 'success', adminMessage);
            loadUsers(); // Refresh the list
        } else {
            showMessage(data.detail || 'Failed to delete user', 'error', adminMessage);
        }
    } catch (error) {
        console.error('Error deleting user:', error);
        showMessage('Error deleting user: ' + error.message, 'error', adminMessage);
    }
}

function showMessage(message, type, element) {
    if (!element) return;
    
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

// Tab management functions
function showUsersTab() {
    usersTab.classList.add('text-slate-800', 'border-b-2', 'border-slate-800');
    usersTab.classList.remove('text-gray-600');
    classesTab.classList.remove('text-slate-800', 'border-b-2', 'border-slate-800');
    classesTab.classList.add('text-gray-600');
    usersSection.classList.remove('hidden');
    classesSection.classList.add('hidden');
}

function showClassesTab() {
    classesTab.classList.add('text-slate-800', 'border-b-2', 'border-slate-800');
    classesTab.classList.remove('text-gray-600');
    usersTab.classList.remove('text-slate-800', 'border-b-2', 'border-slate-800');
    usersTab.classList.add('text-gray-600');
    usersSection.classList.add('hidden');
    classesSection.classList.remove('hidden');
    loadClasses();
}

// Load classes
async function loadClasses() {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showLoginSection();
        return;
    }
    
    try {
        showMessage('Loading classes...', 'info', adminMessage);
        const response = await fetch(`${API_BASE}/admin/classes`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            return;
        }
        
        if (!response.ok) {
            const data = await response.json();
            showMessage(data.detail || 'Failed to load classes', 'error', adminMessage);
            return;
        }
        
        const classes = await response.json();
        displayClasses(classes);
        classCount.textContent = classes.length;
        adminMessage.classList.add('hidden');
    } catch (error) {
        console.error('Error loading classes:', error);
        showMessage('Error loading classes: ' + error.message, 'error', adminMessage);
    }
}

// Display classes
function displayClasses(classes) {
    if (!classes || classes.length === 0) {
        classesList.innerHTML = '<p class="text-gray-500 text-center py-8">No classes created yet.</p>';
        return;
    }
    
    classesList.innerHTML = classes.map(cls => {
        const createdDate = new Date(cls.created_at).toLocaleDateString();
        const statusBadge = cls.is_active 
            ? '<span class="px-2 py-1 bg-green-100 text-green-800 text-xs font-medium border border-green-300">Active</span>'
            : '<span class="px-2 py-1 bg-red-100 text-red-800 text-xs font-medium border border-red-300">Inactive</span>';
        const geofenceBadge = cls.geofence_enabled 
            ? '<span class="px-2 py-1 bg-blue-100 text-blue-800 text-xs font-medium border border-blue-300">Geofence ON</span>'
            : '<span class="px-2 py-1 bg-gray-100 text-gray-800 text-xs font-medium border border-gray-300">Geofence OFF</span>';
        
        return `
            <div class="border border-gray-300 p-5 hover:shadow-md transition-shadow bg-white">
                <div class="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
                    <div class="flex-1">
                        <div class="flex items-center gap-3 mb-2">
                            <h3 class="font-semibold text-slate-800 text-lg">${cls.class_name}</h3>
                            ${statusBadge}
                            ${geofenceBadge}
                        </div>
                        <div class="text-xs text-gray-600 mb-2">
                            <span class="font-mono">${cls.class_id}</span>
                        </div>
                        ${cls.description ? `<p class="text-sm text-gray-700 mb-2">${cls.description}</p>` : ''}
                        <div class="text-xs text-gray-500">
                            <span>Created: ${createdDate}</span>
                            <span class="mx-2">•</span>
                            <span>Registered Students: <span class="font-semibold">${cls.registration_count}</span></span>
                            ${cls.geofence_enabled && cls.geofence_latitude && cls.geofence_longitude ? `
                                <span class="mx-2">•</span>
                                <span>Location: ${cls.geofence_latitude.toFixed(6)}, ${cls.geofence_longitude.toFixed(6)}</span>
                                <span class="mx-2">•</span>
                                <span>Radius: ${cls.geofence_radius}m</span>
                            ` : ''}
                        </div>
                    </div>
                    <div class="flex flex-wrap gap-2">
                        <button onclick="openQRModal('${cls.class_id}', '${cls.class_name.replace(/'/g, "\\'")}')" 
                                class="bg-blue-700 hover:bg-blue-800 text-white font-medium py-2 px-4 text-sm transition-colors duration-200">
                            Generate QR Code
                        </button>
                        <button onclick="viewClassAttendance('${cls.class_id}', '${cls.class_name.replace(/'/g, "\\'")}')" 
                                class="bg-green-700 hover:bg-green-800 text-white font-medium py-2 px-4 text-sm transition-colors duration-200">
                            View Attendance
                        </button>
                        <button onclick="openGeofenceModal('${cls.class_id}', '${cls.class_name.replace(/'/g, "\\'")}', ${cls.geofence_enabled || false}, ${cls.geofence_latitude || 'null'}, ${cls.geofence_longitude || 'null'}, ${cls.geofence_radius || 25})" 
                                class="bg-purple-700 hover:bg-purple-800 text-white font-medium py-2 px-4 text-sm transition-colors duration-200">
                            Geofence
                        </button>
                        <button onclick="toggleClassActive('${cls.class_id}')" 
                                class="bg-gray-700 hover:bg-gray-800 text-white font-medium py-2 px-4 text-sm transition-colors duration-200">
                            ${cls.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button onclick="deleteClass('${cls.class_id}')" 
                                class="bg-red-700 hover:bg-red-800 text-white font-medium py-2 px-4 text-sm transition-colors duration-200">
                            Delete
                        </button>
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// Create class
async function createClass() {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showMessage('Not authenticated', 'error', adminMessage);
        return;
    }
    
    const classId = document.getElementById('newClassId').value.trim();
    const className = document.getElementById('newClassName').value.trim();
    const description = document.getElementById('newClassDescription').value.trim();
    
    if (!classId || !className) {
        showMessage('Please fill in Class ID and Class Name', 'error', adminMessage);
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/admin/classes`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({
                class_id: classId,
                class_name: className,
                description: description || null
            })
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            return;
        }
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage(`Class "${className}" created successfully!`, 'success', adminMessage);
            createClassForm.classList.add('hidden');
            classForm.reset();
            loadClasses(); // Refresh the list
        } else {
            showMessage(data.detail || 'Failed to create class', 'error', adminMessage);
        }
    } catch (error) {
        console.error('Error creating class:', error);
        showMessage('Error creating class: ' + error.message, 'error', adminMessage);
    }
}

// Delete class
async function deleteClass(classId) {
    if (!confirm(`Are you sure you want to delete class "${classId}"? This will delete all registrations and cannot be undone!`)) {
        return;
    }
    
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showMessage('Not authenticated', 'error', adminMessage);
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/admin/classes/${encodeURIComponent(classId)}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            return;
        }
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage(data.message || 'Class deleted successfully', 'success', adminMessage);
            loadClasses(); // Refresh the list
        } else {
            showMessage(data.detail || 'Failed to delete class', 'error', adminMessage);
        }
    } catch (error) {
        console.error('Error deleting class:', error);
        showMessage('Error deleting class: ' + error.message, 'error', adminMessage);
    }
}

// Toggle class active status
async function toggleClassActive(classId) {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showMessage('Not authenticated', 'error', adminMessage);
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/admin/classes/${encodeURIComponent(classId)}/toggle-active`, {
            method: 'PATCH',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            return;
        }
        
        const data = await response.json();
        
        if (response.ok) {
            showMessage(`Class ${data.is_active ? 'activated' : 'deactivated'} successfully!`, 'success', adminMessage);
            loadClasses(); // Refresh the list
        } else {
            showMessage(data.detail || 'Failed to toggle class status', 'error', adminMessage);
        }
    } catch (error) {
        console.error('Error toggling class status:', error);
        showMessage('Error toggling class status: ' + error.message, 'error', adminMessage);
    }
}

// QR Code Session Management
let currentQRClassId = null;
let qrRefreshInterval = null;
let qrCountdownInterval = null;

function openQRModal(classId, className) {
    currentQRClassId = classId;
    document.getElementById('qrModalClassId').textContent = classId;
    document.getElementById('qrModalClassName').textContent = className;
    document.getElementById('qrSessionForm').classList.remove('hidden');
    document.getElementById('qrCodeDisplay').classList.add('hidden');
    document.getElementById('qrModal').classList.remove('hidden');
    document.getElementById('qrDurationMinutes').value = '10';
    document.getElementById('qrRefreshInterval').value = '10';
}

function closeQRModal() {
    document.getElementById('qrModal').classList.add('hidden');
    stopQRRefresh();
    currentQRClassId = null;
}

async function startQRSession() {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showMessage('Not authenticated', 'error', document.getElementById('qrModalMessage'));
        return;
    }
    
    const durationMinutes = parseInt(document.getElementById('qrDurationMinutes').value);
    const refreshIntervalSeconds = parseInt(document.getElementById('qrRefreshInterval').value);
    
    if (!durationMinutes || !refreshIntervalSeconds) {
        showMessage('Please enter valid values', 'error', document.getElementById('qrModalMessage'));
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/admin/classes/${encodeURIComponent(currentQRClassId)}/qr/start`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                duration_minutes: durationMinutes,
                refresh_interval_seconds: refreshIntervalSeconds
            })
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            closeQRModal();
            return;
        }
        
        if (!response.ok) {
            const data = await response.json();
            showMessage(data.detail || 'Failed to start QR session', 'error', document.getElementById('qrModalMessage'));
            return;
        }
        
        const qrData = await response.json();
        
        // Show QR code display
        document.getElementById('qrSessionForm').classList.add('hidden');
        document.getElementById('qrCodeDisplay').classList.remove('hidden');
        document.getElementById('qrDisplayClassId').textContent = currentQRClassId;
        document.getElementById('qrDisplayClassName').textContent = qrData.class_name;
        document.getElementById('qrCodeImage').innerHTML = `<img src="${qrData.qr_code_data_url}" alt="QR Code" class="max-w-full h-auto border-2 border-gray-300">`;
        
        const sessionEndsAt = new Date(qrData.session_ends_at);
        document.getElementById('qrSessionEndsAt').textContent = sessionEndsAt.toLocaleString();
        document.getElementById('qrRefreshIntervalDisplay').textContent = refreshIntervalSeconds;
        
        // Start refresh countdown
        startQRRefresh(currentQRClassId, refreshIntervalSeconds);
        
    } catch (error) {
        console.error('Error starting QR session:', error);
        showMessage('Error starting QR session: ' + error.message, 'error', document.getElementById('qrModalMessage'));
    }
}

function startQRRefresh(classId, refreshInterval) {
    stopQRRefresh(); // Clear any existing intervals
    
    let countdown = refreshInterval;
    const countdownElement = document.getElementById('qrRefreshCountdown');
    
    // Update countdown every second
    qrCountdownInterval = setInterval(() => {
        countdown--;
        if (countdownElement) {
            countdownElement.textContent = countdown;
        }
        
        if (countdown <= 0) {
            countdown = refreshInterval;
        }
    }, 1000);
    
    // Refresh QR code
    qrRefreshInterval = setInterval(async () => {
        await refreshQRCode(classId);
        countdown = refreshInterval;
    }, refreshInterval * 1000);
}

function stopQRRefresh() {
    if (qrRefreshInterval) {
        clearInterval(qrRefreshInterval);
        qrRefreshInterval = null;
    }
    if (qrCountdownInterval) {
        clearInterval(qrCountdownInterval);
        qrCountdownInterval = null;
    }
}

async function refreshQRCode(classId) {
    const token = localStorage.getItem('adminToken');
    if (!token) return;
    
    try {
        const response = await fetch(`${API_BASE}/admin/classes/${encodeURIComponent(classId)}/qr`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.ok) {
            const qrData = await response.json();
            document.getElementById('qrCodeImage').innerHTML = `<img src="${qrData.qr_code_data_url}" alt="QR Code" class="max-w-full h-auto border-2 border-gray-300">`;
        }
    } catch (error) {
        console.error('Error refreshing QR code:', error);
    }
}

async function stopQRSession() {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showMessage('Not authenticated', 'error', document.getElementById('qrModalMessage'));
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/admin/classes/${encodeURIComponent(currentQRClassId)}/qr/stop`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            closeQRModal();
            return;
        }
        
        if (!response.ok) {
            const data = await response.json();
            showMessage(data.detail || 'Failed to stop QR session', 'error', document.getElementById('qrModalMessage'));
            return;
        }
        
        stopQRRefresh();
        closeQRModal();
        showMessage('QR session stopped successfully', 'success', adminMessage);
        
    } catch (error) {
        console.error('Error stopping QR session:', error);
        showMessage('Error stopping QR session: ' + error.message, 'error', document.getElementById('qrModalMessage'));
    }
}

// Class Attendance Management
let currentAttendanceClassId = null;
let currentAttendanceClassName = null;
let currentAttendanceRecords = [];

function viewClassAttendance(classId, className) {
    currentAttendanceClassId = classId;
    currentAttendanceClassName = className;
    document.getElementById('attendanceModalClassId').textContent = classId;
    document.getElementById('attendanceModalClassName').textContent = className;
    document.getElementById('attendanceModal').classList.remove('hidden');
    loadClassAttendance(classId);
}

function closeAttendanceModal() {
    document.getElementById('attendanceModal').classList.add('hidden');
    currentAttendanceClassId = null;
    currentAttendanceClassName = null;
    currentAttendanceRecords = [];
}

async function loadClassAttendance(classId) {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showMessage('Not authenticated', 'error', document.getElementById('attendanceModalMessage'));
        return;
    }
    
    const recordsList = document.getElementById('attendanceRecordsList');
    if (recordsList) {
        recordsList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">Loading...</p>';
    }
    
    try {
        const response = await fetch(`${API_BASE}/admin/classes/${encodeURIComponent(classId)}/attendance`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            closeAttendanceModal();
            return;
        }
        
        if (!response.ok) {
            const data = await response.json();
            if (recordsList) {
                recordsList.innerHTML = `<p class="text-sm text-red-600 text-center py-4">${data.detail || 'Failed to load attendance records'}</p>`;
            }
            showMessage(data.detail || 'Failed to load attendance records', 'error', document.getElementById('attendanceModalMessage'));
            return;
        }
        
        const records = await response.json();
        currentAttendanceRecords = records;
        displayAttendanceRecords(records);
        
    } catch (error) {
        console.error('Error loading class attendance:', error);
        if (recordsList) {
            recordsList.innerHTML = '<p class="text-sm text-red-600 text-center py-4">Error loading attendance records. Please try again.</p>';
        }
        showMessage('Error loading attendance records: ' + error.message, 'error', document.getElementById('attendanceModalMessage'));
    }
}

function displayAttendanceRecords(records) {
    const recordsList = document.getElementById('attendanceRecordsList');
    const recordCount = document.getElementById('attendanceRecordCount');
    
    if (!recordsList) return;
    
    if (recordCount) {
        recordCount.textContent = records.length;
    }
    
    if (!records || records.length === 0) {
        recordsList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">No attendance records found for this class.</p>';
        return;
    }
    
    recordsList.innerHTML = records.map(record => {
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
                            <h3 class="font-semibold text-slate-800">${record.student_name || record.student_id}</h3>
                            ${verifiedBadge}
                        </div>
                        <div class="text-xs text-gray-600 space-y-1">
                            <p><span class="font-mono">Student ID: ${record.student_id}</span></p>
                            <p>Date: ${dateStr} at ${timeStr}</p>
                            ${record.confidence_score ? `<p>Confidence: ${record.confidence_score}</p>` : ''}
                        </div>
                    </div>
                    <button onclick="deleteAttendanceRecord(${record.id})" 
                            class="bg-red-700 hover:bg-red-800 text-white font-medium py-2 px-4 text-sm transition-colors duration-200 whitespace-nowrap">
                        Delete Record
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

async function deleteAttendanceRecord(attendanceId) {
    if (!confirm('Are you sure you want to delete this attendance record? This action cannot be undone.')) {
        return;
    }
    
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showMessage('Not authenticated', 'error', document.getElementById('attendanceModalMessage'));
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/admin/attendance/${attendanceId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            closeAttendanceModal();
            return;
        }
        
        if (!response.ok) {
            const data = await response.json();
            showMessage(data.detail || 'Failed to delete attendance record', 'error', document.getElementById('attendanceModalMessage'));
            return;
        }
        
        showMessage('Attendance record deleted successfully', 'success', document.getElementById('attendanceModalMessage'));
        // Reload attendance records
        if (currentAttendanceClassId) {
            loadClassAttendance(currentAttendanceClassId);
        }
        
    } catch (error) {
        console.error('Error deleting attendance record:', error);
        showMessage('Error deleting attendance record: ' + error.message, 'error', document.getElementById('attendanceModalMessage'));
    }
}

async function deleteAllAttendance() {
    if (!confirm(`Are you sure you want to delete ALL attendance records for ${currentAttendanceClassName}? This action cannot be undone.`)) {
        return;
    }
    
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showMessage('Not authenticated', 'error', document.getElementById('attendanceModalMessage'));
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/admin/classes/${encodeURIComponent(currentAttendanceClassId)}/attendance`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            closeAttendanceModal();
            return;
        }
        
        if (!response.ok) {
            const data = await response.json();
            showMessage(data.detail || 'Failed to delete attendance records', 'error', document.getElementById('attendanceModalMessage'));
            return;
        }
        
        const data = await response.json();
        showMessage(data.message || `Successfully deleted ${data.deleted_count || 0} attendance records`, 'success', document.getElementById('attendanceModalMessage'));
        // Reload attendance records (should be empty now)
        if (currentAttendanceClassId) {
            loadClassAttendance(currentAttendanceClassId);
        }
        
    } catch (error) {
        console.error('Error deleting all attendance:', error);
        showMessage('Error deleting attendance records: ' + error.message, 'error', document.getElementById('attendanceModalMessage'));
    }
}

// Geofence Management
let currentGeofenceClassId = null;
let currentGeofenceClassName = null;

function openGeofenceModal(classId, className, enabled, latitude, longitude, radius) {
    currentGeofenceClassId = classId;
    currentGeofenceClassName = className;
    
    document.getElementById('geofenceModalClassId').textContent = classId;
    document.getElementById('geofenceModalClassName').textContent = className;
    document.getElementById('geofenceEnabled').checked = enabled || false;
    document.getElementById('geofenceLatitude').value = latitude || '';
    document.getElementById('geofenceLongitude').value = longitude || '';
    document.getElementById('geofenceRadius').value = radius || 25;
    
    updateGeofenceFormVisibility();
    document.getElementById('geofenceModal').classList.remove('hidden');
}

function closeGeofenceModal() {
    document.getElementById('geofenceModal').classList.add('hidden');
    currentGeofenceClassId = null;
    currentGeofenceClassName = null;
}

function updateGeofenceFormVisibility() {
    const enabled = document.getElementById('geofenceEnabled').checked;
    const locationFields = document.getElementById('geofenceLocationFields');
    if (locationFields) {
        if (enabled) {
            locationFields.classList.remove('hidden');
        } else {
            locationFields.classList.add('hidden');
        }
    }
}

function getCurrentLocation() {
    if (!navigator.geolocation) {
        showMessage('Geolocation is not supported by your browser', 'error', document.getElementById('geofenceModalMessage'));
        return;
    }
    
    const getLocationBtn = document.getElementById('getCurrentLocationBtn');
    if (getLocationBtn) {
        getLocationBtn.disabled = true;
        getLocationBtn.textContent = 'Getting location...';
    }
    
    navigator.geolocation.getCurrentPosition(
        (position) => {
            document.getElementById('geofenceLatitude').value = position.coords.latitude.toFixed(6);
            document.getElementById('geofenceLongitude').value = position.coords.longitude.toFixed(6);
            showMessage('Location captured successfully', 'success', document.getElementById('geofenceModalMessage'));
            if (getLocationBtn) {
                getLocationBtn.disabled = false;
                getLocationBtn.textContent = 'Get My Location';
            }
        },
        (error) => {
            showMessage('Failed to get location: ' + error.message, 'error', document.getElementById('geofenceModalMessage'));
            if (getLocationBtn) {
                getLocationBtn.disabled = false;
                getLocationBtn.textContent = 'Get My Location';
            }
        },
        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 0
        }
    );
}

async function saveGeofence() {
    const token = localStorage.getItem('adminToken');
    if (!token) {
        showMessage('Not authenticated', 'error', document.getElementById('geofenceModalMessage'));
        return;
    }
    
    const enabled = document.getElementById('geofenceEnabled').checked;
    const latitude = document.getElementById('geofenceLatitude').value;
    const longitude = document.getElementById('geofenceLongitude').value;
    const radius = document.getElementById('geofenceRadius').value;
    
    if (enabled) {
        if (!latitude || !longitude) {
            showMessage('Latitude and longitude are required when geofencing is enabled', 'error', document.getElementById('geofenceModalMessage'));
            return;
        }
        
        const lat = parseFloat(latitude);
        const lon = parseFloat(longitude);
        const rad = parseFloat(radius);
        
        if (isNaN(lat) || lat < -90 || lat > 90) {
            showMessage('Latitude must be a number between -90 and 90', 'error', document.getElementById('geofenceModalMessage'));
            return;
        }
        
        if (isNaN(lon) || lon < -180 || lon > 180) {
            showMessage('Longitude must be a number between -180 and 180', 'error', document.getElementById('geofenceModalMessage'));
            return;
        }
        
        if (isNaN(rad) || rad < 5 || rad > 1000) {
            showMessage('Radius must be a number between 5 and 1000 meters', 'error', document.getElementById('geofenceModalMessage'));
            return;
        }
    }
    
    try {
        const response = await fetch(`${API_BASE}/admin/classes/${encodeURIComponent(currentGeofenceClassId)}/geofence`, {
            method: 'PATCH',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                enabled: enabled,
                latitude: enabled ? parseFloat(latitude) : null,
                longitude: enabled ? parseFloat(longitude) : null,
                radius: enabled ? parseFloat(radius) : 25.0
            })
        });
        
        if (response.status === 401) {
            localStorage.removeItem('adminToken');
            showLoginSection();
            showMessage('Session expired. Please login again.', 'error', loginMessage);
            closeGeofenceModal();
            return;
        }
        
        if (!response.ok) {
            const data = await response.json();
            showMessage(data.detail || 'Failed to update geofence settings', 'error', document.getElementById('geofenceModalMessage'));
            return;
        }
        
        const data = await response.json();
        showMessage(data.message || 'Geofence settings updated successfully', 'success', document.getElementById('geofenceModalMessage'));
        
        // Reload classes to show updated geofence status
        setTimeout(() => {
            loadClasses();
            closeGeofenceModal();
        }, 1500);
        
    } catch (error) {
        console.error('Error updating geofence:', error);
        showMessage('Error updating geofence settings: ' + error.message, 'error', document.getElementById('geofenceModalMessage'));
    }
}

// Make functions available globally
window.deleteUser = deleteUser;
window.deleteClass = deleteClass;
window.toggleClassActive = toggleClassActive;
window.openQRModal = openQRModal;
window.closeQRModal = closeQRModal;
window.startQRSession = startQRSession;
window.stopQRSession = stopQRSession;
window.viewClassAttendance = viewClassAttendance;
window.closeAttendanceModal = closeAttendanceModal;
window.deleteAttendanceRecord = deleteAttendanceRecord;
window.deleteAllAttendance = deleteAllAttendance;
window.openGeofenceModal = openGeofenceModal;
window.closeGeofenceModal = closeGeofenceModal;
window.updateGeofenceFormVisibility = updateGeofenceFormVisibility;
window.getCurrentLocation = getCurrentLocation;
window.saveGeofence = saveGeofence;

