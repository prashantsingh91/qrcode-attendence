// Configuration for API endpoints
// Auto-detects based on environment or uses environment variables

function getApiBase() {
    // Check if API_BASE is set in environment (for deployment)
    if (typeof window !== 'undefined' && window.API_BASE) {
        return window.API_BASE;
    }
    
    // Check localStorage for manual override (useful for testing)
    const storedApiBase = localStorage.getItem('API_BASE');
    if (storedApiBase) {
        return storedApiBase;
    }
    
    // Auto-detect based on current hostname
    const hostname = window.location.hostname;
    const protocol = window.location.protocol;
    const port = window.location.port;
    
    // If localhost, use localhost with port 8005
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
        return `${protocol}//${hostname}:8005/api`;
    }
    
    // Check if it's a Cloudflare tunnel URL (contains .trycloudflare.com)
    if (hostname.includes('trycloudflare.com') || hostname.includes('cloudflare')) {
        // Cloudflare tunnel - API is served from same origin
        return `${protocol}//${hostname}/api`;
    }
    
    // For any domain (not IP), use same protocol/hostname
    // API is served from same server, so use same origin
    if (hostname.includes('.') && !hostname.match(/^\d+\.\d+\.\d+\.\d+$/)) {
        // Domain name - use same protocol/hostname (no port needed for HTTPS)
        return `${protocol}//${hostname}/api`;
    }
    
    // Otherwise use the current hostname with port 8005 (IP address)
    return `${protocol}//${hostname}:8005/api`;
}

// Export for use in other modules
const API_BASE = getApiBase();

// Make it available globally
if (typeof window !== 'undefined') {
    window.API_BASE = API_BASE;
    window.getApiBase = getApiBase; // Allow manual override
}

// Log for debugging
console.log('Current location:', window.location.href);
console.log('API Base URL:', API_BASE);
console.log('To override API base URL, set: localStorage.setItem("API_BASE", "https://your-api-url.com/api")');
