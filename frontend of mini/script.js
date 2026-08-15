document.addEventListener('DOMContentLoaded', () => {
    // --- API Configuration ---
    // Automatically uses localhost for local testing, or a relative/custom URL when deployed to Render
    const API_BASE_URL = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1' || window.location.protocol === 'file:') 
        ? 'http://localhost:3000' 
        : ''; // If your frontend and backend are hosted separately on Render, change '' to 'https://your-backend-url.onrender.com'

    // --- State & DOM Elements ---
    let currentUser = null;
    let authToken = localStorage.getItem('token');
    
    const views = {
        auth: document.getElementById('auth-view'),
        dashboard: document.getElementById('dashboard-view'),
        results: document.getElementById('results-view'),
        history: document.getElementById('history-view'),
        profile: document.getElementById('profile-view')
    };

    // --- Sidebar Toggle Logic ---
    const sidebar = document.querySelector('.sidebar');
    const mainContent = document.querySelector('.main-content');
    const closeSidebarBtn = document.getElementById('close-sidebar-btn');
    const openSidebarBtn = document.getElementById('open-sidebar-btn');

    if (closeSidebarBtn && openSidebarBtn) {
        closeSidebarBtn.addEventListener('click', () => {
            sidebar.classList.add('collapsed');
            mainContent.classList.add('expanded');
            openSidebarBtn.style.display = 'block';
        });

        openSidebarBtn.addEventListener('click', () => {
            sidebar.classList.remove('collapsed');
            mainContent.classList.remove('expanded');
            openSidebarBtn.style.display = 'none';
        });
    }

    // --- Navigation & View Logic ---
    function switchView(viewName) {
        Object.values(views).forEach(v => {
            if (v) {
                v.classList.remove('active');
                v.style.display = 'none';
            }
        });
        
        if (views[viewName]) {
            views[viewName].classList.add('active');
            views[viewName].style.display = viewName === 'auth' ? 'flex' : 'block';
        }

        // Update nav active state
        document.querySelectorAll('.nav-item').forEach(item => {
            if (item.dataset.view) {
                if (item.dataset.view === viewName) {
                    item.classList.add('active');
                } else {
                    item.classList.remove('active');
                }
            }
        });

        if (viewName === 'history') {
            loadHistory();
        }
    }

    document.querySelectorAll('.nav-item[data-view]').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            if (!authToken) return; // Must be logged in
            switchView(item.dataset.view);
        });
    });

    // --- Auth Logic ---
    const authTabs = document.querySelectorAll('.auth-tab');
    const authForms = document.querySelectorAll('.auth-form');
    
    authTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            authTabs.forEach(t => t.classList.remove('active'));
            authForms.forEach(f => f.classList.remove('active'));
            
            tab.classList.add('active');
            document.getElementById(`${tab.dataset.tab}-form`).classList.add('active');
        });
    });

    // Register
    document.getElementById('register-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('register-name').value;
        const email = document.getElementById('register-email').value;
        const password = document.getElementById('register-password').value;
        const errorEl = document.getElementById('register-error');
        
        try {
            const res = await fetch(`${API_BASE_URL}/api/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, password })
            });
            const data = await res.json();
            
            if (res.ok) {
                // Auto login after register
                document.querySelector('.auth-tab[data-tab="login"]').click();
                document.getElementById('login-email').value = email;
                errorEl.textContent = "Registration successful! Please login.";
                errorEl.style.color = "#10b981";
            } else {
                errorEl.textContent = data.error || "Registration failed";
                errorEl.style.color = "#ef4444";
            }
        } catch (err) {
            errorEl.textContent = "Network error";
        }
    });

    // Login
    document.getElementById('login-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        const errorEl = document.getElementById('login-error');
        const submitBtn = e.target.querySelector('button');
        
        submitBtn.textContent = "LOGGING IN...";
        
        try {
            const res = await fetch(`${API_BASE_URL}/api/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await res.json();
            
            if (res.ok) {
                authToken = data.token;
                currentUser = data.user;
                localStorage.setItem('token', authToken);
                localStorage.setItem('user', JSON.stringify(currentUser));
                updateProfileUI();
                switchView('dashboard');
                document.querySelector('.sidebar').style.opacity = '1';
                document.querySelector('.sidebar').style.pointerEvents = 'auto';
            } else {
                errorEl.textContent = data.error || "Login failed";
            }
        } catch (err) {
            errorEl.textContent = "Network error";
        } finally {
            submitBtn.textContent = "LOGIN";
        }
    });

    // Logout
    document.getElementById('logout-btn')?.addEventListener('click', (e) => {
        e.preventDefault();
        authToken = null;
        currentUser = null;
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        switchView('auth');
        document.querySelector('.sidebar').style.opacity = '0.5';
        document.querySelector('.sidebar').style.pointerEvents = 'none';
    });

    function updateProfileUI() {
        if (currentUser) {
            const initials = currentUser.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
            document.getElementById('user-avatar').textContent = initials;
            
            // Update Profile View if it exists
            const profileName = document.getElementById('profile-name-display');
            const profileEmail = document.getElementById('profile-email-display');
            const profileAvatar = document.getElementById('profile-avatar-display');
            
            if (profileName) profileName.textContent = currentUser.name;
            if (profileEmail) profileEmail.textContent = currentUser.email;
            if (profileAvatar) profileAvatar.textContent = initials;
        }
    }

    document.getElementById('profile-logout-btn')?.addEventListener('click', (e) => {
        document.getElementById('logout-btn').click();
    });

    // Initialize Auth State
    if (authToken) {
        try {
            currentUser = JSON.parse(localStorage.getItem('user'));
            updateProfileUI();
            switchView('dashboard');
        } catch(e) {
            switchView('auth');
            document.querySelector('.sidebar').style.opacity = '0.5';
            document.querySelector('.sidebar').style.pointerEvents = 'none';
        }
    } else {
        switchView('auth');
        document.querySelector('.sidebar').style.opacity = '0.5';
        document.querySelector('.sidebar').style.pointerEvents = 'none';
    }


    // --- File Upload, Preview & Camera ---
    const uploadCard = document.querySelector('.upload-card');
    const uploadContent = document.querySelector('.upload-content');
    const browseBtn = document.getElementById('browse-file-btn');
    const cameraBtn = document.getElementById('open-camera-btn');
    const fileInput = document.createElement('input');
    
    let videoStream = null;

    if (uploadCard) {
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.style.display = 'none';
        uploadCard.appendChild(fileInput);

        const previewContainer = document.createElement('div');
        previewContainer.className = 'preview-container';
        previewContainer.innerHTML = `
            <img class="preview-img" src="" alt="Preview">
            <div class="remove-img-btn"><i class="fa-solid fa-xmark"></i></div>
            <div class="scan-overlay">
                <div class="scan-laser"></div>
                <div class="scan-progress">0%</div>
                <div class="scan-label">ANALYZING FACIAL FEATURES...</div>
            </div>
            <div class="camera-container" style="display: none;">
                <button id="camera-close-btn"><i class="fa-solid fa-xmark"></i></button>
                <video id="camera-feed" autoplay playsinline></video>
                <button id="capture-btn">CAPTURE</button>
            </div>
        `;
        uploadCard.appendChild(previewContainer);

        const previewImg = previewContainer.querySelector('.preview-img');
        const removeBtn = previewContainer.querySelector('.remove-img-btn');
        const cameraContainer = previewContainer.querySelector('.camera-container');
        const videoFeed = previewContainer.querySelector('#camera-feed');
        const captureBtn = previewContainer.querySelector('#capture-btn');
        const cameraCloseBtn = previewContainer.querySelector('#camera-close-btn');

        if (browseBtn) {
            browseBtn.addEventListener('click', () => fileInput.click());
        }

        // Camera Logic
        if (cameraBtn) {
            cameraBtn.addEventListener('click', async () => {
                try {
                    videoStream = await navigator.mediaDevices.getUserMedia({ 
                        video: { 
                            width: { ideal: 1280 }, 
                            height: { ideal: 720 },
                            facingMode: "user"
                        } 
                    });
                    videoFeed.srcObject = videoStream;
                    uploadContent.style.visibility = 'hidden'; // Keeps exact dimensions in grid layout
                    previewContainer.style.display = 'block';
                    previewImg.style.display = 'none';
                    removeBtn.style.display = 'none';
                    cameraContainer.style.display = 'block';
                    uploadCard.classList.remove('dashed-border');
                } catch (err) {
                    console.error("Camera access denied or error:", err);
                    alert("Could not access the camera. Please ensure permissions are granted.");
                }
            });
        }

        cameraCloseBtn.addEventListener('click', () => {
            if (videoStream) {
                videoStream.getTracks().forEach(track => track.stop());
                videoStream = null;
            }
            cameraContainer.style.display = 'none';
            previewContainer.style.display = 'none';
            uploadContent.style.visibility = 'visible';
            uploadCard.classList.add('dashed-border');
        });

        captureBtn.addEventListener('click', () => {
            if (!videoStream) return;
            
            const canvas = document.createElement('canvas');
            canvas.width = videoFeed.videoWidth;
            canvas.height = videoFeed.videoHeight;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(videoFeed, 0, 0, canvas.width, canvas.height);
            
            // Stop video
            videoStream.getTracks().forEach(track => track.stop());
            videoStream = null;
            
            cameraContainer.style.display = 'none';
            previewImg.style.display = 'block';
            removeBtn.style.display = 'flex';
            uploadContent.style.visibility = 'hidden'; // Keep dimensions
            
            canvas.toBlob(blob => {
                const file = new File([blob], "camera_capture.jpg", { type: "image/jpeg" });
                const dt = new DataTransfer();
                dt.items.add(file);
                fileInput.files = dt.files;
                fileInput.dispatchEvent(new Event('change'));
            }, 'image/jpeg', 0.9);
        });

        fileInput.addEventListener('change', function() {
            if (this.files && this.files[0]) {
                const reader = new FileReader();
                reader.onload = function(e) {
                    previewImg.src = e.target.result;
                    previewImg.style.display = 'block';
                    removeBtn.style.display = 'flex';
                    previewContainer.style.display = 'block';
                    cameraContainer.style.display = 'none';
                    uploadContent.style.visibility = 'hidden';
                    uploadCard.classList.remove('dashed-border');
                }
                reader.readAsDataURL(this.files[0]);
            }
        });

        removeBtn.addEventListener('click', () => {
            fileInput.value = '';
            previewImg.src = '';
            previewContainer.style.display = 'none';
            uploadContent.style.visibility = 'visible';
            uploadCard.classList.add('dashed-border');
        });

        uploadCard.addEventListener('dragover', (e) => {
            e.preventDefault();
            uploadCard.classList.add('dragover');
        });
        uploadCard.addEventListener('dragleave', () => uploadCard.classList.remove('dragover'));
        uploadCard.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadCard.classList.remove('dragover');
            if (e.dataTransfer.files && e.dataTransfer.files[0]) {
                if (e.dataTransfer.files[0].type.match('image.*')) {
                    const dt = new DataTransfer();
                    dt.items.add(e.dataTransfer.files[0]);
                    fileInput.files = dt.files;
                    fileInput.dispatchEvent(new Event('change'));
                }
            }
        });
    }

    // --- AI Analysis Logic ---
    const runAnalysisBtn = document.querySelector('.run-analysis-card .primary-btn');
    
    if (runAnalysisBtn) {
        runAnalysisBtn.addEventListener('click', async () => {
            const previewContainer = document.querySelector('.preview-container');
            const isImageUploaded = previewContainer && previewContainer.style.display === 'block';
            
            if (!isImageUploaded) {
                alert("Please upload an image first.");
                return;
            }

            const scanOverlay = previewContainer.querySelector('.scan-overlay');
            const scanProgress = scanOverlay.querySelector('.scan-progress');
            
            runAnalysisBtn.textContent = 'ANALYZING...';
            runAnalysisBtn.classList.add('scanning');
            runAnalysisBtn.disabled = true;
            scanOverlay.style.display = 'flex';

            let progress = 0;
            const progressInterval = setInterval(() => {
                if (progress < 90) {
                    progress += Math.floor(Math.random() * 5) + 1;
                    if (scanProgress) scanProgress.textContent = progress + '%';
                }
            }, 50);

            try {
                const formData = new FormData();
                formData.append('image', fileInput.files[0]);

                const response = await fetch(`${API_BASE_URL}/api/analyze`, {
                    method: 'POST',
                    headers: {
                        'Authorization': `Bearer ${authToken}`
                    },
                    body: formData
                });

                if (response.status === 401 || response.status === 403) {
                    alert("Session expired. Please login again.");
                    document.getElementById('logout-btn').click();
                    return;
                }

                if (!response.ok) throw new Error('Backend request failed');

                const data = await response.json();
                
                clearInterval(progressInterval);
                if (scanProgress) scanProgress.textContent = '100%';

                setTimeout(() => {
                    scanOverlay.style.display = 'none';
                    runAnalysisBtn.textContent = 'RUN AI ANALYSIS';
                    runAnalysisBtn.classList.remove('scanning');
                    runAnalysisBtn.disabled = false;
                    
                    if (data.confidence === 'LOW') {
                        alert("We couldn't clearly detect a face or skin in the photo. Please try again with better lighting! Showing default Neutral recommendations.");
                    }
                    
                    showResults(data, document.querySelector('.preview-img').src);
                }, 500);

            } catch (error) {
                console.error('Analysis error:', error);
                clearInterval(progressInterval);
                scanOverlay.style.display = 'none';
                runAnalysisBtn.textContent = 'ERROR - TRY AGAIN';
                runAnalysisBtn.classList.remove('scanning');
                runAnalysisBtn.disabled = false;
            }
        });
    }

    // --- Show Results ---
    function showResults(data, imgSrc) {
        const palette = data.recommendedPalette || [];
        const undertone = data.undertone || 'UNKNOWN';

        // ── Results view ────────────────────────────────────────────
        document.getElementById('result-display-img').src = imgSrc;
        document.getElementById('result-undertone-final').textContent = undertone;
        document.getElementById('result-description-final').textContent = data.description || '';

        // Confidence badge
        const confidenceBadge = document.getElementById('result-confidence-badge');
        if (confidenceBadge && data.confidence) {
            const colors = { HIGH: '#10b981', MEDIUM: '#f59e0b', LOW: '#6b7280' };
            confidenceBadge.textContent = `${data.confidence} CONFIDENCE`;
            confidenceBadge.style.background = colors[data.confidence] || '#6b7280';
            confidenceBadge.style.display = 'inline-block';
        }

        // Analysis method note
        const methodNote = document.getElementById('result-method-note');
        if (methodNote) {
            methodNote.textContent = data.source === 'local_analysis'
                ? '🧪 Analyzed via: Brightness Normalization → HSV Conversion → Dominant Color Extraction → Face Region Isolation'
                : '🤖 Analyzed via: Claude AI Vision + Image Preprocessing Pipeline';
            methodNote.style.display = 'block';
        }

        // Results palette swatches (with color names)
        const paletteContainer = document.getElementById('result-palette-final');
        paletteContainer.innerHTML = '';
        palette.forEach(color => {
            paletteContainer.innerHTML += `
                <div class="swatch-item">
                    <div class="color-box" style="background-color: ${color.hex}; cursor:pointer;" 
                         title="Click to copy" onclick="navigator.clipboard.writeText('${color.hex}')"></div>
                    <span class="color-name">${color.name || ''}</span>
                    <span class="color-code">${color.hex}</span>
                </div>
            `;
        });

        // ── Dashboard live updates ───────────────────────────────────
        // 1. Dashboard recommended palette card
        const dashPaletteContainer = document.querySelector('.color-palette-card .palette-swatches');
        if (dashPaletteContainer) {
            dashPaletteContainer.innerHTML = '';
            palette.slice(0, 4).forEach(color => {
                dashPaletteContainer.innerHTML += `
                    <div class="swatch-item">
                        <div class="color-box" style="background-color: ${color.hex};"></div>
                        <span class="color-code">${color.hex}</span>
                    </div>
                `;
            });
        }

        // 2. Dashboard AI Analysis results card (undertone highlight)
        const dashUndertoneSpan = document.querySelector('.results-card:not(.large-result) .highlight');
        if (dashUndertoneSpan) dashUndertoneSpan.textContent = undertone;
        const dashDesc = document.querySelector('.results-card:not(.large-result) p');
        if (dashDesc) dashDesc.textContent = data.description || '';

        // 3. Clothing card mini-palettes — replace all mini swatches
        const clothingMiniPalettes = document.querySelectorAll('.clothing-recs-card .mini-palette');
        clothingMiniPalettes.forEach((mp, i) => {
            mp.innerHTML = palette.slice(0, 3).map(c =>
                `<div class="mini-swatch" style="background-color: ${c.hex}" title="${c.name || c.hex}"></div>`
            ).join('');
        });
        // Extra swatches in clothing card
        const extraRows = document.querySelectorAll('.clothing-recs-card .swatch-row');
        extraRows.forEach((row, i) => {
            const start = i * 2;
            row.innerHTML = palette.slice(start, start + 2).map(c =>
                `<div class="mini-swatch" style="background-color: ${c.hex}" title="${c.name || c.hex}"></div>`
            ).join('');
        });

        // 4. Occasion card mini-palettes
        let occasions = data.occasionPalettes;
        if (!occasions && palette.length > 0) {
            // Fallback for history items where occasionPalettes isn't saved in DB
            occasions = {
                casual: [palette[0], palette[1 % palette.length]],
                formal: [palette[palette.length - 2 >= 0 ? palette.length - 2 : 0], palette[palette.length - 1 >= 0 ? palette.length - 1 : 0]],
                party: [palette[2 % palette.length], palette[3 % palette.length]],
                traditional: [palette[4 % palette.length], palette[5 % palette.length]]
            };
        }

        const occasionKeys = ['casual', 'formal', 'party', 'traditional'];
        const occasionPalettesNodes = document.querySelectorAll('.occasion-card .mini-palette');
        
        occasionPalettesNodes.forEach((mp, i) => {
            const key = occasionKeys[i % occasionKeys.length];
            const ocColors = occasions ? occasions[key] : [];
            mp.innerHTML = (ocColors || []).filter(Boolean).map(c =>
                `<div class="occ-color-swatch" style="background-color: ${c.hex}" title="${c.name || c.hex}"></div>`
            ).join('');
        });

        // 5. Removed dynamic image updates as requested by user to keep template images static.

        switchView('results');
    }

    document.getElementById('back-to-dash')?.addEventListener('click', () => {
        switchView('dashboard');
    });

    // --- History Logic ---
    async function loadHistory() {
        const container = document.getElementById('history-container');
        container.innerHTML = '<div class="loading-spinner">Loading history...</div>';
        
        try {
            const res = await fetch(`${API_BASE_URL}/api/history`, {
                headers: { 'Authorization': `Bearer ${authToken}` }
            });
            
            if (res.status === 401 || res.status === 403) {
                document.getElementById('logout-btn').click();
                return;
            }
            
            const data = await res.json();
            const deleteAllBtn = document.getElementById('delete-all-history-btn');
            if (data.status === 'success') {
                if (data.history.length === 0) {
                    if (deleteAllBtn) deleteAllBtn.style.display = 'none';
                    container.innerHTML = '<p style="color: var(--text-secondary); text-align: center; width: 100%; grid-column: 1/-1;">No analysis history found.</p>';
                    return;
                }
                
                if (deleteAllBtn) deleteAllBtn.style.display = 'inline-flex';
                
                container.innerHTML = data.history.map(item => `
                    <div class="card history-item">
                        <div style="position: relative;" onclick="viewHistoryItem(${item.id})">
                            <img src="${item.image_filename && item.image_filename.startsWith('data:') ? item.image_filename : `${API_BASE_URL}/uploads/${item.image_filename}`}" class="history-item-img" alt="Analysis Image" onerror="this.src='https://images.unsplash.com/photo-1534528741775-53994a69daeb?ixlib=rb-4.0.3&auto=format&fit=crop&w=800&q=80'">
                        </div>
                        <div class="history-meta" style="margin-bottom: 12px; cursor: pointer;" onclick="viewHistoryItem(${item.id})">
                            <span class="history-date">${new Date(item.created_at).toLocaleDateString()}</span>
                            <span class="history-undertone highlight">${item.undertone}</span>
                        </div>
                        <div class="mini-palette-row" style="cursor: pointer;" onclick="viewHistoryItem(${item.id})">
                            ${item.recommended_palette.map(c => `<div class="mini-swatch" style="background-color: ${c.hex}"></div>`).join('')}
                        </div>
                        <button class="btn secondary-btn delete-history-btn" onclick="deleteHistoryItem(${item.id}, event)" style="margin-top: 12px; width: 100%; color: #ef4444; border-color: rgba(239,68,68,0.3);"><i class="fa-solid fa-trash"></i> Delete Result</button>
                    </div>
                `).join('');
                
                // Store history in window for modal/viewing
                window.analysisHistory = data.history;
            }
        } catch(err) {
            container.innerHTML = '<p style="color: #ef4444;">Failed to load history.</p>';
        }
    }
    
    // Global function for viewing history item
    window.viewHistoryItem = (id) => {
        const item = window.analysisHistory.find(i => i.id === id);
        if (item) {
            // Normalise palette — history may store objects without 'name'
            const palette = (item.recommended_palette || []).map(c =>
                typeof c === 'string' ? { hex: c, name: '' } : { hex: c.hex, name: c.name || '' }
            );
            showResults({
                undertone: item.undertone,
                description: item.description,
                recommendedPalette: palette,
                confidence: 'MEDIUM',
                source: 'history'
            }, item.image_filename && item.image_filename.startsWith('data:') ? item.image_filename : `${API_BASE_URL}/uploads/${item.image_filename}`);
        }
    }

    // Global function for deleting history item
    window.deleteHistoryItem = async (id, event) => {
        event.stopPropagation();
        if (!confirm("Are you sure you want to delete this result?")) return;
        
        try {
            const btn = event.currentTarget;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Deleting...';
            
            const res = await fetch(`${API_BASE_URL}/api/history/${id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${authToken}` }
            });
            
            if (res.ok) {
                loadHistory(); // Reload history after successful deletion
            } else {
                alert('Failed to delete history item.');
                btn.innerHTML = '<i class="fa-solid fa-trash"></i> Delete Result';
            }
        } catch (err) {
            alert('Network error. Failed to delete.');
            console.error(err);
        }
    };

    // Global function for deleting all history
    document.getElementById('delete-all-history-btn')?.addEventListener('click', async (e) => {
        if (!confirm("Are you sure you want to delete ALL your analysis history? This cannot be undone.")) return;
        
        const btn = e.currentTarget;
        const originalText = btn.innerHTML;
        btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Deleting...';
        btn.disabled = true;
        
        try {
            const res = await fetch(`${API_BASE_URL}/api/history`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${authToken}` }
            });
            
            if (res.ok) {
                loadHistory(); 
            } else {
                alert('Failed to delete history.');
                btn.innerHTML = originalText;
                btn.disabled = false;
            }
        } catch (err) {
            alert('Network error. Failed to delete.');
            btn.innerHTML = originalText;
            btn.disabled = false;
            console.error(err);
        }
    });

    // Scroll to upload button
        const startBtn = document.querySelector('.hero-content .primary-btn');
    if (startBtn && uploadCard) {
        startBtn.addEventListener('click', () => {
            uploadCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
            setTimeout(() => {
                uploadCard.style.boxShadow = '0 0 30px var(--accent-purple)';
                uploadCard.style.borderColor = 'var(--accent-purple)';
                setTimeout(() => {
                    uploadCard.style.boxShadow = '';
                    uploadCard.style.borderColor = '';
                }, 1500);
            }, 500);
        });
    }

    // --- Theme Toggle ---
    const themeToggle = document.getElementById('theme-toggle');
    const themeIcon = document.getElementById('theme-icon');
    
    if (themeToggle && themeIcon) {
        themeToggle.addEventListener('click', () => {
            document.body.classList.toggle('light-mode');
            if (document.body.classList.contains('light-mode')) {
                themeIcon.classList.remove('fa-moon');
                themeIcon.classList.add('fa-sun');
            } else {
                themeIcon.classList.remove('fa-sun');
                themeIcon.classList.add('fa-moon');
            }
        });
    }
});
