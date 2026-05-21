# iMessage Checker

Check if a phone number or email address has **iMessage** before sending, using the [BlueBubbles](https://bluebubbles.app/) Private API.

## Why?

- Know ahead of time whether a number gets **blue bubbles** (iMessage) or **green bubbles** (SMS)
- Save SMS credits by routing iMessage-capable numbers through BlueBubbles instead of TallBob/SMS gateways
- 30-day built-in cache so you never check the same number twice in one month

## Install

```bash
npm install
```

## Quick Start

### 1. Set your BlueBubbles credentials

```bash
# Windows PowerShell
$env:BB_SERVER_URL = "https://your-tunnel.trycloudflare.com"
$env:BB_PASSWORD   = "your-bluebubbles-password"

# Or edit batch-check.js directly
```

### 2. Check a single number

```bash
npm test -- +61400123456
# or
node test.js +61400123456
```

### 3. Check a batch of numbers

Edit `batch-check.js`, add your numbers to the `NUMBERS` array, then:

```bash
npm run check
# or
node batch-check.js
```

### 4. Use as a module

```js
import { checkIMessageAvailability, checkBatch } from './index.js';

const result = await checkIMessageAvailability('+61400123456', {
  serverUrl: 'https://your-tunnel.trycloudflare.com',
  password: 'your-bluebubbles-password',
});

console.log(result);
// {
//   address: "+61400123456",
//   available: true,
//   service: "iMessage",
//   checkedAt: "2026-05-10T...",
//   cached: false
// }
```

## API

### `checkIMessageAvailability(address, config)`

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `address` | `string` | ✅ | Phone number or email |
| `config.serverUrl` | `string` | ✅ | BlueBubbles server URL |
| `config.password` | `string` | ✅ | BlueBubbles API password |
| `config.skipCache` | `boolean` | ❌ | Force fresh lookup |

### `checkBatch(addresses, config, concurrency = 5)`

Checks multiple addresses in parallel batches.

## Requirements

- BlueBubbles server with **Private API Helper** enabled
- `axios`

## Cache

Results are saved to `cache.json` with a **30-day TTL**. Pass `skipCache: true` to force a fresh lookup.

## License

MIT
