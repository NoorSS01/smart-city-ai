// DOM Elements
const video = document.getElementById('camera-preview');
const canvas = document.getElementById('photo-canvas');
const ctx = canvas.getContext('2d');
const captureBtn = document.getElementById('capture-btn');
const retakeBtn = document.getElementById('retake-btn');
const acceptBtn = document.getElementById('accept-btn');
const submitBtn = document.getElementById('submit-btn');
const descriptionInput = document.getElementById('description-input');
const locationText = document.getElementById('location-text');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingText = document.getElementById('loading-text');

// Sections
const cameraSection = document.getElementById('camera-section');
const previewSection = document.getElementById('preview-section');
const submitSection = document.getElementById('submit-section');

// State
let currentStream = null;
let currentCoords = null;
let imageBlob = null;
let reportId = null;

// Initialize
async function init() {
    startCamera();
    getLocation();
    reportId = crypto.randomUUID();
}

// Camera Logic
async function startCamera() {
    try {
        currentStream = await navigator.mediaDevices.getUserMedia({ 
            video: { facingMode: 'environment' }, 
            audio: false 
        });
        video.srcObject = currentStream;
    } catch (err) {
        alert("Camera error: Please ensure camera permissions are granted. This app requires live camera access.");
        console.error(err);
    }
}

function stopCamera() {
    if (currentStream) {
        currentStream.getTracks().forEach(track => track.stop());
    }
}

captureBtn.addEventListener('click', () => {
    // Set canvas dimensions to match video stream
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    
    stopCamera();
    cameraSection.style.display = 'none';
    previewSection.style.display = 'flex';
    previewSection.style.flexDirection = 'column';
});

retakeBtn.addEventListener('click', () => {
    previewSection.style.display = 'none';
    cameraSection.style.display = 'block';
    startCamera();
});

acceptBtn.addEventListener('click', () => {
    applyWatermark();
    
    // Convert to target Blob
    canvas.toBlob((blob) => {
        imageBlob = blob;
        previewSection.style.display = 'none';
        submitSection.style.display = 'flex';
        submitSection.style.flexDirection = 'column';
    }, 'image/jpeg', 0.85);
});

// Watermarking
function applyWatermark() {
    const timestamp = new Date().toISOString();
    const locStr = currentCoords ? `${currentCoords.latitude.toFixed(6)}, ${currentCoords.longitude.toFixed(6)}` : "Location Unknown";
    
    ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
    ctx.fillRect(0, canvas.height - 80, canvas.width, 80);
    
    ctx.fillStyle = "white";
    ctx.font = "16px sans-serif";
    ctx.fillText(`Report ID: ${reportId}`, 10, canvas.height - 60);
    ctx.fillText(`Time: ${timestamp}`, 10, canvas.height - 40);
    ctx.fillText(`Loc: ${locStr}`, 10, canvas.height - 20);
    ctx.fillText("Captured via Smart City AI Reporter", canvas.width - 280, canvas.height - 20);
}

// Geolocation
function getLocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                currentCoords = pos.coords;
                locationText.textContent = `${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`;
                submitBtn.disabled = false;
            },
            (err) => {
                locationText.textContent = "Location access denied.";
                alert("Location permission is required to submit a report.");
            },
            { enableHighAccuracy: true }
        );
    } else {
        locationText.textContent = "Geolocation not supported.";
    }
}

// Submission Flow
submitBtn.addEventListener('click', async () => {
    if (!currentCoords || !imageBlob) return;
    
    try {
        showLoading("Requesting secure upload link...");
        
        // 1. Get Pre-Signed URL
        const urlRes = await fetch(`${CONFIG.API_BASE_URL}/upload-url`);
        const { upload_url, image_key } = await urlRes.json();
        
        showLoading("Uploading image...");
        
        // 2. Upload to S3
        await fetch(upload_url, {
            method: 'PUT',
            body: imageBlob,
            headers: { 'Content-Type': 'image/jpeg' }
        });
        
        showLoading("Analyzing image via AI...");
        
        // 3. Submit Report
        const reportRes = await fetch(`${CONFIG.API_BASE_URL}/report-issue`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                report_id: reportId,
                image_key: image_key,
                latitude: currentCoords.latitude,
                longitude: currentCoords.longitude,
                description: descriptionInput.value
            })
        });
        
        const result = await reportRes.json();
        hideLoading();
        
        if (!reportRes.ok) {
            if (reportRes.status === 422) {
                alert(`AI Validation: ${result.message}\n\nTechnical Details: ${result.diagnostics || 'None'}`);
                // Move back to camera
                submitSection.style.display = 'none';
                cameraSection.style.display = 'block';
                startCamera();
                return;
            }
            throw new Error(result.message || "Submission failed");
        }
        
        // 4. Handle Success (v2.0 uses PENDING_EMAIL status)
        const displayIssueType = (result.issue_type || "issue").replace('_', ' ');
        
        // Generate mailto link locally if server didn't provide one (legacy support)
        const petitionBody = result.petitionBody || `Dear City Officials,\n\nI am reporting a ${displayIssueType} located at ${currentCoords.latitude}, ${currentCoords.longitude}.\n\nAI Summary: ${result.summary || 'Image analyzed and confirmed.'}\n\nDescription: ${descriptionInput.value || 'No additional description provided.'}\n\nThank you,\nA Concerned Citizen`;
        const departmentEmail = result.department_email || "city_admin@smartcity.gov";

        const mailtoLink = `mailto:${departmentEmail}?subject=Smart City Petition: ${displayIssueType}&body=${encodeURIComponent(petitionBody)}`;
        
        // Show Success UI and offer to open email
        submitSection.innerHTML = `
            <div class="glass-card" style="text-align: center; animation: fadeIn 0.8s ease-out;">
                <div style="width: 64px; height: 64px; background: rgba(16, 185, 129, 0.1); border-radius: 50%; display: flex; align-items: center; justify-content: center; margin: 0 auto 1.5rem;">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
                </div>
                <h2 style="color: var(--accent); margin-bottom: 0.5rem;">Report Received!</h2>
                <p style="color: var(--text-secondary); margin-bottom: 1.5rem;">The AI identified this as <strong style="color: white; text-transform: capitalize;">${displayIssueType}</strong>. Current status: <span class="badge badge-pending">PENDING BATCH</span>.</p>
                
                <div style="display: flex; flex-direction: column; gap: 0.75rem;">
                    <button class="btn btn-primary full-width" onclick="window.location.href='${mailtoLink}'">
                        Open Email to Confirm Petition
                    </button>
                    <button class="btn btn-secondary full-width" onclick="window.location.reload()">
                        Submit Another Report
                    </button>
                </div>
            </div>
        `;
        
    } catch (err) {
        console.error(err);
        hideLoading();
        alert("An error occurred during submission. See console.");
    }
});

function showLoading(msg) {
    loadingText.textContent = msg;
    loadingOverlay.style.display = 'flex';
}
function hideLoading() {
    loadingOverlay.style.display = 'none';
}

// Navigation logic
if (window.location.hash === '#info') {
    showGuide();
}

document.getElementById('tab-info')?.addEventListener('click', (e) => {
    e.preventDefault();
    showGuide();
});

function showGuide() {
    alert('🌐 SmartCity AI | Citizen Guide\n\n1. Capture: Take a clear photo of the infrastructure issue.\n2. Analyze: Our AI identifies the category (Pothole, Graffiti, etc.).\n3. Confirm: Review and add description.\n4. Route: Your report is automatically sent to the correct city department.');
}

// Boot
init();
