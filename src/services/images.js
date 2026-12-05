'use strict';

const imageRepository = require('../repositories/imageRepository');

const URL_PREFIX = '/api/images/';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function saveForItem(itemId, file, runner) {
  const row = await imageRepository.create(
    { itemId, mimeType: file.mimetype, byteSize: file.size, data: file.buffer },
    runner
  );
  return `${URL_PREFIX}${row.id}`;
}

function idFromUrl(url) {
  if (typeof url !== 'string' || !url.startsWith(URL_PREFIX)) return null;
  const id = url.slice(URL_PREFIX.length);
  return UUID_RE.test(id) ? id : null;
}

async function removeByUrl(url, runner) {
  const id = idFromUrl(url);
  if (!id) return;
  await imageRepository.remove(id, runner).catch(() => {});
}

module.exports = { saveForItem, removeByUrl, idFromUrl, URL_PREFIX };
