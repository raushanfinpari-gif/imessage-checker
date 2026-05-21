import { checkBatch } from './index.js';

// ===================== CONFIG =====================
const SERVER_URL = process.env.BB_SERVER_URL || 'https://your-tunnel.trycloudflare.com';
const PASSWORD   = process.env.BB_PASSWORD     || 'your-bluebubbles-password';
// ==================================================

// Add numbers here (with or without +, with or without spaces)
const NUMBERS = [
  '0450984219',
  '0403143577',
  '0431182663',
  // ... add more
];

async function main() {
  if (NUMBERS.length === 0) {
    console.log('Edit batch-check.js and add numbers to the NUMBERS array.');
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
      console.log(`${r.address.padEnd(16)} ✅ iMessage`);
    } else {
      smsOnly.push(r);
      console.log(`${r.address.padEnd(16)} ❌ SMS only`);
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

main().catch(console.error);
