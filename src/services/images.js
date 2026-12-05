'use strict';

/**
 * Item photos, stored inside PostgreSQL.
 *
 * The upload arrives in memory (see middleware/upload.js), is written to the
 * item_images table, and is served back by GET /api/images/:id. Nothing is
 * written to the container's disk, so images survive redeploys on Render.
 */

const imageRepository = require('../repositories/imageRepository');

const URL_PREFIX = '/api/images/';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Stores the uploaded file and returns the URL to save on the item.
 * @param {string} itemId
 * @param {{ buffer: Buffer, mimetype: string, size: number }} file
 */
async function saveForItem(itemId, file) {
  const row = await imageRepository.create({
    itemId,
    mimeType: file.mimetype,
    byteSize: file.size,
    data: file.buffer,
  });
  return `${URL_PREFIX}${row.id}`;
}

/** Pulls the image id out of a URL we produced, ignoring anything else. */
function idFromUrl(url) {
  if (typeof url !== 'string' || !url.startsWith(URL_PREFIX)) return null;
  const id = url.slice(URL_PREFIX.length);
  return UUID_RE.test(id) ? id : null;
}

/** Best effort: a missing image must never block updating the listing. */
async function removeByUrl(url) {
  const id = idFromUrl(url);
  if (!id) return;
  await imageRepository.remove(id).catch(() => {});
}

module.exports = { saveForItem, removeByUrl, idFromUrl, URL_PREFIX };
