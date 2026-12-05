/**
 * Report page: creates a new listing, or edits an existing one when the URL
 * carries ?id=<itemId> (only the owner or an admin may edit).
 */

import { itemsApi, metaApi } from '../api.js';
import { currentUser, endSession, initLayout, isLoggedIn } from '../auth.js';
import {
  applyApiErrors,
  clearErrors,
  fillSelect,
  setFieldError,
  showAlert,
  hideAlert,
  toast,
} from '../ui.js';

initLayout('report');

const gate = document.getElementById('authGate');
const panel = document.getElementById('reportPanel');
const form = document.getElementById('itemForm');
const formError = document.getElementById('formError');
const submitBtn = document.getElementById('submitBtn');
const submitNote = document.getElementById('submitNote');
const titleEl = document.getElementById('formTitle');
const descInput = document.getElementById('description');
const descCount = document.getElementById('descCount');
const imageInput = document.getElementById('image');
const imagePreview = document.getElementById('imagePreview');

const params = new URLSearchParams(window.location.search);
const editId = params.get('id');
const isEdit = Boolean(editId);

/** Formats a date as yyyy-mm-dd from its local parts (never via UTC). */
function toDateInputValue(value) {
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function todayISO() {
  return toDateInputValue(new Date());
}

/** Client-side checks mirror the server rules so feedback is instant. */
function validate() {
  clearErrors(form);
  const errors = {};
  const data = new FormData(form);

  const title = (data.get('title') || '').toString().trim();
  const description = (data.get('description') || '').toString().trim();
  const category = (data.get('category') || '').toString();
  const location = (data.get('location') || '').toString();
  const date = (data.get('dateLostOrFound') || '').toString();

  if (title.length < 3) errors.title = 'Item name must be at least 3 characters long';
  if (description.length < 10) errors.description = 'Please write at least 10 characters';
  if (description.length > 1000) errors.description = 'Description cannot exceed 1000 characters';
  if (!category) errors.category = 'Choose a category';
  if (!location) errors.location = 'Choose a campus location';
  if (!date) errors.dateLostOrFound = 'Pick the date';
  // Compare as strings: parsing 'YYYY-MM-DD' gives UTC midnight, which is
  // already "in the future" for a user a few hours behind UTC.
  else if (date > todayISO()) errors.dateLostOrFound = 'The date cannot be in the future';

  const file = imageInput.files && imageInput.files[0];
  if (file) {
    if (file.size > 2 * 1024 * 1024) errors.image = 'Image must be smaller than 2 MB';
    else if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
      errors.image = 'Only JPG, PNG, WEBP or GIF images are allowed';
    }
  }

  const fields = Object.keys(errors);
  fields.forEach((field) => setFieldError(form, field, errors[field]));
  if (fields.length > 0) {
    const first = form.querySelector(`[name="${fields[0]}"]`);
    if (first) first.focus();
  }
  return fields.length === 0;
}

async function loadOptions() {
  const options = await metaApi.options();
  fillSelect(document.getElementById('category'), options.categories);
  fillSelect(document.getElementById('location'), options.locations);
  return options;
}

async function prefillForEdit() {
  titleEl.textContent = 'Edit your listing';
  submitBtn.textContent = 'Save changes';
  document.title = 'Edit listing | Campus Lost & Found';

  const data = await itemsApi.get(editId);
  const item = data.item;
  const user = currentUser();
  const ownerId = item.owner && item.owner.id;

  if (!user || (user.id !== ownerId && user.role !== 'admin')) {
    showAlert(formError, 'You can only edit your own listings.');
    form.querySelectorAll('input, select, textarea, button').forEach((el) => {
      el.disabled = true;
    });
    return;
  }

  // Use form.elements[...] rather than form.<field>: HTMLFormElement already has
  // properties called `title`, `name` and `action`, which would shadow the inputs.
  form.elements.title.value = item.title;
  form.elements.category.value = item.category;
  form.elements.location.value = item.location;
  form.elements.description.value = item.description;
  form.elements.locationDetail.value = item.locationDetail || '';
  form.elements.contactInfo.value = item.contactInfo || '';
  form.elements.dateLostOrFound.value = toDateInputValue(item.dateLostOrFound);
  const typeRadio = form.querySelector(`input[name="type"][value="${item.type}"]`);
  if (typeRadio) typeRadio.checked = true;

  descCount.textContent = String(item.description.length);

  // Status only makes sense on an existing listing.
  const statusField = document.getElementById('statusField');
  const statusSelect = document.getElementById('status');
  if (statusField && statusSelect) {
    statusField.hidden = false;
    statusSelect.disabled = false;
    statusSelect.value = item.status;
  }

  if (item.imageUrl) {
    imagePreview.src = item.imageUrl;
    imagePreview.hidden = false;
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  hideAlert(formError);
  if (!validate()) return;

  submitBtn.disabled = true;
  submitBtn.textContent = isEdit ? 'Saving...' : 'Publishing...';
  submitNote.textContent = '';

  const data = new FormData(form);
  // The server reads `type` from the radio group; FormData already has it.
  if (!data.get('type')) data.set('type', 'lost');
  // On create the status field is disabled, so it is not submitted and the
  // server applies its default.
  if (!isEdit) data.delete('status');

  try {
    const result = isEdit ? await itemsApi.update(editId, data) : await itemsApi.create(data);
    toast(isEdit ? 'Listing updated' : 'Listing published');
    window.location.href = `/item.html?id=${encodeURIComponent(result.item.id)}`;
  } catch (err) {
    if (err.status === 401) return endSession('Your session ended. Please log in again.');
    submitBtn.disabled = false;
    submitBtn.textContent = isEdit ? 'Save changes' : 'Publish listing';

    const mapped = applyApiErrors(form, err.details);
    showAlert(formError, mapped ? 'Please fix the highlighted fields.' : err.message);
    toast(err.message, 'error');
  }
}

function wirePreview() {
  imageInput.addEventListener('change', () => {
    const file = imageInput.files && imageInput.files[0];
    if (!file) {
      imagePreview.hidden = true;
      imagePreview.removeAttribute('src');
      return;
    }
    imagePreview.src = URL.createObjectURL(file);
    imagePreview.hidden = false;
  });
}

function wireCharCount() {
  descInput.addEventListener('input', () => {
    descCount.textContent = String(descInput.value.length);
  });
}

async function boot() {
  if (!isLoggedIn()) {
    gate.hidden = false;
    panel.hidden = true;
    // Keep the listing being edited in the round trip through the login page.
    if (isEdit) {
      const target = `/report.html?id=${encodeURIComponent(editId)}`;
      gate.querySelectorAll('a[href^="/login.html"], a[href^="/register.html"]').forEach((link) => {
        const url = new URL(link.getAttribute('href'), window.location.origin);
        url.searchParams.set('next', target);
        link.href = url.pathname + url.search;
      });
    }
    return;
  }

  gate.hidden = true;
  panel.hidden = false;

  document.getElementById('dateLostOrFound').max = todayISO();
  if (!isEdit) {
    document.getElementById('dateLostOrFound').value = todayISO();
    const statusField = document.getElementById('statusField');
    const statusSelect = document.getElementById('status');
    if (statusField && statusSelect) {
      statusField.hidden = true;
      statusSelect.disabled = true;
    }
  }

  wirePreview();
  wireCharCount();
  form.addEventListener('submit', handleSubmit);
  document.getElementById('cancelBtn').addEventListener('click', () => {
    window.location.href = isEdit ? `/item.html?id=${encodeURIComponent(editId)}` : '/browse.html';
  });

  try {
    await loadOptions();
    if (isEdit) await prefillForEdit();
  } catch (err) {
    if (err.status === 401) {
      endSession('Your session ended. Please log in again.');
      return;
    }
    showAlert(formError, err.message);
  }
}

boot();
