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

// Check if already logged in
const adminToken = localStorage.getItem('adminToken');
if (adminToken) {
    showAdminPanel();
    loadUsers();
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
        loadUsers();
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
        
        if (!response.ok) {
            const data = await response.json();
            showMessage(data.detail || 'Failed to load users', 'error', adminMessage);
            return;
        }
        
        const users = await response.json();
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
            
            // If localhost, use port 8000, otherwise use same hostname
            if (hostname === 'localhost' || hostname === '127.0.0.1') {
                faceImageUrl = `${protocol}//${hostname}:8000/models/${filename}`;
            } else if (hostname.includes('.') && !hostname.match(/^\d+\.\d+\.\d+\.\d+$/)) {
                faceImageUrl = `${protocol}//${hostname}/models/${filename}`;
            } else {
                faceImageUrl = `${protocol}//${hostname}:8000/models/${filename}`;
            }
        }
        
        return `
            <div class="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                <div class="flex flex-col md:flex-row gap-4">
                    <div class="flex-shrink-0">
                        ${faceImageUrl ? `
                            <img src="${faceImageUrl}" alt="Face" 
                                 class="w-32 h-32 object-cover rounded-lg border border-gray-300"
                                 onerror="this.src='data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'100\' height=\'100\'%3E%3Crect width=\'100\' height=\'100\' fill=\'%23ddd\'/%3E%3Ctext x=\'50%25\' y=\'50%25\' text-anchor=\'middle\' dy=\'.3em\' fill=\'%23999\'%3ENo Image%3C/text%3E%3C/svg%3E'">
                        ` : `
                            <div class="w-32 h-32 bg-gray-200 rounded-lg flex items-center justify-center">
                                <span class="text-gray-400 text-xs">No Photo</span>
                            </div>
                        `}
                    </div>
                    <div class="flex-grow">
                        <div class="grid grid-cols-1 md:grid-cols-2 gap-2 mb-3">
                            <div>
                                <span class="text-xs text-gray-500">Student ID:</span>
                                <p class="font-semibold text-gray-800">${user.student_id}</p>
                            </div>
                            <div>
                                <span class="text-xs text-gray-500">Name:</span>
                                <p class="font-semibold text-gray-800">${user.name}</p>
                            </div>
                            <div>
                                <span class="text-xs text-gray-500">Email:</span>
                                <p class="text-gray-800">${user.email}</p>
                            </div>
                            <div>
                                <span class="text-xs text-gray-500">Password Hash:</span>
                                <p class="text-xs text-gray-600 font-mono break-all">${user.password_hash}</p>
                            </div>
                            <div>
                                <span class="text-xs text-gray-500">Registered:</span>
                                <p class="text-gray-800">${new Date(user.created_at).toLocaleString()}</p>
                            </div>
                            <div>
                                <span class="text-xs text-gray-500">Status:</span>
                                <span class="px-2 py-1 rounded text-xs ${
                                    user.is_active ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                                }">
                                    ${user.is_active ? 'Active' : 'Inactive'}
                                </span>
                            </div>
                            <div>
                                <span class="text-xs text-gray-500">Attendance Records:</span>
                                <p class="font-semibold text-gray-800">${user.attendance_count}</p>
                            </div>
                        </div>
                        <div class="mt-3">
                            <button onclick="deleteUser('${user.student_id}')" 
                                    class="bg-red-600 hover:bg-red-700 text-white font-semibold py-2 px-4 rounded-lg transition duration-200 text-sm">
                                Delete User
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

// Make deleteUser available globally
window.deleteUser = deleteUser;

