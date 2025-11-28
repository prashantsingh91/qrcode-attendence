// Use centralized config (will be loaded via script tag before this file)
// API_BASE is defined in config.js and available globally
const API_BASE = window.API_BASE || '/api';

const loginSection = document.getElementById('loginSection');
const classesSection = document.getElementById('classesSection');
const loginForm = document.getElementById('loginForm');
const loginMessage = document.getElementById('loginMessage');
const message = document.getElementById('message');
const myClassesList = document.getElementById('myClassesList');
const availableClassesList = document.getElementById('availableClassesList');
const logoutBtn = document.getElementById('logoutBtn');

let studentToken = null;

// Check if student is already logged in
window.addEventListener('DOMContentLoaded', () => {
    const storedToken = localStorage.getItem('token');
    if (storedToken) {
        studentToken = storedToken;
        showClassesSection();
        loadClasses();
    }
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
            showMessage(loginMessage, 'Login successful!', 'success');
            setTimeout(() => {
                showClassesSection();
                loadClasses();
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

// Logout
logoutBtn.addEventListener('click', () => {
    studentToken = null;
    localStorage.removeItem('token');
    loginSection.classList.remove('hidden');
    classesSection.classList.add('hidden');
    showMessage(loginMessage, 'Logged out successfully', 'success');
});

function showClassesSection() {
    loginSection.classList.add('hidden');
    classesSection.classList.remove('hidden');
}

// Load classes
async function loadClasses() {
    await Promise.all([loadMyClasses(), loadAvailableClasses()]);
}

// Load my registered classes
async function loadMyClasses() {
    if (!studentToken) return;
    
    try {
        const response = await fetch(`${API_BASE}/student/my-classes`, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${studentToken}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('token');
            studentToken = null;
            showClassesSection();
            showMessage(loginMessage, 'Session expired. Please login again.', 'error');
            return;
        }
        
        if (!response.ok) {
            const data = await response.json();
            showMessage(message, data.detail || 'Failed to load registered classes', 'error');
            return;
        }
        
        const myClasses = await response.json();
        displayMyClasses(myClasses);
    } catch (error) {
        console.error('Error loading my classes:', error);
        showMessage(message, 'Error loading registered classes: ' + error.message, 'error');
    }
}

// Load available classes
async function loadAvailableClasses() {
    try {
        const response = await fetch(`${API_BASE}/classes`, {
            method: 'GET',
            headers: studentToken ? {
                'Authorization': `Bearer ${studentToken}`
            } : {}
        });
        
        if (!response.ok) {
            const data = await response.json();
            showMessage(message, data.detail || 'Failed to load available classes', 'error');
            return;
        }
        
        const classes = await response.json();
        displayAvailableClasses(classes);
    } catch (error) {
        console.error('Error loading available classes:', error);
        showMessage(message, 'Error loading available classes: ' + error.message, 'error');
    }
}

// Display my registered classes
function displayMyClasses(classes) {
    if (!classes || classes.length === 0) {
        myClassesList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">You are not registered for any classes yet.</p>';
        return;
    }
    
    myClassesList.innerHTML = classes.map(cls => {
        const registeredDate = new Date(cls.registered_at).toLocaleDateString();
        return `
            <div class="border border-gray-300 p-4 bg-gray-50 hover:bg-gray-100 transition-colors">
                <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div class="flex-1">
                        <h3 class="font-semibold text-slate-800 mb-1">${cls.class_name}</h3>
                        <div class="text-xs text-gray-600">
                            <span class="font-mono">${cls.class_id}</span>
                            <span class="mx-2">•</span>
                            <span>Registered: ${registeredDate}</span>
                        </div>
                    </div>
                    <button onclick="unregisterClass('${cls.class_id}')" 
                            class="bg-red-700 hover:bg-red-800 text-white font-medium py-2 px-4 text-sm transition-colors duration-200 whitespace-nowrap">
                        Unregister
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

// Display available classes
function displayAvailableClasses(classes) {
    if (!classes || classes.length === 0) {
        availableClassesList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">No classes available at this time.</p>';
        return;
    }
    
    // Filter out already registered classes
    const unregisteredClasses = classes.filter(cls => !cls.is_registered);
    
    if (unregisteredClasses.length === 0) {
        availableClassesList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">You are registered for all available classes.</p>';
        return;
    }
    
    availableClassesList.innerHTML = unregisteredClasses.map(cls => {
        const description = cls.description || 'No description available';
        return `
            <div class="border border-gray-300 p-4 bg-white hover:bg-gray-50 transition-colors">
                <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div class="flex-1">
                        <h3 class="font-semibold text-slate-800 mb-1">${cls.class_name}</h3>
                        <div class="text-xs text-gray-600 mb-2">
                            <span class="font-mono">${cls.class_id}</span>
                        </div>
                        <p class="text-sm text-gray-600">${description}</p>
                    </div>
                    <button onclick="registerClass('${cls.class_id}')" 
                            class="bg-slate-800 hover:bg-slate-900 text-white font-medium py-2 px-4 text-sm transition-colors duration-200 whitespace-nowrap">
                        Register
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

// Register for a class
async function registerClass(classId) {
    if (!studentToken) {
        showMessage(message, 'Please login first', 'error');
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/classes/${encodeURIComponent(classId)}/register`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${studentToken}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('token');
            studentToken = null;
            showClassesSection();
            showMessage(loginMessage, 'Session expired. Please login again.', 'error');
            return;
        }
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            const text = await response.text();
            console.error('Failed to parse response:', text);
            showMessage(message, `Registration failed: ${response.status}`, 'error');
            return;
        }
        
        if (response.ok) {
            showMessage(message, `Successfully registered for ${data.class_name}!`, 'success');
            // Reload classes
            setTimeout(() => {
                loadClasses();
            }, 1000);
        } else {
            showMessage(message, data.detail || `Registration failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('Error registering for class:', error);
        showMessage(message, 'Error registering for class: ' + error.message, 'error');
    }
}

// Unregister from a class
async function unregisterClass(classId) {
    if (!studentToken) {
        showMessage(message, 'Please login first', 'error');
        return;
    }
    
    if (!confirm('Are you sure you want to unregister from this class?')) {
        return;
    }
    
    try {
        const response = await fetch(`${API_BASE}/classes/${encodeURIComponent(classId)}/unregister`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${studentToken}`
            }
        });
        
        if (response.status === 401) {
            localStorage.removeItem('token');
            studentToken = null;
            showClassesSection();
            showMessage(loginMessage, 'Session expired. Please login again.', 'error');
            return;
        }
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            const text = await response.text();
            console.error('Failed to parse response:', text);
            showMessage(message, `Unregistration failed: ${response.status}`, 'error');
            return;
        }
        
        if (response.ok) {
            showMessage(message, 'Successfully unregistered from class!', 'success');
            // Reload classes
            setTimeout(() => {
                loadClasses();
            }, 1000);
        } else {
            showMessage(message, data.detail || `Unregistration failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('Error unregistering from class:', error);
        showMessage(message, 'Error unregistering from class: ' + error.message, 'error');
    }
}

// Make functions globally available for onclick handlers
window.registerClass = registerClass;
window.unregisterClass = unregisterClass;

function showMessage(element, message, type) {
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

