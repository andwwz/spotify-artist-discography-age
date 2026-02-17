import { useState, useEffect, useMemo } from "react";
import axios from "axios";
import "./App.css";

const API = axios.create({ withCredentials: true, baseURL: "" });

function pickImage(images, preferSize = 300) {
  if (!images?.length) return null;
  const sorted = [...images].sort((a, b) => (a.width || 0) - (b.width || 0));
  const best = sorted.find((img) => (img.width || 0) >= preferSize) || sorted[sorted.length - 1];
  return best?.url;
}

/** Parse Spotify release_date (e.g. "1981-12", "1981") to a numeric year for sorting. */
function parseReleaseYear(releaseDate) {
  if (!releaseDate || typeof releaseDate !== "string") return 0;
  const parts = releaseDate.split("-").map(Number);
  const y = parts[0];
  const m = parts[1];
  if (Number.isNaN(y)) return 0;
  return m && !Number.isNaN(m) ? y + (m - 1) / 12 : y;
}

/** Build timeline data: albums sorted by date with years since debut. */
function buildArtistTimeline(albums) {
  const byDate = [...(albums || [])]
    .filter((a) => a.release_date)
    .map((a) => ({
      ...a,
      releaseYear: parseReleaseYear(a.release_date),
    }))
    .sort((a, b) => a.releaseYear - b.releaseYear);
  const debutYear = byDate[0]?.releaseYear ?? 0;
  const withYears = byDate.map((a) => ({
    ...a,
    yearsSinceDebut: a.releaseYear - debutYear,
  }));
  return {
    albums: withYears,
    debutYear,
    maxYears: withYears.length ? Math.max(...withYears.map((a) => a.yearsSinceDebut)) : 0,
  };
}

function ArtistTimelineRow({ artist, timeline, maxYearsGlobal, loading }) {
  const profileUrl = pickImage(artist.images, 300);
  const maxYears = Math.max(maxYearsGlobal, 1);

  if (loading || !timeline) {
    return (
      <div className="timeline-row">
        <div className="timeline-artist">
          {profileUrl ? (
            <img src={profileUrl} alt="" className="timeline-avatar" />
          ) : (
            <div className="timeline-avatar placeholder" />
          )}
          <span className="timeline-artist-name">{artist.name}</span>
        </div>
        <div className="timeline-track">
          <div className="timeline-track-inner loading" />
        </div>
      </div>
    );
  }

  return (
    <div className="timeline-row">
      <div className="timeline-artist">
        {profileUrl ? (
          <img src={profileUrl} alt="" className="timeline-avatar" />
        ) : (
          <div className="timeline-avatar placeholder" />
        )}
        <span className="timeline-artist-name">{artist.name}</span>
      </div>
      <div className="timeline-track">
        <div className="timeline-track-inner">
          {(() => {
            /* Group by year (floor of yearsSinceDebut) so multiple releases in same year stack */
            const byYear = new Map();
            for (const album of timeline.albums) {
              const yearKey = Math.floor(album.yearsSinceDebut);
              if (!byYear.has(yearKey)) byYear.set(yearKey, []);
              byYear.get(yearKey).push(album);
            }
            return [...byYear.entries()]
              .sort((a, b) => a[0] - b[0])
              .map(([yearKey, albums]) => {
                const leftPct = (yearKey / maxYears) * 100;
                return (
                  <div
                    key={yearKey}
                    className="timeline-album-stack"
                    style={{ left: `${leftPct}%` }}
                  >
                    {albums.map((album, i) => {
                      const imgUrl = pickImage(album.images, 160);
                      return (
                        <div
                          key={album.id}
                          className="timeline-album"
                          style={{ zIndex: i + 1 }}
                          title={`${album.name} (${album.release_date})`}
                        >
                          {imgUrl ? (
                            <img src={imgUrl} alt="" />
                          ) : (
                            <div className="timeline-album-placeholder" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              });
          })()}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [artists, setArtists] = useState([]);
  const [albumsByArtist, setAlbumsByArtist] = useState({});
  const [loadingArtists, setLoadingArtists] = useState(false);
  const [loadingAlbums, setLoadingAlbums] = useState({});
  const [error, setError] = useState(null);
  const [sortBy, setSortBy] = useState("age"); // "age" | "debut"
  const [showSingles, setShowSingles] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const err = params.get("error");
    if (err === "invalid_client") setError("Invalid Spotify app credentials. See README: check Client ID, Client Secret, and Redirect URI in .env.");
    else if (err) setError("Login failed. Try again.");
    API.get("/api/me")
      .then(({ data }) => setLoggedIn(data.loggedIn))
      .catch(() => setLoggedIn(false));
  }, []);

  useEffect(() => {
    if (!loggedIn) return;
    setLoadingArtists(true);
    setError(null);
    API.get("/api/me/top-artists")
      .then(({ data }) => {
        setArtists(data);
        data.forEach((artist) => {
          setLoadingAlbums((prev) => ({ ...prev, [artist.id]: true }));
          API.get(`/api/artists/${artist.id}/albums`)
            .then(({ data }) => {
              const albums = Array.isArray(data) ? data : [];
              setAlbumsByArtist((prev) => ({ ...prev, [artist.id]: albums }));
            })
            .catch(() => {
              setAlbumsByArtist((prev) => ({ ...prev, [artist.id]: [] }));
            })
            .finally(() => {
              setLoadingAlbums((prev) => ({ ...prev, [artist.id]: false }));
            });
        });
      })
      .catch((err) => setError(err.response?.data?.error || "Failed to load top artists"))
      .finally(() => setLoadingArtists(false));
  }, [loggedIn]);

  const { sortedArtists, maxYears } = useMemo(() => {
    const withTimelines = artists.map((artist) => {
      let albums = albumsByArtist[artist.id];
      if (Array.isArray(albums) && !showSingles) {
        albums = albums.filter((a) => a.album_type !== "single");
      }
      const timeline = Array.isArray(albums) ? buildArtistTimeline(albums) : null;
      return { artist, timeline };
    });
    const sorted =
      sortBy === "debut"
        ? [...withTimelines].sort((a, b) => {
            const ya = a.timeline?.debutYear ?? 9999;
            const yb = b.timeline?.debutYear ?? 9999;
            return ya - yb;
          })
        : withTimelines;
    const maxY = Math.max(
      1,
      ...sorted.map(({ timeline }) => timeline?.maxYears ?? 0)
    );
    return { sortedArtists: sorted, maxYears: maxY };
  }, [artists, albumsByArtist, sortBy, showSingles]);

  if (!loggedIn) {
    return (
      <div className="app login-screen">
        <header className="hero">
          <h1>When I Was Your Age…</h1>
          <p>A chronological exploration of musicians' careers</p>
        </header>
        <a href="/auth/login" className="btn btn-primary">

          Log in with Spotify
        </a>
        
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  return (
    <div className="app timeline-app">
      <header className="timeline-header">
        <div className="timeline-header-inner">
          <div className="timeline-title-block">
            <h1 className="timeline-title">When I Was Your Age…</h1>
            <p className="timeline-subtitle">a chronological exploration of musicians' careers</p>
          </div>
          <div className="timeline-controls">
            <div className="sort-control">
            <span className="sort-label">Sort by</span>
            <div className="sort-buttons">
              <button
                type="button"
                className={`sort-btn ${sortBy === "age" ? "active" : ""}`}
                onClick={() => setSortBy("age")}
              >
                Age
              </button>
              <button
                type="button"
                className={`sort-btn ${sortBy === "debut" ? "active" : ""}`}
                onClick={() => setSortBy("debut")}
              >
                Earliest Debut
              </button>
            </div>
          </div>
          <label className="singles-toggle">
            <input
              type="checkbox"
              checked={showSingles}
              onChange={(e) => setShowSingles(e.target.checked)}
              aria-label="Show singles on timeline"
            />
            <span className="singles-toggle-label">Singles</span>
          </label>
            <a href="/auth/logout" className="btn btn-ghost logout-link">
              Log out
            </a>
          </div>
        </div>
      </header>
      {error && <p className="error">{error}</p>}
      {loadingArtists ? (
        <div className="loading">Loading your top artists…</div>
      ) : artists.length === 0 ? (
        <p className="empty">No top artists yet. Listen to more music and try again later.</p>
      ) : (
        <div className="timeline-layout">
          <div className="timeline-scroll">
            <div className="timeline-scroll-inner">
              <div className="timeline-rows">
                {sortedArtists.map(({ artist, timeline }) => (
                  <ArtistTimelineRow
                    key={artist.id}
                    artist={artist}
                    timeline={timeline}
                    maxYearsGlobal={maxYears}
                    loading={loadingAlbums[artist.id]}
                  />
                ))}
              </div>
            </div>
          </div>
          <footer className="timeline-axis-footer">
            <div className="timeline-axis-footer-inner">
              <div className="timeline-axis">
                {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50].filter((n) => n <= maxYears).map((n) => (
                  <div key={n} className="axis-tick" style={{ left: `${(n / maxYears) * 100}%` }}>
                    <span className="axis-label">{n}</span>
                  </div>
                ))}
              </div>
              <p className="timeline-axis-caption">Years since debut</p>
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}
