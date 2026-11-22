/**
 * ============================================================================
 * URJA SETU — AUTHENTICATION CLIENT (js/auth.js)
 * ============================================================================
 * Manages modal-based sign in and sign up with blurred backdrop overlay.
 * Works seamlessly on the main home page and every page across the platform.
 */

(function () {
  const STORAGE_KEY = 'urja_setu_user';

  // Global session helpers
  window.getCurrentUser = function () {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  window.signOutUser = function () {
    localStorage.removeItem(STORAGE_KEY);
    updateNavAuth();
    if (typeof renderAuthState === 'function') {
      renderAuthState();
    }
  };

  function escapeText(str) {
    if (!str) return '';
    return String(str).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    })[m]);
  }

  /**
   * 1. INJECT AUTH MODAL INTO DOM IF NOT PRESENT
   */
  function ensureAuthModal() {
    if (document.getElementById('authModalBackdrop')) return;

    const modalHtml = `
      <div id="authModalBackdrop" class="auth-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="authModalHeading">
        <div class="auth-modal-card">
          <button type="button" class="auth-modal-close-btn" id="authModalCloseBtn" aria-label="Close dialog">&times;</button>
          
          <div class="auth-header">
            <div class="auth-logo">⚡</div>
            <h2 id="authModalHeading">Citizen Sign In</h2>
            <p id="authModalSubheading">Enter your email and password to continue</p>
          </div>

          <div class="auth-tabs" id="authModalTabs">
            <button type="button" class="auth-tab-btn active" id="modalTabSignInBtn">Sign In</button>
            <button type="button" class="auth-tab-btn" id="modalTabSignUpBtn">Create Account</button>
          </div>

          <div class="auth-body">
            <div id="modalAuthAlert" style="margin-bottom: 14px;"></div>

            <!-- SIGN IN FORM -->
            <form id="modalSignInForm">
              <div class="form-group">
                <label for="modalLoginEmail">Email Address <span class="required-star">*</span></label>
                <input type="email" id="modalLoginEmail" placeholder="your.email@example.com" required autocomplete="email">
              </div>

              <div class="form-group">
                <label for="modalLoginPassword">Password <span class="required-star">*</span></label>
                <input type="password" id="modalLoginPassword" placeholder="Enter your password" required autocomplete="current-password">
              </div>

              <button type="submit" id="modalSignInSubmitBtn" class="btn-green" style="width: 100%; font-size: 15px; padding: 12px; margin-top: 6px;">
                Sign In to Urja Setu
              </button>

              <div class="auth-switch-link">
                Don't have an account yet? <a id="modalSwitchToSignUp">Create one now</a>
              </div>
            </form>

            <!-- SIGN UP FORM -->
            <form id="modalSignUpForm" style="display: none;">
              <div class="form-group">
                <label for="modalSignupName">Full Name <span class="required-star">*</span></label>
                <input type="text" id="modalSignupName" placeholder="e.g. Ramesh Kumar" required maxlength="100" autocomplete="name">
              </div>

              <div class="form-group">
                <label for="modalSignupEmail">Email Address <span class="required-star">*</span></label>
                <input type="email" id="modalSignupEmail" placeholder="your.email@example.com" required autocomplete="email">
              </div>

              <div class="form-group form-row">
                <div>
                  <label for="modalSignupVillage">Village / Taluka</label>
                  <input type="text" id="modalSignupVillage" placeholder="e.g. Kapriwas" maxlength="100">
                </div>
                <div>
                  <label for="modalSignupPhone">Mobile Number</label>
                  <input type="tel" id="modalSignupPhone" placeholder="10-digit mobile" maxlength="10">
                </div>
              </div>

              <div class="form-group">
                <label for="modalSignupPassword">Password <span class="required-star">*</span></label>
                <input type="password" id="modalSignupPassword" placeholder="Minimum 6 characters" required minlength="6" autocomplete="new-password">
              </div>

              <div class="form-group">
                <label for="modalSignupConfirmPassword">Confirm Password <span class="required-star">*</span></label>
                <input type="password" id="modalSignupConfirmPassword" placeholder="Re-enter password" required minlength="6" autocomplete="new-password">
              </div>

              <button type="submit" id="modalSignUpSubmitBtn" class="btn-green" style="width: 100%; font-size: 15px; padding: 12px; margin-top: 6px;">
                Create Urja Setu Account
              </button>

              <div class="auth-switch-link">
                Already have an account? <a id="modalSwitchToSignIn">Sign in here</a>
              </div>
            </form>

            <!-- LOGGED IN PROFILE VIEW -->
            <div id="modalLoggedInView" style="display: none; text-align: center; padding: 10px 0;">
              <div style="width: 58px; height: 58px; border-radius: 50%; background: #ecfdf5; border: 2px solid #a7f3d0; color: #065f46; display: flex; align-items: center; justify-content: center; font-size: 26px; margin: 0 auto 12px auto;">
                👤
              </div>
              <h3 id="modalProfileName" style="color: #1a202c; margin-bottom: 4px;">User Name</h3>
              <p id="modalProfileEmail" style="color: #64748b; font-size: 13.5px; margin-bottom: 16px;">user@example.com</p>

              <div style="background: #faf8f5; border: 1px solid #e5e0d8; border-radius: 8px; padding: 12px 16px; text-align: left; margin-bottom: 18px; font-size: 13.5px;">
                <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                  <span style="color: #64748b;">Account Role:</span>
                  <strong id="modalProfileRole" style="text-transform: capitalize; color: #2e7d52;">Citizen</strong>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
                  <span style="color: #64748b;">Village:</span>
                  <strong id="modalProfileVillage">--</strong>
                </div>
                <div style="display: flex; justify-content: space-between;">
                  <span style="color: #64748b;">Mobile:</span>
                  <strong id="modalProfilePhone">--</strong>
                </div>
              </div>

              <div style="display: flex; flex-direction: column; gap: 8px;">
                <a href="dashboard.html" class="btn-green" style="padding: 10px; text-align: center; text-decoration: none;">View Analytics Dashboard</a>
                <a href="report.html" class="btn-gold" style="padding: 10px; text-align: center; text-decoration: none;">Report Power Outage</a>
                <button type="button" id="modalSignOutBtn" class="btn-danger-outline" style="padding: 9px; cursor: pointer; border-radius: 6px;">Sign Out</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }

  /**
   * 2. UPDATE TOP NAVIGATION AUTH BUTTON
   */
  function updateNavAuth() {
    const navAuthLink = document.getElementById('navAuthLink');
    if (!navAuthLink) return;

    const user = window.getCurrentUser();
    if (user && user.name) {
      const firstName = user.name.split(' ')[0];
      navAuthLink.innerHTML = `<span class="auth-user-badge"><span class="avatar-circle">👤</span> ${escapeText(firstName)}</span>`;
      navAuthLink.title = `Signed in as ${user.email} (Click to view profile)`;
    } else {
      navAuthLink.innerHTML = 'Login / Sign Up';
      navAuthLink.title = 'Sign in or create an account';
    }
  }

  /**
   * 3. MODAL CONTROLS (Open, Close, Tabs)
   */
  function showModalAlert(type, message) {
    const alertEl = document.getElementById('modalAuthAlert');
    if (alertEl) {
      alertEl.innerHTML = `<div class="alert alert-${type}">${message}</div>`;
    }
  }

  function clearModalAlert() {
    const alertEl = document.getElementById('modalAuthAlert');
    if (alertEl) alertEl.innerHTML = '';
  }

  function switchToSignInTab() {
    clearModalAlert();
    document.getElementById('modalTabSignInBtn').classList.add('active');
    document.getElementById('modalTabSignUpBtn').classList.remove('active');
    document.getElementById('modalSignInForm').style.display = 'block';
    document.getElementById('modalSignUpForm').style.display = 'none';
    document.getElementById('authModalHeading').textContent = 'Citizen Sign In';
    document.getElementById('authModalSubheading').textContent = 'Enter your email and password to continue';
    const emailInput = document.getElementById('modalLoginEmail');
    if (emailInput) setTimeout(() => emailInput.focus(), 100);
  }

  function switchToSignUpTab() {
    clearModalAlert();
    document.getElementById('modalTabSignUpBtn').classList.add('active');
    document.getElementById('modalTabSignInBtn').classList.remove('active');
    document.getElementById('modalSignUpForm').style.display = 'block';
    document.getElementById('modalSignInForm').style.display = 'none';
    document.getElementById('authModalHeading').textContent = 'Create Citizen Account';
    document.getElementById('authModalSubheading').textContent = 'Register to report and track power cuts in your village';
    const nameInput = document.getElementById('modalSignupName');
    if (nameInput) setTimeout(() => nameInput.focus(), 100);
  }

  function openAuthModal(mode = 'signin') {
    ensureAuthModal();
    const backdrop = document.getElementById('authModalBackdrop');
    if (!backdrop) return;

    const user = window.getCurrentUser();
    const tabs = document.getElementById('authModalTabs');
    const signInForm = document.getElementById('modalSignInForm');
    const signUpForm = document.getElementById('modalSignUpForm');
    const loggedInView = document.getElementById('modalLoggedInView');

    clearModalAlert();

    if (user) {
      // Show profile
      tabs.style.display = 'none';
      signInForm.style.display = 'none';
      signUpForm.style.display = 'none';
      loggedInView.style.display = 'block';

      document.getElementById('authModalHeading').textContent = 'Citizen Account';
      document.getElementById('authModalSubheading').textContent = 'You are currently signed in';

      document.getElementById('modalProfileName').textContent = user.name || 'Citizen';
      document.getElementById('modalProfileEmail').textContent = user.email || '';
      document.getElementById('modalProfileRole').textContent = user.role || 'Citizen';
      document.getElementById('modalProfileVillage').textContent = user.village || 'Not specified';
      document.getElementById('modalProfilePhone').textContent = user.phone || 'Not specified';
    } else {
      tabs.style.display = 'flex';
      loggedInView.style.display = 'none';

      if (mode === 'signup') {
        switchToSignUpTab();
      } else {
        switchToSignInTab();
      }
    }

    backdrop.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeAuthModal() {
    const backdrop = document.getElementById('authModalBackdrop');
    if (backdrop) {
      backdrop.classList.remove('open');
      document.body.style.overflow = '';
      clearModalAlert();
      // Remove any lingering hash
      if (window.location.hash === '#login' || window.location.hash === '#signup' || window.location.hash === '#signin') {
        history.replaceState(null, document.title, window.location.pathname + window.location.search);
      }
    }
  }

  /**
   * 4. SETUP EVENT LISTENERS
   */
  function setupModalListeners() {
    ensureAuthModal();

    const backdrop = document.getElementById('authModalBackdrop');
    const closeBtn = document.getElementById('authModalCloseBtn');
    const tabSignInBtn = document.getElementById('modalTabSignInBtn');
    const tabSignUpBtn = document.getElementById('modalTabSignUpBtn');
    const switchToSignUp = document.getElementById('modalSwitchToSignUp');
    const switchToSignIn = document.getElementById('modalSwitchToSignIn');
    const signInForm = document.getElementById('modalSignInForm');
    const signUpForm = document.getElementById('modalSignUpForm');
    const signOutBtn = document.getElementById('modalSignOutBtn');
    const signInSubmitBtn = document.getElementById('modalSignInSubmitBtn');
    const signUpSubmitBtn = document.getElementById('modalSignUpSubmitBtn');

    // Close on backdrop click (click outside card)
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeAuthModal();
    });

    if (closeBtn) closeBtn.addEventListener('click', closeAuthModal);

    // ESC key closes modal
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop.classList.contains('open')) {
        closeAuthModal();
      }
    });

    // Tab buttons
    tabSignInBtn.addEventListener('click', switchToSignInTab);
    tabSignUpBtn.addEventListener('click', switchToSignUpTab);
    switchToSignUp.addEventListener('click', switchToSignUpTab);
    switchToSignIn.addEventListener('click', switchToSignInTab);

    // Sign In Submit
    signInForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearModalAlert();

      const email = document.getElementById('modalLoginEmail').value.trim();
      const password = document.getElementById('modalLoginPassword').value;

      try {
        signInSubmitBtn.disabled = true;
        signInSubmitBtn.textContent = 'Verifying credentials...';

        const res = await fetch('/api/auth/signin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to sign in.');
        }

        // Store session
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data.user));
        updateNavAuth();

        showModalAlert('success', `✅ ${escapeText(data.message)}`);

        // Close modal smoothly after brief feedback
        setTimeout(() => {
          closeAuthModal();
        }, 900);
      } catch (err) {
        showModalAlert('error', `⚠️ ${escapeText(err.message)}`);
      } finally {
        signInSubmitBtn.disabled = false;
        signInSubmitBtn.textContent = 'Sign In to Urja Setu';
      }
    });

    // Sign Up Submit
    signUpForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearModalAlert();

      const name = document.getElementById('modalSignupName').value.trim();
      const email = document.getElementById('modalSignupEmail').value.trim();
      const village = document.getElementById('modalSignupVillage').value.trim();
      const phone = document.getElementById('modalSignupPhone').value.trim();
      const password = document.getElementById('modalSignupPassword').value;
      const confirmPassword = document.getElementById('modalSignupConfirmPassword').value;

      if (password !== confirmPassword) {
        showModalAlert('error', '⚠️ Passwords do not match. Please re-enter.');
        return;
      }

      if (password.length < 6) {
        showModalAlert('error', '⚠️ Password must be at least 6 characters.');
        return;
      }

      if (phone && !/^\d{10}$/.test(phone)) {
        showModalAlert('error', '⚠️ Mobile number must be exactly 10 digits.');
        return;
      }

      try {
        signUpSubmitBtn.disabled = true;
        signUpSubmitBtn.textContent = 'Creating account in MongoDB...';

        const res = await fetch('/api/auth/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, village, phone, password })
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Failed to create account.');
        }

        showModalAlert('success', `🎉 ${escapeText(data.message)}`);

        // Switch to Sign In tab with email pre-filled
        setTimeout(() => {
          switchToSignInTab();
          document.getElementById('modalLoginEmail').value = email;
          document.getElementById('modalLoginPassword').focus();
          showModalAlert('success', 'Account registered in MongoDB Atlas! Enter password to sign in.');
        }, 1300);
      } catch (err) {
        showModalAlert('error', `⚠️ ${escapeText(err.message)}`);
      } finally {
        signUpSubmitBtn.disabled = false;
        signUpSubmitBtn.textContent = 'Create Urja Setu Account';
      }
    });

    // Sign Out
    if (signOutBtn) {
      signOutBtn.addEventListener('click', () => {
        localStorage.removeItem(STORAGE_KEY);
        updateNavAuth();
        openAuthModal('signin');
        showModalAlert('info', 'You have been signed out.');
      });
    }
  }

  /**
   * 5. HOOK ALL LOGIN BUTTONS & LINKS ACROSS THE PAGE
   */
  function bindTriggerButtons() {
    // Intercept any link or button pointing to login
    document.querySelectorAll('a[href="login.html"], a[href="#login"], a[href="#signin"], #navAuthLink, .open-auth-btn').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        openAuthModal('signin');
      });
    });

    document.querySelectorAll('a[href="#signup"]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        openAuthModal('signup');
      });
    });
  }

  // INITIALIZE ON DOM READY
  document.addEventListener('DOMContentLoaded', () => {
    // If user is directly on login.html, redirect them to index.html#login
    if (window.location.pathname.endsWith('login.html')) {
      window.location.replace('index.html#login');
      return;
    }

    ensureAuthModal();
    setupModalListeners();
    updateNavAuth();
    bindTriggerButtons();

    // Check if page was loaded with #login or #signup
    if (window.location.hash === '#signup') {
      openAuthModal('signup');
    } else if (window.location.hash === '#login' || window.location.hash === '#signin') {
      openAuthModal('signin');
    }
  });

  // Expose global methods
  window.openAuthModal = openAuthModal;
  window.closeAuthModal = closeAuthModal;
})();
