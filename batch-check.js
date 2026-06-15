import { checkBatch } from './index.js';

// ===================== CONFIG =====================
// Set via environment variables or edit the placeholders below.
// Never commit real passwords or tunnel URLs.
const SERVER_URL = process.env.BB_SERVER_URL || 'https://your-tunnel.trycloudflare.com';
const PASSWORD   = process.env.BB_PASSWORD     || 'your-bluebubbles-password';

// Add numbers here (with or without +, with or without spaces).
// Example placeholders only — replace at runtime.
const NUMBERS = [
  // '+61400123456',
  // '0400 123 456',
];
// ==================================================

async function main() {
  if (NUMBERS.length === 0) {
    console.log('Edit batch-check.js and add numbers to the NUMBERS array, or set BB_NUMBERS as JSON.');
    process.exit(0);
  }

  console.log(`Checking ${NUMBERS.length} number(s)...\n`);

  const results = await checkBatch(NUMBERS, { serverUrl: SERVER_URL, password: PASSWORD }, 5);

  const imessage = [];
  const smsOnly = [];
  const errors = [];

  for (const r of results) {
    if (!r.ok) {
      errors.push(r);
      console.log(`${r.address.padEnd(16)} ⚠️  ERROR: ${r.error}`);
    } else if (r.available) {
      imessage.push(r);
      console.log(`${r.address.padEnd(16)} ✅ iMessage${r.cached ? ' (cached)' : ''}${r.stale ? ' [stale]' : ''}`);
    } else {
      smsOnly.push(r);
      console.log(`${r.address.padEnd(16)} ❌ SMS only${r.cached ? ' (cached)' : ''}${r.stale ? ' [stale, refresh queued]' : ''}`);
    }
  }

  console.log(`\n--- Summary ---`);
  console.log(`Total:    ${results.length}`);
  console.log(`iMessage: ${imessage.length}`);
  console.log(`SMS only: ${smsOnly.length}`);
  console.log(`Errors:   ${errors.length}`);

  if (imessage.length) {
    console.log(`\n✅ iMessage numbers:`);
    imessage.forEach(r => console.log(`  ${r.address}`));
  }
  if (smsOnly.length) {
    console.log(`\n❌ SMS-only numbers:`);
    smsOnly.forEach(r => console.log(`  ${r.address}`));
  }
}

main().catch((err) => {
  console.error('Fatal:', err.message);
  process.exit(1);
});
