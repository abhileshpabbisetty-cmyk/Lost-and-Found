'use strict';

/**
 * Item image storage.
 *
 * Production (and Render) uses a Supabase Storage bucket, because a deployed
 * container's local filesystem is wiped on every redeploy. When Supabase is
 * not configured the file is written to public/uploads instead, so the app
 * still runs locally with nothing but Postgres.
 */

const path = require('path');
const fs = require('fs/promises');
const crypto = require('crypto');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

const LOCAL_DIR = path.join(__dirname, '..', '..', 'public', 'uploads');
const LOCAL_PREFIX = '/uploads/';

const EXT_BY_MIME = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

let cachedClient = null;

function supabaseClient() {
  if (!config.supabase.enabled) return null;
  if (!cachedClient) {
    // Required lazily so the dependency is only loaded when it is used.
    const { createClient } = require('@supabase/supabase-js');
    cachedClient = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedClient;
}

function buildName(file) {
  const ext = EXT_BY_MIME[file.mimetype] || '.jpg';
  return `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
}

/**
 * Uploads a multer memory file and returns the public URL to store on the item.
 * @param {{ buffer: Buffer, mimetype: string }|undefined} file
 * @returns {Promise<string|null>}
 */
async function saveItemImage(file) {
  if (!file) return null;

  const name = buildName(file);
  const client = supabaseClient();

  if (client) {
    const objectPath = `items/${name}`;
    const { error } = await client.storage
      .from(config.supabase.bucket)
      .upload(objectPath, file.buffer, {
        contentType: file.mimetype,
        cacheControl: '31536000',
        upsert: false,
      });

    if (error) {
      throw new ApiError(502, `Image upload to storage failed: ${error.message}`);
    }

    const { data } = client.storage.from(config.supabase.bucket).getPublicUrl(objectPath);
    return data.publicUrl;
  }

  await fs.mkdir(LOCAL_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_DIR, name), file.buffer);
  return `${LOCAL_PREFIX}${name}`;
}

/** Best effort: a missing file must never block deleting the listing. */
async function deleteItemImage(imageUrl) {
  if (!imageUrl) return;

  if (imageUrl.startsWith(LOCAL_PREFIX)) {
    await fs.unlink(path.join(LOCAL_DIR, path.basename(imageUrl))).catch(() => {});
    return;
  }

  const client = supabaseClient();
  if (!client) return;

  const marker = `/object/public/${config.supabase.bucket}/`;
  const index = imageUrl.indexOf(marker);
  if (index === -1) return;

  const objectPath = imageUrl.slice(index + marker.length);
  await client.storage.from(config.supabase.bucket).remove([objectPath]).catch(() => {});
}

module.exports = { saveItemImage, deleteItemImage, LOCAL_DIR };
