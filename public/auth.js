// Match the current hostname (localhost or 127.0.0.1) so session cookies stay same-site
const API_BASE_URL = `http://${window.location.hostname}:3000`;

// Grab existing elements from public/index.html
const showLoginBtn = document.getElementById('showLoginBtn');
const showRegisterBtn = document.getElementById('showRegisterBtn');
const authMessage = document.getElementById('authMessage');

const loginForm = document.getElementById('loginForm');
const loginEmailInput = document.getElementById('loginEmail');
const loginPasswordInput = document.getElementById('loginPassword');

const registerForm = document.getElementById('registerForm');
const registerNameInput = document.getElementById('registerName');
const registerEmailInput = document.getElementById('registerEmail');
const registerPasswordInput = document.getElementById('registerPassword');

// Show a success or error message inside #authMessage
function showMessage(text, type) {
  authMessage.textContent = text;
  authMessage.className = `message ${type}`;
}

// Hide and clear #authMessage
function clearMessage() {
  authMessage.textContent = '';
  authMessage.className = 'message hidden';
}

// Switch to the Login form and update tab styling
function showLoginView(keepMessage = false) {
  loginForm.classList.remove('hidden');
  registerForm.classList.add('hidden');

  showLoginBtn.classList.add('active');
  showLoginBtn.setAttribute('aria-pressed', 'true');

  showRegisterBtn.classList.remove('active');
  showRegisterBtn.setAttribute('aria-pressed', 'false');

  if (!keepMessage) {
    clearMessage();
  }
}

// Switch to the Registration form and update tab styling
function showRegisterView() {
  registerForm.classList.remove('hidden');
  loginForm.classList.add('hidden');

  showRegisterBtn.classList.add('active');
  showRegisterBtn.setAttribute('aria-pressed', 'true');

  showLoginBtn.classList.remove('active');
  showLoginBtn.setAttribute('aria-pressed', 'false');

  clearMessage();
}

// Tab button event listeners
showLoginBtn.addEventListener('click', () => {
  showLoginView(false);
});

showRegisterBtn.addEventListener('click', () => {
  showRegisterView();
});

// Handle User Registration (POST /api/register)
registerForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();

  const name = registerNameInput.value.trim();
  const email = registerEmailInput.value.trim();
  const password = registerPasswordInput.value;

  if (!name || !email || !password) {
    showMessage('Please fill in your name, email, and password.', 'error');
    return;
  }

  if (password.length < 8) {
    showMessage('Password must be at least 8 characters long.', 'error');
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'include',
      body: JSON.stringify({ name, email, password })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(
        data.message || 'Registration failed. Please check your details.',
        'error'
      );
      return;
    }

    // Clear the registration form, switch to Login, and show success message
    registerForm.reset();
    loginEmailInput.value = email;
    showLoginView(true);
    showMessage(
      data.message || 'Registration successful! Please log in.',
      'success'
    );
  } catch (error) {
    console.error('Registration network error:', error);
    showMessage(
      'Unable to reach the server. Please make sure the backend is running.',
      'error'
    );
  }
});

// Handle User Login (POST /api/login)
loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearMessage();

  const email = loginEmailInput.value.trim();
  const password = loginPasswordInput.value;

  if (!email || !password) {
    showMessage('Please enter both your email and password.', 'error');
    return;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      credentials: 'include',
      body: JSON.stringify({ email, password })
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showMessage(
        data.message || 'Invalid email or password. Please try again.',
        'error'
      );
      return;
    }

    // Redirect to the protected dashboard after successful login
    window.location.href = 'dashboard.html';
  } catch (error) {
    console.error('Login network error:', error);
    showMessage(
      'Unable to reach the server. Please make sure the backend is running.',
      'error'
    );
  }
});
