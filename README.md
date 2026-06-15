# iMessage Checker

A clean, reusable iMessage availability checker that queries a BlueBubbles Private API server. It never sends messages and never decides which BlueBubbles account to use — the caller supplies the server URL and password.

## What it does

1. Normalizes a phone number or email address.
2. Asks the BlueBubbles server: *"Does this address support iMessage?"*
3. Returns a safe, structured result.
4. Caches results with different TTLs.

## What it does NOT do

- ❌ Send messages
- ❌ Choose which BlueBubbles account/server to use
- ❌ Mutate any routing state

## Install

```bash
npm install
```

## Configure

Copy the example environment file and fill in your values:

```bash
cp .env.example .env
```

```bash
# .env
BB_SERVER_URL=https://your-tunnel.trycloudflare.com
BB_PASSWORD=your-bluebubbles-password
```

## Usage

### Check a single number

```bash
node test.js +61400123456
```

### Check a batch

Edit `batch-check.js` to add your numbers, then:

```bash
npm run check
```

### Use as a module

```js
import { checkIMessageAvailability, checkBatch } from 'imessage-checker';

const result = await checkIMessageAvailability('+61400123456', {
  serverUrl: process.env.BB_SERVER_URL,
  password: process.env.BB_PASSWORD,
});

console.log(result);
// {
//   ok: true,
//   address: "+61400123456",
//   available: true,
//   service: "iMessage",
//   checkedAt: "2026-05-10T...",
//   cached: false,
//   stale: false,
//   shouldRefresh: false
// }
```

## Webserver integration example

The webserver decides which BlueBubbles account to use, then calls this checker before sending.

```js
import { checkIMessageAvailability } from 'imessage-checker';

async function sendWithSmartFallback(to, message, bbConfig) {
  const status = await checkIMessageAvailability(to, bbConfig);

  if (status.service === 'iMessage') {
    // Send via BlueBubbles iMessage
    return await sendBlueBubblesMessage(to, message, { forceSMS: false });
  }

  if (status.service === 'SMS') {
    // Send via BlueBubbles SMS or TallBob
    return await sendBlueBubblesMessage(to, message, { forceSMS: true });
  }

  // Unknown / error — fall back to SMS without blocking routing
  console.warn('iMessage check failed, falling back to SMS:', status.error);
  return await sendBlueBubblesMessage(to, message, { forceSMS: true });
}
```

## Result shapes

### Success — iMessage available

```json
{
  "ok": true,
  "address": "+61400123456",
  "available": true,
  "service": "iMessage",
  "checkedAt": "2026-05-10T13:00:00.000Z",
  "cached": false,
  "stale": false,
  "shouldRefresh": false
}
```

### Success — SMS only

```json
{
  "ok": true,
  "address": "+61400123456",
  "available": false,
  "service": "SMS",
  "checkedAt": "2026-05-10T13:00:00.000Z",
  "cached": false,
  "stale": false,
  "shouldRefresh": false
}
```

### Failure (timeout / unreachable / server error)

```json
{
  "ok": false,
  "address": "+61400123456",
  "available": null,
  "service": "Unknown",
  "checkedAt": "2026-05-10T13:00:00.000Z",
  "cached": false,
  "error": "timeout"
}
```

### Stale SMS cache

When a cached SMS result expires, it is returned immediately so the webserver can send without waiting, with `shouldRefresh: true` so the caller can refresh in the background:

```json
{
  "ok": true,
  "address": "+61400123456",
  "available": false,
  "service": "SMS",
  "checkedAt": "2026-05-07T13:00:00.000Z",
  "cached": true,
  "stale": true,
  "shouldRefresh": true
}
```

## Cache rules

| Result | TTL | Behavior when stale |
|--------|-----|---------------------|
| `iMessage` | 60 days | Refresh synchronously before returning |
| `SMS` | 3 days | Return immediately with `shouldRefresh: true`; refresh in background |
| Error / Unknown | 15 minutes | Refresh synchronously before returning |

Pass `skipCache: true` to force a fresh lookup.

## API

### `checkIMessageAvailability(address, config)`

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `address` | `string` | ✅ | Phone number or email |
| `config.serverUrl` | `string` | ✅ | BlueBubbles server URL |
| `config.password` | `string` | ✅ | BlueBubbles API password |
| `config.skipCache` | `boolean` | ❌ | Force fresh lookup |
| `config.timeout` | `number` | ❌ | Request timeout in ms (default: 45000) |

### `checkBatch(addresses, config, concurrency = 5)`

Checks multiple addresses in parallel batches.

## BlueBubbles endpoint

```
GET /api/v1/handle/availability/imessage?password=<password>&address=<address>
```

### Response shape

```json
{
  "status": 200,
  "message": "Success",
  "data": {
    "available": true
  }
}
```

`data.available` is a boolean.

## Requirements

- BlueBubbles server with **Private API Helper** enabled
- `axios`

## License

MIT
