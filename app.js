/* ============================================================================
   Jejak — app.js
   Sections:  1) i18n   2) state/helpers   3) GPX + estimation   4) data load
              5) map     6) list   7) detail   8) settings   9) wiring / init
   ============================================================================ */

/* ---------------------------------------------------------------- 1. i18n -- */
const I18N = {
  en: {
    tagline: "jə-ja' · hiking trails of Sarawak",
    tab_trails: "Trails", tab_settings: "Settings",
    all: "All", easy: "Easy", moderate: "Moderate", hard: "Hard",
    back: "Back to trails", language: "Language", units: "Units",
    km: "Kilometres", mi: "Miles", mapstyle: "Map style",
    style_standard: "Standard", style_standard_sub: "OpenStreetMap — roads & places",
    style_light: "Light", style_light_sub: "Muted grey canvas, low detail",
    style_topo: "Topographic", style_topo_sub: "Terrain shading & contour lines",
    difficulty: "Difficulty", loading: "Loading trails…",
    round_trip: "Round trip", est_time: "Est. time", ascent: "Ascent",
    total_ascent: "Total ascent", high_point: "High point", est_time_tofro: "Est. time (to & fro)",
    mapped: "mapped", trail: "trail", trails: "trails",
    nature_title: "Nature you might see", from_gpx: "from GPX",
    note: "Distance and time are estimates for round-trip pace over this terrain. Trails marked “from GPX” are computed from a recorded track; the rest are researched estimates.",
    diff_easy_d: "Maintained paths and gentle gain. Good for beginners and families.",
    diff_moderate_d: "Sustained climbs, some rope or scramble sections. Needs basic fitness.",
    diff_hard_d: "Steep, technical or multi-day. Experience, a guide and preparation required.",
    cat_trees: "Trees", cat_plants: "Plants", cat_animals: "Animals", cat_birds: "Birds", cat_insects: "Insects",
  },
  ms: {
    tagline: "jə-ja' · denai pendakian Sarawak",
    tab_trails: "Denai", tab_settings: "Tetapan",
    all: "Semua", easy: "Mudah", moderate: "Sederhana", hard: "Sukar",
    back: "Kembali ke denai", language: "Bahasa", units: "Unit",
    km: "Kilometer", mi: "Batu", mapstyle: "Gaya peta",
    style_standard: "Standard", style_standard_sub: "OpenStreetMap — jalan & tempat",
    style_light: "Cerah", style_light_sub: "Kanvas kelabu lembut, kurang perincian",
    style_topo: "Topografi", style_topo_sub: "Lorekan rupa bumi & garis kontur",
    difficulty: "Tahap kesukaran", loading: "Memuatkan denai…",
    round_trip: "Pergi-balik", est_time: "Anggaran masa", ascent: "Pendakian",
    total_ascent: "Jumlah pendakian", high_point: "Titik tertinggi", est_time_tofro: "Anggaran masa (pergi-balik)",
    mapped: "dipetakan", trail: "denai", trails: "denai",
    nature_title: "Hidupan yang mungkin dilihat", from_gpx: "dari GPX",
    note: "Jarak dan masa ialah anggaran untuk kadar pergi-balik di medan ini. Denai bertanda “dari GPX” dikira daripada trek yang direkod; selebihnya anggaran hasil kajian.",
    diff_easy_d: "Laluan terjaga dan pendakian landai. Sesuai untuk pemula dan keluarga.",
    diff_moderate_d: "Pendakian berterusan, ada bahagian tali atau memanjat. Perlukan kecergasan asas.",
    diff_hard_d: "Curam, teknikal atau beberapa hari. Perlukan pengalaman, pemandu dan persediaan.",
    cat_trees: "Pokok", cat_plants: "Tumbuhan", cat_animals: "Haiwan", cat_birds: "Burung", cat_insects: "Serangga",
  },
};
let lang = "en";
const t = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || k;
const loc = (field) => (field && (field[lang] || field.en)) || "";

/* ------------------------------------------------- 2. state & helpers ----- */
const DIFF = {
  easy:     { key: "easy",     hex: "#3f8e5a" },
  moderate: { key: "moderate", hex: "#bd7f16" },
  hard:     { key: "hard",     hex: "#a23b26" },
};
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let TRAILS = [];
let activeFilter = "all", activeId = null, unit = "km";
let map = null, bounds = null, routeLayer = null;
const markers = {};

const $ = (id) => document.getElementById(id);
const el = (sel, ctx = document) => ctx.querySelector(sel);
const els = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

function fmtDist(km) { return unit === "mi" ? (km * 0.621371).toFixed(1) + " mi" : km + " km"; }
function distParts(km) { return unit === "mi" ? { v: (km * 0.621371).toFixed(1), u: "mi" } : { v: km, u: "km" }; }
function elevParts(m) { return unit === "mi" ? { v: Math.round(m * 3.28084), u: "ft" } : { v: m, u: "m" }; }
function showMapNotice(m) { const w = $("tilewarn"); w.innerHTML = m; w.style.display = "block"; }
function hideMapNotice() { $("tilewarn").style.display = "none"; }

/* --------------------------------------------- 3. GPX + estimation -------- */
function parseGpx(xml) {
  const pts = [];
  const re = /<(?:trkpt|rtept)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:trkpt|rtept)>)/g;
  let m;
  while ((m = re.exec(xml))) {
    const a = m[1], inner = m[2] || "";
    const lat = parseFloat((a.match(/lat="([^"]+)"/) || [])[1]);
    const lng = parseFloat((a.match(/lon="([^"]+)"/) || [])[1]);
    const em = inner.match(/<ele>([^<]+)<\/ele>/);
    if (!Number.isNaN(lat) && !Number.isNaN(lng)) pts.push({ lat, lng, ele: em ? parseFloat(em[1]) : 0 });
  }
  return pts;
}
function haversine(a, b) {
  const R = 6371000, r = (d) => d * Math.PI / 180;
  const dLat = r(b.lat - a.lat), dLon = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
const toblerSpeed = (s) => 6 * Math.exp(-3.5 * Math.abs(s + 0.05));
function smoothEle(arr, w = 5) {
  const half = w >> 1;
  return arr.map((_, i) => {
    let s = 0, n = 0;
    for (let j = i - half; j <= i + half; j++) if (j >= 0 && j < arr.length) { s += arr[j].ele; n++; }
    return s / n;
  });
}
function fmtDuration(hours) {
  const m = Math.round(hours * 60);
  return m >= 60 ? `${(m / 60) | 0}h ${m % 60}m` : `${m}m`;
}
const FACTOR = { boardwalk: 1.0, jungle: 1.35, steep: 1.6 };

// Walk a point list once; returns total ascent (m) and moving hours (slope-clamped for noisy GPS).
function walkOnce(points) {
  const sm = smoothEle(points);
  let ascent = 0, hours = 0;
  for (let i = 1; i < points.length; i++) {
    const run = haversine(points[i - 1], points[i]);
    if (run < 1) continue;
    const rise = sm[i] - sm[i - 1];
    if (rise > 1) ascent += rise;
    const slope = Math.max(-1.2, Math.min(1.2, rise / run));
    hours += run / 1000 / toblerSpeed(slope);
  }
  return { ascent, hours };
}
function accumulate(points) { let d = 0; for (let i = 1; i < points.length; i++) d += haversine(points[i - 1], points[i]); return d; }

function computeFromPoints(points, terrain) {
  const factor = FACTOR[terrain] || FACTOR.jungle;
  const closed = haversine(points[0], points[points.length - 1]) < 60;
  const w = walkOnce(points);
  const lengthM = accumulate(points);
  let distanceKm, ascentM, hours;
  if (closed) {                       // track already goes there-and-back
    distanceKm = +(lengthM / 1000).toFixed(2); ascentM = Math.round(w.ascent); hours = w.hours * factor;
  } else {                            // one-way track: double the distance, add the return walk
    const back = walkOnce([...points].reverse());
    distanceKm = +((lengthM * 2) / 1000).toFixed(2); ascentM = Math.round(w.ascent); hours = (w.hours + back.hours) * factor;
  }
  const highM = Math.round(Math.max(...points.map((p) => p.ele)));
  const step = Math.max(1, Math.ceil(points.length / 60));
  const route = points.filter((_, i) => i % step === 0).map((p) => [+p.lat.toFixed(5), +p.lng.toFixed(5)]);
  return { distanceKm, durationText: fmtDuration(hours), ascentM, highM, route };
}

/* ------------------------------------------------- 4. data loading -------- */
async function loadData() {
  try {
    const res = await fetch("trails.json");
    TRAILS = (await res.json()).trails;
  } catch (e) {
    $("list").innerHTML = `<div class="loading">Couldn't load trails.json.<br>Serve this folder over http (see README), not file://.</div>`;
    return;
  }
  renderList();                                   // show immediately from JSON values

  await Promise.all(TRAILS.filter((tr) => tr.gpx).map(async (tr) => {
    try {
      const gpx = await (await fetch(tr.gpx)).text();
      const pts = parseGpx(gpx);
      if (pts.length >= 2) {
        Object.assign(tr, computeFromPoints(pts, tr.terrain), { hasGpx: true });
        if (!tr.lat) { tr.lat = pts[0].lat; tr.lng = pts[0].lng; }
      }
    } catch (e) { /* keep JSON fallback stats */ }
  }));

  renderList();
  if (map) addMarkers();
}

/* --------------------------------------------------------- 5. map --------- */
function markerSvg(hex, selected) {
  const ping = selected && !reduceMotion
    ? `<circle class="ping" cx="20" cy="20" r="9" fill="none" stroke="${hex}" stroke-width="2"/>` : "";
  return `<svg width="40" height="40" viewBox="0 0 40 40" style="display:block;overflow:visible">${ping}
    <circle cx="20" cy="20" r="15" fill="none" stroke="${hex}" stroke-width="1.4" opacity=".35"/>
    <circle cx="20" cy="20" r="10.5" fill="none" stroke="${hex}" stroke-width="1.6" opacity=".6"/>
    <circle cx="20" cy="20" r="6" fill="#f6f8f3" stroke="${hex}" stroke-width="2.4"/>
    <circle cx="20" cy="20" r="2.4" fill="${hex}"/></svg>`;
}
const TILE_SOURCES = [
  { url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", opts: { subdomains: "abc", maxZoom: 19, attribution: "&copy; OpenStreetMap contributors" } },
  { url: "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", opts: { maxZoom: 16, attribution: "Tiles &copy; Esri" } },
  { url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", opts: { maxZoom: 18, attribution: "Tiles &copy; Esri" } },
];
let baseLayer = null, currentBase = 0, manualBase = false;
function syncRadio(idx) { const r = el(`input[name="basemap"][value="${idx}"]`); if (r) r.checked = true; }
function applyBasemap(idx, isManual) {
  if (!map) return;
  if (isManual) manualBase = true;
  const prev = baseLayer; let errs = 0, ok = false;
  const layer = L.tileLayer(TILE_SOURCES[idx].url, TILE_SOURCES[idx].opts).addTo(map);
  layer.on("load", () => { ok = true; hideMapNotice(); if (prev && prev !== layer) map.removeLayer(prev); baseLayer = layer; currentBase = idx; syncRadio(idx); });
  layer.on("tileerror", () => {
    if (ok || ++errs < 5) return;
    map.removeLayer(layer);
    if (!isManual && idx < TILE_SOURCES.length - 1) applyBasemap(idx + 1, false);
    else { syncRadio(currentBase); showMapNotice("That map style couldn't load — usually an ad/privacy blocker or your network. The map's kept on the last style that worked."); }
  });
}
function initMap() {
  if (typeof L === "undefined") { showMapNotice("The map library was blocked from loading. The trail list still works — open the menu."); return; }
  try {
    map = L.map("map", { zoomControl: false });
    L.control.zoom({ position: "bottomright" }).addTo(map);
    map.setView([2.5, 113], 7);
    applyBasemap(0, false);
    setTimeout(() => map.invalidateSize(), 200);
    window.addEventListener("resize", () => map.invalidateSize());
  } catch (e) { map = null; showMapNotice("The map couldn't start here. The trail list still works — open the menu."); }
}
function addMarkers() {
  TRAILS.forEach((tr) => {
    if (markers[tr.id] || tr.lat == null) return;
    const icon = L.divIcon({ className: "", html: `<div class="marker" data-id="${tr.id}">${markerSvg(DIFF[tr.difficulty].hex, false)}</div>`, iconSize: [40, 40], iconAnchor: [20, 20] });
    const m = L.marker([tr.lat, tr.lng], { icon, keyboard: false, title: loc(tr.name) }).addTo(map);
    m.on("click", () => selectTrail(tr.id));
    markers[tr.id] = m;
  });
  bounds = L.latLngBounds(TRAILS.filter((tr) => tr.lat != null).map((tr) => [tr.lat, tr.lng]));
  if (bounds.isValid()) map.fitBounds(bounds, { padding: [60, 60] });
}

/* --------------------------------------------------------- 6. list -------- */
function cardHtml(tr) {
  const d = DIFF[tr.difficulty];
  const asc = elevParts(tr.ascentM);
  return `<button class="card ${tr.id === activeId ? "is-active" : ""}" data-id="${tr.id}" style="color:${d.hex}">
    <div class="card-top"><span class="pin" style="background:${d.hex}"></span>
      <span class="tag" style="color:${d.hex}">${t(tr.difficulty)}</span>
      ${tr.hasGpx ? `<span class="badge-gpx">${t("from_gpx")}</span>` : ""}</div>
    <h2 style="color:var(--ink)">${loc(tr.name)}</h2>
    <p class="region">${loc(tr.region)}</p>
    <div class="stats">
      <div class="stat"><span class="k">${t("round_trip")}</span><span class="v">${fmtDist(tr.distanceKm)}</span></div>
      <div class="stat"><span class="k">${t("est_time")}</span><span class="v">${tr.durationText}</span></div>
      <div class="stat"><span class="k">${t("ascent")}</span><span class="v">${asc.v} ${asc.u}</span></div>
    </div></button>`;
}
function renderList() {
  const listEl = $("list");
  if (!TRAILS.length) return;
  const order = ["easy", "moderate", "hard"];
  const cats = activeFilter === "all" ? order : [activeFilter];
  let html = "";
  cats.forEach((cat) => {
    const items = TRAILS.filter((tr) => tr.difficulty === cat);
    if (!items.length) return;
    html += `<div class="group-h"><span class="swatch" style="background:${DIFF[cat].hex}"></span>${t(cat)} · ${items.length}</div>
             <div class="list-wrap">${items.map(cardHtml).join("")}</div>`;
  });
  listEl.innerHTML = html;
  els(".card", listEl).forEach((c) => c.addEventListener("click", () => selectTrail(c.dataset.id)));
}

/* ------------------------------------------------------- 7. detail -------- */
function natureHtml(tr) {
  if (!tr.nature || !tr.nature.length) return "";
  const rows = tr.nature.map((n) => {
    const primary = loc(n.name);
    const other = lang === "en" ? n.name.ms : n.name.en;
    return `<li><span class="emoji">${n.icon || "🌿"}</span>
      <span><span class="nm">${primary}</span>${other && other !== primary ? `<div class="alt">${other}</div>` : ""}</span>
      <span class="catlabel">${t("cat_" + n.cat) || n.cat}</span></li>`;
  }).join("");
  return `<div class="nature"><h3><span class="swatch"></span>${t("nature_title")}</h3><ul>${rows}</ul></div>`;
}
function renderDetail(tr) {
  const d = DIFF[tr.difficulty];
  const dist = distParts(tr.distanceKm), asc = elevParts(tr.ascentM), hi = elevParts(tr.highM);
  $("detailBody").innerHTML = `
    <div class="d-tag"><span class="pin" style="background:${d.hex}"></span>
      <span class="tag" style="color:${d.hex}">${t(tr.difficulty)}</span>
      ${tr.hasGpx ? `<span class="badge-gpx">${t("from_gpx")}</span>` : ""}</div>
    <h2>${loc(tr.name)}</h2>
    <p class="region">${loc(tr.region)}</p>
    <div class="readout">
      <div class="cell"><span class="k">${t("round_trip")}</span><span class="v">${dist.v}<small> ${dist.u}</small></span></div>
      <div class="cell"><span class="k">${t("est_time_tofro")}</span><span class="v">${tr.durationText.replace("~", "")}</span></div>
      <div class="cell"><span class="k">${t("total_ascent")}</span><span class="v">${asc.v}<small> ${asc.u}</small></span></div>
      <div class="cell"><span class="k">${t("high_point")}</span><span class="v">${hi.v}<small> ${hi.u}</small></span></div>
    </div>
    <p class="desc">${loc(tr.desc)}</p>
    ${natureHtml(tr)}
    <p class="note">${t("note")}</p>`;
}
function selectTrail(id) {
  const tr = TRAILS.find((x) => x.id === id);
  if (!tr) return;
  activeId = id;
  renderDetail(tr);
  $("view-list").classList.remove("show");
  $("view-settings").classList.remove("show");
  $("view-detail").classList.add("show");
  $("tab-list").setAttribute("aria-selected", "true");
  $("tab-settings").setAttribute("aria-selected", "false");
  openDrawer();

  if (map) {
    Object.entries(markers).forEach(([mid, m]) => {
      const el2 = m.getElement(); if (!el2) return;
      const div = el2.querySelector(".marker");
      const trm = TRAILS.find((x) => x.id === mid);
      if (div) { div.innerHTML = markerSvg(DIFF[trm.difficulty].hex, mid === id); div.classList.toggle("sel", mid === id); }
    });
    if (routeLayer) { map.removeLayer(routeLayer); routeLayer = null; }
    if (tr.route && tr.route.length > 1) {
      routeLayer = L.layerGroup([
        L.polyline(tr.route, { color: "#f6f8f3", weight: 7, opacity: .9, lineCap: "round", lineJoin: "round" }),
        L.polyline(tr.route, { color: DIFF[tr.difficulty].hex, weight: 4, opacity: 1, lineCap: "round", lineJoin: "round" }),
      ]).addTo(map);
      map.flyToBounds(L.latLngBounds(tr.route), { padding: [80, 80], duration: reduceMotion ? 0 : 0.8 });
    } else if (tr.lat != null) {
      map.flyTo([tr.lat, tr.lng], tr.difficulty === "hard" && tr.distanceKm > 15 ? 9 : 12, { duration: reduceMotion ? 0 : 0.8 });
    }
  }
}
function showList() {
  activeId = null;
  $("view-detail").classList.remove("show");
  $("view-settings").classList.remove("show");
  $("view-list").classList.add("show");
  $("tab-list").setAttribute("aria-selected", "true");
  $("tab-settings").setAttribute("aria-selected", "false");
  els(".marker").forEach((e) => e.classList.remove("sel"));
  if (map && routeLayer) { map.removeLayer(routeLayer); routeLayer = null; }
  if (map && bounds && bounds.isValid()) map.flyToBounds(bounds, { padding: [60, 60], duration: reduceMotion ? 0 : 0.6 });
  renderList();
}

/* ------------------------------------------------------ 8. settings ------- */
function renderLegend() {
  $("legend").innerHTML = ["easy", "moderate", "hard"].map((k) =>
    `<div class="leg-row"><span class="swatch" style="background:${DIFF[k].hex}"></span>
      <span class="lt"><b>${t(k)}</b><div>${t("diff_" + k + "_d")}</div></span></div>`).join("");
}

/* --------------------------------------------------- 9. wiring & init ----- */
function openDrawer() { $("drawer").classList.add("open"); $("scrim").classList.add("show"); $("drawer").setAttribute("aria-hidden", "false"); $("menuBtn").setAttribute("aria-expanded", "true"); }
function closeDrawer() { $("drawer").classList.remove("open"); $("scrim").classList.remove("show"); $("drawer").setAttribute("aria-hidden", "true"); $("menuBtn").setAttribute("aria-expanded", "false"); }
function setTab(which) {
  const isList = which !== "settings";
  $("tab-list").setAttribute("aria-selected", String(isList));
  $("tab-settings").setAttribute("aria-selected", String(!isList));
  $("view-settings").classList.toggle("show", !isList);
  $("view-list").classList.toggle("show", isList && !activeId);
  $("view-detail").classList.toggle("show", isList && !!activeId);
}

function applyStaticI18n() {
  document.documentElement.lang = lang;
  els("[data-i18n]").forEach((e) => { e.textContent = t(e.dataset.i18n); });
  renderLegend();
}
function setLang(l) {
  lang = l;
  els('[data-lang]').forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === l)));
  applyStaticI18n();
  renderList();
  if (activeId) renderDetail(TRAILS.find((x) => x.id === activeId));
}

function wireUI() {
  $("menuBtn").addEventListener("click", () => ($("drawer").classList.contains("open") ? closeDrawer() : openDrawer()));
  $("closeBtn").addEventListener("click", closeDrawer);
  $("scrim").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });
  $("back").addEventListener("click", showList);
  $("tab-list").addEventListener("click", () => (activeId ? setTab("list") : showList()));
  $("tab-settings").addEventListener("click", () => setTab("settings"));

  els(".chip").forEach((chip) => chip.addEventListener("click", () => {
    els(".chip").forEach((c) => c.setAttribute("aria-pressed", "false"));
    chip.setAttribute("aria-pressed", "true");
    activeFilter = chip.dataset.filter; showList();
    if (map) {
      const shown = TRAILS.filter((tr) => tr.lat != null && (activeFilter === "all" || tr.difficulty === activeFilter));
      if (shown.length) map.flyToBounds(L.latLngBounds(shown.map((tr) => [tr.lat, tr.lng])), { padding: [70, 70], duration: reduceMotion ? 0 : 0.6 });
      Object.entries(markers).forEach(([mid, m]) => {
        const trm = TRAILS.find((x) => x.id === mid); const e2 = m.getElement();
        if (e2) e2.style.display = (activeFilter === "all" || trm.difficulty === activeFilter) ? "" : "none";
      });
    }
  }));

  els("#unitSeg button").forEach((b) => b.addEventListener("click", () => {
    unit = b.dataset.unit;
    els("#unitSeg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    renderList(); if (activeId) renderDetail(TRAILS.find((x) => x.id === activeId));
  }));

  els('[data-lang]').forEach((b) => b.addEventListener("click", () => setLang(b.dataset.lang)));

  els('input[name="basemap"]').forEach((r) => r.addEventListener("change", () => applyBasemap(parseInt(r.value, 10), true)));
}

function main() {
  applyStaticI18n();
  wireUI();
  initMap();
  loadData();
}
main();
