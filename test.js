import { checkIMessageAvailability } from './index.js';

// Set via environment variables or edit the placeholders below.
// Never commit real passwords or tunnel URLs.
const SERVER_URL = process.env.BB_SERVER_URL || 'https://your-tunnel.trycloudflare.com';
const PASSWORD   = process.env.BB_PASSWORD     || 'your-bluebubbles-password';

async function main() {
  const testAddress = process.argv[2];
  if (!testAddress) {
    console.log('Usage: node test.js +61400123456');
    process.exit(0);
  }

  console.log(`Checking ${testAddress}...`);

  try {
    const result = await checkIMessageAvailability(testAddress, {
      serverUrl: SERVER_URL,
      password: PASSWORD,
    });
    console.log('\nResult:', JSON.stringify(result, null, 2));
  } catch (err) {
    console.error('\nFatal error:', err.message);
    process.exit(1);
  }
}

main();
