// SkyTrail dashboard (runs in the browser).
const $ = (id) => document.getElementById(id);
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Chicago";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const hourLabel = (h) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;

let user = null;
let data = { sightings: [], stats: null };
let report = null;
let hourFilter = "all";
let showAllPhotos = false;

async function deletePhoto(id, btn) {
  if (!confirm("Delete this photo? This can't be undone.")) return false;
  if (btn) btn.disabled = true;
  try {
    await api("/api/sightings?id=" + encodeURIComponent(id), { method: "DELETE" });
    await loadData();
    return true;
  } catch (err) {
    if (btn) btn.disabled = false;
    alert("Could not delete the photo: " + err.message);
    return false;
  }
}

const WIDGETS = [
  { id: "kpis", title: "At a glance", wide: true },
  { id: "hours", title: "Activity by hour", wide: true },
  { id: "species", title: "Species seen" },
  { id: "best", title: "Best time to hunt", plus: true },
  { id: "cameras", title: "Cameras" },
  { id: "people", title: "People & vehicles" },
  { id: "moon", title: "Moon phase", plus: true },
  { id: "report", title: "AI scouting report", plus: true, wide: true },
  { id: "recent", title: "Recent photos", wide: true },
];
let layout = { order: WIDGETS.map((w) => w.id), hidden: [] };

async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...opts });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== "/api/me") location.href = "/login.html";
  if (!res.ok) { const e = new Error(json.error || "Request failed"); e.status = res.status; e.upgrade = json.upgrade; throw e; }
  return json;
}

function banner(text, kind = "") {
  const b = $("banner");
  b.className = "banner " + kind;
  b.innerHTML = text;
  b.hidden = !text;
}

async function init() {
  const me = await api("/api/me").catch(() => null);
  if (!me || !me.user) { location.href = "/login.html"; return; }
  user = me.user;
  if (user.dashboard && Array.isArray(user.dashboard.order)) {
    const known = WIDGETS.map((w) => w.id);
    const order = user.dashboard.order.filter((id) => known.includes(id));
    known.forEach((id) => { if (!order.includes(id)) order.push(id); });
    layout = { order, hidden: (user.dashboard.hidden || []).filter((id) => known.includes(id)) };
  }
  renderHeader();

  const params = new URLSearchParams(location.search);
  const co = params.get("checkout");
  if (co === "success") banner(`🎉 Payment received. You're on <strong>${esc(user.planName)}</strong>. Thank you!`);
  else if (co === "cancelled") banner("Checkout cancelled. You have not been charged.", "warn");
  else if (co === "pending") banner("We could not confirm the payment yet. Refresh in a minute.", "warn");
  else if (co === "error") banner("Something went wrong with checkout.", "err");
  else if (user.planExpiresAt) banner(`Your Trail Pass gives you every Plus feature until <strong>${new Date(user.planExpiresAt).toLocaleDateString([], { month: "long", day: "numeric" })}</strong>.`);
  else if (user.plan === "free") trialBanner();
  if (params.get("upgrade") && user.plan === "free") openUpgrade();
  if (co || params.get("upgrade")) history.replaceState(null, "", "/app.html");

  await loadData();
}

function trialBanner() {
  banner(`You're on the free trial: ${user.usage.photos} of ${user.photoLimit} photos used. <a href="#" onclick="openUpgrade();return false" style="font-weight:700;text-decoration:underline">Upgrade</a> for unlimited analysis.`, "warn");
}

function renderHeader() {
  $("who").textContent = user.email;
  const pill = $("planPill");
  pill.textContent = user.planName;
  pill.className = "plan-pill " + user.plan;
  $("upgradeBtn").hidden = user.plan === "plus" && !user.planExpiresAt;
  $("upgradeBtn").textContent = user.plan === "basic" ? "Upgrade to Plus" : "Upgrade";
}

async function loadData() {
  data = await api("/api/sightings?tz=" + encodeURIComponent(TZ));
  const cams = Object.keys(data.stats.byCamera);
  $("cameraList").innerHTML = cams.map((c) => `<option value="${esc(c)}">`).join("");
  if (cams.length && $("camera").value === "Camera 1" && !cams.includes("Camera 1")) $("camera").value = cams[0];
  renderGrid();
}

/* ---------------- Widgets ---------------- */
function renderGrid() {
  const grid = $("grid");
  grid.innerHTML = "";
  for (const id of layout.order) {
    if (layout.hidden.includes(id)) continue;
    const w = WIDGETS.find((x) => x.id === id);
    const el = document.createElement("section");
    el.className = "card widget" + (w.wide ? " wide" : "");
    el.id = "w-" + id;
    el.innerHTML = `<h3><span>${w.title}${w.plus ? ' <span class="tag">PLUS</span>' : ""}</span></h3><div class="body"></div>`;
    grid.appendChild(el);
    try { RENDER[id](el.querySelector(".body"), el); } catch (e) { console.error(e); }
    if (w.plus && !user.canReport) {
      const lock = document.createElement("div");
      lock.className = "locked";
      lock.innerHTML = `<div><p>🔒 ${w.title} is part of SkyTrail Plus</p><button class="btn btn-primary btn-sm">Upgrade to Plus</button></div>`;
      lock.querySelector("button").onclick = openUpgrade;
      el.appendChild(lock);
    }
  }
}

const s = () => data.stats;
const noData = '<p class="empty">No sightings yet. Upload a few trail camera photos above.</p>';

const RENDER = {
  kpis(b) {
    const st = s();
    const top = Object.entries(st.bySpecies).sort((a, c) => c[1] - a[1])[0];
    b.innerHTML = `<div class="kpis">
      <div class="kpi"><b>${st.totalPhotos}</b><span>photos analyzed</span></div>
      <div class="kpi"><b>${st.speciesCount}</b><span>species detected</span></div>
      <div class="kpi"><b>${st.cameraCount}</b><span>cameras</span></div>
      <div class="kpi"><b>${top ? esc(top[0].split(" ").slice(-1)[0]) : "–"}</b><span>most seen${top ? ` (${top[1]})` : ""}</span></div>
    </div>`;
  },
  hours(b, el) {
    const st = s();
    const species = Object.keys(st.speciesHours);
    const sel = document.createElement("select");
    sel.innerHTML = `<option value="all">All species</option>` + species.map((x) => `<option ${x === hourFilter ? "selected" : ""}>${esc(x)}</option>`).join("");
    sel.onchange = () => { hourFilter = sel.value; renderGrid(); };
    el.querySelector("h3").appendChild(sel);
    const arr = hourFilter !== "all" && st.speciesHours[hourFilter] ? st.speciesHours[hourFilter] : st.byHour;
    const max = Math.max(...arr, 1);
    const top = arr.indexOf(Math.max(...arr));
    if (!arr.some(Boolean)) { b.innerHTML = noData; return; }
    b.innerHTML = `<div class="hours">${arr.map((v, h) => `<i class="${h === top ? "top" : ""}" style="height:${(v / max) * 100}%" title="${hourLabel(h)}: ${v} sighting${v === 1 ? "" : "s"}"></i>`).join("")}</div>
      <div class="hours-axis"><span>12 AM</span><span>6 AM</span><span>Noon</span><span>6 PM</span><span>11 PM</span></div>
      <p class="small muted" style="margin-top:.6rem">Peak: <strong>${hourLabel(top)}</strong> · times shown in ${esc(TZ.replace(/_/g, " "))}</p>`;
  },
  species(b) { b.innerHTML = hbars(s().bySpecies) || noData; },
  cameras(b) {
    const cams = Object.fromEntries(Object.entries(s().byCamera).map(([k, v]) => [k, v.photos]));
    b.innerHTML = (hbars(cams) || noData) + (user.cameraLimit ? `<p class="small muted" style="margin-top:.6rem">${user.planName} plan: up to ${user.cameraLimit} camera${user.cameraLimit > 1 ? "s" : ""}.</p>` : "");
  },
  best(b) {
    const bt = s().bestTimes.slice(0, 6);
    b.innerHTML = bt.length ? `<div class="best">${bt.map((x) => `<div><span>${esc(x.species)}</span><b>${hourLabel(x.startHour)} – ${hourLabel((x.startHour + 2) % 24)}</b></div>`).join("")}</div>
      <p class="small muted" style="margin-top:.6rem">The 2-hour window with the most sightings for each species.</p>` : noData;
  },
  people(b) {
    const p = s().people;
    if (!p || !p.photos) {
      b.innerHTML = '<p class="empty">No people or vehicles caught on camera. They are kept out of your species and hunting stats.</p>';
      return;
    }
    b.innerHTML = `<p class="small" style="margin-bottom:.7rem"><strong>${p.photos}</strong> photo${p.photos === 1 ? "" : "s"} of people or vehicles. Watch for hunting pressure or trespassing.</p>`
      + hbars(p.byCamera)
      + '<p class="small muted" style="margin-top:.6rem">For privacy, SkyTrail never tracks or predicts when people show up, and never counts them as game.</p>';
  },
  moon(b) {
    const order = ["New moon", "Waxing crescent", "First quarter", "Waxing gibbous", "Full moon", "Waning gibbous", "Last quarter", "Waning crescent"];
    const m = s().byMoon;
    const sorted = Object.fromEntries(order.filter((k) => m[k]).map((k) => [k, m[k]]));
    b.innerHTML = `<p class="small" style="margin-bottom:.7rem">Tonight: <strong>${esc(s().currentMoon)}</strong></p>` + (hbars(sorted, false) || noData);
  },
  report(b) {
    const can = user.canReport;
    b.innerHTML = `<div class="report" id="reportBody">${report ? md(report) : '<p class="muted">Get a plain-English summary of your cameras: what is moving, when, and where to sit next.</p>'}</div>
      <button class="btn btn-primary btn-sm" id="reportBtn" style="margin-top:1rem">${report ? "Regenerate report" : "Generate AI scouting report"}</button>`;
    b.querySelector("#reportBtn").onclick = async (e) => {
      if (!can) return openUpgrade();
      const btn = e.target;
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span>Writing your report…';
      try {
        const r = await api("/api/report", { method: "POST", body: JSON.stringify({ tz: TZ }) });
        report = r.report;
        renderGrid();
      } catch (err) {
        btn.disabled = false;
        btn.textContent = "Try again";
        b.querySelector("#reportBody").innerHTML = `<p class="form-error">${esc(err.message)}</p>`;
      }
    };
  },
  recent(b) {
    // Newest uploads first, so a photo uploaded by mistake is easy to find and delete
    // (sorting by when the photo was taken could bury it if the camera date is old).
    const all = [...data.sightings].sort((a, c) => new Date(c.created_at || c.taken_at) - new Date(a.created_at || a.taken_at));
    const list = showAllPhotos ? all : all.slice(0, 24);
    if (!list.length) { b.innerHTML = noData; return; }
    b.innerHTML = `<p class="small muted" style="margin-bottom:.6rem">Uploaded the wrong photo? Tap <strong>Delete</strong> on it.</p><div class="gallery">${list.map((x) => `<div class="shot" title="${esc(x.details?.notes || "")}">
        ${x.thumbnail ? `<img src="${x.thumbnail}" alt="${esc(x.species)}">` : `<div class="noimg">${emoji(x.species)}</div>`}
        ${x.is_sample ? "" : `<button class="del" data-id="${x.id}" aria-label="Delete this photo">🗑 Delete</button>`}
        <div class="meta"><b>${esc(x.species)}${x.animal_count > 1 ? ` ×${x.animal_count}` : ""}${x.is_sample ? '<span class="tag">Sample</span>' : ""}</b>
        ${esc(x.camera)} · ${new Date(x.taken_at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
        ${x.details?.sex_age && x.details.sex_age !== "Unknown" ? `<br>${esc(x.details.sex_age)}` : ""}</div></div>`).join("")}</div>`
      + (all.length > 24 ? `<button class="btn btn-sm" id="allPhotos" style="margin-top:.8rem">${showAllPhotos ? "Show fewer" : `Show all ${all.length} photos`}</button>` : "");
    const more = b.querySelector("#allPhotos");
    if (more) more.onclick = () => { showAllPhotos = !showAllPhotos; renderGrid(); };
    b.querySelectorAll(".del").forEach((btn) => (btn.onclick = () => deletePhoto(btn.dataset.id, btn)));
  },
};

function hbars(obj, sort = true) {
  let entries = Object.entries(obj);
  if (!entries.length) return "";
  if (sort) entries = entries.sort((a, b) => b[1] - a[1]);
  const max = Math.max(...entries.map((e) => e[1]), 1);
  return `<div class="hbars">${entries.slice(0, 10).map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><div class="track"><div class="fill" style="width:${(v / max) * 100}%"></div></div><b>${v}</b></div>`).join("")}</div>`;
}

function emoji(sp) {
  const s = (sp || "").toLowerCase();
  if (s.includes("deer") || s.includes("elk") || s.includes("moose")) return "🦌";
  if (s.includes("turkey")) return "🦃";
  if (s.includes("raccoon")) return "🦝";
  if (s.includes("coyote") || s.includes("fox") || s.includes("wolf")) return "🐺";
  if (s.includes("bear")) return "🐻";
  if (/\b(human|person|people|man|woman|hunter|hiker|trespasser)\b/.test(s)) return "🧍";
  if (/\b(vehicle|truck|car|atv|utv|tractor)\b/.test(s)) return "🚙";
  if (s.includes("hog") || s.includes("pig") || s.includes("boar")) return "🐗";
  return "📷";
}

function md(text) {
  // Tiny, safe markdown renderer for the AI report (headings, bullets, bold).
  const lines = esc(text).split("\n");
  let html = "", inList = false;
  for (const raw of lines) {
    const line = raw.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    if (/^#{1,4}\s/.test(line)) { if (inList) { html += "</ul>"; inList = false; } html += `<h4>${line.replace(/^#+\s/, "")}</h4>`; }
    else if (/^\s*[-*]\s/.test(line)) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${line.replace(/^\s*[-*]\s/, "")}</li>`; }
    else if (line.trim()) { if (inList) { html += "</ul>"; inList = false; } html += `<p>${line}</p>`; }
  }
  return html + (inList ? "</ul>" : "");
}

/* ---------------- Customize ---------------- */
function renderCustomize() {
  $("widgetList").innerHTML = layout.order.map((id, i) => {
    const w = WIDGETS.find((x) => x.id === id);
    return `<li><label><input type="checkbox" data-id="${id}" ${layout.hidden.includes(id) ? "" : "checked"}> ${w.title}${w.plus ? ' <span class="tag">PLUS</span>' : ""}</label>
      <button data-move="-1" data-i="${i}" ${i === 0 ? "disabled" : ""} aria-label="Move up">↑</button>
      <button data-move="1" data-i="${i}" ${i === layout.order.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button></li>`;
  }).join("");
  $("widgetList").querySelectorAll("input").forEach((cb) => (cb.onchange = () => {
    layout.hidden = cb.checked ? layout.hidden.filter((x) => x !== cb.dataset.id) : [...layout.hidden, cb.dataset.id];
    saveLayout();
  }));
  $("widgetList").querySelectorAll("button").forEach((btn) => (btn.onclick = () => {
    const i = +btn.dataset.i, j = i + +btn.dataset.move;
    [layout.order[i], layout.order[j]] = [layout.order[j], layout.order[i]];
    saveLayout();
  }));
}
let saveTimer;
function saveLayout() {
  renderCustomize();
  renderGrid();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => api("/api/me", { method: "PUT", body: JSON.stringify({ dashboard: layout }) }).catch(() => {}), 400);
}
$("customizeBtn").onclick = () => { $("customize").hidden = !$("customize").hidden; renderCustomize(); };
$("customizeDone").onclick = () => ($("customize").hidden = true);

/* ---------------- Upgrade / Stripe ---------------- */
function openUpgrade() { $("upgradeModal").hidden = false; }
window.openUpgrade = openUpgrade;
$("upgradeBtn").onclick = openUpgrade;
$("closeModal").onclick = () => ($("upgradeModal").hidden = true);
$("upgradeModal").onclick = (e) => { if (e.target.id === "upgradeModal") $("upgradeModal").hidden = true; };
document.querySelectorAll("[data-plan]").forEach((btn) => (btn.onclick = async () => {
  btn.disabled = true;
  const label = btn.textContent;
  btn.innerHTML = '<span class="spinner"></span>Opening checkout…';
  try {
    const { url } = await api("/api/checkout", { method: "POST", body: JSON.stringify({ plan: btn.dataset.plan }) });
    location.href = url;
  } catch (err) {
    btn.disabled = false;
    btn.textContent = label;
    alert(err.message);
  }
}));

/* ---------------- Upload + AI analysis ---------------- */
const drop = $("drop");
["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => handleFiles(e.dataTransfer.files));
$("files").addEventListener("change", (e) => { handleFiles(e.target.files); e.target.value = ""; });

async function handleFiles(fileList) {
  const files = [...fileList].filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type)).slice(0, 20);
  if (!files.length) return;
  const camera = $("camera").value.trim() || "Camera 1";
  for (const file of files) {
    const row = document.createElement("div");
    row.className = "result";
    row.innerHTML = `<img alt=""><div><h4><span class="spinner"></span>Analyzing ${esc(file.name)}…</h4><p>${esc(camera)}</p></div>`;
    $("results").prepend(row);
    try {
      const [{ full, thumb }, takenAt] = await Promise.all([resize(file), exifDate(file)]);
      row.querySelector("img").src = thumb;
      const { sighting: x } = await api("/api/analyze", {
        method: "POST",
        body: JSON.stringify({ image: full, thumbnail: thumb, camera, takenAt, tzOffset: new Date().getTimezoneOffset() }),
      });
      const d = x.details || {};
      row.querySelector("div").innerHTML = `<h4>${emoji(x.species)} ${esc(x.species)}${x.animal_count > 1 ? ` ×${x.animal_count}` : ""} <span class="tag">${esc(x.confidence)} confidence</span></h4>
        <p>${esc(d.sex_age && d.sex_age !== "Unknown" ? d.sex_age + " · " : "")}${esc(d.behavior || "")} · ${esc(x.camera)} · ${new Date(x.taken_at).toLocaleString()}${d.temperature ? " · " + esc(d.temperature) : ""} · ${esc(d.moon || "")}</p>
        <p>${esc(d.notes || "")}</p>${d.hunter_tip ? `<p class="tip">💡 ${esc(d.hunter_tip)}</p>` : ""}
        <button class="btn btn-sm undo-upload" style="margin-top:.5rem">🗑 Wrong photo? Delete it</button>`;
      const undo = row.querySelector(".undo-upload");
      undo.onclick = async () => { if (await deletePhoto(x.id, undo)) row.remove(); };
    } catch (err) {
      row.classList.add("err");
      row.querySelector("div").innerHTML = `<h4>Could not analyze ${esc(file.name)}</h4><p>${esc(err.message)}</p>`;
      if (err.upgrade) { openUpgrade(); break; }
    }
  }
  const me = await api("/api/me").catch(() => null);
  if (me && me.user) {
    user = me.user;
    renderHeader();
    if (user.plan === "free") trialBanner(); // keep the "X of 10 photos used" count current
  }
  loadData();
}

async function resize(file) {
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error("That file is not a readable image."));
    i.src = URL.createObjectURL(file);
  });
  const draw = (maxSide, quality) => {
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * scale);
    c.height = Math.round(img.naturalHeight * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", quality);
  };
  const out = { full: draw(1280, 0.85), thumb: draw(360, 0.7) };
  URL.revokeObjectURL(img.src);
  return out;
}

// Reads the "date taken" (EXIF DateTimeOriginal) from a JPEG, if the camera wrote one.
async function exifDate(file) {
  try {
    if (file.type !== "image/jpeg") return null;
    const v = new DataView(await file.slice(0, 131072).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return null;
    let off = 2;
    while (off < v.byteLength - 4) {
      const marker = v.getUint16(off);
      const len = v.getUint16(off + 2);
      if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) {
        const t = off + 10;
        const le = v.getUint16(t) === 0x4949;
        const u16 = (o) => v.getUint16(t + o, le), u32 = (o) => v.getUint32(t + o, le);
        const readIfd = (ifd) => {
          const n = u16(ifd), tags = {};
          for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; tags[u16(e)] = e; }
          return tags;
        };
        const ifd0 = readIfd(u32(4));
        const str = (e) => { const o = u32(e + 8); let s = ""; for (let i = 0; i < 19; i++) s += String.fromCharCode(v.getUint8(t + o + i)); return s; };
        let raw = null;
        if (ifd0[0x8769]) { const ex = readIfd(u32(ifd0[0x8769] + 8)); if (ex[0x9003]) raw = str(ex[0x9003]); }
        if (!raw && ifd0[0x0132]) raw = str(ifd0[0x0132]);
        const m = raw && /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(raw);
        if (!m || m[1] === "0000") return null;
        return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).toISOString();
      }
      off += 2 + len;
    }
  } catch { /* no EXIF: the AI will try to read the time stamp printed on the photo */ }
  return null;
}

init();
