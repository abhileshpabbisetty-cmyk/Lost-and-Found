import { authApi, clearSession, getToken, setSession } from '../api.js';
import { initLayout } from '../auth.js';
import { applyApiErrors, clearErrors, hideAlert, setFieldError, showAlert, toast } from '../ui.js';

initLayout('login');

const form = document.getElementById('loginForm');
const formError = document.getElementById('formError');
const submitBtn = document.getElementById('submitBtn');
const params = new URLSearchParams(window.location.search);
const next = params.get('next') || '/dashboard.html';

const safeNext =
  next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/dashboard.html';

const reason = params.get('reason');
if (reason) showAlert(formError, reason);

const registerLink = document.getElementById('registerLink');
if (registerLink && params.get('next')) {
  registerLink.href = `/register.html?next=${encodeURIComponent(safeNext)}`;
}

async function redirectIfAlreadySignedIn() {
  if (!getToken()) return;
  try {
    await authApi.me();
    window.location.replace(safeNext);
  } catch (_err) {
    clearSession();
  }
}

redirectIfAlreadySignedIn();

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  hideAlert(formError);
  clearErrors(form);

  const fields = form.elements;
  const email = fields.email.value.trim();
  const password = fields.password.value;
  let ok = true;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    setFieldError(form, 'email', 'Enter a valid email address');
    ok = false;
  }
  if (!password) {
    setFieldError(form, 'password', 'Password is required');
    ok = false;
  }
  if (!ok) return;

  submitBtn.disabled = true;
  submitBtn.textContent = 'Logging in...';

  try {
    const data = await authApi.login({ email, password });
    setSession(data.token, data.user);
    toast(`Welcome back, ${data.user.name.split(' ')[0]}`);
    window.location.href = safeNext;
  } catch (err) {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Log in';
    const mapped = applyApiErrors(form, err.details);
    showAlert(formError, mapped ? 'Please check the highlighted fields.' : err.message);
  }
});
