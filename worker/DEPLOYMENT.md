# Cloudflare Worker Deployment Guide (Secure Wallet)

This Worker is the **sole writer** for XP, points, coins, garden plots, collected trees, ledger logs, and the XP leaderboard. Firestore rules deny all client writes.

## 1. Prerequisites
- A Cloudflare account (Free tier works).
- Node.js 18+ installed locally.
- Access to the Firebase / Google Cloud project: `isometric-hub-3c62s`.

## 2. Create a Dedicated Firebase Service Account
1. Open **Google Cloud Console** → **IAM & Admin** → **Service Accounts** (select project `isometric-hub-3c62s`).
2. Click **Create Service Account**.
   - Name: `wallet-worker-writer`
   - Role: **Cloud Datastore User** (`roles/datastore.user`) — minimal permission to read/write Firestore documents.
3. Click the new service account → **Keys** → **Add Key** → **Create new key** → **JSON**.
4. Download the JSON file to a safe local location. **Never commit this file to Git or paste it into client code.**

## 3. Configure Allowed Origins
Open `worker/wrangler.toml` and update `ALLOWED_ORIGINS` with your exact frontend URL(s), comma-separated (no trailing slashes, never `*`):
```toml
ALLOWED_ORIGINS = "https://your-production-app.com,https://ais-pre-rj33mt5mjlvo63oukccdqg-764349238795.asia-northeast1.run.app"
```

## 4. Install & Authenticate Wrangler
From your terminal:
```bash
cd worker
npm install
npx wrangler login
```

## 5. Upload Worker Secrets
Run:
```bash
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON
```
When prompted, paste the **entire JSON contents** of the service account key file you downloaded in Step 2 (as a single line or raw JSON) and press Enter.

Next, set the authorized admin email strictly as a Worker secret (never in code or `wrangler.toml`):
```bash
npx wrangler secret put ADMIN_EMAIL
```
When prompted, enter your verified Firebase admin email address (`shayedafride@gmail.com`) and press Enter.

Verify both secrets are registered (this only lists names, never values):
```bash
npx wrangler secret list
```

## 6. Deploy the Worker
```bash
npm run typecheck
npm run deploy
```
Wrangler outputs your live Worker URL, e.g.:
```
https://daily-routine-wallet-worker.<your-subdomain>.workers.dev
```

## 7. Connect the Frontend App
In your app's environment variables (AI Studio **Settings → Secrets / Environment Variables** or `.env`), set:
```
VITE_WALLET_API_URL="https://daily-routine-wallet-worker.<your-subdomain>.workers.dev"
```
Rebuild/restart the frontend so Vite picks up `VITE_WALLET_API_URL`.

## 8. Verify Everything Works
1. **Health check**: Open `<worker-url>/v1/health` in a browser — you should see `{"ok":true,"timezone":"Asia/Dhaka","withdrawalsEnabled":false}`.
2. **Withdrawals disabled**: Send `POST <worker-url>/v1/withdraw` — returns `403 {"error":"withdrawals_disabled"}`.
3. **No client writes**: In Firestore Console Rules Playground, test writing to `/users/<uid>/sync/progress`, `/users/<uid>/ledger/test`, or `/leaderboard/<uid>` as a signed-in user — all return **Denied**.
4. **Admin access gate**:
   - Call `GET <worker-url>/v1/admin/status` without a token → returns `401`.
   - Call with a non-admin or unverified (`email_verified: false`) Firebase ID token → returns `403 {"error":"admin_forbidden"}`.
   - Call with a verified Firebase ID token matching `ADMIN_EMAIL` → returns `200 {"ok":true,"admin":true,"timezone":"Asia/Dhaka","withdrawalsEnabled":false}`.
5. **Live test**: Sign in with Google inside the app, complete a check-in or water a tree, and verify:
   - `users/<uid>/sync/progress` updates with integer-hundredths balances.
   - `users/<uid>/ledger/<action_id>` records the immutable transaction entry.
   - `leaderboard/<uid>` updates with only `displayName` and `totalXpEarned`.

## 9. Guest & Withdrawal Policy
- Guest (signed-out) balances remain strictly in `localStorage` on the user's device and are never synced or cashable.
- Withdrawals are permanently disabled on both the Worker and the UI.

## 10. Key Rotation
If a service account key is ever exposed, immediately delete the old key in Google Cloud Console, create a new JSON key, and re-run `npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON`.
