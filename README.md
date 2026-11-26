# CaloriePulse — Personal Calorie Tracker (Database-Free Vercel Edition)

A fast, zero-cost, database-free personal calorie, macronutrient, body progress, exercise, and hydration tracking web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS v4**, **shadcn/ui**, **Recharts**, **Google Gemini API Free Tier**, and browser **`localStorage`**.

Designed for **one-click deployment on Vercel** with zero database setup, zero database hosting subscriptions, and zero mandatory API charges.

---

## Architecture Overview

- **Stateless Serverless Backend (Vercel Compatible)**:
  - `POST /api/ai/scan`: Receives compressed meal images, calls **Google Gemini API Free Tier** server-side (`GEMINI_API_KEY`), resolves recognized dishes against the bundled nutrition reference dataset (`src/lib/nutrition-catalog.ts`), and returns structured estimates. Photos are never saved to server disk.
  - `GET / POST /api/ai/settings`: Checks server Gemini key configuration and runs connection tests / Free Tier model discovery.
  - `GET /api/barcode`: Checks built-in food references and queries Open Food Facts public v2 API when online.
  - `GET /api/health`: Stateless health check endpoint.
- **Client-Side `localStorage` Persistence**:
  - Daily food entries, meal categories (`BREAKFAST`, `LUNCH`, `DINNER`, `SNACKS`), food portions, calories, macros, daily targets, preferences, custom foods, weight, exercise, and hydration are stored privately in the user's browser `localStorage`.
  - Records are grouped by local calendar date (`YYYY-MM-DD`), persist across refreshes, and never leave the browser for Gemini AI calls (`localStorage` records are never sent to Gemini).
  - Supports **Daily Reset**, **Clear History**, **JSON Export / Import**, and **CSV Export**.

---

## Zero-Cost AI Policy (Non-Negotiable)

1. **Free Tier Only**: Uses `@google/genai` with Google AI Studio Free Tier keys. Never enable Google Cloud Billing on your API project if you want guaranteed `$0` operation.
2. **Paid Models Blocked**: Paid flagship models (`pro`, `ultra`, `argon`, `carbon`, `imagen`, `veo`) are explicitly blocked server-side (`isBlockedPaidModel`).
3. **No Paid Fallbacks**: Never switches automatically to paid tiers or external paid services.
4. **Quota Exhaustion Safeguard**: On HTTP `429` / `RESOURCE_EXHAUSTED`, AI requests stop immediately, display `"Gemini free quota reached"`, and keep manual food logging and all tracking features 100% operational.
5. **No Secrets in Browser**: `GEMINI_API_KEY` is stored exclusively in `.env.local` (local dev) or Vercel Environment Variables (production) — never in `localStorage` or browser bundles.

---

## Deploying to Vercel (Recommended)

### Option A: Vercel Dashboard (GitHub Import)
1. Push this repository to GitHub (or import `https://github.com/azfrhkmi/personal-calorie-tracker`).
2. Go to [vercel.com/new](https://vercel.com/new) and import the repository.
3. Under **Environment Variables**, add:
   - `GEMINI_API_KEY` = your free key from [Google AI Studio](https://aistudio.google.com/apikey) (leave Cloud Billing disabled).
   - `GEMINI_MODEL` = `gemini-3.8-flash` *(optional; defaults to `gemini-3.8-flash`)*.
4. Click **Deploy**. No database integrations, Postgres/SQLite plugins, or migrations are needed.

### Option B: Vercel CLI
```bash
npm i -g vercel
vercel
vercel env add GEMINI_API_KEY
vercel --prod
```

---

## Running Locally (Windows / macOS / Linux)

1. **Install dependencies**:
   ```bash
   npm install
   ```
   *(In Windows PowerShell if execution policy blocks `npm.ps1`, use `npm.cmd`.)*

2. **Configure environment variables**:
   ```bash
   cp .env.example .env.local
   ```
   *(PowerShell: `Copy-Item .env.example .env.local`)*
   Add your optional free `GEMINI_API_KEY` to `.env.local`. Leaving it blank still allows full manual calorie tracking.

3. **Start development server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

4. **Access from iPhone on the same Wi-Fi (optional local testing)**:
   ```bash
   npm run dev:lan
   ```
   Find your laptop's IPv4 via `ipconfig` (Windows) and open `http://<your-ipv4>:3000` in iPhone Safari. Allow TCP port `3000` on Private Wi-Fi in Windows Defender Firewall if needed.
   > Note: In database-free mode, each device stores its own daily logs inside its own browser `localStorage`; use **Settings → Export JSON Backup** / **Import JSON Backup** to transfer records across devices.

---

## Getting a Free Gemini API Key

1. Open [Google AI Studio API Keys](https://aistudio.google.com/apikey).
2. Create an API key inside a project with **no Google Cloud Billing linked**.
3. Set `GEMINI_API_KEY` in `.env.local` (locally) or in **Vercel → Project Settings → Environment Variables**.
4. Open **Settings → AI Food Recognition Settings** and click **Test Gemini Connection**.

---

## Testing & Verification

```bash
npm test          # Vitest unit, storage, AI safeguard & component tests
npm run lint      # ESLint checks
npm run build     # Next.js production build & TypeScript verification
```

---

## Known Limitations

- **Device-Local Persistence**: Because there is no remote database, records live inside each browser's `localStorage`. Clearing browser site data removes logs unless exported via JSON backup first.
- **Ollama Local-Only**: Optional Ollama integration targets local endpoints (`127.0.0.1:11434`) and is intended for local development only, not Vercel cloud deployments.
- **Nutrition Approximations**: Standard whole foods reference USDA FoodData Central per-100g values; Malaysian cooked dishes are marked as approximate editable references because oil, coconut milk (*santan*), and portion sizes vary.
