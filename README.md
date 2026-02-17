# Artistage

View your **Spotify top artists** with **artist profile photos** and **album art** from their top tracks.

## Setup

### 1. Spotify Developer App

1. Go to [Spotify Dashboard](https://developer.spotify.com/dashboard) and log in.
2. Create a new app (e.g. "Artistage").
3. Open the app → **Settings**.
4. Under **Redirect URIs**, add:  
   `http://127.0.0.1:3000/auth/callback`  
   (Use `127.0.0.1` — Spotify does not allow `localhost`.)
5. Copy the **Client ID** and **Client Secret**.

### 2. Environment

```bash
cp .env.example .env
```

Edit `.env` and set:

- `SPOTIFY_CLIENT_ID` — from the dashboard
- `SPOTIFY_CLIENT_SECRET` — from the dashboard
- `REDIRECT_URI` — `http://127.0.0.1:3000/auth/callback` (must match the dashboard exactly)
- `SESSION_SECRET` — any random string (e.g. `openssl rand -hex 32`)

**Important for "INVALID_CLIENT":**

- In `.env`, do **not** wrap values in quotes unless you want the quotes to be part of the value. Use:  
  `SPOTIFY_CLIENT_SECRET=abc123...` not `SPOTIFY_CLIENT_SECRET="abc123..."`.
- **Redirect URI** in the Spotify Dashboard must be exactly:  
  `http://127.0.0.1:3000/auth/callback`  
  (same scheme, host, port, path — no trailing slash).
- Copy **Client ID** and **Client Secret** again from the app’s **Settings**; avoid leading/trailing spaces. If you clicked “Reset client secret”, use the new secret only.
- Restart the server after changing `.env`.

### 3. Install and run

```bash
npm install
npm run dev
```

**Note:** If you see `crypto.getRandomValues is not a function`, you're on Node 16. This project uses Vite 4.x for Node 16 compatibility. For the latest tooling, use Node 18 or 20 (`nvm use 18` or install from [nodejs.org](https://nodejs.org)).

- Backend: http://127.0.0.1:3000  
- Frontend: http://127.0.0.1:5173  

**Open the app at http://127.0.0.1:5173** (the frontend). If you open port 3000 you may see "Cannot GET /" — the backend will redirect you. Then click **Log in with Spotify**, and after authorizing you’ll see your top artists with profile photos and album art from their top tracks.

## Scripts

- `npm run dev` — run API server and Vite dev server together
- `npm run server` — run only the API server (port 3000)
- `npm run client` — run only the Vite dev server (port 5173)
- `npm run build` — build the frontend for production
