// Authentication Management
class AuthManager {
    constructor() {
        this.currentUser = null;
        this.isLoggedIn = false;
        this.init();
    }

    // Initialize auth manager
    init() {
        this.loadUserFromStorage();
        this.setupEventListeners();
        this.updateUI();
    }

    // Load user data from localStorage
    loadUserFromStorage() {
        const userData = localStorage.getItem(STORAGE_KEYS.USER);
        const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
        
        if (userData && token) {
            try {
                this.currentUser = JSON.parse(userData);
                this.isLoggedIn = true;
                api.setToken(token);
            } catch (error) {
                console.error('Failed to parse user data:', error);
                this.logout();
            }
        }
    }

    // Setup event listeners
    setupEventListeners() {
        // Listen for auth events
        document.addEventListener(EVENTS.USER_LOGGED_IN, (e) => {
            this.handleLoginSuccess(e.detail);
        });

        document.addEventListener(EVENTS.USER_LOGGED_OUT, () => {
            this.handleLogout();
        });

        // Auth form submission
        const authForm = document.getElementById('authForm');
        if (authForm) {
            authForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleAuthSubmit();
            });
        }
    }

    // Handle login success
    handleLoginSuccess(userData) {
        this.currentUser = userData.user;
        this.isLoggedIn = true;
        this.updateUI();
        showToast(SUCCESS_MESSAGES.LOGIN, 'success');
        closeModal('authModal');
    }

    // Handle logout
    handleLogout() {
        this.currentUser = null;
        this.isLoggedIn = false;
        this.updateUI();
        showToast(SUCCESS_MESSAGES.LOGOUT, 'info');
    }

    // Update UI based on auth state
    updateUI() {
        const authBtn = document.getElementById('authBtn');
        const userMenu = document.getElementById('userMenu');
        const userName = document.getElementById('userName');
        const userAvatar = document.getElementById('userAvatar');
        const adminLinks = document.querySelectorAll('.admin-only');

        if (this.isLoggedIn && this.currentUser) {
            // Show user menu, hide auth button
            if (authBtn) authBtn.style.display = 'none';
            if (userMenu) userMenu.style.display = 'block';
            
            // Update user info
            if (userName) {
                userName.textContent = `${this.currentUser.first_name} ${this.currentUser.last_name}`;
            }
            
            if (userAvatar && this.currentUser.profile_image) {
                userAvatar.src = this.currentUser.profile_image;
            }

            // Show/hide admin features
            const isAdmin = this.currentUser.role === 'admin';
            adminLinks.forEach(link => {
                link.style.display = isAdmin ? 'block' : 'none';
            });

            // Load user-specific data
            this.loadUserData();
        } else {
            // Show auth button, hide user menu
            if (authBtn) authBtn.style.display = 'block';
            if (userMenu) userMenu.style.display = 'none';
            
            // Hide admin features
            adminLinks.forEach(link => {
                link.style.display = 'none';
            });

            // Reset user info
            if (userName) userName.textContent = 'Guest';
            if (userAvatar) userAvatar.src = 'https://via.placeholder.com/32';
        }
    }

    // Load user-specific data
    async loadUserData() {
        try {
            // Load cart count
            await cartManager.loadCartCount();
            
            // Load wishlist count
            await wishlistManager.loadWishlistCount();
        } catch (error) {
            console.error('Failed to load user data:', error);
        }
    }

    // Handle auth form submission
    async handleAuthSubmit() {
        const form = document.getElementById('authForm');
        const submitBtn = document.getElementById('authSubmitBtn');
        const isLogin = submitBtn.textContent === 'Login';

        try {
            showLoading();
            submitBtn.disabled = true;

            const formData = new FormData(form);
            const email = formData.get('email') || document.getElementById('email').value;
            const password = formData.get('password') || document.getElementById('password').value;

            if (isLogin) {
                await this.login(email, password);
            } else {
                const firstName = formData.get('firstName') || document.getElementById('firstName').value;
                const lastName = formData.get('lastName') || document.getElementById('lastName').value;
                const phone = formData.get('phone') || document.getElementById('phone').value;

                await this.register({
                    email,
                    password,
                    first_name: firstName,
                    last_name: lastName,
                    phone
                });
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
            submitBtn.disabled = false;
        }
    }

    // Login user
    async login(email, password) {
        if (!this.validateEmail(email)) {
            throw new Error('Please enter a valid email address');
        }

        if (!password || password.length < 6) {
            throw new Error('Password must be at least 6 characters long');
        }

        const response = await AuthAPI.login(email, password);
        
        if (response.success) {
            document.dispatchEvent(new CustomEvent(EVENTS.USER_LOGGED_IN, {
                detail: response.data
            }));
        }
    }

    // Register user
    async register(userData) {
        // Validate input
        if (!this.validateEmail(userData.email)) {
            throw new Error('Please enter a valid email address');
        }

        if (!this.validatePassword(userData.password)) {
            throw new Error('Password must be at least 8 characters with uppercase, lowercase, number and special character');
        }

        if (!this.validateName(userData.first_name)) {
            throw new Error('Please enter a valid first name');
        }

        if (!this.validateName(userData.last_name)) {
            throw new Error('Please enter a valid last name');
        }

        const response = await AuthAPI.register(userData);
        
        if (response.success) {
            showToast(SUCCESS_MESSAGES.REGISTER, 'success');
            // Auto-login after registration
            await this.login(userData.email, userData.password);
        }
    }

    // Logout user
    async logout() {
        try {
            await AuthAPI.logout();
        } catch (error) {
            console.error('Logout error:', error);
        } finally {
            document.dispatchEvent(new CustomEvent(EVENTS.USER_LOGGED_OUT));
        }
    }

    // Update user profile
    async updateProfile(profileData) {
        try {
            showLoading();
            
            const response = await AuthAPI.updateProfile(profileData);
            
            if (response.success) {
                this.currentUser = { ...this.currentUser, ...response.data };
                localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(this.currentUser));
                this.updateUI();
                
                document.dispatchEvent(new CustomEvent(EVENTS.USER_UPDATED, {
                    detail: this.currentUser
                }));
                
                showToast(SUCCESS_MESSAGES.PROFILE_UPDATED, 'success');
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
            throw error;
        } finally {
            hideLoading();
        }
    }

    // Change password
    async changePassword(currentPassword, newPassword) {
        if (!this.validatePassword(newPassword)) {
            throw new Error('New password must be at least 8 characters with uppercase, lowercase, number and special character');
        }

        try {
            showLoading();
            
            const response = await AuthAPI.changePassword(currentPassword, newPassword);
            
            if (response.success) {
                showToast(SUCCESS_MESSAGES.PASSWORD_CHANGED, 'success');
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
            throw error;
        } finally {
            hideLoading();
        }
    }

    // Forgot password
    async forgotPassword(email) {
        if (!this.validateEmail(email)) {
            throw new Error('Please enter a valid email address');
        }

        try {
            showLoading();
            
            const response = await AuthAPI.forgotPassword(email);
            
            if (response.success) {
                showToast('Password reset link sent to your email', 'success');
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
            throw error;
        } finally {
            hideLoading();
        }
    }

    // Validation methods
    validateEmail(email) {
        return VALIDATION_RULES.EMAIL.test(email);
    }

    validatePassword(password) {
        return password && 
               password.length >= VALIDATION_RULES.PASSWORD.MIN_LENGTH &&
               VALIDATION_RULES.PASSWORD.PATTERN.test(password);
    }

    validateName(name) {
        return name && 
               name.length >= VALIDATION_RULES.NAME.MIN_LENGTH &&
               name.length <= VALIDATION_RULES.NAME.MAX_LENGTH &&
               VALIDATION_RULES.NAME.PATTERN.test(name);
    }

    // Check if user has permission
    hasPermission(permission) {
        if (!this.isLoggedIn || !this.currentUser) {
            return false;
        }

        switch (permission) {
            case 'admin':
                return this.currentUser.role === 'admin';
            case 'seller':
                return this.currentUser.role === 'seller' || this.currentUser.role === 'admin';
            default:
                return true;
        }
    }

    // Get current user
    getCurrentUser() {
        return this.currentUser;
    }

    // Check if logged in
    isAuthenticated() {
        return this.isLoggedIn;
    }
}

// Auth UI Functions
function showAuth() {
    const modal = document.getElementById('authModal');
    const title = document.getElementById('authModalTitle');
    const submitBtn = document.getElementById('authSubmitBtn');
    const switchText = document.getElementById('authSwitchText');
    const nameGroup = document.getElementById('nameGroup');
    const phoneGroup = document.getElementById('phoneGroup');

    // Reset form
    document.getElementById('authForm').reset();
    
    // Set to login mode
    title.textContent = 'Login';
    submitBtn.textContent = 'Login';
    switchText.innerHTML = 'Don\'t have an account? <a href="#" onclick="switchAuthMode()">Sign up</a>';
    nameGroup.style.display = 'none';
    phoneGroup.style.display = 'none';

    showModal('authModal');
}

function switchAuthMode() {
    const title = document.getElementById('authModalTitle');
    const submitBtn = document.getElementById('authSubmitBtn');
    const switchText = document.getElementById('authSwitchText');
    const nameGroup = document.getElementById('nameGroup');
    const phoneGroup = document.getElementById('phoneGroup');

    const isLogin = title.textContent === 'Login';

    if (isLogin) {
        // Switch to register mode
        title.textContent = 'Sign Up';
        submitBtn.textContent = 'Sign Up';
        switchText.innerHTML = 'Already have an account? <a href="#" onclick="switchAuthMode()">Login</a>';
        nameGroup.style.display = 'block';
        phoneGroup.style.display = 'block';
    } else {
        // Switch to login mode
        title.textContent = 'Login';
        submitBtn.textContent = 'Login';
        switchText.innerHTML = 'Don\'t have an account? <a href="#" onclick="switchAuthMode()">Sign up</a>';
        nameGroup.style.display = 'none';
        phoneGroup.style.display = 'none';
    }
}

function toggleUserDropdown() {
    const dropdown = document.getElementById('userDropdown');
    dropdown.classList.toggle('show');
}

function showProfile() {
    if (!authManager.isAuthenticated()) {
        showAuth();
        return;
    }

    // Create and show profile modal
    const user = authManager.getCurrentUser();
    
    const profileModal = document.createElement('div');
    profileModal.className = 'modal';
    profileModal.id = 'profileModal';
    profileModal.innerHTML = `
        <div class="modal-content">
            <div class="modal-header">
                <h3>My Profile</h3>
                <button class="close-btn" onclick="closeModal('profileModal')">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            <div class="modal-body">
                <form id="profileForm">
                    <div class="form-row">
                        <div class="form-group">
                            <label>First Name</label>
                            <input type="text" id="profileFirstName" value="${user.first_name || ''}" required>
                        </div>
                        <div class="form-group">
                            <label>Last Name</label>
                            <input type="text" id="profileLastName" value="${user.last_name || ''}" required>
                        </div>
                    </div>
                    <div class="form-group">
                        <label>Email</label>
                        <input type="email" id="profileEmail" value="${user.email || ''}" required>
                    </div>
                    <div class="form-group">
                        <label>Phone</label>
                        <input type="tel" id="profilePhone" value="${user.phone || ''}">
                    </div>
                    <button type="submit" class="btn btn-primary">Update Profile</button>
                </form>
                
                <hr style="margin: 2rem 0;">
                
                <h4>Change Password</h4>
                <form id="passwordForm">
                    <div class="form-group">
                        <label>Current Password</label>
                        <input type="password" id="currentPassword" required>
                    </div>
                    <div class="form-group">
                        <label>New Password</label>
                        <input type="password" id="newPassword" required>
                    </div>
                    <div class="form-group">
                        <label>Confirm New Password</label>
                        <input type="password" id="confirmPassword" required>
                    </div>
                    <button type="submit" class="btn btn-secondary">Change Password</button>
                </form>
            </div>
        </div>
    `;
    
    document.body.appendChild(profileModal);
    showModal('profileModal');
    
    // Setup form handlers
    document.getElementById('profileForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const profileData = {
            first_name: document.getElementById('profileFirstName').value,
            last_name: document.getElementById('profileLastName').value,
            email: document.getElementById('profileEmail').value,
            phone: document.getElementById('profilePhone').value
        };
        
        try {
            await authManager.updateProfile(profileData);
            closeModal('profileModal');
        } catch (error) {
            // Error already handled in updateProfile
        }
    });
    
    document.getElementById('passwordForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const currentPassword = document.getElementById('currentPassword').value;
        const newPassword = document.getElementById('newPassword').value;
        const confirmPassword = document.getElementById('confirmPassword').value;
        
        if (newPassword !== confirmPassword) {
            showToast('Passwords do not match', 'error');
            return;
        }
        
        try {
            await authManager.changePassword(currentPassword, newPassword);
            document.getElementById('passwordForm').reset();
        } catch (error) {
            // Error already handled in changePassword
        }
    });
}

// Close dropdown when clicking outside
document.addEventListener('click', (e) => {
    const userMenu = document.getElementById('userMenu');
    const dropdown = document.getElementById('userDropdown');
    
    if (userMenu && dropdown && !userMenu.contains(e.target)) {
        dropdown.classList.remove('show');
    }
});

// Initialize auth manager
const authManager = new AuthManager();
