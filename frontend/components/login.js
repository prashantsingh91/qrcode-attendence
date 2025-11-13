// Use centralized config (will be loaded via script tag before this file)
// API_BASE is defined in config.js and available globally
const API_BASE = window.API_BASE || '/api';

const loginForm = document.getElementById('loginForm');
const messageDiv = document.getElementById('message');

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
            showMessage(`Login failed: ${response.status} ${response.statusText}`, 'error');
            return;
        }
        
        if (response.ok) {
            localStorage.setItem('token', data.access_token);
            showMessage('Login successful! Redirecting...', 'success');
            setTimeout(() => {
                window.location.href = 'scan-attendance.html';
            }, 1500);
        } else {
            console.error('❌ Login error:', data);
            showMessage(data.detail || `Login failed: ${response.status}`, 'error');
        }
    } catch (error) {
        console.error('❌ Network error:', error);
        showMessage(`Network error: ${error.message}. Check console for details.`, 'error');
    }
});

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

