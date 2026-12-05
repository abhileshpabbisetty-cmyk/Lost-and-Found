/** Registration page: creates the account and signs the user straight in. */

import { authApi, clearSession, getToken, setSession } from '../api.js';
import { initLayout } from '../auth.js';
import { applyApiErrors, clearErrors, hideAlert, setFieldError, showAlert, toast } from '../ui.js';

initLayout('register');

const form = document.getElementById('registerForm');
const formError = document.getElementById('formError');
const submitBtn = document.getElementById('submitBtn');
const params = new URLSearchParams(window.location.search);
const next = params.get('next') || '/dashboard.html';
const safeNext =
  next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/dashboard.html';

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
  const name = fields.name.value.trim();
  const email = fields.email.value.trim();
  const password = fields.password.value;
  const confirmPassword = fields.confirmPassword.value;
  let ok = true;

  if (name.length < 2) {
    setFieldError(form, 'name', 'Please enter your full name');
    ok = false;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    setFieldError(form, 'email', 'Enter a valid email address');
    ok = false;
  }
  if (password.length < 8) {
    setFieldError(form, 'password', 'Password must be at least 8 characters long');
    ok = false;
  }
  if (password !== confirmPassword) {
    setFieldError(form, 'confirmPassword', 'Passwords do not match');
    ok = false;
  }
  if (!ok) return;

  submitBtn.disabled = true;
  submitBtn.textContent = 'Creating account...';

  try {
    const data = await authApi.register({ name, email, password });
    setSession(data.token, data.user);
    toast('Account created. Welcome!');
    window.location.href = safeNext;
  } catch (err) {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Create account';
    const mapped = applyApiErrors(form, err.details);
    showAlert(formError, mapped ? 'Please check the highlighted fields.' : err.message);
  }
});
