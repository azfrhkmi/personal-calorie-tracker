# CaloriePulse — Personal Calorie Tracker (Zero Cost AI Edition)

A local-first, privacy-focused personal calorie, macronutrient, body progress, exercise, and hydration tracking web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, **Prisma ORM**, and **SQLite**.

Designed to run on a Windows laptop and be used seamlessly from an iPhone on the same home Wi-Fi network — with **zero cloud database dependencies** and **zero mandatory API charges**.

---

## Core Zero-Cost AI Policy

1. **Free Tier Only**: Uses Google Gemini API Free Tier (`@google/genai`) exclusively. Never enable Google Cloud Billing on your API project if you want guaranteed `$0` operation.
2. **No Paid Fallbacks**: The app explicitly blocks known paid-only models (`pro`, `ultra`, `argon`, `carbon`, etc.) and never automatically upgrades or falls back to a paid provider.
3. **Quota Safeguard**: When Gemini returns HTTP `429` / `RESOURCE_EXHAUSTED`, the server persists a quota pause flag in SQLite, stops further Gemini calls, displays `"Gemini free quota reached"`, and keeps manual tracking, the local nutrition database, weight, exercise, water, and reports 100% operational.
4. **Optional Local AI (Ollama)**: Supports local vision models (such as `llava`) through a local Ollama server. Ollama is completely optional and never required to start or use the app.
5. **Nutrition Truthfulness**: AI is used for visual food identification and rough portion weight estimation. Nutritional values are computed from the local SQLite food database (`Nutrient = Per100g × PortionG / 100`) whenever matched; unmatched foods are clearly labeled as AI estimates and always require user review & confirmation before saving.

---

## Tech Stack

- **Frontend**: Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Lucide Icons, Recharts
- **Backend**: Next.js Route Handlers, Zod v4 validation
- **Database**: SQLite (`prisma/dev.db`) via Prisma 7 + `@prisma/adapter-better-sqlite3`
- **AI Providers**: `@google/genai` (Gemini Free Tier) + Optional local Ollama Vision adapter
- **PWA**: Web App Manifest (`src/app/manifest.ts`), icons, and safe shell-only Service Worker (`public/sw.js`) with offline manual meal queuing

---

## Prerequisites

- **Node.js 20+** (tested on Node.js v24.22.1 on Windows)
- **npm** (use `npm.cmd` / `npx.cmd` in Windows PowerShell if script execution policy blocks `.ps1` wrappers)
- Optional: Free Gemini API key from [Google AI Studio](https://aistudio.google.com/apikey)
- Optional: [Ollama](https://ollama.com/) installed locally for offline vision recognition

---

## Installation & Setup

1. **Clone the repository and install dependencies**:
   ```bash
   git clone https://github.com/azfrhkmi/personal-calorie-tracker.git
   cd personal-calorie-tracker
   npm install
   ```
   *(If npm 11+ prompts for install-script approval for native SQLite / Prisma engines, run:)*
   ```bash
   npm install-scripts approve better-sqlite3 @prisma/engines prisma protobufjs esbuild
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env.local` (and `.env` for Prisma CLI):
   ```powershell
   Copy-Item .env.example .env.local
   Copy-Item .env.example .env
   ```
   Edit `.env.local` and optionally add your free Gemini API key:
   ```env
   DATABASE_URL="file:./prisma/dev.db"
   GEMINI_API_KEY="your_free_key_from_aistudio"
   GEMINI_MODEL="gemini-3.8-flash"
   OLLAMA_BASE_URL="http://127.0.0.1:11434"
   OLLAMA_VISION_MODEL="llava"
   ```
   > Never commit `.env` or `.env.local`. API keys are never stored in SQLite, localStorage, or frontend bundles.

3. **Run SQLite migrations & generate Prisma Client**:
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   npm run db:seed
   ```
   *(For schema edits during development, use `npm run db:migrate`.)*

---

## Running Locally (Windows Laptop)

Start on `localhost`:
```bash
npm run dev
```
Open `http://localhost:3000`.

For a production build locally:
```bash
npm run build
npm run start
```

---

## Accessing from iPhone on the Same Wi-Fi (LAN)

All devices share the **single SQLite database** stored on your Windows laptop.

1. **Start Next.js bound to `0.0.0.0`**:
   ```bash
   npm run dev:lan
   ```
   *(Or `npm run start:lan` after `npm run build`.)*

2. **Find your laptop's IPv4 address**:
   In Windows PowerShell or Command Prompt:
   ```powershell
   ipconfig
   ```
   Look under your Wi-Fi adapter (`Wireless LAN adapter Wi-Fi`) for **IPv4 Address**, e.g. `192.168.0.7`.

3. **Allow Port `3000` in Windows Defender Firewall (Private Network Only)**:
   Open PowerShell as Administrator and run:
   ```powershell
   New-NetFirewallRule -DisplayName "CaloriePulse Next.js LAN" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```
   > Do **not** expose port `3000` on Public networks or forward it on your router. Optionally enable **Single-User PIN Protection** inside **Settings** before accessing over Wi-Fi.

4. **Open on iPhone Safari**:
   Ensure your iPhone is on the same Wi-Fi network and visit:
   ```text
   http://192.168.0.7:3000
   ```
   *(Replace `192.168.0.7` with your laptop's IPv4 address.)*
   - Tap Safari's **Share** button → **Add to Home Screen** to install as a full-screen app.
   - In **Food Scanner**, tap **Take Photo** (`capture="environment"`) or **Choose Photo** — standard file capture works cleanly over local HTTP without requiring HTTPS camera stream permissions.

---

## Getting a Free Gemini API Key (Zero Cost)

1. Sign in to [Google AI Studio](https://aistudio.google.com/apikey) with a Google account.
2. Click **Create API Key** in a project that has **no Cloud Billing account linked**.
3. Paste the key into `.env.local` as `GEMINI_API_KEY=...` and restart the server.
4. Go to **Settings → AI Food Recognition Settings** and click **Test Gemini Connection** or **Discover Gemini Models**.
5. Verified Free Tier Flash vision models include `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, and `gemini-2.5-flash-lite`.

---

## Optional: Enabling Local Ollama Vision AI

1. Install [Ollama](https://ollama.com/) on your Windows laptop.
2. Pull a vision model manually (the web app never auto-downloads models):
   ```bash
   ollama pull llava
   ```
3. Ensure Ollama is running (`http://127.0.0.1:11434`).
4. In **Settings → AI Food Recognition Settings**, select **Ollama Local AI** and click **Test Ollama Connection**.

---

## Testing & Verification

Run the automated unit & API integration tests:
```bash
npm test
```

Run ESLint and production build checks:
```bash
npm run lint
npm run build
```

---

## Known Limitations

- **Free Tier Quota Limits**: Google does not expose an API endpoint for exact remaining Free Tier RPM/RPD quota; the app tracks local request counts on your device and pauses on `429 RESOURCE_EXHAUSTED` until you manually reset or switch to Manual / Ollama.
- **PWA / Browser APIs over Local HTTP**: iPhone Safari requires HTTPS for live `getUserMedia` video streams and Service Worker offline caching on non-localhost origins. Standard file-input camera capture (`<input type="file" capture="environment">`) and manual barcode fallback work over local HTTP LAN URLs.
- **Nutrition Estimates**: Standard whole foods reference USDA FoodData Central public values; Malaysian cooked dishes are marked as editable approximate references because cooking oil, coconut milk (*santan*), and serving sizes vary widely. Always review AI estimates before confirming.
