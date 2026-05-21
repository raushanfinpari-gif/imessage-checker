import { checkIMessageAvailability } from './index.js';

const SERVER_URL = process.env.BB_SERVER_URL || 'https://your-tunnel.trycloudflare.com';
const PASSWORD   = process.env.BB_PASSWORD     || 'your-bluebubbles-password';

async function main() {
  const testNumber = process.argv[2] || '+61477273504';
  console.log(`Checking ${testNumber}...`);

  try {
    const result = await checkIMessageAvailability(testNumber, {
      serverUrl: SERVER_URL,
      password: PASSWORD,
    });
    console.log('\nResult:', JSON.stringify(result, null, 2));
  } catch (err) {
    console.error('\nError:', err.message);
  }
}

main();
