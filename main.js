import { Clerk } from "@clerk/clerk-js";

// ═══════════════════════════════════════
// DOM
// ═══════════════════════════════════════
const $ = (id) => document.getElementById(id);

const els = {
  app: $("app"),
  authGate: $("authGate"),
  clerkMount: $("clerkMount"),
  dateStr: $("dateStr"),
  slotTabs: $("slotTabs"),
  inspoInp: $("inspoInp"),
  addInspoBtn: $("addInspoBtn"),
  chips: $("chips"),
  embedBox: $("embedBox"),
  txCards: $("txCards"),
  retryTxTop: $("retryTxTop"),
  retryTxBottom: $("retryTxBottom"),
  leftErr: $("leftErr"),
  scriptBlocks: $("scriptBlocks"),
  aiBox: $("aiBox"),
  aiTxt: $("aiTxt"),
  aiFeedBtn: $("aiFeedBtn"),
  clearBtn: $("clearBtn"),
  slotName: $("slotName"),
  btnIP: $("btnIP"),
  btnDn: $("btnDn"),
  dayPrev: $("dayPrev"),
  dayNext: $("dayNext"),
  todayBtn: $("todayBtn"),
  enterRecBtn: $("enterRecBtn"),

  // camera overlay
  camOverlay: $("camOverlay"),
  camFeed: $("camFeed"),
  camNoCam: $("camNoCam"),
  camTimer: $("camTimer"),
  camTimerVal: $("camTimerVal"),
  camSlotName: $("camSlotName"),
  camSlotSub: $("camSlotSub"),
  camExitBtn: $("camExitBtn"),
  camPills: $("camPills"),
  txToggle: $("txToggle"),
  txDrawer: $("txDrawer"),
  camScriptCard: $("camScriptCard"),
  camPrev: $("camPrev"),
  camRecBtn: $("camRecBtn"),
  camFlip: $("camFlip"),
};

// ═══════════════════════════════════════
// AUTH + API
// ═══════════════════════════════════════
const CLERK_PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
if (!CLERK_PUBLISHABLE_KEY) {
  console.error("Missing VITE_CLERK_PUBLISHABLE_KEY");
}

let clerk = null;
let authToken = null;

async function apiFetch(path, opts = {}) {
  const headers = new Headers(opts.headers || {});
  headers.set("Content-Type", "application/json");
  if (authToken) headers.set("Authorization", `Bearer ${authToken}`);
  const res = await fetch(path, { ...opts, headers });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const err = new Error(`API ${res.status} ${text}`.trim());
    err.status = res.status;
    throw err;
  }
  return res;
}

async function refreshAuthToken() {
  if (!clerk?.session) {
    authToken = null;
    return null;
  }
  authToken = await clerk.session.getToken();
  return authToken;
}

async function initClerk() {
  clerk = new Clerk(CLERK_PUBLISHABLE_KEY);
  await clerk.load();

  clerk.addListener(async ({ user, session }) => {
    authToken = session ? await session.getToken() : null;
    setAuthUI(Boolean(user));
    if (user) {
      await bootLoadState();
    } else {
      st = {};
      render();
    }
  });

  setAuthUI(Boolean(clerk.user));
  await refreshAuthToken();

  if (!clerk.user) {
    mountSignIn();
  } else {
    await bootLoadState();
  }
}

function setAuthUI(signedIn) {
  els.authGate.style.display = signedIn ? "none" : "flex";
  els.app.style.display = signedIn ? "" : "none";
}

function mountSignIn() {
  els.clerkMount.innerHTML = "";
  clerk.mountSignIn(els.clerkMount, {
    appearance: {
      variables: {
        colorPrimary: "#ff2d55",
        colorText: "#dde0f5",
        colorBackground: "#0e0e1c",
      },
      elements: {
        card: { background: "transparent", boxShadow: "none", border: "none" },
      },
    },
  });
}

// ═══════════════════════════════════════
// STATE (persisted per user via backend)
// ═══════════════════════════════════════
let curDate = todayStr();
let curSlot = 0;

/** @type {Record<string, {slots: any[]}>} */
let st = {};

function todayStr() {
  return new Date().toISOString().split("T")[0];
}
function fmtDate(s) {
  return new Date(`${s}T12:00:00`).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function ensureDay(d) {
  if (!st[d]) st[d] = { slots: Array.from({ length: 10 }, (_, i) => emptySlot(i)) };
  if (!Array.isArray(st[d].slots) || st[d].slots.length !== 10) {
    st[d].slots = Array.from({ length: 10 }, (_, i) => st[d].slots?.[i] ?? emptySlot(i));
  }
  return st[d].slots;
}

function emptySlot(i) {
  return {
    id: i,
    title: "",
    inspos: [],
    activeInspo: -1,
    tx: { hook: "", bridge: "", meat: "", cta: "" },
    sc: { hook: "", bridge: "", meat: "", cta: "" },
    status: "empty",
  };
}

function daySlots(d) {
  return ensureDay(d);
}
function sl() {
  return daySlots(curDate)[curSlot];
}

let saveTimer = null;
let saveInFlight = false;
let saveQueued = false;

function scheduleSave() {
  if (!clerk?.user) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void saveNow(), 600);
}

async function saveNow() {
  if (!clerk?.user) return;
  if (saveInFlight) {
    saveQueued = true;
    return;
  }
  saveInFlight = true;
  saveQueued = false;
  try {
    await refreshAuthToken();
    await apiFetch("/api/state", { method: "PUT", body: JSON.stringify({ state: st }) });
  } catch (e) {
    console.warn("Save failed", e);
  } finally {
    saveInFlight = false;
    if (saveQueued) void saveNow();
  }
}

async function bootLoadState() {
  try {
    await refreshAuthToken();
    const res = await apiFetch("/api/state", { method: "GET" });
    const data = await res.json();
    st = data?.state && typeof data.state === "object" ? data.state : {};
  } catch (e) {
    st = {};
    console.warn("Load failed", e);
  }
  ensureDay(curDate);
  render();
}

// ═══════════════════════════════════════
// RENDER
// ═══════════════════════════════════════
function render() {
  els.dateStr.textContent = fmtDate(curDate);
  renderTabs();
  renderLeft();
  renderRight();
}

function renderTabs() {
  const slots = daySlots(curDate);
  els.slotTabs.innerHTML = slots
    .map((s, i) => {
      const cls = `${i === curSlot ? "active" : ""} ${s.status !== "empty" ? s.status : ""}`.trim();
      const label = s.title || String(i + 1).padStart(2, "0");
      return `
        <div class="slot-tab ${cls}" data-slot="${i}">
          <div class="tab-dot"></div>
          <span class="tab-label">${esc(label)}</span>
        </div>`;
    })
    .join("");
}

function renderLeft() {
  const s = sl();

  els.chips.innerHTML = s.inspos.length
    ? s.inspos
        .map(
          (v, i) => `
          <div class="chip ${i === s.activeInspo ? "active" : ""}" data-inspo="${i}">
            <span>${pIcon(v.url)}</span>
            <span class="chip-label">${esc(shortU(v.url))}</span>
            <span class="chip-x" data-rm="${i}">×</span>
          </div>`
        )
        .join("")
    : "";

  const av = s.activeInspo >= 0 ? s.inspos[s.activeInspo] : null;
  if (av) {
    const { cls, html } = mkEmbed(av.url);
    els.embedBox.className = `embed-box ${cls}`;
    els.embedBox.innerHTML = html;
  } else {
    els.embedBox.className = "embed-box empty";
    els.embedBox.innerHTML = `<div class="embed-empty"><div class="ei">📱</div><p>Add a video<br/>to watch here</p></div>`;
  }

  renderTx(s.tx);
}

function renderTx(tx) {
  const defs = [
    { k: "hook", l: "HOOK", h: "first 3s" },
    { k: "bridge", l: "BRIDGE", h: "setup" },
    { k: "meat", l: "MEAT", h: "core value" },
    { k: "cta", l: "CTA", h: "action" },
  ];
  els.txCards.innerHTML = defs
    .map(
      (d) => `
      <div class="tx-card">
        <div class="tx-head">
          <div class="tx-bar ${d.k}"></div>
          <span class="tx-label ${d.k}">${d.l}</span>
          <span class="tx-hint">${d.h}</span>
        </div>
        <div class="tx-body ${tx?.[d.k] ? "" : "empty"}">${tx?.[d.k] ? esc(tx[d.k]) : "Not fetched yet…"}</div>
      </div>`
    )
    .join("");
}

const smeta = {
  hook: { l: "HOOK", h: "First 3 seconds — grab attention", rows: 3 },
  bridge: { l: "BRIDGE", h: "Connect hook to your content", rows: 2 },
  meat: { l: "MEAT", h: "Core value, the actual thing", rows: 5 },
  cta: { l: "CTA", h: "What you want them to do", rows: 2 },
};

function renderRight() {
  const s = sl();
  els.slotName.value = s.title;

  els.scriptBlocks.innerHTML = Object.entries(smeta)
    .map(([k, m]) => {
      const val = s.sc?.[k] || "";
      return `
        <div class="script-block">
          <div class="sb-head">
            <span class="sb-label ${k}">${m.l}</span>
            <span class="sb-hint">${m.h}</span>
            <span class="sb-cc" id="cc-${k}">${val.length}c</span>
          </div>
          <textarea class="script-ta ${k}" rows="${m.rows}"
            id="sta-${k}" placeholder="${esc(m.h)}…">${esc(val)}</textarea>
        </div>`;
    })
    .join("");

  els.aiBox.classList.remove("show");
  const ip = s.status === "in-progress";
  const dn = s.status === "done";
  els.btnIP.className = `stat-btn${ip ? " ai" : ""}`;
  els.btnDn.className = `stat-btn${dn ? " dn" : ""}`;
}

// ═══════════════════════════════════════
// INTERACTIONS
// ═══════════════════════════════════════
function switchSlot(i) {
  curSlot = i;
  els.aiBox.classList.remove("show");
  render();
}

function saveTitle(v) {
  sl().title = v;
  scheduleSave();
  renderTabs();
}

function setStatus(status) {
  sl().status = status;
  scheduleSave();
  renderTabs();
  renderRight();
}

function onSc(k, v) {
  sl().sc[k] = v;
  scheduleSave();
  const c = $(`cc-${k}`);
  if (c) c.textContent = `${v.length}c`;
}

function clearScript() {
  sl().sc = { hook: "", bridge: "", meat: "", cta: "" };
  scheduleSave();
  renderRight();
}

function addInspo() {
  const url = els.inspoInp.value.trim();
  if (!url) return;
  const s = sl();
  s.inspos.push({ url });
  s.activeInspo = s.inspos.length - 1;
  els.inspoInp.value = "";
  if (s.status === "empty") s.status = "in-progress";
  scheduleSave();
  renderLeft();
  void fetchTx();
}

function selInspo(i) {
  sl().activeInspo = i;
  scheduleSave();
  renderLeft();
  void fetchTx();
}

function rmInspo(i) {
  const s = sl();
  s.inspos.splice(i, 1);
  if (s.activeInspo >= s.inspos.length) s.activeInspo = s.inspos.length - 1;
  scheduleSave();
  renderLeft();
}

// ═══════════════════════════════════════
// EMBEDS / UTILS
// ═══════════════════════════════════════
function mkEmbed(url) {
  const tt = url.match(/tiktok\.com\/@[^/]+\/video\/(\d+)/);
  if (tt) return { cls: "tiktok", html: `<iframe src="https://www.tiktok.com/embed/v2/${tt[1]}" allowfullscreen scrolling="no"></iframe>` };
  const yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/))([^&\s?]+)/);
  if (yt) return { cls: "youtube", html: `<iframe src="https://www.youtube.com/embed/${yt[1]}?rel=0" allowfullscreen></iframe>` };
  const ig = url.match(/instagram\.com\/(?:p|reel)\/([^/?]+)/);
  if (ig) return { cls: "instagram", html: `<iframe src="https://www.instagram.com/p/${ig[1]}/embed" allowfullscreen></iframe>` };
  return {
    cls: "link",
    html: `<div class="embed-empty"><p style="word-break:break-all;font-size:10px;margin-bottom:8px">${esc(
      url
    )}</p><a href="${esc(url)}" target="_blank" rel="noreferrer" style="color:var(--teal);font-size:11px;text-decoration:none">Open ↗</a></div>`,
  };
}

function pIcon(u) {
  if (u.includes("tiktok")) return "🎵";
  if (u.includes("instagram") || u.includes("ig.me")) return "📸";
  if (u.includes("youtube") || u.includes("youtu.be")) return "▶️";
  return "🔗";
}

function shortU(u) {
  try {
    const U = new URL(u);
    return U.hostname.replace("www.", "") + U.pathname.slice(0, 20);
  } catch {
    return u.slice(0, 24);
  }
}

function esc(s) {
  if (!s) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showErr(msg) {
  els.leftErr.textContent = msg;
  els.leftErr.classList.add("show");
  setTimeout(() => els.leftErr.classList.remove("show"), 6000);
}

function setRetryVisible(on) {
  els.retryTxTop.style.display = on ? "" : "none";
  els.retryTxBottom.style.display = on ? "" : "none";
}

// ═══════════════════════════════════════
// ANTHROPIC via backend (never expose key)
// ═══════════════════════════════════════
async function claude({ messages, system, search = false }) {
  await refreshAuthToken();
  const res = await apiFetch("/api/anthropic/messages", {
    method: "POST",
    body: JSON.stringify({ messages, system, search }),
  });
  return await res.json();
}

async function fetchTx() {
  const s = sl();
  const av = s.activeInspo >= 0 ? s.inspos[s.activeInspo] : null;
  if (!av) return;
  if (s.tx?._srcUrl === av.url && (s.tx.hook || s.tx.meat)) return;

  els.txCards.innerHTML = `<div class="embed-fetching"><span class="spin">⟳</span><span>Fetching…</span></div>`;
  setRetryVisible(false);

  const system = `You are a TikTok content analyst. Search the web for any transcript, captions, subtitles, or description for this video URL.
Break the content into 4 parts and return ONLY raw JSON (no markdown, no backticks):
{"hook":"...","bridge":"...","meat":"...","cta":"..."}
hook=attention-grabbing opening (~3s), bridge=transition to content, meat=core value/info, cta=call to action.
Infer from any available info (description, comments, auto-captions). Always return valid JSON.`;

  try {
    const out = await claude({
      messages: [{ role: "user", content: `Video URL: ${av.url}` }],
      system,
      search: true,
    });
    const rawText = out?.text || "";
    const parsed = JSON.parse(rawText.replace(/```json|```/g, "").trim());
    s.tx = {
      _srcUrl: av.url,
      hook: parsed.hook || "",
      bridge: parsed.bridge || "",
      meat: parsed.meat || "",
      cta: parsed.cta || "",
    };
    scheduleSave();
    renderTx(s.tx);
  } catch (e) {
    renderTx({ hook: "", bridge: "", meat: "", cta: "" });
    showErr("Could not fetch transcript automatically.");
    setRetryVisible(true);
  }
}

async function getAiFeedback() {
  const s = sl();
  const { hook, bridge, meat, cta } = s.sc;
  if (!hook && !bridge && !meat && !cta) {
    showErr("Write your script first.");
    return;
  }
  els.aiFeedBtn.disabled = true;
  els.aiFeedBtn.innerHTML = `<span class="ld"><span></span><span></span><span></span></span>`;

  const system = `You are a TikTok Shop & UGC coach. Give punchy, specific, actionable feedback on this script. Max 160 words.
Format exactly:
HOOK: [feedback]
BRIDGE: [feedback]
MEAT: [feedback]
CTA: [feedback]
💡 [one killer tip to make this pop]`;

  try {
    const out = await claude({
      messages: [{ role: "user", content: `HOOK: ${hook}\nBRIDGE: ${bridge}\nMEAT: ${meat}\nCTA: ${cta}` }],
      system,
      search: false,
    });
    els.aiTxt.textContent = out?.text || "";
    els.aiBox.classList.add("show");
  } catch {
    showErr("AI feedback failed. Try again.");
  } finally {
    els.aiFeedBtn.disabled = false;
    els.aiFeedBtn.textContent = "✦ AI Feedback";
  }
}

// ═══════════════════════════════════════
// CAMERA RECORD MODE (feature-parity)
// ═══════════════════════════════════════
const secOrder = ["hook", "bridge", "meat", "cta"];
const secLbls = { hook: "HOOK", bridge: "BRIDGE", meat: "MEAT", cta: "CTA" };
let camSec = 0;
let camStream = null;
let camFacing = "user";
let mediaRec = null;
let recChunks = [];
let recStart = null;
let recTimer = null;
let txDrawerOpen = false;

async function enterRec() {
  const s = sl();
  const has = Object.values(s.sc).some((v) => String(v || "").trim());
  if (!has) {
    showErr("Write your script first before entering recording mode.");
    return;
  }

  els.camSlotName.textContent = s.title || `Slot ${curSlot + 1}`;
  els.camSlotSub.textContent = `Slot ${curSlot + 1} · ${fmtDate(curDate)}`;
  camSec = 0;
  txDrawerOpen = false;
  buildCamUI(s);
  document.body.classList.add("cam-mode");

  try {
    camStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: camFacing, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: true,
    });
    els.camFeed.srcObject = camStream;
    els.camFeed.style.display = "block";
    els.camNoCam.style.display = "none";
  } catch {
    els.camFeed.style.display = "none";
    els.camNoCam.style.display = "flex";
  }
}

function buildCamUI(s) {
  els.camPills.innerHTML = secOrder
    .map((k, i) => `<div class="cam-pill ${k} ${i === camSec ? "on" : ""}" data-camgoto="${i}"></div>`)
    .join("");
  renderCamScript(s);
  renderTxDrawer(s);
  els.txToggle.classList.remove("open");
  els.txDrawer.classList.remove("open");
  txDrawerOpen = false;
  els.camPrev.disabled = camSec === 0;
}

function renderCamScript(s) {
  const k = secOrder[camSec];
  const txt = s.sc[k] || "";
  els.camScriptCard.innerHTML = `
    <div class="cam-sec-lbl ${k}">${secLbls[k]}</div>
    <div class="cam-sec-text ${txt ? "" : "cam-sec-empty"}">${txt ? esc(txt) : "(not written)"}</div>
  `;
}

function renderTxDrawer(s) {
  const hasTx = Object.values(s.tx || {}).some((v) => String(v || "").trim());
  if (!hasTx) {
    els.txDrawer.innerHTML = `<div style="color:rgba(255,255,255,.3);font-size:12px;font-style:italic;text-align:center;padding:8px">No transcript fetched yet</div>`;
    return;
  }
  els.txDrawer.innerHTML = secOrder
    .map((k) => {
      const val = s.tx?.[k] || "";
      return `
        <div class="cam-tx-sec ${k}">
          <div class="cam-tx-lbl ${k}">${secLbls[k]}</div>
          <div class="${val ? "cam-tx-txt" : "cam-tx-empty-txt"}">${val ? esc(val) : "—"}</div>
        </div>`;
    })
    .join("");
}

function camGoto(i) {
  camSec = i;
  const s = sl();
  document.querySelectorAll(".cam-pill").forEach((p, j) => p.classList.toggle("on", j === i));
  renderCamScript(s);
  els.camPrev.disabled = i === 0;
}

function camNav(dir) {
  const next = camSec + dir;
  if (next < 0 || next > 3) return;
  camGoto(next);
}

function toggleTxDrawer() {
  txDrawerOpen = !txDrawerOpen;
  els.txDrawer.classList.toggle("open", txDrawerOpen);
  els.txToggle.classList.toggle("open", txDrawerOpen);
}

async function flipCam() {
  camFacing = camFacing === "user" ? "environment" : "user";
  if (camStream) {
    camStream.getTracks().forEach((t) => t.stop());
    camStream = null;
  }
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: camFacing }, audio: true });
    els.camFeed.srcObject = camStream;
    els.camFeed.style.transform = camFacing === "user" ? "scaleX(-1)" : "scaleX(1)";
  } catch {
    // ignore
  }
}

function toggleRec() {
  if (!mediaRec || mediaRec.state === "inactive") {
    if (!camStream) {
      alert("No camera — cannot record.");
      return;
    }
    recChunks = [];
    try {
      mediaRec = new MediaRecorder(camStream, { mimeType: "video/webm;codecs=vp9,opus" });
    } catch {
      mediaRec = new MediaRecorder(camStream);
    }
    mediaRec.ondataavailable = (e) => {
      if (e.data.size > 0) recChunks.push(e.data);
    };
    mediaRec.onstop = saveRecording;
    mediaRec.start(1000);
    recStart = Date.now();
    startTimer();
    els.camRecBtn.classList.add("recording");
    els.camTimer.classList.add("show");
  } else {
    mediaRec.stop();
    stopTimer();
    els.camRecBtn.classList.remove("recording");
    els.camTimer.classList.remove("show");
  }
}

function startTimer() {
  recTimer = setInterval(() => {
    const s = Math.floor((Date.now() - recStart) / 1000);
    els.camTimerVal.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }, 500);
}

function stopTimer() {
  clearInterval(recTimer);
  recTimer = null;
}

function saveRecording() {
  const blob = new Blob(recChunks, { type: "video/webm" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const s = sl();
  a.href = url;
  a.download = `${s.title || `slot-${curSlot + 1}`}-${Date.now()}.webm`;
  a.click();
  URL.revokeObjectURL(url);
}

function exitCam() {
  if (mediaRec && mediaRec.state !== "inactive") {
    mediaRec.stop();
    stopTimer();
  }
  if (camStream) {
    camStream.getTracks().forEach((t) => t.stop());
    camStream = null;
  }
  els.camRecBtn.classList.remove("recording");
  els.camTimer.classList.remove("show");
  document.body.classList.remove("cam-mode");
}

// swipe to navigate sections on mobile
(function setupSwipe() {
  let sx = 0;
  let sy = 0;
  els.camOverlay.addEventListener(
    "touchstart",
    (e) => {
      sx = e.touches[0].clientX;
      sy = e.touches[0].clientY;
    },
    { passive: true }
  );
  els.camOverlay.addEventListener(
    "touchend",
    (e) => {
      if (txDrawerOpen) return;
      const dx = e.changedTouches[0].clientX - sx;
      const dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) {
        camNav(dx < 0 ? 1 : -1);
      }
    },
    { passive: true }
  );
})();

// ═══════════════════════════════════════
// WIRE EVENTS
// ═══════════════════════════════════════
els.dayPrev.addEventListener("click", () => changeDay(-1));
els.dayNext.addEventListener("click", () => changeDay(1));
els.todayBtn.addEventListener("click", () => goToday());
els.enterRecBtn.addEventListener("click", () => void enterRec());

els.addInspoBtn.addEventListener("click", () => addInspo());
els.inspoInp.addEventListener("keydown", (e) => {
  if (e.key === "Enter") addInspo();
});

els.retryTxTop.addEventListener("click", () => void fetchTx());
els.retryTxBottom.addEventListener("click", () => void fetchTx());

els.clearBtn.addEventListener("click", () => clearScript());
els.aiFeedBtn.addEventListener("click", () => void getAiFeedback());

els.slotName.addEventListener("change", (e) => saveTitle(e.target.value));

els.btnIP.addEventListener("click", () => setStatus("in-progress"));
els.btnDn.addEventListener("click", () => setStatus("done"));

els.camExitBtn.addEventListener("click", () => exitCam());
els.camPrev.addEventListener("click", () => camNav(-1));
els.camRecBtn.addEventListener("click", () => toggleRec());
els.camFlip.addEventListener("click", () => void flipCam());

els.txToggle.addEventListener("click", () => toggleTxDrawer());
els.txToggle.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") toggleTxDrawer();
});

els.slotTabs.addEventListener("click", (e) => {
  const tab = e.target.closest(".slot-tab");
  if (!tab) return;
  switchSlot(Number(tab.dataset.slot));
});

els.chips.addEventListener("click", (e) => {
  const rm = e.target.closest("[data-rm]");
  if (rm) {
    rmInspo(Number(rm.dataset.rm));
    return;
  }
  const chip = e.target.closest(".chip");
  if (!chip) return;
  selInspo(Number(chip.dataset.inspo));
});

els.scriptBlocks.addEventListener("input", (e) => {
  const ta = e.target.closest("textarea");
  if (!ta) return;
  const k = ta.id.replace("sta-", "");
  if (!smeta[k]) return;
  onSc(k, ta.value);
});

els.camPills.addEventListener("click", (e) => {
  const p = e.target.closest("[data-camgoto]");
  if (!p) return;
  camGoto(Number(p.dataset.camgoto));
});

document.addEventListener("keydown", (e) => {
  if (document.body.classList.contains("cam-mode")) {
    if (e.key === "Escape") exitCam();
    if (e.key === "ArrowRight" || e.key === "ArrowDown") camNav(1);
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") camNav(-1);
    return;
  }
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  const n = Number.parseInt(e.key, 10);
  if (!Number.isNaN(n) && n >= 1 && n <= 9) switchSlot(n - 1);
  if (e.key === "0") switchSlot(9);
  if (e.key === "r" || e.key === "R") void enterRec();
});

function changeDay(d) {
  const dt = new Date(`${curDate}T12:00:00`);
  dt.setDate(dt.getDate() + d);
  curDate = dt.toISOString().split("T")[0];
  curSlot = 0;
  ensureDay(curDate);
  scheduleSave();
  render();
}

function goToday() {
  curDate = todayStr();
  curSlot = 0;
  ensureDay(curDate);
  render();
}

// initial paint (auth may hide)
ensureDay(curDate);
render();
void initClerk();

