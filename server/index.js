import "dotenv/config";
import express from "express";
import cors from "cors";
import session from "express-session";
import { randomBytes } from "crypto";
import axios from "axios";

const app = express();
const PORT = process.env.PORT || 3000;

const {
  SPOTIFY_CLIENT_ID,
  SPOTIFY_CLIENT_SECRET,
  REDIRECT_URI,
  SESSION_SECRET,
} = process.env;

if (!SPOTIFY_CLIENT_ID || !SPOTIFY_CLIENT_SECRET || !REDIRECT_URI) {
  console.warn(
    "Missing SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, or REDIRECT_URI. Copy .env.example to .env and fill in values from https://developer.spotify.com/dashboard"
  );
}

app.use(
  cors({
    origin: "http://127.0.0.1:5173",
    credentials: true,
  })
);
app.use(express.json());
app.use(
  session({
    secret: SESSION_SECRET || "dev-secret-change-in-production",
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false },
  })
);

const FRONTEND_URL = "http://127.0.0.1:5173";

app.get("/", (req, res) => {
  res.redirect(FRONTEND_URL);
});

function spotifyAuthUrl(state) {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: SPOTIFY_CLIENT_ID,
    scope: "user-top-read",
    redirect_uri: REDIRECT_URI,
    state,
  });
  return `https://accounts.spotify.com/authorize?${params}`;
}

app.get("/auth/login", (req, res) => {
  const state = randomBytes(16).toString("hex");
  req.session.state = state;
  res.redirect(spotifyAuthUrl(state));
});

app.get("/auth/callback", async (req, res) => {
  const { code, state } = req.query;
  if (req.session.state !== state || !code) {
    return res.redirect(`${FRONTEND_URL}/?error=invalid_callback`);
  }
  try {
    const { data } = await axios.post(
      "https://accounts.spotify.com/api/token",
      new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT_URI,
      }).toString(),
      {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Authorization: `Basic ${Buffer.from(
            `${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`
          ).toString("base64")}`,
        },
      }
    );
    req.session.accessToken = data.access_token;
    req.session.refreshToken = data.refresh_token;
    res.redirect(FRONTEND_URL);
  } catch (err) {
    const body = err.response?.data;
    const msg = body?.error_description || body?.error || err.message;
    console.error("Token exchange error:", msg);
    if (body?.error === "invalid_client") {
      console.error(
        "\n→ INVALID_CLIENT: Check your .env:\n  1. Client ID and Client Secret from Dashboard (Settings) — no extra spaces or quotes.\n  2. REDIRECT_URI must match exactly: http://127.0.0.1:3000/auth/callback\n  3. If you regenerated the secret, use the new value and restart the server.\n"
      );
      return res.redirect(`${FRONTEND_URL}/?error=invalid_client`);
    }
    res.redirect(`${FRONTEND_URL}/?error=token_exchange`);
  }
});

app.get("/auth/logout", (req, res) => {
  req.session.destroy(() => res.redirect(FRONTEND_URL));
});

function requireAuth(req, res, next) {
  if (!req.session?.accessToken) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  next();
}

app.get("/api/me/top-artists", requireAuth, async (req, res) => {
  try {
    const { data } = await axios.get(
      "https://api.spotify.com/v1/me/top/artists?limit=20&time_range=medium_term",
      {
        headers: { Authorization: `Bearer ${req.session.accessToken}` },
      }
    );
    res.json(data.items);
  } catch (err) {
    const status = err.response?.status || 500;
    res.status(status).json(
      err.response?.data || { error: err.message }
    );
  }
});

app.get("/api/artists/:id/top-tracks", requireAuth, async (req, res) => {
  try {
    const { data } = await axios.get(
      `https://api.spotify.com/v1/artists/${req.params.id}/top-tracks?market=from_token`,
      {
        headers: { Authorization: `Bearer ${req.session.accessToken}` },
      }
    );
    res.json(data.tracks);
  } catch (err) {
    const status = err.response?.status || 500;
    res.status(status).json(
      err.response?.data || { error: err.message }
    );
  }
});

app.get("/api/artists/:id/albums", requireAuth, async (req, res) => {
  try {
    const all = [];
    let url = `https://api.spotify.com/v1/artists/${req.params.id}/albums?include_groups=album,single&limit=50&market=from_token`;
    const auth = { headers: { Authorization: `Bearer ${req.session.accessToken}` } };
    while (url) {
      const { data } = await axios.get(url, auth);
      all.push(...(data.items || []));
      url = data.next || null;
    }
    res.json(all);
  } catch (err) {
    const status = err.response?.status || 500;
    res.status(status).json(
      err.response?.data || { error: err.message }
    );
  }
});

app.get("/api/me", (req, res) => {
  res.json({ loggedIn: !!req.session?.accessToken });
});

app.listen(PORT, () => {
  console.log(`Server at http://127.0.0.1:${PORT}`);
});
