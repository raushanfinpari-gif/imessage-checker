import axios from 'axios';
import fs from 'fs/promises';
import path from 'path';

const CACHE_FILE = path.join(process.cwd(), 'cache.json');
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

/**
 * Check if a phone number or email has iMessage via BlueBubbles Private API.
 *
 * @param {string} address - Phone number (e.g. +61400123456) or email (e.g. someone@icloud.com)
 * @param {Object} config - Configuration object
 * @param {string} config.serverUrl - BlueBubbles server URL (e.g. https://your-tunnel.trycloudflare.com)
 * @param {string} config.password - BlueBubbles API password
 * @param {boolean} [config.skipCache=false] - Skip cache and force a fresh lookup
 * @returns {Promise<{address: string, available: boolean, service: string, checkedAt: string, cached?: boolean}>}
 */
export async function checkIMessageAvailability(address, config) {
  const { serverUrl, password, skipCache = false } = config;

  if (!serverUrl || !password) {
    throw new Error('serverUrl and password are required');
  }
  if (!address) {
    throw new Error('address is required');
  }

  const normalized = address.includes('@')
    ? address.trim().toLowerCase()
    : formatPhoneNumber(address);

  // Try cache first
  if (!skipCache) {
    const cached = await loadCache();
    const entry = cached[normalized];
    if (entry && (Date.now() - new Date(entry.checkedAt).getTime()) < CACHE_TTL_MS) {
      return { ...entry, cached: true };
    }
  }

  // Query BlueBubbles
  const response = await axios.get(
    `${serverUrl}/api/v1/handle/availability/imessage`,
    {
      params: { password, address: normalized },
      timeout: 45000,
    }
  );

  const available = response.data?.data?.available;
  if (typeof available !== 'boolean') {
    throw new Error('BlueBubbles did not return an availability boolean');
  }

  const result = {
    address: normalized,
    available,
    service: available ? 'iMessage' : 'SMS',
    checkedAt: new Date().toISOString(),
  };

  // Save to cache
  const cache = await loadCache();
  cache[normalized] = result;
  await saveCache(cache);

  return result;
}

/**
 * Check multiple numbers in parallel batches.
 *
 * @param {string[]} addresses - Array of phone numbers or emails
 * @param {Object} config - Same config as checkIMessageAvailability
 * @param {number} [concurrency=5] - How many to check at once
 * @returns {Promise<Array<{address: string, available: boolean|null, ok: boolean, error?: string}>>}
 */
export async function checkBatch(addresses, config, concurrency = 5) {
  const results = [];
  for (let i = 0; i < addresses.length; i += concurrency) {
    const batch = addresses.slice(i, i + concurrency);
    const batchResults = await Promise.all(
      batch.map(async (addr) => {
        try {
          const res = await checkIMessageAvailability(addr, config);
          return { address: res.address, available: res.available, ok: true };
        } catch (err) {
          return { address: addr, available: null, ok: false, error: err.message };
        }
      })
    );
    results.push(...batchResults);
  }
  return results;
}

// ---- helpers ----

function formatPhoneNumber(input) {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith('0')) {
    digits = '61' + digits.slice(1);
  }
  if (!digits.startsWith('61')) {
    digits = '61' + digits;
  }
  return '+' + digits;
}

async function loadCache() {
  try {
    const raw = await fs.readFile(CACHE_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function saveCache(cache) {
  await fs.writeFile(CACHE_FILE, JSON.stringify(cache, null, 2));
}
