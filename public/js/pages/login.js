/** Login page: validates input, signs in and returns to the requested page. */

import { authApi, setSession } from '../api.js';
import { initLayout, isLoggedIn } from '../auth.js';
import { applyApiErrors, clearErrors, hideAlert, setFieldError, showAlert, toast } from '../ui.js';

initLayout('login');

const form = document.getElementById('loginForm');
const formError = document.getElementById('formError');
const submitBtn = document.getElementById('submitBtn');
const params = new URLSearchParams(window.location.search);
const next = params.get('next') || '/dashboard.html';

// Only allow same-site redirects.
const safeNext = next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard.html';

if (isLoggedIn()) window.location.replace(safeNext);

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
