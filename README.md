# InteractAI — The Next Generation of Human-Computer Interaction

> **"Stop navigating interfaces. Start interacting with intelligence."**

InteractAI is a full-stack AI-powered interaction platform that converts natural-language instructions (text and voice) into validated, interactive React UI components backed by a secure action execution engine and Supabase PostgreSQL persistence.

---

## Core Architecture

- **Frontend (`frontend/`)**: React 19, Vite, TypeScript, Tailwind CSS, Framer Motion, Lucide React, Web Speech API (`SpeechRecognition` + `SpeechSynthesis`), Supabase Auth client.
- **Backend (`backend/`)**: Node.js, Express, TypeScript, Zod strict validation, Helmet, CORS, rate limiting, Google Gemini API (`@google/genai`), user-scoped Supabase RLS client, plus a clearly labelled persistent **Demo Mode** when external API keys are not yet configured.
- **Database (`supabase/migrations/001_initial_schema.sql`)**: PostgreSQL tables (`profiles`, `tasks`, `notes`, `reminders`, `conversations`, `messages`) with foreign keys, indexes, `updated_at` triggers, and strict Row Level Security (`auth.uid() = user_id`).

### Security Guardrails
1. **No arbitrary AI code execution**: AI responses never produce HTML or JavaScript. They return strictly schema-validated JSON (`AiStructuredResponseSchema`) mapped to an approved React component registry (`DynamicUiRenderer`).
2. **Server-side Action Allowlist**: Only explicitly allowlisted actions (`create_task`, `create_tasks_batch`, `update_task`, `delete_task`, `list_tasks`, `create_note`, `update_note`, `delete_note`, `search_notes`, `create_reminder`, `update_reminder`, `delete_reminder`, `update_user_preferences`) execute on the server after Zod argument validation.
3. **Confirmation Gates**: Destructive (`delete_*`) and consequential proposals require explicit confirmation before database mutation.
4. **Honest Mode Status**: `/api/health` and the UI `ModeBadge` clearly distinguish **Live Mode** (Google Gemini + Supabase RLS) from **Demo Mode** (Local Persistent Store + Local NLP Engine).

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
npm run install:all
```

*(On Windows environments behind corporate/system root certificates with Node 26, set `NODE_OPTIONS=--use-system-ca` before running `npm install`.)*

### 2. Configure Environment (Optional for Demo Mode)
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

- **Out-of-the-Box Demo Mode**: Leave `GEMINI_API_KEY`, `SUPABASE_URL`, and `SUPABASE_ANON_KEY` blank. InteractAI runs immediately with persistent local storage (`backend/.demo-data/store.json`) and the deterministic Local NLP Engine.
- **Live Production Mode**:
  1. Create a Supabase project and run `supabase/migrations/001_initial_schema.sql` in the SQL Editor.
  2. Set `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `GEMINI_API_KEY` in `.env`.
  3. Never expose `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` variables.

### 3. Run Development Servers
```bash
npm run dev
```
- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:4000`

### 4. Typecheck, Build, and Test
```bash
npm run typecheck
npm run build
npm test
```

---

## Hackathon End-to-End Demo Walkthrough

1. Open `http://localhost:5173` and click **Try Demo** (or sign in via Supabase Auth).
2. In the AI Interaction Workspace, click the **Microphone** button (or type in the text bar):
   > *"I have to complete my DSA assignment, revise mathematics and prepare for my hackathon presentation tomorrow."*
3. InteractAI detects all 3 tasks, resolves "tomorrow" in your local timezone, and renders an interactive **Dynamic Daily Planner**.
4. Change the priority of **Complete DSA assignment** to **High** or **Urgent** directly inside the planner, then click **Confirm & Save Plan**.
5. InteractAI persists all 3 tasks via the verified Action Execution Engine and confirms persistence.
6. Ask the follow-up question:
   > *"What should I work on first?"*
7. InteractAI queries your saved tasks from storage and recommends starting with your highest-priority DSA assignment.

---

## Voice Assistant

InteractAI listens (Web Speech recognition) and talks back (Web Speech synthesis).

- **Voice replies are on by default** and the choice is remembered per account.
- **Hands-free mode** (headphones button in the Workspace): after each spoken reply the mic re-opens, so you can hold a back-and-forth conversation without touching anything. It pauses itself if nothing is heard.
- **Interrupt anytime**: press the mic, press **Esc**, or use the *Stop* button in the speaking banner.
- **Best voice picked automatically** for your language (natural/neural voices are preferred); choose another in *Settings → Voice Preferences*, along with volume, speed and pitch.
- Long replies are trimmed at a sentence boundary, dates are read naturally ("December 7, 2026"), and markdown, links and emoji are not read out.

Browser notes: speech output needs one prior click/keypress on the page (a browser rule — the app handles this automatically); voice input needs HTTPS (Netlify provides it) and works best in Chrome, Edge and Safari. Firefox supports spoken replies but not voice input; text input always works.

---

## Deploying to Netlify

The repo is pre-configured (`netlify.toml`): the React app is built from `frontend/` and the Express API runs as a Netlify Function (`netlify/functions/api.ts`), reachable at `/api/*`.

### Steps
1. Push this project to GitHub/GitLab/Bitbucket (`node_modules/`, `dist/`, and `.env` are git-ignored — keep it that way).
2. In Netlify: **Add new site → Import an existing project**, pick the repo. Build settings are read from `netlify.toml` — leave them as detected.
3. **Site configuration → Environment variables**, add:

   | Variable | Value | Notes |
   | --- | --- | --- |
   | `SUPABASE_URL` | your project URL | Required for persistent data (see warning below) |
   | `SUPABASE_ANON_KEY` | anon key | |
   | `VITE_SUPABASE_URL` | same URL | Public; baked in at build time |
   | `VITE_SUPABASE_ANON_KEY` | same anon key | Public; baked in at build time |
   | `GEMINI_API_KEY` | your key | Optional – without it the local NLP engine is used |
   | `GEMINI_MODEL` | `gemini-2.5-flash` | Optional |

   Do **not** set `VITE_API_BASE_URL` (the app defaults to the same-origin `/api`), `PORT`, or `FRONTEND_ORIGIN`.
4. Deploy, then open `https://<your-site>.netlify.app/api/health` — it should report `"status":"ok"` and the active mode.

### Data persistence
- **With Supabase configured** (recommended for real use): everything is stored in your Supabase project. Run `supabase/migrations/001_initial_schema.sql` first (and optionally `002_voice_defaults.sql` on an existing database), then add your Netlify URL as the Site URL in Supabase → Authentication → URL Configuration.
- **Without Supabase** (Demo Mode): the app stores its demo data in **Netlify Blobs**, so sessions and data survive cold starts and are shared between function instances. This is meant for demos and testing only — writes are last-write-wins and there is no per-user isolation guarantee beyond the demo login. If Blobs is unavailable the app falls back to temporary storage and logs a warning.

### Reliability notes
- Netlify cuts functions off after ~10 seconds by default. Gemini calls get a 7.5 s budget (`GEMINI_TIMEOUT_MS`); if Gemini is slow, rate-limited or errors, the request is answered by the built-in local engine instead of failing. The response is labelled with the engine that actually answered.
- Static assets are cached for a year (hashed filenames), API responses are never cached, and the site sends security headers plus a microphone permission for this origin only.

> Deploy via Git or the Netlify CLI (`netlify deploy --build --prod`). Drag-and-dropping only the `frontend/dist` folder publishes the UI without the API.
