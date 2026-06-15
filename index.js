import axios from 'axios';
import fs from 'fs/promises';
import path from 'path';

const CACHE_FILE = path.join(process.cwd(), 'cache.json');

const TTL = {
  IMESSAGE: 60 * 24 * 60 * 60 * 1000, // 60 days
  SMS: 3 * 24 * 60 * 60 * 1000,         // 3 days
  ERROR: 15 * 60 * 1000,                // 15 minutes
};

/**
 * Check if a phone number or email has iMessage via BlueBubbles Private API.
 *
 * The caller decides which BlueBubbles server to use — this function never
 * picks an account, never sends messages, and never mutates routing state.
 *
 * @param {string} address - Phone number or email (e.g. +61400123456, someone@icloud.com)
 * @param {Object} config
 * @param {string} config.serverUrl - BlueBubbles server URL
 * @param {string} config.password - BlueBubbles API password
 * @param {boolean} [config.skipCache=false] - Skip cache and force a fresh lookup
 * @returns {Promise<Object>}
 */
export async function checkIMessageAvailability(address, config) {
  if (!config || typeof config !== 'object') {
    throw new Error('config object is required');
  }
  const { serverUrl, password, skipCache = false, timeout = 45000 } = config;

  if (!serverUrl || typeof serverUrl !== 'string') {
    throw new Error('config.serverUrl is required');
  }
  if (!password || typeof password !== 'string') {
    throw new Error('config.password is required');
  }
  if (!address || typeof address !== 'string') {
    throw new Error('address is required');
  }

  const normalized = normalizeAddress(address);

  // 1. Check cache
  if (!skipCache) {
    const cached = await getCachedResult(normalized);
    if (cached) {
      const now = Date.now();
      const expiresAt = new Date(cached.expiresAt).getTime();
      const isStale = now > expiresAt;

      if (!isStale) {
        return { ...cached.result, cached: true, stale: false, shouldRefresh: false };
      }

      // SMS stale: return immediately with shouldRefresh=true, refresh in background
      if (cached.result.service === 'SMS') {
        refreshInBackground(normalized, config);
        return { ...cached.result, cached: true, stale: true, shouldRefresh: true };
      }

      // iMessage or Unknown stale: refresh synchronously
    }
  }

  // 2. Fetch from BlueBubbles
  return fetchAvailability(normalized, config, timeout);
}

/**
 * Check multiple addresses in parallel batches.
 *
 * @param {string[]} addresses
 * @param {Object} config
 * @param {number} [concurrency=5]
 * @returns {Promise<Object[]>}
 */
export async function checkBatch(addresses, config, concurrency = 5) {
  if (!Array.isArray(addresses)) {
    throw new Error('addresses must be an array');
  }

  const results = [];
  for (let i = 0; i < addresses.length; i += concurrency) {
    const batch = addresses.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map((addr) => checkIMessageAvailability(addr, config).catch((err) => ({
        ok: false,
        address: normalizeAddress(addr),
        available: null,
        service: 'Unknown',
        checkedAt: new Date().toISOString(),
        cached: false,
        stale: false,
        shouldRefresh: false,
        error: err.message || 'unknown',
      })))
    );
    results.push(...batchResults);
  }
  return results;
}

// ---- internal ----

async function fetchAvailability(normalized, config, timeout) {
  const { serverUrl, password } = config;
  const checkedAt = new Date().toISOString();

  try {
    const response = await axios.get(
      `${serverUrl}/api/v1/handle/availability/imessage`,
      {
        params: { password, address: normalized },
        timeout,
      }
    );

    const available = response.data?.data?.available;

    if (typeof available !== 'boolean') {
      throw new Error('BlueBubbles did not return an availability boolean');
    }

    const result = {
      ok: true,
      address: normalized,
      available,
      service: available ? 'iMessage' : 'SMS',
      checkedAt,
      cached: false,
      stale: false,
      shouldRefresh: false,
    };

    await saveToCache(normalized, result);
    return result;
  } catch (error) {
    // Config / auth errors should still throw
    if (isConfigError(error)) {
      throw error;
    }

    const code = classifyError(error);
    const result = {
      ok: false,
      address: normalized,
      available: null,
      service: 'Unknown',
      checkedAt,
      cached: false,
      stale: false,
      shouldRefresh: false,
      error: code,
    };

    // Cache errors briefly so we don't hammer a struggling server
    await saveToCache(normalized, result);
    return result;
  }
}

function isConfigError(error) {
  if (!error || !error.response) return false;
  const status = error.response.status;
  return status === 401 || status === 403;
}

function classifyError(error) {
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') return 'timeout';
  if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') return 'unreachable';
  if (error.response) {
    const status = error.response.status;
    if (status === 401) return 'unauthorized';
    if (status === 403) return 'forbidden';
    if (status >= 500) return 'server_error';
    if (status >= 400) return 'client_error';
  }
  return error.message || 'unknown';
}

async function getCachedResult(address) {
  try {
    const raw = await fs.readFile(CACHE_FILE, 'utf-8');
    const cache = JSON.parse(raw);
    return cache[address] || null;
  } catch {
    return null;
  }
}

async function saveToCache(address, result) {
  try {
    let cache = {};
    try {
      const raw = await fs.readFile(CACHE_FILE, 'utf-8');
      cache = JSON.parse(raw);
    } catch {
      // cache doesn't exist yet
    }

    const ttl = result.ok
      ? (result.available ? TTL.IMESSAGE : TTL.SMS)
      : TTL.ERROR;

    cache[address] = {
      result: { ...result, cached: false, stale: false, shouldRefresh: false },
      checkedAt: result.checkedAt,
      expiresAt: new Date(Date.now() + ttl).toISOString(),
    };

    await fs.writeFile(CACHE_FILE, JSON.stringify(cache, null, 2));
  } catch (err) {
    // Cache write failures are non-fatal
    console.warn('[imessage-checker] cache write failed:', err.message);
  }
}

function refreshInBackground(address, config) {
  // Fire-and-forget refresh; errors are swallowed
  fetchAvailability(address, config, 45000).catch(() => {});
}

export function normalizeAddress(input) {
  if (!input || typeof input !== 'string') return '';
  const trimmed = input.trim();

  if (trimmed.includes('@')) {
    return trimmed.toLowerCase();
  }

  let digits = trimmed.replace(/\D/g, '');

  if (digits.startsWith('0')) {
    digits = '61' + digits.slice(1);
  }
  if (!digits.startsWith('61')) {
    digits = '61' + digits;
  }

  return '+' + digits;
}
