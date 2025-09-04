// File Upload Management
class UploadManager {
    constructor() {
        this.uploadedFiles = [];
        this.currentPage = 1;
        this.totalPages = 1;
        this.filters = {
            folder: '',
            type: '',
            search: ''
        };
        this.uploadStats = null;
        this.init();
    }

    // Initialize upload manager
    init() {
        this.setupEventListeners();
        this.setupDropZone();
    }

    // Setup event listeners
    setupEventListeners() {
        // Listen for auth events
        document.addEventListener(EVENTS.USER_LOGGED_IN, () => {
            this.loadFiles();
            this.loadUploadStats();
        });

        document.addEventListener(EVENTS.USER_LOGGED_OUT, () => {
            this.clearFiles();
        });
    }

    // Setup drag and drop zone
    setupDropZone() {
        const dropZone = document.getElementById('uploadDropZone');
        if (!dropZone) return;

        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.classList.add('dragover');
        });

        dropZone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            dropZone.classList.remove('dragover');
        });

        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.classList.remove('dragover');
            
            const files = Array.from(e.dataTransfer.files);
            this.handleFileSelection(files);
        });

        // File input change
        const fileInput = document.getElementById('fileInput');
        if (fileInput) {
            fileInput.addEventListener('change', (e) => {
                const files = Array.from(e.target.files);
                this.handleFileSelection(files);
            });
        }
    }

    // Handle file selection
    handleFileSelection(files) {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return;
        }

        if (files.length === 0) return;

        // Validate files
        const validFiles = files.filter(file => this.validateFile(file));
        
        if (validFiles.length !== files.length) {
            showToast(`${files.length - validFiles.length} file(s) were skipped due to validation errors`, 'warning');
        }

        if (validFiles.length > 0) {
            this.uploadFiles(validFiles);
        }
    }

    // Validate file
    validateFile(file) {
        const maxSize = 10 * 1024 * 1024; // 10MB
        const allowedTypes = [
            'image/jpeg', 'image/png', 'image/gif', 'image/webp',
            'application/pdf', 'text/plain', 'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ];

        if (file.size > maxSize) {
            showToast(`File ${file.name} is too large. Maximum size is 10MB.`, 'error');
            return false;
        }

        if (!allowedTypes.includes(file.type)) {
            showToast(`File type ${file.type} is not allowed for ${file.name}`, 'error');
            return false;
        }

        return true;
    }

    // Upload files
    async uploadFiles(files) {
        const formData = new FormData();
        
        // Add files
        files.forEach(file => {
            formData.append('files', file);
        });

        // Add folder if specified
        const folderSelect = document.getElementById('uploadFolder');
        if (folderSelect && folderSelect.value) {
            formData.append('folder', folderSelect.value);
        }

        try {
            showLoading();
            
            // Show upload progress
            this.showUploadProgress(files);
            
            const response = await UploadAPI.uploadFiles(formData);
            
            if (response.success) {
                showToast(`${files.length} file(s) uploaded successfully`, 'success');
                await this.loadFiles();
                await this.loadUploadStats();
                this.hideUploadProgress();
                
                // Clear file input
                const fileInput = document.getElementById('fileInput');
                if (fileInput) fileInput.value = '';
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
            this.hideUploadProgress();
        } finally {
            hideLoading();
        }
    }

    // Show upload progress
    showUploadProgress(files) {
        const progressContainer = document.getElementById('uploadProgress');
        if (!progressContainer) return;

        progressContainer.style.display = 'block';
        progressContainer.innerHTML = `
            <div class="upload-progress-header">
                <h4>Uploading ${files.length} file(s)...</h4>
                <button class="btn btn-sm btn-secondary" onclick="uploadManager.hideUploadProgress()">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div class="upload-progress-list">
                ${files.map((file, index) => `
                    <div class="upload-progress-item" data-index="${index}">
                        <div class="file-info">
                            <i class="fas ${this.getFileIcon(file.type)}"></i>
                            <span class="file-name">${file.name}</span>
                            <span class="file-size">${this.formatFileSize(file.size)}</span>
                        </div>
                        <div class="progress-bar">
                            <div class="progress-fill" style="width: 0%"></div>
                        </div>
                        <div class="progress-status">Uploading...</div>
                    </div>
                `).join('')}
            </div>
        `;
    }

    // Hide upload progress
    hideUploadProgress() {
        const progressContainer = document.getElementById('uploadProgress');
        if (progressContainer) {
            progressContainer.style.display = 'none';
        }
    }

    // Load files from API
    async loadFiles() {
        if (!authManager.isAuthenticated()) {
            this.clearFiles();
            return;
        }

        try {
            const params = {
                page: this.currentPage,
                limit: 20,
                ...this.filters
            };

            // Remove empty filters
            Object.keys(params).forEach(key => {
                if (params[key] === '' || params[key] === null || params[key] === undefined) {
                    delete params[key];
                }
            });

            const response = await UploadAPI.getFiles(params);
            
            if (response.success) {
                this.uploadedFiles = response.data.files || [];
                this.totalPages = response.data.pagination?.total_pages || 1;
                this.renderFiles();
                this.renderPagination();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Load upload statistics
    async loadUploadStats() {
        if (!authManager.isAuthenticated()) return;

        try {
            const response = await UploadAPI.getUploadStats();
            
            if (response.success) {
                this.uploadStats = response.data;
                this.renderUploadStats();
            }
        } catch (error) {
            console.error('Error loading upload stats:', error);
        }
    }

    // Clear files
    clearFiles() {
        this.uploadedFiles = [];
        this.uploadStats = null;
        this.renderFiles();
        this.renderUploadStats();
    }

    // Render files grid
    renderFiles() {
        const container = document.getElementById('filesGrid');
        if (!container) return;

        if (this.uploadedFiles.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-cloud-upload-alt"></i>
                    <h3>No files uploaded</h3>
                    <p>Upload your first file to get started</p>
                </div>
            `;
            return;
        }

        container.innerHTML = this.uploadedFiles.map(file => this.createFileCardHTML(file)).join('');
    }

    // Create file card HTML
    createFileCardHTML(file) {
        const uploadDate = new Date(file.created_at).toLocaleDateString();
        const isImage = file.file_type.startsWith('image/');

        return `
            <div class="file-card" data-file-id="${file.id}">
                <div class="file-preview">
                    ${isImage ? 
                        `<img src="${file.file_url}" alt="${file.original_name}" 
                             onclick="uploadManager.previewFile(${file.id})"
                             onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                         <div class="file-icon-fallback" style="display: none;">
                             <i class="fas ${this.getFileIcon(file.file_type)}"></i>
                         </div>` :
                        `<div class="file-icon-preview">
                             <i class="fas ${this.getFileIcon(file.file_type)}"></i>
                         </div>`
                    }
                </div>
                <div class="file-info">
                    <div class="file-name" title="${file.original_name}">${file.original_name}</div>
                    <div class="file-details">
                        <span class="file-size">${this.formatFileSize(file.file_size)}</span>
                        <span class="file-date">${uploadDate}</span>
                    </div>
                    ${file.folder ? `<div class="file-folder">${file.folder}</div>` : ''}
                </div>
                <div class="file-actions">
                    <button class="file-action-btn" onclick="uploadManager.downloadFile(${file.id})" 
                            title="Download">
                        <i class="fas fa-download"></i>
                    </button>
                    <button class="file-action-btn" onclick="uploadManager.copyFileUrl(${file.id})" 
                            title="Copy URL">
                        <i class="fas fa-link"></i>
                    </button>
                    <button class="file-action-btn" onclick="uploadManager.editFile(${file.id})" 
                            title="Edit">
                        <i class="fas fa-edit"></i>
                    </button>
                    <button class="file-action-btn delete" onclick="uploadManager.deleteFile(${file.id})" 
                            title="Delete">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    }

    // Get file icon based on type
    getFileIcon(fileType) {
        if (fileType.startsWith('image/')) return 'fa-image';
        if (fileType === 'application/pdf') return 'fa-file-pdf';
        if (fileType.includes('word')) return 'fa-file-word';
        if (fileType.includes('text')) return 'fa-file-alt';
        return 'fa-file';
    }

    // Format file size
    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // Render upload statistics
    renderUploadStats() {
        const container = document.getElementById('uploadStats');
        if (!container) return;

        if (!this.uploadStats) {
            container.innerHTML = '';
            return;
        }

        const stats = this.uploadStats;

        container.innerHTML = `
            <div class="upload-stats-grid">
                <div class="stat-item">
                    <div class="stat-icon">
                        <i class="fas fa-file"></i>
                    </div>
                    <div class="stat-info">
                        <div class="stat-value">${stats.total_files || 0}</div>
                        <div class="stat-label">Total Files</div>
                    </div>
                </div>
                <div class="stat-item">
                    <div class="stat-icon">
                        <i class="fas fa-hdd"></i>
                    </div>
                    <div class="stat-info">
                        <div class="stat-value">${this.formatFileSize(stats.total_size || 0)}</div>
                        <div class="stat-label">Storage Used</div>
                    </div>
                </div>
                <div class="stat-item">
                    <div class="stat-icon">
                        <i class="fas fa-image"></i>
                    </div>
                    <div class="stat-info">
                        <div class="stat-value">${stats.images || 0}</div>
                        <div class="stat-label">Images</div>
                    </div>
                </div>
                <div class="stat-item">
                    <div class="stat-icon">
                        <i class="fas fa-file-alt"></i>
                    </div>
                    <div class="stat-info">
                        <div class="stat-value">${stats.documents || 0}</div>
                        <div class="stat-label">Documents</div>
                    </div>
                </div>
            </div>
        `;
    }

    // Filter files
    filterFiles() {
        const folderFilter = document.getElementById('folderFilter');
        const typeFilter = document.getElementById('typeFilter');
        const searchInput = document.getElementById('fileSearch');
        
        this.filters.folder = folderFilter ? folderFilter.value : '';
        this.filters.type = typeFilter ? typeFilter.value : '';
        this.filters.search = searchInput ? searchInput.value : '';
        this.currentPage = 1;
        
        this.loadFiles();
    }

    // Preview file
    previewFile(fileId) {
        const file = this.uploadedFiles.find(f => f.id === fileId);
        if (!file) return;

        const isImage = file.file_type.startsWith('image/');
        
        if (isImage) {
            this.showImagePreview(file);
        } else {
            // For non-images, just download or open in new tab
            window.open(file.file_url, '_blank');
        }
    }

    // Show image preview modal
    showImagePreview(file) {
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'filePreviewModal';
        
        modal.innerHTML = `
            <div class="modal-content modal-large">
                <div class="modal-header">
                    <h3>${file.original_name}</h3>
                    <button class="close-btn" onclick="closeModal('filePreviewModal')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body" style="text-align: center;">
                    <img src="${file.file_url}" alt="${file.original_name}" 
                         style="max-width: 100%; max-height: 70vh; object-fit: contain;">
                    <div style="margin-top: 1rem; color: var(--gray-600);">
                        <p>Size: ${this.formatFileSize(file.file_size)} | 
                           Uploaded: ${new Date(file.created_at).toLocaleDateString()}</p>
                        ${file.folder ? `<p>Folder: ${file.folder}</p>` : ''}
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" onclick="uploadManager.downloadFile(${file.id})">
                        <i class="fas fa-download"></i> Download
                    </button>
                    <button class="btn btn-primary" onclick="uploadManager.copyFileUrl(${file.id})">
                        <i class="fas fa-link"></i> Copy URL
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        showModal('filePreviewModal');
    }

    // Download file
    downloadFile(fileId) {
        const file = this.uploadedFiles.find(f => f.id === fileId);
        if (!file) return;

        const link = document.createElement('a');
        link.href = file.file_url;
        link.download = file.original_name;
        link.click();
    }

    // Copy file URL
    copyFileUrl(fileId) {
        const file = this.uploadedFiles.find(f => f.id === fileId);
        if (!file) return;

        navigator.clipboard.writeText(file.file_url).then(() => {
            showToast('File URL copied to clipboard', 'success');
        }).catch(() => {
            showToast('Failed to copy URL', 'error');
        });
    }

    // Edit file metadata
    editFile(fileId) {
        const file = this.uploadedFiles.find(f => f.id === fileId);
        if (!file) return;

        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'editFileModal';
        
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Edit File</h3>
                    <button class="close-btn" onclick="closeModal('editFileModal')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <form id="editFileForm" onsubmit="uploadManager.updateFile(event, ${fileId})">
                        <div class="form-group">
                            <label for="editFileName">File Name</label>
                            <input type="text" id="editFileName" value="${file.original_name}" required>
                        </div>
                        
                        <div class="form-group">
                            <label for="editFileFolder">Folder</label>
                            <select id="editFileFolder">
                                <option value="">No Folder</option>
                                <option value="products" ${file.folder === 'products' ? 'selected' : ''}>Products</option>
                                <option value="users" ${file.folder === 'users' ? 'selected' : ''}>Users</option>
                                <option value="documents" ${file.folder === 'documents' ? 'selected' : ''}>Documents</option>
                                <option value="misc" ${file.folder === 'misc' ? 'selected' : ''}>Miscellaneous</option>
                            </select>
                        </div>
                        
                        <div class="form-group">
                            <label for="editFileDescription">Description</label>
                            <textarea id="editFileDescription" rows="3" 
                                      placeholder="Optional description">${file.description || ''}</textarea>
                        </div>
                        
                        <div class="form-group">
                            <label for="editFileTags">Tags</label>
                            <input type="text" id="editFileTags" 
                                   placeholder="Comma-separated tags" 
                                   value="${file.tags || ''}">
                        </div>
                        
                        <div class="form-actions">
                            <button type="button" class="btn btn-secondary" onclick="closeModal('editFileModal')">
                                Cancel
                            </button>
                            <button type="submit" class="btn btn-primary">
                                Update File
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        showModal('editFileModal');
    }

    // Update file metadata
    async updateFile(event, fileId) {
        event.preventDefault();
        
        const updateData = {
            original_name: document.getElementById('editFileName').value,
            folder: document.getElementById('editFileFolder').value,
            description: document.getElementById('editFileDescription').value,
            tags: document.getElementById('editFileTags').value
        };

        try {
            showLoading();
            const response = await UploadAPI.updateFile(fileId, updateData);
            
            if (response.success) {
                showToast('File updated successfully', 'success');
                closeModal('editFileModal');
                await this.loadFiles();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Delete file
    async deleteFile(fileId) {
        if (!confirm('Are you sure you want to delete this file?')) {
            return;
        }

        try {
            showLoading();
            const response = await UploadAPI.deleteFile(fileId);
            
            if (response.success) {
                showToast('File deleted successfully', 'success');
                await this.loadFiles();
                await this.loadUploadStats();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Render pagination
    renderPagination() {
        const container = document.getElementById('filesPagination');
        if (!container) return;

        if (this.totalPages <= 1) {
            container.innerHTML = '';
            return;
        }

        let pagination = '';
        
        // Previous button
        pagination += `
            <button onclick="uploadManager.goToPage(${this.currentPage - 1})" 
                    ${this.currentPage <= 1 ? 'disabled' : ''}>
                <i class="fas fa-chevron-left"></i>
            </button>
        `;

        // Page numbers
        const startPage = Math.max(1, this.currentPage - 2);
        const endPage = Math.min(this.totalPages, this.currentPage + 2);

        for (let i = startPage; i <= endPage; i++) {
            pagination += `
                <button onclick="uploadManager.goToPage(${i})" 
                        ${i === this.currentPage ? 'class="active"' : ''}>
                    ${i}
                </button>
            `;
        }

        // Next button
        pagination += `
            <button onclick="uploadManager.goToPage(${this.currentPage + 1})" 
                    ${this.currentPage >= this.totalPages ? 'disabled' : ''}>
                <i class="fas fa-chevron-right"></i>
            </button>
        `;

        container.innerHTML = pagination;
    }

    // Go to specific page
    goToPage(page) {
        if (page < 1 || page > this.totalPages || page === this.currentPage) {
            return;
        }
        
        this.currentPage = page;
        this.loadFiles();
    }

    // Show uploads section
    showUploads() {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return;
        }

        showSection('uploads');
        this.loadFiles();
        this.loadUploadStats();
    }
}

// Global functions for HTML onclick handlers
function filterFiles() {
    uploadManager.filterFiles();
}

function showUploads() {
    uploadManager.showUploads();
}

function triggerFileUpload() {
    const fileInput = document.getElementById('fileInput');
    if (fileInput) {
        fileInput.click();
    }
}

// Initialize upload manager
const uploadManager = new UploadManager();
