// Main Application Controller
class App {
    constructor() {
        this.currentSection = 'home';
        this.isInitialized = false;
        this.init();
    }

    // Initialize the application
    async init() {
        if (this.isInitialized) return;

        try {
            // Initialize core managers
            await this.initializeManagers();
            
            // Setup global event listeners
            this.setupGlobalEventListeners();
            
            // Setup navigation
            this.setupNavigation();
            
            // Initialize UI components
            this.initializeUIComponents();
            
            // Load initial data
            await this.loadInitialData();
            
            // Show default section
            this.showSection('home');
            
            this.isInitialized = true;
            console.log('Application initialized successfully');
            
        } catch (error) {
            console.error('Failed to initialize application:', error);
            showToast('Failed to initialize application', 'error');
        }
    }

    // Initialize all managers
    async initializeManagers() {
        // Managers are already initialized in their respective files
        // This method can be used for any additional setup if needed
        
        // Ensure all managers are properly initialized
        if (typeof authManager === 'undefined') {
            throw new Error('AuthManager not initialized');
        }
        
        if (typeof productManager === 'undefined') {
            throw new Error('ProductManager not initialized');
        }
        
        // Add other manager checks as needed
    }

    // Setup global event listeners
    setupGlobalEventListeners() {
        // Handle browser back/forward buttons
        window.addEventListener('popstate', (event) => {
            const section = event.state?.section || 'home';
            this.showSection(section, false);
        });

        // Handle window resize
        window.addEventListener('resize', () => {
            this.handleResize();
        });

        // Handle online/offline status
        window.addEventListener('online', () => {
            showToast('Connection restored', 'success');
        });

        window.addEventListener('offline', () => {
            showToast('Connection lost. Some features may not work.', 'warning');
        });

        // Global keyboard shortcuts
        document.addEventListener('keydown', (event) => {
            this.handleKeyboardShortcuts(event);
        });

        // Handle clicks outside modals to close them
        document.addEventListener('click', (event) => {
            if (event.target.classList.contains('modal')) {
                const modalId = event.target.id;
                if (modalId) {
                    closeModal(modalId);
                }
            }
        });
    }

    // Setup navigation
    setupNavigation() {
        // Mobile menu toggle
        const mobileMenuBtn = document.getElementById('mobileMenuBtn');
        const navMenu = document.querySelector('.nav-menu');
        
        if (mobileMenuBtn && navMenu) {
            mobileMenuBtn.addEventListener('click', () => {
                navMenu.classList.toggle('active');
                mobileMenuBtn.classList.toggle('active');
            });
        }

        // Search functionality
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            let searchTimeout;
            
            searchInput.addEventListener('input', (event) => {
                clearTimeout(searchTimeout);
                searchTimeout = setTimeout(() => {
                    this.handleSearch(event.target.value);
                }, 300);
            });

            searchInput.addEventListener('keypress', (event) => {
                if (event.key === 'Enter') {
                    event.preventDefault();
                    this.handleSearch(event.target.value);
                }
            });
        }

        // User menu dropdown
        const userMenuBtn = document.getElementById('userMenuBtn');
        const userDropdown = document.getElementById('userDropdown');
        
        if (userMenuBtn && userDropdown) {
            userMenuBtn.addEventListener('click', (event) => {
                event.stopPropagation();
                userDropdown.classList.toggle('active');
            });

            document.addEventListener('click', () => {
                userDropdown.classList.remove('active');
            });
        }
    }

    // Initialize UI components
    initializeUIComponents() {
        // Initialize tooltips
        this.initializeTooltips();
        
        // Initialize lazy loading for images
        this.initializeLazyLoading();
        
        // Initialize scroll to top button
        this.initializeScrollToTop();
        
        // Initialize theme toggle if available
        this.initializeThemeToggle();
    }

    // Initialize tooltips
    initializeTooltips() {
        const tooltipElements = document.querySelectorAll('[data-tooltip]');
        
        tooltipElements.forEach(element => {
            element.addEventListener('mouseenter', (event) => {
                this.showTooltip(event.target, event.target.dataset.tooltip);
            });
            
            element.addEventListener('mouseleave', () => {
                this.hideTooltip();
            });
        });
    }

    // Initialize lazy loading
    initializeLazyLoading() {
        if ('IntersectionObserver' in window) {
            const imageObserver = new IntersectionObserver((entries, observer) => {
                entries.forEach(entry => {
                    if (entry.isIntersecting) {
                        const img = entry.target;
                        img.src = img.dataset.src;
                        img.classList.remove('lazy');
                        observer.unobserve(img);
                    }
                });
            });

            document.querySelectorAll('img[data-src]').forEach(img => {
                imageObserver.observe(img);
            });
        }
    }

    // Initialize scroll to top button
    initializeScrollToTop() {
        const scrollBtn = document.getElementById('scrollToTop');
        if (!scrollBtn) return;

        window.addEventListener('scroll', () => {
            if (window.pageYOffset > 300) {
                scrollBtn.style.display = 'block';
            } else {
                scrollBtn.style.display = 'none';
            }
        });

        scrollBtn.addEventListener('click', () => {
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        });
    }

    // Initialize theme toggle
    initializeThemeToggle() {
        const themeToggle = document.getElementById('themeToggle');
        if (!themeToggle) return;

        // Load saved theme
        const savedTheme = localStorage.getItem('theme') || 'light';
        document.documentElement.setAttribute('data-theme', savedTheme);
        
        themeToggle.addEventListener('click', () => {
            const currentTheme = document.documentElement.getAttribute('data-theme');
            const newTheme = currentTheme === 'light' ? 'dark' : 'light';
            
            document.documentElement.setAttribute('data-theme', newTheme);
            localStorage.setItem('theme', newTheme);
        });
    }

    // Load initial data
    async loadInitialData() {
        try {
            // Load categories for navigation
            await categoryManager.loadCategories();
            
            // Check authentication status
            await authManager.checkAuthStatus();
            
            // Load cart if user is authenticated
            if (authManager.isAuthenticated()) {
                await cartManager.loadCart();
                await wishlistManager.loadWishlist();
            }
            
        } catch (error) {
            console.error('Error loading initial data:', error);
        }
    }

    // Show section
    showSection(sectionName, updateHistory = true) {
        // Hide all sections
        document.querySelectorAll('.section').forEach(section => {
            section.classList.remove('active');
        });

        // Show target section
        const targetSection = document.getElementById(`${sectionName}Section`);
        if (targetSection) {
            targetSection.classList.add('active');
        }

        // Update navigation
        document.querySelectorAll('.nav-link').forEach(link => {
            link.classList.remove('active');
        });

        const activeNavLink = document.querySelector(`[data-section="${sectionName}"]`);
        if (activeNavLink) {
            activeNavLink.classList.add('active');
        }

        // Update current section
        this.currentSection = sectionName;

        // Update browser history
        if (updateHistory) {
            const url = sectionName === 'home' ? '/' : `/${sectionName}`;
            history.pushState({ section: sectionName }, '', url);
        }

        // Load section-specific data
        this.loadSectionData(sectionName);

        // Update page title
        this.updatePageTitle(sectionName);

        // Close mobile menu if open
        const navMenu = document.querySelector('.nav-menu');
        const mobileMenuBtn = document.getElementById('mobileMenuBtn');
        if (navMenu && mobileMenuBtn) {
            navMenu.classList.remove('active');
            mobileMenuBtn.classList.remove('active');
        }
    }

    // Load section-specific data
    async loadSectionData(sectionName) {
        switch (sectionName) {
            case 'products':
                await productManager.loadProducts();
                break;
            case 'orders':
                if (authManager.isAuthenticated()) {
                    await orderManager.loadOrders();
                }
                break;
            case 'admin':
                if (authManager.hasPermission('admin')) {
                    await adminManager.loadDashboard();
                }
                break;
            case 'uploads':
                if (authManager.isAuthenticated()) {
                    await uploadManager.loadFiles();
                    await uploadManager.loadUploadStats();
                }
                break;
        }
    }

    // Update page title
    updatePageTitle(sectionName) {
        const titles = {
            home: 'PowerStack - Your Ultimate E-commerce Platform',
            products: 'Products - PowerStack',
            categories: 'Categories - PowerStack',
            orders: 'My Orders - PowerStack',
            admin: 'Admin Dashboard - PowerStack',
            uploads: 'File Manager - PowerStack'
        };

        document.title = titles[sectionName] || 'PowerStack';
    }

    // Handle search
    handleSearch(query) {
        if (!query.trim()) return;

        // Navigate to products section with search
        this.showSection('products');
        
        // Perform search
        productManager.searchProducts(query);
    }

    // Handle keyboard shortcuts
    handleKeyboardShortcuts(event) {
        // Ctrl/Cmd + K for search
        if ((event.ctrlKey || event.metaKey) && event.key === 'k') {
            event.preventDefault();
            const searchInput = document.getElementById('searchInput');
            if (searchInput) {
                searchInput.focus();
            }
        }

        // Escape to close modals
        if (event.key === 'Escape') {
            const activeModal = document.querySelector('.modal.active');
            if (activeModal) {
                closeModal(activeModal.id);
            }
        }

        // Alt + 1-9 for quick navigation
        if (event.altKey && event.key >= '1' && event.key <= '9') {
            event.preventDefault();
            const sections = ['home', 'products', 'categories', 'orders', 'admin'];
            const sectionIndex = parseInt(event.key) - 1;
            
            if (sections[sectionIndex]) {
                this.showSection(sections[sectionIndex]);
            }
        }
    }

    // Handle window resize
    handleResize() {
        // Close mobile menu on desktop
        if (window.innerWidth > 768) {
            const navMenu = document.querySelector('.nav-menu');
            const mobileMenuBtn = document.getElementById('mobileMenuBtn');
            
            if (navMenu && mobileMenuBtn) {
                navMenu.classList.remove('active');
                mobileMenuBtn.classList.remove('active');
            }
        }
    }

    // Show tooltip
    showTooltip(element, text) {
        const tooltip = document.createElement('div');
        tooltip.className = 'tooltip';
        tooltip.textContent = text;
        tooltip.id = 'activeTooltip';
        
        document.body.appendChild(tooltip);
        
        const rect = element.getBoundingClientRect();
        tooltip.style.left = rect.left + (rect.width / 2) - (tooltip.offsetWidth / 2) + 'px';
        tooltip.style.top = rect.top - tooltip.offsetHeight - 8 + 'px';
        
        setTimeout(() => tooltip.classList.add('visible'), 10);
    }

    // Hide tooltip
    hideTooltip() {
        const tooltip = document.getElementById('activeTooltip');
        if (tooltip) {
            tooltip.remove();
        }
    }

    // Get current section
    getCurrentSection() {
        return this.currentSection;
    }

    // Refresh current section
    async refreshCurrentSection() {
        await this.loadSectionData(this.currentSection);
    }
}

// Global utility functions
function showSection(sectionName) {
    app.showSection(sectionName);
}

function showModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
        
        // Focus trap for accessibility
        const focusableElements = modal.querySelectorAll(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        );
        
        if (focusableElements.length > 0) {
            focusableElements[0].focus();
        }
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('active');
        document.body.style.overflow = '';
        
        // Remove modal from DOM if it was dynamically created
        if (modal.dataset.dynamic === 'true') {
            setTimeout(() => modal.remove(), 300);
        }
    }
}

function showLoading() {
    const loadingOverlay = document.getElementById('loadingOverlay');
    if (loadingOverlay) {
        loadingOverlay.classList.add('active');
    }
}

function hideLoading() {
    const loadingOverlay = document.getElementById('loadingOverlay');
    if (loadingOverlay) {
        loadingOverlay.classList.remove('active');
    }
}

function showToast(message, type = 'info', duration = 5000) {
    const toastContainer = document.getElementById('toastContainer');
    if (!toastContainer) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    
    const icon = {
        success: 'fas fa-check-circle',
        error: 'fas fa-exclamation-circle',
        warning: 'fas fa-exclamation-triangle',
        info: 'fas fa-info-circle'
    }[type] || 'fas fa-info-circle';

    toast.innerHTML = `
        <i class="${icon}"></i>
        <span>${message}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">
            <i class="fas fa-times"></i>
        </button>
    `;

    toastContainer.appendChild(toast);

    // Auto remove after duration
    setTimeout(() => {
        if (toast.parentElement) {
            toast.remove();
        }
    }, duration);

    // Animate in
    setTimeout(() => toast.classList.add('show'), 10);
}

function toggleSidebar(sidebarId) {
    const sidebar = document.getElementById(sidebarId);
    const overlay = document.getElementById('sidebarOverlay');
    
    if (sidebar && overlay) {
        const isActive = sidebar.classList.contains('active');
        
        if (isActive) {
            sidebar.classList.remove('active');
            overlay.classList.remove('active');
        } else {
            // Close other sidebars first
            document.querySelectorAll('.sidebar.active').forEach(s => {
                s.classList.remove('active');
            });
            
            sidebar.classList.add('active');
            overlay.classList.add('active');
        }
    }
}

function closeSidebars() {
    document.querySelectorAll('.sidebar.active').forEach(sidebar => {
        sidebar.classList.remove('active');
    });
    
    const overlay = document.getElementById('sidebarOverlay');
    if (overlay) {
        overlay.classList.remove('active');
    }
}

// Initialize application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});

// Handle sidebar overlay clicks
document.addEventListener('click', (event) => {
    if (event.target.id === 'sidebarOverlay') {
        closeSidebars();
    }
});

// Export for global access
window.showSection = showSection;
window.showModal = showModal;
window.closeModal = closeModal;
window.showLoading = showLoading;
window.hideLoading = hideLoading;
window.showToast = showToast;
window.toggleSidebar = toggleSidebar;
window.closeSidebars = closeSidebars;
