# Inkposter — Mobile Web Imposter Drawing Game

A browser-first, mobile-native party drawing game modeled on *A Fake Artist Goes to New York*, built with **Vite + React 19 + TypeScript + Tailwind CSS v4 + HTML5 Canvas** and engineered to run at **\$0/month on the Firebase Spark Free Tier** (Hosting + Realtime Database + Anonymous Auth — no Cloud Functions or credit card required).

Production target: **`https://inkposter.razwantanvir.com`**

---

## Key Features

- **Zero-Install Shareable Rooms**: Create a room and share `https://inkposter.razwantanvir.com/room/X7K9` — players pick a nickname and an ink color and jump straight in.
- **Strictly Flat "Swiss Ink Studio" UI**: Zero CSS gradients and zero `backdrop-filter` blurs. Crisp `2px` ink borders, high-contrast solid surfaces, tabular monospace timers, and 12 accessible ink swatches with 2-letter monograms.
- **Anti-Cheat Enforced in RTDB Security Rules (`database.rules.json`)**:
  - Room root reads are blocked; player roles live in user-scoped `/private/$uid` nodes (the Imposter receives `{ role: "IMPOSTER" }` with no `word` field).
  - Secret word stays sealed during `FINAL_GUESS` until the caught imposter submits a guess or the 20s deadline expires.
  - Salted SHA-256 `wordCommitment` is verified client-side on `RESULTS`.
  - Append-only, active-drawer-only, server-clock-bounded, quantized (`0..10000`) stroke chunks.
  - Blind voting (votes cannot be read by other players while voting is open, cannot self-vote, cannot overwrite).
  - Supports **Classic Mode** (everyone draws, rotating dealer) and **Game Master Mode** (host moderates — 100% zero-trust cheat-proof on pure Spark).
- **Mobile Touch & Resilience**:
  - `touch-action: none`, palm/multi-touch rejection (first `pointerId`), 1.5s turn handoff guard, tap-for-dot support, quadratic Bézier smoothing.
  - Refresh recovery via Firebase Anonymous Auth + URL room code.
  - 10s active-drawer disconnect auto-skip + 15s automatic host/dealer migration.
  - Artist stroke-isolation filter, step-by-step stroke replay scrubber, and 1080×1260 PNG poster export.

---

## Local Development (Firebase Emulator Suite)

> **Java Note**: `firebase-tools` v15+ requires **JDK 21+** (`brew install openjdk@21`). If your machine uses **JDK 17**, run emulators with `npx -y firebase-tools@13.35.1`.

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the Auth & Realtime Database Emulators (Terminal 1):
   ```bash
   npx -y firebase-tools@13.35.1 emulators:start --only auth,database
   ```
3. Start the Vite dev server (Terminal 2 — auto-connects to emulators when `.env.local` is absent or `VITE_USE_EMULATORS=true`):
   ```bash
   npm run dev
   ```
4. Open `http://localhost:5173` across multiple mobile-sized browser windows or phones on your LAN to test a full game.

---

## Verification Commands

```bash
# Type-check & production build
npm run build

# Enforce zero gradients & zero backdrop-filter across src/, index.html, public/
npm run lint:flat

# Run unit tests (guess matching, SHA-256 commitments, stroke quantization)
npm test

# Run RTDB anti-cheat security rules tests against the local emulator
npx -y firebase-tools@13.35.1 emulators:exec --only auth,database "npm run test:rules"
```

---

## Zero-Cost Deployment to `https://inkposter.razwantanvir.com` (Firebase Spark)

1. **Create a Firebase Project (Spark Plan — \$0, no billing account)**:
   - Open [Firebase Console](https://console.firebase.google.com/) and create a project (keep it on the **Spark** plan).
   - **Authentication** → *Sign-in method* → Enable **Anonymous**.
   - **Authentication** → *Settings* → *Authorized domains* → Add **`inkposter.razwantanvir.com`**.
   - **Realtime Database** → *Create Database* (start in locked mode — we deploy `database.rules.json` via CLI).
   - **Project Settings** → *Your apps* → Register a **Web app** and copy the Firebase config values.
2. **Configure Project Files**:
   - Update `.firebaserc` with your actual Firebase Project ID.
   - Copy `.env.example` to `.env.local` and fill in your `VITE_FIREBASE_*` values (with `VITE_USE_EMULATORS=false` and `VITE_APP_URL=https://inkposter.razwantanvir.com`).
3. **Build & Deploy Hosting + Database Rules**:
   ```bash
   npm run build
   firebase login
   firebase deploy --only hosting,database
   ```
4. **Connect Custom Subdomain `inkposter.razwantanvir.com`**:
   - In Firebase Console → **Hosting** → **Add custom domain** → enter **`inkposter.razwantanvir.com`**.
   - Add the **TXT** verification record and **A** records provided by Firebase to the DNS settings for `razwantanvir.com`.
   - Firebase automatically provisions a free SSL certificate once DNS propagates.
