// Use centralized config (will be loaded via script tag before this file)
// API_BASE is defined in config.js and available globally
const API_BASE = window.API_BASE || '/api';

// Elements
const scannerTab = document.getElementById('scannerTab');
const classesTab = document.getElementById('classesTab');
const scannerContent = document.getElementById('scannerContent');
const classesContent = document.getElementById('classesContent');
const myClassesList = document.getElementById('myClassesList');
const availableClassesList = document.getElementById('availableClassesList');
const classesMessage = document.getElementById('classesMessage');
const logoutBtn2 = document.getElementById('logoutBtn2');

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
    if (scannerTab && classesTab) {
        scannerTab.addEventListener('click', () => {
            showScannerTab();
        });
        
        classesTab.addEventListener('click', () => {
            showClassesTab();
        });
    }
    
    // Logout button in classes section
    if (logoutBtn2) {
        logoutBtn2.addEventListener('click', () => {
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

function showScannerTab() {
    const historyTab = document.getElementById('historyTab');
    const historyContent = document.getElementById('historyContent');
    
    if (scannerTab && classesTab && scannerContent && classesContent) {
        scannerTab.classList.add('text-slate-800', 'border-b-2', 'border-slate-800');
        scannerTab.classList.remove('text-gray-600');
        classesTab.classList.remove('text-slate-800', 'border-b-2', 'border-slate-800');
        classesTab.classList.add('text-gray-600');
        if (historyTab) {
            historyTab.classList.remove('text-slate-800', 'border-b-2', 'border-slate-800');
            historyTab.classList.add('text-gray-600');
        }
        scannerContent.classList.remove('hidden');
        classesContent.classList.add('hidden');
        if (historyContent) {
            historyContent.classList.add('hidden');
        }
    }
}

function showClassesTab() {
    const historyTab = document.getElementById('historyTab');
    const historyContent = document.getElementById('historyContent');
    
    if (scannerTab && classesTab && scannerContent && classesContent) {
        classesTab.classList.add('text-slate-800', 'border-b-2', 'border-slate-800');
        classesTab.classList.remove('text-gray-600');
        scannerTab.classList.remove('text-slate-800', 'border-b-2', 'border-slate-800');
        scannerTab.classList.add('text-gray-600');
        if (historyTab) {
            historyTab.classList.remove('text-slate-800', 'border-b-2', 'border-slate-800');
            historyTab.classList.add('text-gray-600');
        }
        scannerContent.classList.add('hidden');
        classesContent.classList.remove('hidden');
        if (historyContent) {
            historyContent.classList.add('hidden');
        }
        
        // Refresh token before loading
        if (typeof window !== 'undefined' && window.getStudentToken) {
            studentToken = window.getStudentToken();
        } else {
            studentToken = localStorage.getItem('token');
        }
        
        // Reset loading state
        if (myClassesList) {
            myClassesList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">Loading...</p>';
        }
        if (availableClassesList) {
            availableClassesList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">Loading...</p>';
        }
        
        loadClasses();
    }
}

// Load classes
async function loadClasses() {
    // Get token from global or localStorage
    if (!studentToken) {
        if (typeof window !== 'undefined' && window.getStudentToken) {
            studentToken = window.getStudentToken();
        } else {
            studentToken = localStorage.getItem('token');
        }
    }
    
    if (!studentToken) {
        showMessage(classesMessage, 'Please login first', 'error');
        return;
    }
    
    await Promise.all([loadMyClasses(), loadAvailableClasses()]);
}

// Load my registered classes
async function loadMyClasses() {
    // Refresh token before making request
    if (!studentToken) {
        if (typeof window !== 'undefined' && window.getStudentToken) {
            studentToken = window.getStudentToken();
        } else {
            studentToken = localStorage.getItem('token');
        }
    }
    
    if (!studentToken) {
        if (myClassesList) {
            myClassesList.innerHTML = '<p class="text-sm text-gray-500 text-center py-4">Please login to view your classes.</p>';
        }
        return;
    }
    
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
            if (typeof window !== 'undefined' && window.setStudentToken) {
                window.setStudentToken(null);
            }
            if (myClassesList) {
                myClassesList.innerHTML = '<p class="text-sm text-red-600 text-center py-4">Session expired. Please refresh the page and login again.</p>';
            }
            showMessage(classesMessage, 'Session expired. Please login again.', 'error');
            return;
        }
        
        if (!response.ok) {
            let errorMessage = 'Failed to load registered classes';
            try {
                const data = await response.json();
                errorMessage = data.detail || errorMessage;
            } catch (e) {
                const text = await response.text();
                errorMessage = `Error ${response.status}: ${text.substring(0, 100)}`;
            }
            if (myClassesList) {
                myClassesList.innerHTML = `<p class="text-sm text-red-600 text-center py-4">${errorMessage}</p>`;
            }
            showMessage(classesMessage, errorMessage, 'error');
            return;
        }
        
        const myClasses = await response.json();
        displayMyClasses(myClasses);
    } catch (error) {
        console.error('Error loading my classes:', error);
        if (myClassesList) {
            myClassesList.innerHTML = '<p class="text-sm text-red-600 text-center py-4">Error loading registered classes. Please try again.</p>';
        }
        showMessage(classesMessage, 'Error loading registered classes: ' + error.message, 'error');
    }
}

// Load available classes
async function loadAvailableClasses() {
    // Refresh token before making request
    if (!studentToken) {
        if (typeof window !== 'undefined' && window.getStudentToken) {
            studentToken = window.getStudentToken();
        } else {
            studentToken = localStorage.getItem('token');
        }
    }
    
    try {
        const response = await fetch(`${API_BASE}/classes`, {
            method: 'GET',
            headers: studentToken ? {
                'Authorization': `Bearer ${studentToken}`
            } : {}
        });
        
        if (!response.ok) {
            let errorMessage = 'Failed to load available classes';
            try {
                const data = await response.json();
                errorMessage = data.detail || errorMessage;
            } catch (e) {
                const text = await response.text();
                errorMessage = `Error ${response.status}: ${text.substring(0, 100)}`;
            }
            if (availableClassesList) {
                availableClassesList.innerHTML = `<p class="text-sm text-red-600 text-center py-4">${errorMessage}</p>`;
            }
            showMessage(classesMessage, errorMessage, 'error');
            return;
        }
        
        const classes = await response.json();
        displayAvailableClasses(classes);
    } catch (error) {
        console.error('Error loading available classes:', error);
        if (availableClassesList) {
            availableClassesList.innerHTML = '<p class="text-sm text-red-600 text-center py-4">Error loading available classes. Please try again.</p>';
        }
        showMessage(classesMessage, 'Error loading available classes: ' + error.message, 'error');
    }
}

// Display my registered classes
function displayMyClasses(classes) {
    if (!myClassesList) return;
    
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
    if (!availableClassesList) return;
    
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
    // Get token from global or localStorage
    if (!studentToken) {
        if (typeof window !== 'undefined' && window.getStudentToken) {
            studentToken = window.getStudentToken();
        } else {
            studentToken = localStorage.getItem('token');
        }
    }
    
    if (!studentToken) {
        showMessage(classesMessage, 'Please login first', 'error');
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
            showMessage(classesMessage, 'Session expired. Please login again.', 'error');
            return;
        }
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            const text = await response.text();
            console.error('Failed to parse response:', text);
            showMessage(classesMessage, `Registration failed: ${response.status}`, 'error');
            return;
        }
        
        if (response.ok) {
            showMessage(classesMessage, `Successfully registered for ${data.class_name}!`, 'success');
            // Reload classes
            setTimeout(() => {
                loadClasses();
            }, 1000);
        } else {
            showMessage(classesMessage, data.detail || `Registration failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('Error registering for class:', error);
        showMessage(classesMessage, 'Error registering for class: ' + error.message, 'error');
    }
}

// Unregister from a class
async function unregisterClass(classId) {
    // Get token from global or localStorage
    if (!studentToken) {
        if (typeof window !== 'undefined' && window.getStudentToken) {
            studentToken = window.getStudentToken();
        } else {
            studentToken = localStorage.getItem('token');
        }
    }
    
    if (!studentToken) {
        showMessage(classesMessage, 'Please login first', 'error');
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
            showMessage(classesMessage, 'Session expired. Please login again.', 'error');
            return;
        }
        
        let data;
        try {
            data = await response.json();
        } catch (e) {
            const text = await response.text();
            console.error('Failed to parse response:', text);
            showMessage(classesMessage, `Unregistration failed: ${response.status}`, 'error');
            return;
        }
        
        if (response.ok) {
            showMessage(classesMessage, 'Successfully unregistered from class!', 'success');
            // Reload classes
            setTimeout(() => {
                loadClasses();
            }, 1000);
        } else {
            showMessage(classesMessage, data.detail || `Unregistration failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('Error unregistering from class:', error);
        showMessage(classesMessage, 'Error unregistering from class: ' + error.message, 'error');
    }
}

// Make functions globally available for onclick handlers
window.registerClass = registerClass;
window.unregisterClass = unregisterClass;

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

