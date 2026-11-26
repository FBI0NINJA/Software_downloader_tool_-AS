# AHMED SOFTWARE HUB

Windows desktop software marketplace: browse, download (with a real download manager), manage and update software from **official publisher sources**. Electron + React + TypeScript + Tailwind, Node/Express API, SQLite (optional PostgreSQL/Supabase analytics mirror).

## Architecture
```
electron/   main process, secure preload (contextIsolation, sandbox, no nodeIntegration), download manager
server/src/ Express API: auth (bcrypt + JWT sessions), RBAC, catalog, analytics, link checker, backup/restore, migrations + seed
src/        React UI (15 pages + admin panel), i18n EN/AR with RTL, dark/light themes
tests/      API integration tests (12) + download manager tests against a local HTTPS server (8)
```
By default the app starts its **own local API + SQLite database** (in `%APPDATA%/AHMED SOFTWARE HUB/data`). To share users and statistics between installs, deploy `server/` on a host (HTTPS) and set **Settings → Server URL**.

## Install & run (development)
```
npm install
npm run dev:server        # API on http://127.0.0.1:........  (terminal 1)
npm run dev:web           # UI in a browser (terminal 2; downloads open the official link, no download manager)
npm start                 # build + run the real Electron app
```
`better-sqlite3` is a native module. After `npm install` it is built for Node (tests/dev server). Before running Electron or packaging run `npx @electron/rebuild -f -w better-sqlite3`; to go back to tests run `npm rebuild better-sqlite3`.

## First run
Open the app → **Sign in → Create the administrator account** (shown only while no admin exists). For a hosted server instead set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (min 8 chars) before first start.

## Hosted server (optional)
```
npm run build:electron
DATA_DIR=/var/hub PORT=4777 HOST=0.0.0.0 JWT_SECRET=<long random> node dist-electron/server/src/index.js
```
Put it behind HTTPS (reverse proxy). Optional shared analytics mirror: `DATABASE_URL=postgres://…` (Supabase connection string works) — events are copied to table `hub_analytics_events`. `CORS_ORIGINS` allows extra web origins.

## Build the Windows installer
Run on **Windows 10/11** (or Linux with Wine installed):
```
npm install
npx @electron/rebuild -f -w better-sqlite3
npm run dist        # → release/AhmedSoftwareHub-Setup-1.0.0.exe
```
NSIS wizard with install-folder choice, Desktop + Start Menu shortcuts, uninstaller, app icon (`build/icon.ico`), version metadata. Unsigned builds show a SmartScreen warning; add a code-signing certificate (`CSC_LINK`, `CSC_KEY_PASSWORD`) for production.

## Tests
```
npm run typecheck
npm test            # 20 tests
HUB_SMOKE_DIR=/tmp/out npx electron . --no-sandbox   # headless smoke test + screenshots
```

## Security & trust model
- Admin URLs must be **https** and on an **allow-list of official domains** (editable in Admin → Branding & Sources); no IP/credential URLs; link checker is SSRF-safe.
- Downloads: HTTPS only, public hosts only, SHA-256 verified when a hash is stored (mismatch ⇒ file deleted). **Nothing is ever executed automatically**; executables require a confirmation dialog.
- Links of type *official page* open the publisher page in the browser and are **never** counted as successful downloads.
- bcrypt password hashes, revocable sessions, rate-limited auth, zod validation, helmet, CSV-injection guard, admin audit log.
- Password recovery without e-mail: user requests reset → admin issues a one-time code (30 min, single use) in Admin → Users.

## Analytics definitions
Button click ≠ successful download ≠ registered user ≠ active user. Active users = distinct accounts/devices with an `app_open`/`heartbeat` event (deduplicated, 4-min heartbeat throttle); no IP or personal data stored; users can opt out in Settings → Privacy. All dashboard numbers are real database counts.

## Sample data
37 programs across the 15 categories point to **official publisher pages**. Version = “Latest”, sizes empty, 0 downloads: set real versions, sizes, hashes and direct links in Admin → Software. Microsoft Office entries link to official Microsoft pages only (license/subscription required).
