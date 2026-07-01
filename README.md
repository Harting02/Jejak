# Jejak — Sarawak on foot

A free, open map of hiking trails across Sarawak: difficulty, round-trip time computed
from GPS tracks, the nature you'll meet on the way, in **English and Bahasa Malaysia**.
Installable as a mobile app (PWA), hosted for free on GitHub Pages.

![Jejak](assets/logo.svg)

---

## Run it locally

Because the app loads `trails.json` and GPX files with `fetch()`, you **can't** just
double-click `index.html` (browsers block `file://` fetches). Serve the folder over http:

```bash
# from inside the jejak-sarawak/ folder
python3 -m http.server 8000
# then open http://localhost:8000
```

Any static server works (`npx serve`, VS Code "Live Server", etc.).

---

## Deploy to GitHub Pages

1. Create a repo and push this folder's contents to it.
2. Repo **Settings → Pages → Build and deployment → Source: Deploy from a branch**,
   pick `main` and `/ (root)`.
3. Your app appears at `https://<you>.github.io/<repo>/`.

All paths are relative and a `.nojekyll` file is included, so it works from the
`/<repo>/` subpath with no extra config. The service worker and PWA install prompt
work automatically once served over https (which Pages provides).

---

## Add a new trail

Two steps — no code changes:

1. **Drop a GPX file** into `gpx/`, e.g. `gpx/santubong.gpx`.
   Record the trail yourself (Strava / Gaia / OsmAnd → export GPX) or use an
   openly-licensed source. Feed it the **one-way** track (trailhead → top); the app
   detects out-and-back tracks and won't double-count them.
2. **Add one entry** to `trails.json`:

```json
{
  "id": "santubong",
  "difficulty": "hard",
  "terrain": "steep",
  "gpx": "gpx/santubong.gpx",
  "lat": 1.7333, "lng": 110.3333,
  "distanceKm": 7, "durationText": "~7h", "ascentM": 760, "highM": 810,
  "name":   { "en": "Mount Santubong", "ms": "Gunung Santubong" },
  "region": { "en": "Kuching · Santubong National Park", "ms": "Kuching · Taman Negara Santubong" },
  "desc":   { "en": "…", "ms": "…" },
  "nature": [
    { "cat": "birds", "icon": "🐦", "name": { "en": "Rhinoceros hornbill", "ms": "Burung Kenyalang" } }
  ]
}
```

When a `gpx` file is present, **distance, ascent, duration and the route line are
computed automatically** at load time — the `distanceKm` / `durationText` / `ascentM`
/ `highM` values in the JSON are only a fallback used when the GPX can't be read.
Trails without a GPX show as a single map pin using their `lat`/`lng` and JSON stats.

- `terrain` sets the pace factor: `boardwalk` (1.0), `jungle` (1.35), `steep` (1.6).
- `nature[].cat` is one of: `trees`, `plants`, `animals`, `birds`, `insects`.
- All text fields take `{ "en": …, "ms": … }`.

### GPX source & licensing

Only publish tracks you have the right to share — ones you recorded yourself, or from
openly-licensed sources like OpenStreetMap. **Don't** republish tracks exported from
AllTrails, Wikiloc, etc.; their terms don't allow redistribution in another app.
(The included `gpx/bung-jagoi.gpx` is a synthetic sample for demonstration — replace it
with a real recording.)

---

## How the estimate works

Per-segment **Tobler's hiking function** (walking speed as a function of slope) is summed
over the track, then multiplied by the terrain factor. Elevation is smoothed and slope is
clamped first, so noisy phone-GPS data doesn't blow up the time. See `app.js` §3.

---

## Project layout

```
jejak-sarawak/
├── index.html            app shell
├── style.css             all styles
├── app.js                i18n, GPX math, map, list, detail, settings
├── trails.json           trail data (bilingual, with nature)
├── manifest.webmanifest  PWA manifest
├── sw.js                 service worker (offline shell)
├── assets/
│   ├── logo.svg
│   └── icons/            PWA + favicon
├── gpx/                  one GPX per trail
└── README.md
```

## Roadmap

- Backend (Postgres/PostGIS) + trail submissions and accounts
- Elevation profile chart on the trail detail
- "Near me" sort via geolocation; marker clustering
- In-app route drawing/editing → export GPX

## Licence

Code MIT. Trail content and any GPX you add are yours; keep third-party data out unless
its licence permits redistribution.
