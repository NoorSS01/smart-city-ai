// DOM Elements
const tabDashboard = document.getElementById('tab-dashboard');
const tabDepartments = document.getElementById('tab-departments');
const viewDashboard = document.getElementById('view-dashboard');
const viewDepartments = document.getElementById('view-departments');

// Tabs Logic
tabDashboard.addEventListener('click', () => {
    tabDashboard.classList.add('active');
    tabDepartments.classList.remove('active');
    viewDashboard.classList.add('active');
    viewDepartments.classList.remove('active');
    loadIssues();
});

tabDepartments.addEventListener('click', () => {
    tabDepartments.classList.add('active');
    tabDashboard.classList.remove('active');
    viewDepartments.classList.add('active');
    viewDashboard.classList.remove('active');
    loadDepartments();
});

// Load Issues
async function loadIssues() {
    const tbody = document.querySelector('#issues-table tbody');
    tbody.innerHTML = '<tr><td colspan="6">Loading issues...</td></tr>';
    
    try {
        const res = await fetch(`${CONFIG.API_BASE_URL}/issues`);
        const issues = await res.json();
        
        tbody.innerHTML = '';
        if (issues.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6">No issues reported yet.</td></tr>';
            return;
        }

        issues.forEach(item => {
            const tr = document.createElement('tr');
            
            // Format confidence score
            const conf = item.confidence_score ? `${Math.round(item.confidence_score * 100)}%` : 'N/A';
            
            // Format badge
            let badgeClass = 'badge-reported';
            const status = (item.status || '').toUpperCase();
            if (status === 'PENDING_REVIEW' || status === 'FAILED_AI') badgeClass = 'badge-pending';
            if (status === 'DUPLICATE') badgeClass = 'badge-duplicate';
            if (status === 'RESOLVED' || status === 'IN_PROGRESS') badgeClass = 'badge-success';

            const mapsLink = `https://www.google.com/maps/search/?api=1&query=${item.latitude},${item.longitude}`;
            const imageURL = `https://${CONFIG.UPLOAD_BUCKET_NAME || 'smart-city-reports-312224902193-us-east-1'}.s3.amazonaws.com/${item.image_key}`;

            tr.innerHTML = `
                <td>
                    <a href="${imageURL}" target="_blank" class="table-image-link">
                        <img src="${imageURL}" alt="Issue">
                    </a>
                </td>
                <td style="font-weight: 600; text-transform: capitalize;">${(item.issue_type || '').replace('_', ' ')}</td>
                <td style="font-family: monospace; color: var(--primary);">${conf}</td>
                <td><span class="badge ${badgeClass}">${item.status}</span></td>
                <td style="color: var(--text-secondary); font-size: 0.8125rem;">${new Date(item.timestamp).toLocaleDateString()}</td>
                <td>
                    <a href="${mapsLink}" target="_blank" class="status-pill" style="text-decoration: none; color: var(--text-primary);">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                        Map
                    </a>
                </td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.error(err);
        tbody.innerHTML = '<tr><td colspan="6" style="color:red;">Error loading issues.</td></tr>';
    }
}

// Manage Departments Flow
async function loadDepartments() {
    const tbody = document.querySelector('#depts-table tbody');
    tbody.innerHTML = '<tr><td colspan="3">Loading mappings...</td></tr>';
    
    try {
        const res = await fetch(`${CONFIG.API_BASE_URL}/departments`);
        const depts = await res.json();
        
        tbody.innerHTML = '';
        if (depts.length === 0) {
            tbody.innerHTML = '<tr><td colspan="3">No departments configured.</td></tr>';
            return;
        }

        depts.forEach(d => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="font-family: monospace;">${d.issue_type}</td>
                <td>${d.department_name}</td>
                <td><a href="mailto:${d.department_email}">${d.department_email}</a></td>
            `;
            tbody.appendChild(tr);
        });
    } catch (err) {
        console.error(err);
        tbody.innerHTML = '<tr><td colspan="3" style="color:red;">Error loading departments.</td></tr>';
    }
}

document.getElementById('save-dept-btn').addEventListener('click', async () => {
    const issueType = document.getElementById('dept-issue-type').value.trim();
    const deptName = document.getElementById('dept-name').value.trim();
    const deptEmail = document.getElementById('dept-email').value.trim();
    
    if (!issueType || !deptName || !deptEmail) {
        alert("Please fill out all fields.");
        return;
    }
    
    const btn = document.getElementById('save-dept-btn');
    btn.disabled = true;
    btn.textContent = "Saving...";
    
    try {
        const res = await fetch(`${CONFIG.API_BASE_URL}/departments`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ issue_type: issueType, department_name: deptName, department_email: deptEmail })
        });
        
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.message || `Server returned ${res.status}`);
        }
        
        document.getElementById('dept-issue-type').value = '';
        document.getElementById('dept-name').value = '';
        document.getElementById('dept-email').value = '';
        
        const msg = document.getElementById('dept-msg');
        msg.style.display = 'block';
        setTimeout(() => msg.style.display = 'none', 3000);
        
        loadDepartments();
    } catch(err) {
        console.error(err);
        alert("Error saving mapping.");
    } finally {
        btn.disabled = false;
        btn.textContent = "Save Mapping";
    }
});

// Boot check
if (tabDashboard.classList.contains('active')) {
    loadIssues();
}

// Navigation Handlers
document.getElementById('tab-info')?.addEventListener('click', () => {
    alert('🌐 Admin Dashboard Guide\n\n- Monitor real-time issue reports.\n- Review AI classifications.\n- Manage department routing mappings.');
});
