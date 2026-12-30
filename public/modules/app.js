/* Imprest Automation mobile app: screens, storage, print.
 * All calculations are in engine.js (port of the Excel VBA); this file only
 * collects input, keeps it on the device and shows / prints the pages. */
(function () {
  "use strict";
  const E = window.ImprestEngine, R = window.ImprestRender, TPL = IMPREST_TEMPLATES, LOGOS = IMPREST_LOGOS;
  const KEY = "imprest.mobile.v1", FONT_KEY = "imprest.mobile.font";
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const money = n => "₹ " + E.groupThousands(Number(n || 0).toFixed(2));

  // ---------------------------------------------------------- state
  const DEFAULT = {
    settings: { sapId: 14681, holderName: "Shri. Santosh N. Bhosale", designation: "AEE", signDesignation: "Additional Executive Engineer",
      signStation: "220/132 kV Sub-Station Walchandnagar", station: "", eeOffice: "", openingBalance: 0, startPage: 1 },
    bill: [], coverText: { PI: {}, TI: {} }, history: [],
    tiDocs: structuredClone(window.ImprestDocs.DEFAULTS),
  };
  let state = structuredClone(DEFAULT), tab = "payment", lastOut = null;
  function loadPlain() {                                   // data saved before the password lock existed
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.settings) {
        // Entries saved by the first version lost GST = Not Applicable on receipts / TI bills.
        for (const r of s.bill || []) if (String(r.B).toUpperCase() === "EE RECEIPT" || String(r.J).toUpperCase() === "TI") r.L = "Not Applicable";
        return Object.assign(structuredClone(DEFAULT), s);
      }
    } catch (e) { /* first run */ }
    return structuredClone(DEFAULT);
  }
  // ---------------------------------------------------------- password lock
  // Entries are kept encrypted (AES-GCM, key from the password with PBKDF2).
  // Without the password nobody can open or change them on this phone.
  const ENC_KEY = "imprest.mobile.enc.v1", ITER = 200000, IDLE_MIN = 10;
  let cryptoKey = null, salt = null, idleTimer = null, recov = null;   // recov: password sealed with the recovery code
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function deriveKey(password, saltBytes) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: saltBytes, iterations: ITER, hash: "SHA-256" }, base,
      { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  let lastJSON = "";                       // state as last written: unchanged state is not written again
  async function writeEncrypted() {
    const json = JSON.stringify(state); if (json === lastJSON) return; lastJSON = json;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, cryptoKey, new TextEncoder().encode(json));
    const rec = { v: 1, salt: b64(salt), iv: b64(iv), data: b64(data), t: Date.now() };
    if (recov) rec.rc = recov;
    if (rec.data.length > 850000) toast("Data khup motha zala (cloud limit 1 MB): Settings → Download backup ghya aani juni History kami kara.");
    localStorage.setItem(ENC_KEY, JSON.stringify(rec));
    schedulePush();
  }

  // ---------------------------------------------------------- Google login + sync
  const Cloud = window.ImprestCloud || { enabled: false };
  const OWNER_KEY = "imprest.mobile.owner", PENDING_KEY = "imprest.mobile.pending", SYNCED_KEY = "imprest.mobile.synced";
  const markSynced = rec => { try { localStorage.setItem(SYNCED_KEY, JSON.stringify(rec)); } catch (e) {} };
  // No internet = no new entry: with Google sync on, a change that cannot reach the
  // cloud is undone and the phone goes back to the last copy the cloud has.
  const cloudOn = () => Cloud.enabled && Cloud.user;
  let rollingBack = false;
  async function rollback() {
    if (rollingBack) return; rollingBack = true;
    clearTimeout(pushTimer);
    try {
      const good = localStorage.getItem(SYNCED_KEY), r = good && JSON.parse(good);
      if (r && cryptoKey && r.salt === b64(salt)) {
        const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(r.iv) }, cryptoKey, unb64(r.data));
        localStorage.setItem(ENC_KEY, good); localStorage.removeItem(PENDING_KEY);
        state = Object.assign(structuredClone(DEFAULT), JSON.parse(new TextDecoder().decode(plain)));
        lastJSON = JSON.stringify(state); setBase(r.t);
      }
    } catch (e) {}
    setSync("Offline – not saved");
    lastOut = null; const d = $("#dlg"); if (d.open) d.close();
    if (!document.body.classList.contains("locked")) show(tab);
    toast("⚠ Internet nahi – he entry SAVE zali nahi. Internet chalu karun parat kara.");
    rollingBack = false;
  }
  const localRec = () => { try { return JSON.parse(localStorage.getItem(ENC_KEY)); } catch (e) { return null; } };
  let pushTimer = null;
  function schedulePush() {
    if (!Cloud.enabled || !Cloud.user) return;
    try { localStorage.setItem(PENDING_KEY, "1"); } catch (e) {}
    clearTimeout(pushTimer);
    pushTimer = setTimeout(pushNow, 600); setSync("Saving…");
  }
  // t of the cloud copy this phone last matched; a newer cloud t means someone else saved.
  const BASE_KEY = "imprest.mobile.base";
  const getBase = () => { const v = Number(localStorage.getItem(BASE_KEY)); return v || null; };
  const setBase = t => { try { localStorage.setItem(BASE_KEY, String(t || 0)); } catch (e) {} };
  let pushing = null;
  function pushNow() { pushing = (pushing || Promise.resolve()).then(pushOnce); return pushing; }
  async function pushOnce() {
    const rec = localRec(); if (!rec || !Cloud.user) return;
    try {
      const res = await Promise.race([Cloud.push(rec, getBase()), new Promise((_, no) => setTimeout(() => no(new Error("timeout")), 15000))]);
      if (res.conflict) { await takeRemote(res.conflict, res.by, true); return; }
      setBase(rec.t); markSynced(rec); localStorage.removeItem(PENDING_KEY); setSync("Synced"); renderMeta();
    } catch (e) {
      if (e && e.code === "permission-denied") { setSync("Not saved: no permission"); toast("Cloud ne entry nakarli (permission)."); return; }
      if (localStorage.getItem(SYNCED_KEY)) await rollback(); else setSync("Not synced (offline) — will retry");
    }
  }
  // A newer copy saved by staff / another device: show it. With keepMine, this
  // phone's unsaved changes go to History as a "conflict copy" (nothing is lost).
  async function takeRemote(rec, by, keepMine) {
    if (!cryptoKey) { localStorage.setItem(ENC_KEY, JSON.stringify(rec)); setBase(rec.t); localStorage.removeItem(PENDING_KEY); return; }
    if (rec.salt !== b64(salt)) { localStorage.setItem(ENC_KEY, JSON.stringify(rec)); setBase(rec.t); localStorage.removeItem(PENDING_KEY); lock("The password was changed on another device. Enter the new password."); return; }
    let remote;
    try {
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(rec.iv) }, cryptoKey, unb64(rec.data));
      remote = Object.assign(structuredClone(DEFAULT), JSON.parse(new TextDecoder().decode(plain)));
    } catch (e) { lock("Enter the password again."); return; }
    const mine = state;
    state = remote; setBase(rec.t);
    if (keepMine) {
      state.history.unshift({ saved: new Date().toISOString(), conflict: true, settings: histSettings(mine.settings), bill: structuredClone(mine.bill) });
      save(); await saving; await pushOnce();
      toast(`${by || "Another user"} saved changes at the same time. Your version is in Settings → History (conflict copy).`);
    } else {
      localStorage.setItem(ENC_KEY, JSON.stringify(rec)); localStorage.removeItem(PENDING_KEY); markSynced(rec); lastJSON = JSON.stringify(state);
      toast(by && Cloud.user && by !== String(Cloud.user.email).toLowerCase() ? `Updated: changes by ${by}.` : "Updated from your other device.");
    }
    lastOut = null; if (!document.body.classList.contains("locked")) show(tab);
  }
  let unwatch = null;
  function startWatch() {
    if (unwatch || !Cloud.enabled || !Cloud.user || !Cloud.watch) return;
    unwatch = Cloud.watch((rec, by) => {
      const local = localRec();
      if (!rec || !cryptoKey || (local && rec.t === local.t)) return;
      if (local && (rec.t || 0) <= (local.t || 0)) return;
      if (localStorage.getItem(PENDING_KEY)) pushNow();          // our unsaved edit vs theirs: push detects it
      else takeRemote(rec, by, false);
    });
  }
  function stopWatch() { if (unwatch) { unwatch(); unwatch = null; } }
  window.addEventListener("online", () => { if (localStorage.getItem(PENDING_KEY)) pushNow(); if (cryptoKey) renderMeta(); });
  window.addEventListener("offline", () => { if (cryptoKey) { renderMeta(); toast("⚠ Internet geli – navin entry save honar nahi."); } });
  let syncText = "";
  function updateSyncDot(s) {
    const dot = $("#syncDot"), lbl = $("#syncDotLbl");
    if (!dot || !lbl) return;
    if (!cloudOn()) { dot.className = "sync-dot"; lbl.textContent = "Local"; return; }
    const online = window.ImprestNative ? window.ImprestNative.isOnline() : navigator.onLine;
    const t = String(s || syncText || "");
    if (!online || /offline|not synced/i.test(t)) { dot.className = "sync-dot offline"; lbl.textContent = "Offline"; }
    else if (/syncing|saving|push|pull|pending/i.test(t)) { dot.className = "sync-dot syncing"; lbl.textContent = "Syncing"; }
    else { dot.className = "sync-dot synced"; lbl.textContent = "Synced"; }
  }
  function setSync(s) { syncText = s; const el = $("#syncState"); if (el) el.textContent = s; updateSyncDot(s); }
  // Bring this phone's copy up to date with the cloud copy (newest wins).
  async function syncDown() {
    if (!Cloud.enabled || !Cloud.user) return;
    let uid;
    try { uid = (await Cloud.workspaceFor()).uid; } catch (e) { setSync("Offline: using this phone's copy"); return; }
    if (localStorage.getItem(OWNER_KEY) !== uid) {           // another account's copy: never mix
      localStorage.removeItem(ENC_KEY); localStorage.removeItem(PENDING_KEY); localStorage.removeItem(BASE_KEY); localStorage.setItem(OWNER_KEY, uid);
    }
    let cloud = null;
    try { cloud = await Cloud.pull(); } catch (e) { setSync("Offline: using this phone's copy"); return; }
    const local = localRec();
    if (cloud && (!local || (cloud.t || 0) > (local.t || 0)) && !(local && localStorage.getItem(PENDING_KEY))) { localStorage.setItem(ENC_KEY, JSON.stringify(cloud)); localStorage.removeItem(PENDING_KEY); setBase(cloud.t); }
    if (cloud) markSynced(cloud);
    else if (cloud && local && localStorage.getItem(PENDING_KEY) && (cloud.t || 0) > (local.t || 0)) { /* both changed: pushNow keeps both versions */ }
    else if (local && (!cloud || (local.t || 0) > (cloud.t || 0))) localStorage.setItem(PENDING_KEY, "1");
    setSync("Synced");
  }
  // When the app comes back to the screen, take newer entries from another device.
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || !cryptoKey || !Cloud.user) return;
    const before = localRec(); await syncDown(); const after = localRec();
    if (after && before && after.t !== before.t) await takeRemote(after, "", false);
    else if (localStorage.getItem(PENDING_KEY)) pushNow();
  });
  let saving = Promise.resolve();
  let viewing = null, viewOnly = false;     // index of an old batch shown read-only in Print
  function save() {
    if (!cryptoKey || viewOnly) return;
    if (cloudOn() && !(window.ImprestNative ? window.ImprestNative.isOnline() : navigator.onLine) && JSON.stringify(state) !== lastJSON && localStorage.getItem(SYNCED_KEY)) { rollback(); return; }
    saving = saving.then(writeEncrypted).catch(() => toast("Could not save on this device (storage full or blocked)."));
  }
  async function unlock(password) {
    const rec = JSON.parse(localStorage.getItem(ENC_KEY));
    const key = await deriveKey(password, unb64(rec.salt));
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(rec.iv) }, key, unb64(rec.data)); // throws on wrong password
    cryptoKey = key; salt = unb64(rec.salt); recov = rec.rc || null;
    state = Object.assign(structuredClone(DEFAULT), JSON.parse(new TextDecoder().decode(plain)));
    lastJSON = JSON.stringify(state);
  }
  // Recovery code: the password, encrypted with a one-time code the user writes down.
  async function makeRecovery(password) {
    const digits = Array.from(crypto.getRandomValues(new Uint32Array(12)), x => x % 10).join("");   // 12-digit number
    const code = digits.replace(/(.{4})(?=.)/g, "$1-");
    const rs = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await deriveKey(digits, rs);
    const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(password));
    recov = { salt: b64(rs), iv: b64(iv), data: b64(data) };
    return code;
  }
  async function passwordFromRecovery(rc, code) {
    const open = async c => new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(rc.iv) }, await deriveKey(c, unb64(rc.salt)), unb64(rc.data)));
    const d = code.replace(/\D/g, "");
    try { return await open(d); } catch (e) { return open(code.trim().toUpperCase()); }   // older letter codes
  }
  function showRecoveryCode(code) {
    const dlg = $("#dlg");
    dlg.innerHTML = `<form method="dialog"><h2 style="margin:0;font-size:1rem;color:var(--accent)">Recovery code</h2>
      <p class="hint">Password visarla tar ha code takun app ughadta yeil. Kagdavar lihun surakshit theva (screenshot nako). Ha code parat disnar nahi.</p>
      <p style="font-size:1.4rem;font-weight:700;letter-spacing:2px;text-align:center;user-select:all">${code}</p>
      <div class="row end"><button class="primary" type="submit">Lihun ghetla</button></div></form>`;
    dlg.showModal();
  }
  async function setPassword(password) {
    const code = await makeRecovery(password);
    salt = crypto.getRandomValues(new Uint8Array(16));
    cryptoKey = await deriveKey(password, salt);
    lastJSON = ""; await writeEncrypted();
    try { localStorage.removeItem(KEY); } catch (e) {}        // remove the old unprotected copy
    setTimeout(() => showRecoveryCode(code), 300);
  }
  function lock(reason) {
    stopWatch();
    cryptoKey = null; state = structuredClone(DEFAULT); lastOut = null;
    const d = $("#dlg"); if (d.open) d.close();
    lockScreen(reason);
  }
  function touch() {
    clearTimeout(idleTimer);
    if (cryptoKey) idleTimer = setTimeout(() => lock(`Locked after ${IDLE_MIN} minutes without use.`), IDLE_MIN * 60000);
  }
  ["click", "keydown", "touchstart"].forEach(ev => document.addEventListener(ev, touch, { passive: true }));
  async function lockScreen(note) {
    document.body.classList.add("locked");
    if (Cloud.enabled) {
      const u = await Cloud.ready();
      if (!u) {
        const err = Cloud.redirectError ? await Cloud.redirectError() : null;
        if (err && !note) note = err.code === "auth/unauthorized-domain" ? "This web address is not allowed yet: add it in Firebase → Authentication → Settings → Authorized domains." : "Sign-in did not finish: " + (err.message || err);
        if (Cloud.user) { lockScreen(note); return; }
        signInScreen(note); return;
      }
      await syncDown();
    }
    const exists = !!localStorage.getItem(ENC_KEY);
    $("#meta").textContent = "Locked";
    $("#main").innerHTML = `<section class="card" style="max-width:420px;margin:24px auto">
      <h2>${exists ? "Enter password" : "Create a password"}</h2>
      <p class="hint">${exists ? "The entries on this phone are locked." : "Only someone with this password can open or change the entries. Write it down safely: a forgotten password cannot be recovered."}</p>
      ${note ? `<div class="msg">${esc(note)}</div>` : ""}
      <form id="lockForm" class="grid" style="grid-template-columns:1fr">
        <label>Password<input id="pw1" type="password" autocomplete="${exists ? "current-password" : "new-password"}" required minlength="4"></label>
        ${exists ? "" : '<label>Confirm password<input id="pw2" type="password" autocomplete="new-password" required></label>'}
        <button class="primary" type="submit">${exists ? "Unlock" : "Set password"}</button>
      </form>
      ${exists ? '<button type="button" class="danger" id="forgot">Forgot password?</button>' : ""}
    </section>`;
    $("#pw1").focus();
    $("#lockForm").addEventListener("submit", async e => {
      e.preventDefault();
      const pw = $("#pw1").value;
      try {
        if (exists) await unlock(pw);
        else {
          if (pw.length < 4) { lockScreen("Use at least 4 characters."); return; }
          if (pw !== $("#pw2").value) { lockScreen("The two passwords are different."); return; }
          state = loadPlain(); await setPassword(pw);
        }
      } catch (err) { lockScreen("Wrong password."); return; }
      document.body.classList.remove("locked"); touch();
      if (Cloud.enabled && localStorage.getItem(PENDING_KEY)) pushNow();
      startWatch();
      show("home");
    });
    const f = $("#forgot");
    if (f) f.addEventListener("click", async () => {
      const rec = localRec();
      if (rec && rec.rc && !f.dataset.erase) {
        const code = prompt("Recovery code (12 ank) taka:");
        if (code) {
          try {
            const pw = await passwordFromRecovery(rec.rc, code);
            await unlock(pw);
            document.body.classList.remove("locked"); touch(); startWatch(); show("settings");
            toast("Unlocked with the recovery code. Settings → Password madhe navin password theva.");
            return;
          } catch (e) { toast("Recovery code chukla."); }
        }
        f.dataset.erase = 1; f.textContent = "Code nahi? Sagla data pusun navin suru kara"; return;
      }
      if (prompt("Sagla data (ya phone ani cloud varcha) kayamcha pusla jail. Khatri asel tar ERASE asa type kara:") !== "ERASE") { toast("Kahi pusla nahi."); return; }
      try { localStorage.removeItem(ENC_KEY); localStorage.removeItem(KEY); localStorage.removeItem(PENDING_KEY); } catch (e) {}
      const done = () => lockScreen("Entries erased. Create a new password, then restore your backup file in Settings.");
      if (Cloud.enabled && Cloud.user) Cloud.remove().then(done, () => { toast("Could not erase the cloud copy (offline)."); done(); }); else done();
    });
    if (Cloud.enabled && Cloud.user) $("#main .card").insertAdjacentHTML("beforeend",
      `<p class="hint">Signed in as ${esc(Cloud.user.email)} · <button type="button" id="otherAcct" style="padding:2px 8px">Use another account</button></p>`);
    const oa = $("#otherAcct"); if (oa) oa.addEventListener("click", () => Cloud.signOut().then(() => lockScreen()));
  }
  function signInScreen(note) {
    $("#meta").textContent = "Sign in";
    $("#main").innerHTML = `<section class="card" style="max-width:420px;margin:24px auto">
      <h2>Sign in</h2>
      <p class="hint">Sign in with your Google account to use the same entries on any phone or computer. The entries stay locked with your own password; Google cannot read them.</p>
      ${note ? `<div class="msg">${esc(note)}</div>` : ""}
      <button class="primary" id="gSign">Sign in with Google</button>
    </section>`;
    $("#gSign").addEventListener("click", async () => {
      $("#gSign").disabled = true;
      try {
        const u = await Cloud.signIn();
        if (u) lockScreen();
        else if (window.ImprestNative && window.ImprestNative.isNative && window.ImprestNative.isNative()) $("#gSign").disabled = false;
      }
      catch (e) { if (e.code === "auth/cancelled-popup-request") { $("#gSign").disabled = false; return; } signInScreen(e.code === "auth/unauthorized-domain" ? "This web address is not allowed yet: add it in Firebase → Authentication → Settings → Authorized domains." : "Sign-in did not finish: " + (e.message || e)); }
    });
  }
  function toast(text) {
    const host = $("#toastHost");
    if (!host) {
      const m = $("#meta"); if (!m) return;
      m.dataset.toast = text; renderMeta(text);
      setTimeout(() => { if (m.dataset.toast === text) { delete m.dataset.toast; renderMeta(); } }, 3500);
      return;
    }
    const el = document.createElement("div");
    const t = String(text || "");
    const cls = /refund|saved|restored|synced|added|imported|copied/i.test(t) ? " ok" : /offline|fail|error|wrong|cannot|restrict|invalid|delete/i.test(t) ? " bad" : "";
    el.className = "toast-pill" + cls;
    el.textContent = t;
    host.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity .2s ease"; setTimeout(() => el.remove(), 220); }, 3100);
  }

  // Fonts: the handwriting font is Microsoft's Lucida Handwriting. The user can
  // add their own copy (C:\Windows\Fonts\LHANDW.TTF) once; it stays on this device.
  function applyFont() {
    let data = null; try { data = localStorage.getItem(FONT_KEY); } catch (e) {}
    let st = $("#userFont"); if (!st) { st = document.createElement("style"); st.id = "userFont"; document.head.appendChild(st); }
    st.textContent = data ? `@font-face{font-family:ImprestHand;src:url(${data});}` : "";
  }

  // ---------------------------------------------------------- helpers
  const U = s => String(s == null ? "" : s).trim().toUpperCase();
  const isReceipt = r => U(r.B) === "EE RECEIPT";
  const STAFF_TABS = new Set(["home", "shift", "attendance", "ta", "ot", "settings"]);
  const LOCAL_STAFF_KEY = "imprest.mobile.localStaffMode";
  const isCloudStaff = () => !!(Cloud.enabled && Cloud.workspace && Cloud.workspace.role === "staff" && Cloud.workspace.access === "tech");
  const isLocalStaff = () => { try { return localStorage.getItem(LOCAL_STAFF_KEY) === "1"; } catch (e) { return false; } };
  const isStaffMode = () => isCloudStaff() || isLocalStaff();
  const round2 = n => Math.round((Number(n) || 0) * 100) / 100;
  function controls() { return E.refresh(state.bill, state.settings); }
  function statusChip(st) {
    if (!st) return "";
    const cls = st === "OK" ? "" : st.startsWith("REJECTED") ? "rej" : st.startsWith("MISSING") ? "bad" : "warn";
    return `<span class="chip ${cls}">${esc(st)}</span>`;
  }
  function todayText() { const d = new Date(); return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`; }
  const dateOK = t => !String(t || "").trim() || /^\d{1,2}[./-]\d{1,2}[./-]\d{2,4}$/.test(String(t).trim());
  function nextCV(type) {                                                    // Bill_Entry_Changed C.V. rule
    let mx = 0;
    for (const r of state.bill) if (U(r.B) === "BILL" && U(r.J) === type && Number(r.G) > mx) mx = Number(r.G);
    return mx + 1;
  }

  const TAB_TITLES = {
    home: ["Home Hub", "220/132 kV Sub-Station, Walchandnagar"],
    payment: ["Imprest Billing", null],
    bills: ["Imprest Billing", null],
    print: ["Imprest Billing", null],
    letters: ["Letters & Orders", ""],
    staff: ["Staff Master", ""],
    shift: ["Shift Schedule", ""],
    attendance: ["Attendance", ""],
    ta: ["TA Bill (FA-02)", ""],
    ot: ["OT Bill", ""],
    history: ["History", ""],
    settings: ["Settings", ""],
  };
  function renderMeta(extra) {
    const h1 = document.querySelector("header.top h1");
    updateSyncDot();
    if (extra) {
      if (h1) h1.textContent = "MSETCL Office Suite";
      $("#meta").innerHTML = esc(extra);
      return;
    }
    const info = TAB_TITLES[tab] || ["MSETCL Office Suite", ""];
    if (h1) h1.textContent = info[0];
    const offline = (cloudOn() && !(window.ImprestNative ? window.ImprestNative.isOnline() : navigator.onLine)) ? `<span class="chip bad">⚠ Offline – entry save hot nahi</span>` : "";
    if (info[1] !== null) {
      $("#meta").innerHTML = offline + (info[1] ? `<span>${esc(info[1])}</span>` : "");
      return;
    }
    const c = controls();
    const chip = c.overall === "OK" ? "" : c.overall.startsWith("CHECK") ? "bad" : "warn";
    $("#meta").innerHTML = offline +
      `<span>Pg ${Math.max(c.startPage, (Number(state.settings.lastPrinted) || 0) + 1)}</span><span>Open ${money(state.settings.openingBalance)}</span><span>Bal ${money(c.currentBalance)}</span><span class="chip ${chip}">${esc(c.overall)}</span>`;
  }

  // ---------------------------------------------------------- 1. Payment Received
  function viewPayment() {
    const receipts = state.bill.map((r, i) => [r, i]).filter(([r]) => isReceipt(r));
    return `<section class="card">
      <h2>Step 1 · Payment Received (PI / TI)</h2>
      <p class="hint">Enter the amount received from the EE office first. The date is optional and never blocks billing.</p>
      <form id="payForm" class="grid">
        <label>Imprest<select id="pJ"><option>PI</option><option>TI</option></select></label>
        <label>Amount received (₹)<input id="pD" type="number" inputmode="decimal" step="0.01" min="0" required></label>
        <label>Date received (optional)<input id="pE" placeholder="dd.mm.yyyy" inputmode="numeric"></label>
        <label class="ti">TI purpose / towards<input id="pF" placeholder="e.g. Weed control herbicide"></label>
        <label class="ti">TI invoice / ref no.<input id="pM" placeholder="links the TI bills"></label>
        <label class="ti">TI application type<input id="pS" list="tiTypes" placeholder="Water / Sweeping / Other"></label>
        <datalist id="tiTypes"><option>Water</option><option>Sweeping</option><option>Other</option><option>Not Applicable</option></datalist>
        <div class="row end" style="grid-column:1/-1"><button type="button" id="pToday">Today</button><button class="primary" type="submit">Add Payment Received</button></div>
      </form>
    </section>
    <section class="card"><h2>Payments in this batch</h2>
      <div class="list">${receipts.length ? receipts.map(([r, i]) => entryCard(r, i)).join("") : '<p class="hint">No payment received entered yet.</p>'}</div>
    </section>`;
  }
  function bindPayment() {
    const f = $("#payForm"), tiOnly = () => f.querySelectorAll(".ti").forEach(el => el.hidden = $("#pJ").value !== "TI");
    $("#pJ").addEventListener("change", tiOnly); tiOnly();
    $("#pToday").addEventListener("click", () => $("#pE").value = todayText());
    f.addEventListener("submit", e => {
      e.preventDefault();
      const amount = Number($("#pD").value);
      if (!(amount > 0)) { toast("Enter the amount received."); return; }
      if (!dateOK($("#pE").value)) { toast("Date must look like 24.09.2026."); return; }
      const J = $("#pJ").value;
      const row = { B: "EE Receipt", D: amount, J, L: "Not Applicable" };
      if ($("#pE").value.trim()) row.E = $("#pE").value.trim();
      if (J === "TI") { row.F = $("#pF").value.trim(); row.M = $("#pM").value.trim(); row.S = $("#pS").value.trim(); }
      let at = 0; while (at < state.bill.length && isReceipt(state.bill[at])) at++;      // Add_Payment_Received: after leading receipts
      state.bill.splice(at, 0, row);
      save(); toast(`${J} payment received ${money(amount)} added.`); show("payment");
    });
  }

  // ---------------------------------------------------------- 2. Bills
  function entryCard(r, i) {
    const rec = isReceipt(r);
    const title = rec ? (r.isRefund ? `Refund Credit · ${esc(r.J)}` : `Payment received · ${esc(r.J)}`) : esc(r.C || "(no agency)");
    const sub = esc(r.F || "");
    const kindCls = r.rejected ? " rejected" : rec ? " is-receipt" : U(r.J) === "TI" ? " is-ti" : "";
    const rejNote = r.rejected
      ? `<span class="chip rej">Rejected · Auto-Refunded${r.rejectedReason ? ": " + esc(r.rejectedReason) : ""}</span>`
      : r.V === "OK" ? `<span class="chip">Active</span>` : statusChip(r.V);
    return `<button class="entry${kindCls}" data-edit="${i}">
      <span class="t">${title}</span><span class="a">${money(r.D)}</span>
      <span class="s"><span class="chip ${U(r.J) === "TI" ? "warn" : "pi"}">${esc(r.J || "?")}</span>${esc(r.E || "no date")}${r.G ? " · C.V. " + esc(r.G) : ""}${r.T ? " · p." + esc(r.T) : ""} ${rejNote}<span>${sub}</span></span>
    </button>`;
  }
  function viewBills() {
    const c = controls();
    const PI_LIMIT = 5000;
    const piSpent = Math.max(0, Number(c.piPending) || 0);
    const pctRaw = Math.round((piSpent / PI_LIMIT) * 100);
    const pct = Math.min(100, pctRaw);
    const barCls = pctRaw > 100 ? " over" : pctRaw >= 80 ? " warn" : "";
    const activeCount = state.bill.filter(r => U(r.B) === "BILL" && !r.rejected).length;
    const rej = state.bill.filter(r => r.rejected && U(r.B) === "BILL");
    return `<section class="balance-heroes">
      <div class="bal-hero pi">
        <div class="bh-top"><span class="bh-lbl">PI · Permanent Imprest</span><span class="bh-pill">${esc(c.overall)}</span></div>
        <div class="bh-val">${money(c.currentBalance)}</div>
        <div class="limit-bar" role="progressbar" aria-valuenow="${pctRaw}" aria-valuemin="0" aria-valuemax="100" aria-label="PI sanctioned limit usage"><div class="limit-fill${barCls}" style="width:${pct}%"></div></div>
        <div class="bh-sub"><span>Spent / Pending: <b>${money(piSpent)}</b></span><span>Limit: ₹5,000 (${pctRaw}%)</span></div>
      </div>
      <div class="bal-hero ti">
        <div class="bh-top"><span class="bh-lbl">TI · Temporary Imprest</span><span class="bh-pill">${activeCount} Active${rej.length ? ` · ${rej.length} Rej` : ""}</span></div>
        <div class="bh-val">${money(c.tiOutstanding)}</div>
        <div class="bh-sub"><span>Opening PI: ${money(state.settings.openingBalance)}</span><span>Page from ${Math.max(c.startPage, (Number(state.settings.lastPrinted) || 0) + 1)}</span></div>
      </div>
    </section>
    <section class="card">
      <div class="row" style="justify-content:space-between">
        <h2>Step 2 · Bills &amp; Entries</h2>
        <span class="hint">${state.bill.length} total</span>
      </div>
      <div class="quick-actions">
        <button type="button" class="primary" id="addPI">+ PI Bill</button>
        <button type="button" class="primary" id="addTI">+ TI Bill</button>
        <button type="button" data-go="payment">₹ Payment</button>
        <button type="button" data-go="print">⎙ Print / PDF</button>
      </div>
      ${(() => {
        if (!rej.length) return "";
        const piR = rej.filter(r => U(r.J) === "PI").reduce((a, r) => a + (Number(r.D) || 0), 0);
        const tiR = rej.filter(r => U(r.J) === "TI").reduce((a, r) => a + (Number(r.D) || 0), 0);
        const parts = [piR > 0 ? `PI +${money(piR)}` : "", tiR > 0 ? `TI +${money(tiR)}` : ""].filter(Boolean).join(" · ");
        return `<div class="msg ok">↩ ${rej.length} rejected bill${rej.length === 1 ? "" : "s"} automatically refunded (${parts}). Tap any bill to inspect or restore.</div>`;
      })()}
      <div class="list">${state.bill.length ? state.bill.map(entryCard).join("") : '<p class="hint">No entries yet. Start with Step 1, Payment Received.</p>'}</div>
    </section>`;
  }
  const FIELDS = [
    ["B", "Entry type", "select", ["Bill", "EE Receipt"]], ["J", "PI / TI", "select", ["PI", "TI"]], ["E", "Date", "date"],
    ["C", "Agency (paid to)", "text"], ["D", "Amount (₹)", "num"], ["F", "Purpose / towards", "area"],
    ["G", "C.V. No.", "text"], ["H", "M.B. No.", "text"], ["I", "M.B. Date", "date"], ["K", "Allocation / head", "text"],
    ["R", "GL / AC head", "text"], ["L", "GST category", "select", ["Not Applicable", "Registered", "Unregistered"], "pi"],
    ["M", "Invoice / ref no. (needed for Registered GST)", "text"], ["N", "GSTIN", "text", null, "pi"], ["O", "Qty", "text", null, "pi"], ["P", "HSN / SAC", "text", null, "pi"],
    ["Q", "Tax rate (%)", "text", null, "pi"], ["S", "TI application type", "list", null, "ti"],
  ];
  function editDialog(i, preset) {
    const r = i == null ? preset : state.bill[i];
    const field = ([k, label, type, opts, only]) => {
      const v = r[k] == null ? "" : r[k];
      let input;
      if (type === "select") input = `<select id="f${k}">${opts.map(o => `<option ${U(o) === U(v) ? "selected" : ""}>${o}</option>`).join("")}</select>`;
      else if (type === "area") input = `<textarea id="f${k}">${esc(v)}</textarea>`;
      else if (type === "num") input = `<input id="f${k}" type="number" inputmode="decimal" step="0.01" value="${esc(v)}">`;
      else if (type === "date") input = `<input id="f${k}" placeholder="dd.mm.yyyy" inputmode="numeric" value="${esc(v)}">`;
      else if (type === "list") input = `<input id="f${k}" list="tiTypes2" value="${esc(v)}">`;
      else input = `<input id="f${k}" value="${esc(v)}">`;
      return `<label data-only="${only || ""}" ${type === "area" ? 'style="grid-column:1/-1"' : ""}>${label}${input}</label>`;
    };
    const dlg = $("#dlg");
    dlg.innerHTML = `<form method="dialog" id="billForm">
      <h2 style="margin:0;font-size:1rem;color:var(--accent)">${i == null ? "New entry" : "Edit entry " + (i + 1)}</h2>
      ${r.V && r.V !== "OK" ? `<div class="msg">${esc(r.V)}</div>` : ""}
      <div class="grid">${FIELDS.map(field).join("")}</div>
      <div data-only="pi" id="itemsBox"><b style="font-size:.9rem">Items (GST lines)</b>
        <p class="hint" style="margin:2px 0">Ekach bill madhe vegla HSN / GST % / qty asel tar item add kara. Amount = item total (GST sahit). Bill Amount aapoaap berij hote.</p>
        <div id="itemRows"></div><div class="row"><button type="button" id="addItem">+ Item</button><span class="hint" id="itemSum"></span></div></div>
      <datalist id="tiTypes2"><option>Water</option><option>Sweeping</option><option>Other</option><option>Not Applicable</option></datalist>
      ${i != null && U(r.B) === "BILL" ? `<div class="card" style="margin:10px 0 6px;padding:10px;border-color:${r.rejected ? "#fca5a5" : "var(--line)"}">
        <div class="row" style="justify-content:space-between;align-items:center">
          <div><b style="font-size:.86rem">${r.rejected ? "Bill Rejected (Amount Refunded to " + esc(r.J) + " Balance)" : "Higher Authority Rejection"}</b>
          <p class="hint" style="margin:2px 0 0">${r.rejected ? "Rejected on " + esc(r.rejectedDate || "") + (r.rejectedReason ? " · " + esc(r.rejectedReason) : "") : "Rejecting this bill automatically adds " + money(r.D) + " back to the " + esc(r.J) + " balance."}</p></div>
          <button type="button" id="toggleRej" class="${r.rejected ? "primary" : "danger"}" style="white-space:nowrap">${r.rejected ? "↩ Restore Bill" : "✕ Reject &amp; Refund"}</button>
        </div>
      </div>` : ""}
      <div class="row end">${i != null ? '<button type="button" class="danger" id="del">Delete</button><button type="button" id="up">Move up</button>' : ""}
        <button type="button" id="cancel">Cancel</button><button class="primary" type="submit">Save</button></div></form>`;
    // Items: one line per HSN / GST % (bill amount = their total)
    const itemRow = (it = {}) => `<div class="row item" style="gap:4px;flex-wrap:nowrap"><input placeholder="HSN" value="${esc(it.hsn ?? "")}" data-i="hsn" style="min-width:0;flex:2">
      <input placeholder="Qty" value="${esc(it.qty ?? "")}" data-i="qty" inputmode="decimal" style="min-width:0;flex:1"><input placeholder="GST %" value="${esc(it.rate ?? "")}" data-i="rate" inputmode="decimal" style="min-width:0;flex:1">
      <input placeholder="₹ total" value="${esc(it.amount ?? "")}" data-i="amount" inputmode="decimal" style="min-width:0;flex:2"><button type="button" class="itemDel" style="padding:2px 8px">✕</button></div>`;
    const readItems = () => [...dlg.querySelectorAll("#itemRows .item")].map(el => {
      const o = {}; el.querySelectorAll("[data-i]").forEach(f => { const v = f.value.trim(); if (v !== "") o[f.dataset.i] = /^\d+(\.\d+)?$/.test(v) ? Number(v) : v; }); return o;
    }).filter(o => Number(o.amount) > 0);
    const itemsChanged = () => {
      const its = readItems(), tot = its.reduce((a, o) => a + Number(o.amount), 0);
      $("#itemSum").textContent = its.length ? `Total ₹${tot.toFixed(2)} (${its.length} items)` : "";
      if (its.length) $("#fD").value = Math.round(tot * 100) / 100;
    };
    const addItem = it => { $("#itemRows").insertAdjacentHTML("beforeend", itemRow(it)); };
    (r.items || []).forEach(addItem);
    $("#addItem").addEventListener("click", () => {
      if (!dlg.querySelector("#itemRows .item") && $("#fD").value) addItem({ hsn: $("#fP") ? $("#fP").value : "", qty: $("#fO") ? $("#fO").value : "", rate: $("#fQ") ? $("#fQ").value : "", amount: $("#fD").value });
      addItem(); itemsChanged();
    });
    $("#itemRows").addEventListener("input", itemsChanged);
    $("#itemRows").addEventListener("click", e => { if (e.target.classList.contains("itemDel")) { e.target.parentElement.remove(); itemsChanged(); } });
    itemsChanged();
    const sync = () => {
      const J = $("#fJ").value, B = $("#fB").value;
      const isPIBill = J === "PI" && B === "Bill";
      dlg.querySelectorAll("[data-only=pi]").forEach(el => el.hidden = !isPIBill);
      dlg.querySelectorAll("[data-only=ti]").forEach(el => el.hidden = J !== "TI");
      const fL = $("#fL");
      if (fL) {
        const naOpt = fL.querySelector('option[value="Not Applicable"]');
        if (naOpt) { naOpt.hidden = isPIBill; naOpt.disabled = isPIBill; }
        if (isPIBill && (fL.value === "Not Applicable" || !fL.value)) fL.value = "Unregistered";
        if (!isPIBill) fL.value = "Not Applicable";                                          // Not Applicable only for TI / Receipt
      }
    };
    $("#fJ").addEventListener("change", () => { if (i == null && $("#fB").value === "Bill") $("#fG").value = nextCV($("#fJ").value); sync(); });
    $("#fB").addEventListener("change", sync); sync();
    $("#cancel").addEventListener("click", () => dlg.close());
    if (i != null) {
      $("#del").addEventListener("click", () => { if ($("#del").dataset.sure) { state.bill.splice(i, 1); save(); dlg.close(); show(tab); } else { $("#del").dataset.sure = 1; $("#del").textContent = "Tap again to delete"; } });
      $("#up").addEventListener("click", () => { if (i > 0) { [state.bill[i - 1], state.bill[i]] = [state.bill[i], state.bill[i - 1]]; save(); dlg.close(); show(tab); } });
      const rejBtn = $("#toggleRej");
      if (rejBtn) rejBtn.addEventListener("click", () => {
        const cur = state.bill[i];
        if (cur.rejected) {
          delete cur.rejected; delete cur.rejectedReason; delete cur.rejectedDate;
          save(); dlg.close(); toast(`${cur.J} bill restored (${money(cur.D)} deducted again).`); show(tab);
        } else {
          const reason = prompt(`Reject ${cur.J} bill (${money(cur.D)}) and refund to ${cur.J} balance?\nOptional reason (e.g. Disallowed by EE / Audit objection):`, "");
          if (reason === null) return;
          cur.rejected = true; cur.rejectedDate = todayText(); if (reason.trim()) cur.rejectedReason = reason.trim();
          delete cur.PG; delete cur.T;
          save(); dlg.close(); toast(`${cur.J} bill rejected → ${money(cur.D)} automatically added back to ${cur.J} balance.`); show(tab);
        }
      });
    }
    $("#billForm").addEventListener("submit", e => {
      e.preventDefault();
      const row = {};
      for (const [k, , type] of FIELDS) {
        const el = $("#f" + k); if (!el || el.closest("label").hidden) continue;
        let v = el.value.trim(); if (v === "") continue;
        if (type === "num") v = Number(v);
        else if (["G", "H", "O", "Q"].includes(k) && /^\d+(\.\d+)?$/.test(v)) v = Number(v);
        row[k] = v;
      }
      if (!dateOK(row.E) || !dateOK(row.I)) { toast("Dates must look like 24.09.2026."); return; }
      if (U(row.B) === "EE RECEIPT" || U(row.J) === "TI") row.L = "Not Applicable";          // GST only for PI bills
      else if (U(row.B) === "BILL" && U(row.J) === "PI" && U(row.L) !== "REGISTERED" && U(row.L) !== "UNREGISTERED") row.L = "Unregistered";
      const its = $("#itemsBox").hidden ? [] : readItems();
      if (its.length) {
        row.items = its; row.D = Math.round(its.reduce((a, o) => a + Number(o.amount), 0) * 100) / 100;
        if (row.P == null && its[0].hsn != null) row.P = its[0].hsn;
        if (row.Q == null && its[0].rate != null) row.Q = its[0].rate;
      }
      if (i == null) state.bill.push(row); else {
        const prev = state.bill[i];
        state.bill[i] = Object.assign(row, { T: prev.T, PG: prev.PG });
        if (prev.rejected) { state.bill[i].rejected = true; state.bill[i].rejectedDate = prev.rejectedDate; if (prev.rejectedReason) state.bill[i].rejectedReason = prev.rejectedReason; }
        if (prev.isRefund) state.bill[i].isRefund = true;
      }
      save(); dlg.close(); show(tab);
    });
    dlg.showModal();
  }
  function bindBills() {
    $("#addPI") && $("#addPI").addEventListener("click", () => editDialog(null, { B: "Bill", J: "PI", G: nextCV("PI"), L: "Unregistered", E: todayText() }));
    $("#addTI") && $("#addTI").addEventListener("click", () => editDialog(null, { B: "Bill", J: "TI", G: nextCV("TI"), L: "Not Applicable", E: todayText() }));
  }

  // ---------------------------------------------------------- 3. Print / PDF
  // Voucher No. on Form-2: bill count 1, 2, 3… per PI / TI
  // in date order (the bill number typed in C.V. No. stays saved, only printing changes).
  const dateKey = v => {
    if (v && typeof v === "object" && typeof v.serial === "number") return v.serial;
    const m = String(v == null ? "" : v).match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
    return m ? (Date.UTC(+m[3], +m[2] - 1, +m[1]) / 864e5 + 25569) : 1e9;
  };
  function generate() {
    lastOut = E.generateAll(state.bill, state.settings, TPL);
    if (state.settings.cvSerial !== false) {             // Form-2 only; C/V keeps the typed C.V. No.
      const keep = state.bill.map(r => r.G);
      const groups = (lastOut.form2 && lastOut.form2.groups) || [];
      for (const grp of groups) {
        const rows = grp.rows
          .map(i => [state.bill[i], i])
          .filter(([r]) => r && U(r.B) === "BILL");
        rows.sort((a, b) => dateKey(a[0].E) - dateKey(b[0].E) || a[1] - b[1]).forEach(([r], k) => { r.G = k + 1; });
      }
      try { lastOut.form2 = E.buildAccountAll(state.bill, state.settings, TPL.form2); }
      finally { state.bill.forEach((r, i) => { r.G = keep[i]; }); }
    }
    save();
    return lastOut;
  }
  function applyPaper() {
    const a4 = state.settings.paper !== "Letter";
    R.setPaper(a4 ? "A4" : "Letter");
    let st = $("#paperCSS"); if (!st) { st = document.createElement("style"); st.id = "paperCSS"; document.head.appendChild(st); }
    st.textContent = a4 ? "@page{size:A4 portrait;margin:0}@page land{size:A4 landscape;margin:0}" : "";
  }
  // Old batch: render Print with its entries, without touching the current ones.
  const histSettings = st => { const c = structuredClone(st); delete c.signature; return c; };
  const docState = {}, fgOff = new Set();
  const docOn = (d, def) => d in docState ? docState[d] : def;
  function viewPrint() {
    const h = viewing != null && state.history[viewing];
    if (!h) { viewing = null; return viewPrintNow(); }
    const keep = { bill: state.bill, settings: state.settings };
    state.bill = h.bill;
    state.settings = Object.assign({}, h.settings, { signature: keep.settings.signature, paper: keep.settings.paper, signOnCV: keep.settings.signOnCV, signOnForm2: keep.settings.signOnForm2 });
    viewOnly = true;
    try {
      return `<section class="card noprint" style="border-color:var(--accent)"><h2>Old batch · ${esc(new Date(h.saved).toLocaleDateString("en-IN"))}</h2>
        <p class="hint">Fakt baghne / print. Sadhyachya bills la kahi hot nahi.</p>
        <div class="row"><button class="primary" id="hBack">← Current bills</button><button id="hList">History</button></div></section>` + viewPrintNow();
    } finally { state.bill = keep.bill; state.settings = keep.settings; viewOnly = false; }
  }
  function viewPrintNow() {
    if (!viewOnly && !state.settings.pgFix) {           // undo 27 Oct bug: page numbers were written into P (HSN)
      state.bill.forEach(r => { if (typeof r.P === "number" && r.P > 0 && r.P < 1000) delete r.P; });
      state.settings.pgFix = 1; save();
    }
    if (!viewOnly && state.history.some(h => h.settings && h.settings.signature)) {   // signature was copied into every old batch
      state.history.forEach(h => { if (h.settings) delete h.settings.signature; }); save();
    }
    applyPaper();
    const out = generate();
    const bad = state.bill.map((r, i) => [r, i]).filter(([r]) => r.V && r.V !== "OK" && !r.rejected);
    const pages = [];
    const grpOf = i => U(state.bill[i].J) === "PI" ? "PI" : ((out.form2.groups || []).find(g => g.rows.includes(i)) || {}).key || "TI";
    const cvSets = []; state.bill.forEach((r, i) => { if (U(r.B) === "BILL" && !r.rejected) cvSets.push(grpOf(i)); });
    const cover = out.coverings.letters.map(l => ({ group: "cover", set: l.kind === "PI" ? "PI" : l.group, html: R.coveringPage(l, state.coverText[l.kind], LOGOS), land: false, label: l.fileName.replace(/\.docx$/, "") }));
    pages.push(...cover);
    const cvBills = state.bill.some(r => U(r.B) === "BILL" && !r.rejected);
    const sg = state.settings.signature;
    if (cvBills) R.sheetPages(out.cv, "cv", { signature: state.settings.signOnCV !== false && sg }).forEach((h, k) => pages.push({ group: "cv", set: cvSets[k], html: h }));
    R.sheetPages(out.form2, "form2", { signature: state.settings.signOnForm2 !== false && sg }).forEach((h, k) => pages.push({ group: "form2", fg: (out.form2.pageGroup || [])[k] || "PI", set: (out.form2.pageGroup || [])[k] || "PI", html: h }));
    if (out.includeGST) pages.push({ group: "gst", set: "PI", html: R.gstPage(out.gst), land: true });
    const T = tiDocs(), D = window.ImprestDocs;
    T.apps.forEach((a, k) => { if (T.sel.includes(k)) pages.push({ group: "tiapp", html: D.appPage(T.head, Object.assign({}, a, { sign: state.settings.signature }), T.month, E.amountInWords, LOGOS.msetcl) }); });
    if (T.sel.some(k => T.apps[k] && T.apps[k].receipt)) pages.push({ group: "receipt", html: D.receiptPage(T.receipt, T.month) });
    const n = g => pages.filter(p => p.group === g).length;
    return `<section class="card noprint">
      <h2>Step 3 · Print / Save PDF</h2>
      ${bad.length ? `<div class="msg">${bad.length} entr${bad.length === 1 ? "y needs" : "ies need"} attention: ${bad.map(([r, i]) => `#${i + 1} ${esc(r.V)}`).join("; ")}</div>` : `<div class="msg ok">All entries OK.</div>`}
      ${out.coverings.skipped.length ? `<div class="msg">${out.coverings.skipped.map(esc).join("<br>")}</div>` : ""}
      <div class="docs">
        <label><input type="checkbox" data-doc="cover" ${docOn("cover", true) ? "checked" : ""}> Covering letters (${n("cover")}: ${out.coverings.letters.map(l => l.kind).join(", ") || "none"})</label>
        <label><input type="checkbox" data-doc="cv" ${docOn("cv", true) ? "checked" : ""}> C/V forms (${n("cv")})</label>
        <label><input type="checkbox" data-doc="form2" ${docOn("form2", true) ? "checked" : ""}> Form-2 cash account (${n("form2")} page${n("form2") === 1 ? "" : "s"})</label>
        ${(out.form2.groups || []).length > 1 ? `<div style="padding-left:24px">${out.form2.groups.map(g => {
          const pg = [...new Set(g.rows.map(i => state.bill[i].T).filter(x => x != null))].sort((a, b) => a - b);
          const done = g.rows.some(i => state.bill[i].PG != null);
          return `<label><input type="checkbox" data-fgsel="${esc(g.key)}" ${fgOff.has(g.key) ? "" : "checked"}> ${esc(g.label.slice(0, 40))} – page ${pg.join(", ")}${done ? " 🔒" : ""}</label>`; }).join("")}</div>` : ""}
        <label><input type="checkbox" data-doc="tiapp" ${docOn("tiapp", false) ? "checked" : ""}> TI applications (${n("tiapp")})</label>
        <label><input type="checkbox" data-doc="receipt" ${docOn("receipt", false) ? "checked" : ""}> पावती / receipt (${n("receipt")})</label>
        <label><input type="checkbox" data-doc="gst" ${out.includeGST ? "checked" : "disabled"}> GST sheet ${out.includeGST ? "" : "(not printed: TI only)"}</label>
      </div>
      ${viewing == null ? `<div class="list" style="margin:8px 0">${(out.form2.groups || []).map(g => {
        const pg = [...new Set(g.rows.map(i => state.bill[i].T).filter(x => x != null))].sort((a, b) => a - b);
        const cvs = g.rows.filter(i => U(state.bill[i].B) === "BILL").length;
        return `<button type="button" class="primary" data-pset="${esc(g.key)}" style="text-align:left">⎙ Print ${esc(g.label.slice(0, 45))}<br><small>Covering + ${cvs} C/V + Form-2 page ${pg.join(", ")}${g.key === "PI" && out.includeGST ? " + GST" : ""}${g.rows.some(i => state.bill[i].PG != null) ? " 🔒" : ""}</small></button>${g.rows.some(i => state.bill[i].PG != null) ? "" : `<button type="button" data-pkeep="${esc(g.key)}" style="padding:2px 8px;justify-self:start">Already printed on page ${pg.join(", ")} – keep</button>`}<button type="button" data-pclose="${esc(g.key)}" style="padding:2px 8px;justify-self:start">✓ Close ${g.key === "PI" ? "PI" : "this TI"} → History</button>`; }).join("")}</div>
      <details><summary>Advanced: choose pages yourself</summary>` : "<details open><summary>Pages</summary>"}
      <div class="row"><button class="primary" id="doPrint">Print / Save as PDF</button></div></details><div class="row"><button id="newBatch">Start new bills</button></div>
      <div class="row"><span class="hint">Paper:</span><div class="seg" role="group"><button type="button" data-paper="A4" aria-pressed="${state.settings.paper !== "Letter"}">A4</button><button type="button" data-paper="Letter" aria-pressed="${state.settings.paper === "Letter"}">Letter</button></div></div>
      ${state.bill.some(r => r.PG != null) ? `<p class="hint">🔒 Printed pages fixed: ${[...new Set(state.bill.filter(r => r.PG != null).map(r => r.PG))].sort((a, b) => a - b).join(", ")}. Navin pages tyanantar yetil. ${viewing == null ? '<button type="button" id="unlockPages" style="padding:2px 8px">Unlock</button>' : ""}</p>` : ""}
      <p class="hint">On the phone choose “Save as PDF” as the printer, and the same paper size (${state.settings.paper === "Letter" ? "Letter" : "A4"}) in the print screen.</p>
    </section>
    ${tiCard()}
    <section id="printArea"><div class="pages">${pages.map(p => `<div class="pagebox ${p.land ? "landbox" : ""}" data-group="${p.group}" data-fg="${esc(p.fg || "")}" data-set="${esc(p.set || "")}">${p.html}</div>`).join("")}</div></section>`;
  }
  function currentScale(el) {                      // page preview scale (1 when printing)
    const page = el.closest(".page"), sheet = el.closest(".sheet");
    const m = s => { const x = s && getComputedStyle(s).transform; return x && x !== "none" ? new DOMMatrix(x).a : 1; };
    return m(page) * m(sheet);
  }
  function fitPages() {
    const wrap = $(".pages"); if (!wrap) return;
    const w = Math.min(wrap.clientWidth, 900);
    wrap.querySelectorAll(".pagebox").forEach(box => {
      const page = box.firstElementChild; if (!page) return;
      const pw = page.offsetWidth, ph = page.offsetHeight, k = Math.min(1, w / pw);
      page.style.transform = `scale(${k})`; box.style.width = pw * k + "px"; box.style.height = ph * k + "px";
    });
    // Handwritten cells: the line breaks come from character counts tuned for
    // Lucida Handwriting (27 per Form-2 line, 66 on the C/V Towards line).
    // Without that font the substitute script is much narrower, so the text is
    // stretched sideways to Lucida's average width (0.575 em per character,
    // measured on the Excel PDFs). With the real font nothing changes.
    document.querySelectorAll(".xg td .nw").forEach(el => {
      const td = el.parentElement;
      if (!/Lucida/.test(td.style.fontFamily)) return;
      let span = el.firstElementChild;
      if (!span || !span.classList.contains("hw")) { span = document.createElement("span"); span.className = "hw"; span.innerHTML = el.innerHTML; el.innerHTML = ""; el.appendChild(span); }
      span.style.transform = "";
      const n = span.textContent.length; if (!n) return;
      const size = parseFloat(getComputedStyle(td).fontSize), w = span.getBoundingClientRect().width / currentScale(span);
      const k = Math.min(1.8, (0.575 * size * n) / w);
      // Header names (holder, SAP ID, designation) also grow in height to Lucida's size.
      if (k > 1.04) span.style.transform = el.classList.contains("one") ? `scale(${k.toFixed(3)}, ${Math.min(k, 1.3).toFixed(3)})` : `scaleX(${k.toFixed(3)})`;
      const h = el.classList.contains("c") ? "center" : el.classList.contains("r") ? "right" : "left";
      span.style.transformOrigin = h + " bottom";
    });
    // Excel "shrink to fit" cells (C/V agency).
    document.querySelectorAll(".xg .nw.shrink").forEach(el => {
      const td = el.parentElement; el.style.fontSize = "";
      let size = parseFloat(getComputedStyle(td).fontSize), guard = 0;
      while (el.scrollWidth > td.clientWidth && guard++ < 30) { size *= 0.96; el.style.fontSize = size + "px"; }
    });
  }
  function bindPrint() {
    const applySkips = () => document.querySelectorAll(".pagebox").forEach(b => {
      const cb = document.querySelector(`[data-doc="${b.dataset.group}"]`);
      b.classList.toggle("skip", (cb && !cb.checked) || (b.dataset.group === "form2" && fgOff.has(b.dataset.fg)));
    });
    document.querySelectorAll("[data-doc]").forEach(cb => cb.addEventListener("change", () => { docState[cb.dataset.doc] = cb.checked; applySkips(); }));
    document.querySelectorAll("[data-fgsel]").forEach(cb => cb.addEventListener("change", () => { if (cb.checked) fgOff.delete(cb.dataset.fgsel); else fgOff.add(cb.dataset.fgsel); applySkips(); }));
    applySkips();
    // One-tap print of a PI or TI set: its covering, C/V, Form-2 (and GST for PI).
    const printSet = key => {
      document.querySelectorAll(".pagebox").forEach(b => b.classList.toggle("skip", b.dataset.set !== key));
      const done = () => { window.removeEventListener("afterprint", done); applySkips(); };
      window.addEventListener("afterprint", done);
      if (window.ImprestPrint) window.ImprestPrint.printCurrent(`Imprest_${key}`);
      else window.print();
    };
    document.querySelectorAll("[data-pset]").forEach(btn => btn.addEventListener("click", () => {
      const key = btn.dataset.pset, g = lastOut.form2.groups.find(x => x.key === key);
      if (g && !g.rows.some(i => state.bill[i].PG != null)) {     // first print: take the pages after the last printed one
        let base = Math.max(Number(state.settings.startPage) - 1 || 0, Number(state.settings.lastPrinted) || 0, ...state.bill.map(r => Number(r.PG) || 0));
        const pg = [...new Set(g.rows.map(i => state.bill[i].T).filter(x => x != null))].sort((a, b) => a - b);
        const to = new Map(pg.map((p, k) => [p, base + k + 1]));
        g.rows.forEach(i => { const r = state.bill[i]; if (r.T != null) r.PG = to.get(r.T); });
        save(); show("print"); setTimeout(() => printSet(key), 700); return;
      }
      printSet(key);
    }));
    // Close a printed group: its rows go to History; page numbering continues after it.
    document.querySelectorAll("[data-pclose]").forEach(btn => btn.addEventListener("click", () => {
      const g = lastOut.form2.groups.find(x => x.key === btn.dataset.pclose); if (!g) return;
      const pgs = g.rows.map(i => Number(state.bill[i].PG) || 0), printed = pgs.some(Boolean);
      if (!confirm(`${g.label} close karun History madhe pathvaycha?${printed ? "" : "\n(Ajun print/lock zala nahi!)"}`)) return;
      const rows = g.rows.slice().sort((a, b) => a - b), S = state.settings;
      const pageMax = Math.max(...rows.map(i => Number(state.bill[i].PG) || Number(state.bill[i].T) || 0));
      state.history.unshift({ saved: new Date().toISOString(), closed: g.key === "PI" ? "PI" : "TI", label: g.label, settings: histSettings(S), bill: structuredClone(rows.map(i => state.bill[i])) });
      if (g.key === "PI") S.openingBalance = E.nextBatch(rows.map(i => state.bill[i]), S).openingBalance;
      S.lastPrinted = Math.max(Number(S.lastPrinted) || 0, pageMax);
      state.bill = state.bill.filter((r, i) => !rows.includes(i));
      save(); toast(`${g.label} closed → History.`); show("print");
    }));
    document.querySelectorAll("[data-pkeep]").forEach(btn => btn.addEventListener("click", () => {
      const g = lastOut.form2.groups.find(x => x.key === btn.dataset.pkeep); if (!g) return;
      g.rows.forEach(i => { const r = state.bill[i]; if (r.T != null) r.PG = r.T; }); save(); show("print");
    }));
    $("#doPrint").addEventListener("click", () => {
      // Form-2: the group printed first takes the next page after the last
      // printed one; groups not printed yet move after it (column P = fixed page).
      if (viewing == null && docOn("form2", true) && lastOut && lastOut.form2.groups) {
        let base = Math.max(Number(state.settings.startPage) - 1 || 0, ...state.bill.map(r => Number(r.PG) || 0)), changed = false;
        for (const g of lastOut.form2.groups) {
          if (fgOff.has(g.key) || g.rows.some(i => state.bill[i].PG != null)) continue;
          const pg = [...new Set(g.rows.map(i => state.bill[i].T).filter(x => x != null))].sort((a, b) => a - b);
          const to = new Map(pg.map((p, k) => [p, base + k + 1])); base += pg.length;
          g.rows.forEach(i => { const r = state.bill[i]; if (r.T != null) r.PG = to.get(r.T); });
          changed = true;
        }
        if (changed) {
          save(); show("print");
          setTimeout(() => {
            if (window.ImprestPrint) window.ImprestPrint.printCurrent("Imprest_Bills");
            else window.print();
          }, 600);
          return;
        }
      }
      if (window.ImprestPrint) window.ImprestPrint.printCurrent("Imprest_Bills");
      else window.print();
    });
    if ($("#unlockPages")) $("#unlockPages").addEventListener("click", () => {
      if (!confirm("Printed page numbers kadhayche? Sagle pages parat kramane (aadhi PI, mag TI) lagtil.")) return;
      state.bill.forEach(r => delete r.PG); save(); show("print");
    });

    $("#tiMonth").addEventListener("change", e => { tiDocs().month = e.target.value; save(); show("print"); });
    document.querySelectorAll("[data-tisel]").forEach(cb => cb.addEventListener("change", () => {
      const T = tiDocs(), k = Number(cb.dataset.tisel); T.sel = T.sel.filter(x => x !== k); if (cb.checked) T.sel.push(k); save(); show("print");
    }));
    document.querySelectorAll("[data-tiedit]").forEach(b => b.addEventListener("click", () => tiEditDialog(b.dataset.tiedit)));
    document.querySelectorAll("[data-paper]").forEach(b => b.addEventListener("click", () => { state.settings.paper = b.dataset.paper; save(); show("print"); }));
    if (viewing != null) {
      $("#newBatch").remove();
      $("#hBack").addEventListener("click", () => { viewing = null; show("print"); });
      $("#hList").addEventListener("click", () => { viewing = null; show("history"); });
    } else $("#newBatch").addEventListener("click", newBatchDialog);
    const paginateAndFit = () => {
      if (lastOut && lastOut.includeGST) {
        const count = R.paginateGST($(".pages"), lastOut.gst);
        const gstCb = document.querySelector('[data-doc="gst"]');
        if (gstCb && gstCb.nextSibling && count > 0) {
          gstCb.nextSibling.textContent = ` GST sheet (${count} page${count === 1 ? "" : "s"})`;
        }
        applySkips();
      }
      fitPages();
    };
    paginateAndFit();
    if (document.fonts) document.fonts.ready.then(paginateAndFit);
  }
  // ---------------------------------------------------------- TI application + पावती
  function tiDocs() {
    const D = window.ImprestDocs.DEFAULTS, T = state.tiDocs || (state.tiDocs = structuredClone(D));
    T.head = Object.assign({}, D.head, T.head); T.receipt = Object.assign({}, D.receipt, T.receipt);
    if (!Array.isArray(T.apps) || !T.apps.length) T.apps = structuredClone(D.apps);
    if (!T.month) { const d = new Date(); T.month = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
    if (!Array.isArray(T.sel)) T.sel = T.apps.map((a, k) => a.monthly ? k : -1).filter(k => k >= 0);
    return T;
  }
  function tiCard() {
    const T = tiDocs();
    return `<section class="card noprint"><h2>Monthly TI application &amp; पावती</h2>
      <div class="row"><label>Month <input type="month" id="tiMonth" value="${esc(T.month)}" style="width:auto"></label></div>
      <div class="list">${T.apps.map((a, k) => `<div class="row" style="justify-content:space-between"><label class="row"><input type="checkbox" data-tisel="${k}" ${T.sel.includes(k) ? "checked" : ""} style="width:auto"> ${esc(a.name)} · ₹${esc(a.amount)}${a.receipt ? " + पावती" : ""}</label><button type="button" data-tiedit="${k}">Edit</button></div>`).join("")}</div>
      <div class="row"><button type="button" data-tiedit="new">+ New TI type</button><button type="button" data-tiedit="head">Edit header / signatures</button><button type="button" data-tiedit="receipt">Edit पावती</button></div>
      <p class="hint">Tick "TI applications" / "पावती" below to print them (A4). {month}, {from}, {to} are filled from the chosen month.</p></section>`;
  }
  function tiEditDialog(which) {
    const T = tiDocs(), dlg = $("#dlg");
    let obj, fields, title;
    if (which === "head") { obj = T.head; title = "TI application header"; fields = Object.keys(window.ImprestDocs.DEFAULTS.head); }
    else if (which === "receipt") { obj = T.receipt; title = "पावती"; fields = ["payee", "village", "taluka", "officer", "work", "amount", "place", "date"]; }
    else {
      if (which === "new") { T.apps.push({ name: "New TI", monthly: false, purpose: "", particulars: "", last: "NA", justification: "", amount: 0, words: "" }); which = String(T.apps.length - 1); }
      obj = T.apps[Number(which)]; title = "TI application"; fields = ["name", "purpose", "particulars", "last", "justification", "amount", "words", "date"];
    }
    const app = !isNaN(Number(which));
    dlg.innerHTML = `<form method="dialog" id="tiF"><h2 style="margin:0;font-size:1rem;color:var(--accent)">${title}</h2>
      ${fields.map(f => `<label>${f}${f === "words" ? " (blank = automatic)" : ""}<textarea data-f="${f}" rows="${/purpose|particulars|work|officer|justification/.test(f) ? 3 : 1}">${esc(obj[f] == null ? "" : obj[f])}</textarea></label>`).join("")}
      ${app ? `<label class="row"><input type="checkbox" id="tiMonthly" ${obj.monthly ? "checked" : ""} style="width:auto"> Every month</label><label class="row"><input type="checkbox" id="tiRcp" ${obj.receipt ? "checked" : ""} style="width:auto"> With पावती</label>` : ""}
      <div class="row end">${app ? '<button type="button" class="danger" id="tiDel">Delete</button>' : ""}<button type="button" id="tiNo">Cancel</button><button class="primary" type="submit">Save</button></div></form>`;
    $("#tiNo").addEventListener("click", () => { dlg.close(); show("print"); });
    if ($("#tiDel")) $("#tiDel").addEventListener("click", () => { T.apps.splice(Number(which), 1); T.sel = T.sel.filter(k => k !== Number(which)).map(k => k > Number(which) ? k - 1 : k); save(); dlg.close(); show("print"); });
    $("#tiF").addEventListener("submit", e => {
      e.preventDefault();
      dlg.querySelectorAll("[data-f]").forEach(t => { obj[t.dataset.f] = /amount|copies/.test(t.dataset.f) ? Number(t.value) || 0 : t.value; });
      if (app) { obj.monthly = $("#tiMonthly").checked; obj.receipt = $("#tiRcp").checked; }
      save(); dlg.close(); toast("Saved."); show("print");
    });
    dlg.showModal();
  }
  function newBatchDialog() {
    const next = E.nextBatch(state.bill, state.settings);
    const dlg = $("#dlg");
    dlg.innerHTML = `<form method="dialog" id="nb"><h2 style="margin:0;font-size:1rem;color:var(--accent)">Start new bills</h2>
      <p class="hint">Saves this batch in History, clears the entries and carries forward the PI balance (same as START NEW BILLS in Excel).</p>
      <div class="kpis"><div class="kpi"><b>${money(next.openingBalance)}</b><span>New opening balance</span></div><div class="kpi"><b>${Math.max(next.startPage, (Number(state.settings.lastPrinted) || 0) + 1)}</b><span>Next cash book page</span></div></div>
      <div class="row end"><button type="button" id="nbNo">Cancel</button><button class="primary" type="submit">Start new bills</button></div></form>`;
    $("#nbNo").addEventListener("click", () => dlg.close());
    $("#nb").addEventListener("submit", e => {
      e.preventDefault();
      state.history.unshift({ saved: new Date().toISOString(), settings: histSettings(state.settings), bill: structuredClone(state.bill) });
      state.history = state.history.slice(0, 150);
      state.bill = []; state.settings.openingBalance = next.openingBalance; state.settings.startPage = Math.max(next.startPage, (Number(state.settings.lastPrinted) || 0) + 1); delete state.settings.lastPrinted;
      save(); dlg.close(); toast("New bill batch is ready."); show("payment");
    });
    dlg.showModal();
  }

  // ---------------------------------------------------------- Settings
  const SET = [["sapId", "SAP ID"], ["holderName", "Imprest holder name"], ["designation", "Designation"], ["signDesignation", "Signature designation"],
    ["signStation", "Signature station"], ["station", "Sub-station in coverings (blank = Walchandnagar)"], ["eeOffice", "EE office in receipt line (blank = EHV O&M Division, Baramati)"],
    ["openingBalance", "Opening cash balance (₹)"], ["startPage", "Starting cash book page"]];
  function viewSettings() {
    const s = state.settings;
    if (isStaffMode()) {
      return `<section class="card">
        <h2>Staff Account <span class="staff-pill">Restricted Access</span></h2>
        <p class="hint">You are in <b>Staff Mode</b>. You have access to <b>Shift Schedules</b>, <b>Leaves / Attendance</b>, <b>TA Bills</b>, and <b>OT Bills</b>. Imprest Billing, Letters, Staff Master, History, and Admin Settings are restricted to the AEE / Admin.</p>
        ${Cloud.enabled && Cloud.user ? `<p class="hint">Signed in as <b>${esc(Cloud.user.email)}</b>${Cloud.workspace && Cloud.workspace.ownerEmail ? ` · Workspace: <b>${esc(Cloud.workspace.ownerEmail)}</b>` : ""}.</p>
        <p class="hint" id="syncState">${esc(syncText || "Synced")}</p>` : ""}
        <div class="row">
          ${Cloud.enabled && Cloud.user ? '<button type="button" id="syncNow">Sync now</button><button type="button" id="signOut">Sign out</button>' : ""}
          <button type="button" id="lockNow">Lock App</button>
          ${!isCloudStaff() && isLocalStaff() ? '<button type="button" class="primary" id="exitStaffMode">Exit Staff Mode (Admin Password)</button>' : ""}
        </div>
      </section>`;
    }
    return `<section class="card"><h2>Imprest holder &amp; batch</h2>
      <form id="setForm" class="grid">${SET.map(([k, l]) => `<label>${l}<input id="s_${k}" value="${esc(s[k])}" ${k === "openingBalance" || k === "startPage" ? 'type="number" inputmode="decimal"' : ""}></label>`).join("")}
      <label class="row" style="grid-column:1/-1"><input type="checkbox" id="s_cvSerial" ${s.cvSerial !== false ? "checked" : ""} style="width:auto"> Form-2 Voucher No. = bill count 1, 2, 3… (untick = C.V. No. as typed)</label>
      <div class="row end" style="grid-column:1/-1"><button class="primary" type="submit">Save settings</button></div></form></section>
    <section class="card"><h2>Covering letter template</h2>
      <p class="hint">Change the fixed text once (address, division, e-mail, signature). Bill values are filled in automatically.</p>
      <div class="seg" role="group"><button type="button" data-ck="PI" aria-pressed="false">PI</button><button type="button" data-ck="TI" aria-pressed="true">TI</button></div>
      <form id="ctForm" class="grid" data-kind="TI"></form></section>
    <section class="card"><h2>Handwriting font</h2>
      <p class="hint">CV and Form-2 use Lucida Handwriting. Phones do not have it: add your PC's copy once (C:\\Windows\\Fonts\\LHANDW.TTF).</p>
      <div class="row"><input type="file" id="fontFile" accept=".ttf,.otf,.woff,.woff2" style="width:auto"><button type="button" id="fontClear">Remove font</button></div></section>
    <section class="card"><h2>Data</h2>
      <p class="hint">Entries stay on this phone. Keep a backup file; restore it on another phone or after clearing the browser.</p>
      <div class="row"><button id="backup">Download backup</button><label class="row" style="color:var(--accent)">Restore backup<input type="file" id="restore" accept=".json" style="width:auto"></label></div>
      <div class="row"><label class="row" style="color:var(--accent)">Import missing entries / closed batch (adds, nothing is replaced)<input type="file" id="importAdd" accept=".json" style="width:auto"></label></div>
      <div class="row"><label class="row" style="color:var(--accent)">Import from PDF (made by this app: covering / C/V / Form-2)<input type="file" id="importPdf" accept=".pdf,application/pdf" style="width:auto"></label></div>
      <div class="row"><label class="row" style="color:var(--accent)">Import from Excel (imprest_Automation_2.xlsm)<input type="file" id="xlsx" accept=".xlsm,.xlsx" style="width:auto"></label></div>
      <p class="hint">Juni batch: khali <b>History</b> tab.</p><details style="display:none"><summary>History</summary><div class="list">${state.history.map((h, k) => `<button class="entry" data-hist="${k}"><span class="t">${new Date(h.saved).toLocaleDateString()} · from page ${esc(h.settings.startPage)}${h.conflict ? " · conflict copy" : ""}</span><span class="a">${h.bill.length} entries</span><span class="s">Tap to open again</span></button>`).join("")}</div></details>
      <div class="row"><button class="danger" id="newStation">Setup new sub-station</button></div></section>
    <section class="card"><h2>Digital signature</h2>
      <p class="hint">Photo / scan of the signature (white paper, dark pen). It is printed above “${esc(s.signDesignation || "Additional Executive Engineer")}” on every C/V and Form-2 page.</p>
      ${s.signature ? `<p><img src="${s.signature}" alt="Signature" style="max-width:220px;max-height:90px;border:1px dashed var(--line,#ccc);background:#fff"></p>` : ""}
      <div class="row"><label class="row" style="color:var(--accent)">${s.signature ? "Change" : "Add"} signature<input type="file" id="signFile" accept="image/*" style="width:auto"></label>
      ${s.signature ? '<button type="button" id="signClear">Remove signature</button>' : ""}</div>
      ${s.signature ? `<div class="row"><label class="row"><input type="checkbox" id="signCV" ${s.signOnCV !== false ? "checked" : ""} style="width:auto"> On C/V</label>
        <label class="row"><input type="checkbox" id="signF2" ${s.signOnForm2 !== false ? "checked" : ""} style="width:auto"> On Form-2</label></div>` : ""}</section>
    ${Cloud.enabled ? `<section class="card"><h2>Google account &amp; sync</h2>
      <p class="hint">Signed in as <b>${esc(Cloud.user ? Cloud.user.email : "")}</b>.${Cloud.workspace && Cloud.workspace.role === "staff"
        ? ` Staff access: you are working on <b>${esc(Cloud.workspace.ownerEmail || "the owner")}</b>'s entries.`
        : " Every change is saved to your account (encrypted) and appears on your other devices."}</p>
      <p class="hint" id="syncState">${esc(syncText || "Synced")}</p>
      <div class="row"><button type="button" id="syncNow">Sync now</button><button type="button" id="signOut">Sign out</button></div></section>
    ${Cloud.workspace && Cloud.workspace.role === "owner" ? `<section class="card"><h2>Staff Access (AE/Addl. EE &amp; Tech/VS)</h2>
      <p class="hint">Choose role per Gmail: <b>AE / Addl. EE (Full Access)</b> gets all options including Imprest; <b>Tech / Vidyut Sahayak (Restricted)</b> only gets Shift Schedule, Leaves, TA Bill &amp; OT Bill. Up to ${Cloud.MAX_STAFF} e-mails.</p>
      <form id="staffForm" class="grid" style="grid-template-columns:1fr">
        <div id="staffList" class="list"><p class="hint">Loading…</p></div>
        <div class="grid">
          <label>Add staff Gmail<input id="staffNew" type="email" placeholder="name@gmail.com" autocomplete="off"></label>
          <label>Access Role<select id="staffRole"><option value="full">AE / Addl. EE (Full Access)</option><option value="tech">Tech / Vidyut Sahayak (Restricted)</option></select></label>
        </div>
        <div class="row end"><button type="button" id="enterStaffMode">Open Tech/VS Mode (Shared PC)</button><button class="primary" type="submit">Add staff</button></div>
      </form></section>` : ""}` : `<section class="card"><h2>Tech / VS Mode (Shared PC)</h2>
      <p class="hint">Lock this device into restricted Tech / Vidyut Sahayak Mode (Shift Schedule, Leaves, TA &amp; OT Bills only). Exiting requires the Admin password.</p>
      <div class="row"><button type="button" class="primary" id="enterStaffMode">Open Tech/VS Mode (Shared PC)</button></div></section>`}
    <section class="card"><h2>Password</h2>
      <form id="pwForm" class="grid">
        <label>Current password<input id="pwOld" type="password" autocomplete="current-password" required></label>
        <label>New password<input id="pwNew" type="password" autocomplete="new-password" required minlength="4"></label>
        <label>Confirm new password<input id="pwNew2" type="password" autocomplete="new-password" required></label>
        <div class="row end" style="grid-column:1/-1"><button type="button" id="newRc">New recovery code</button><button type="button" id="lockNow">Lock now</button><button class="primary" type="submit">Change password</button></div>
      </form></section>`;
  }
  function ctForm(kind) {
    const f = $("#ctForm"); f.dataset.kind = kind;
    const t = Object.assign({}, R.DEFAULT_COVER_TEXT[kind], state.coverText[kind] || {});
    f.innerHTML = R.TEMPLATE_KEYS.map(k => `<label>${k}<textarea data-ct="${k}" rows="2">${esc(t[k])}</textarea></label>`).join("") +
      `<div class="row end" style="grid-column:1/-1"><button type="button" id="ctReset">Reset ${kind} template</button><button class="primary" type="submit">Save ${kind} template</button></div>`;
    $("#ctReset").addEventListener("click", () => { state.coverText[kind] = {}; save(); ctForm(kind); toast(`${kind} template reset.`); });
  }
  function bindSettings() {
    if (isStaffMode()) {
      if ($("#syncNow")) $("#syncNow").addEventListener("click", pushNow);
      if ($("#signOut")) $("#signOut").addEventListener("click", async () => { await saving; await pushNow(); await Cloud.signOut(); lock("Signed out."); });
      if ($("#lockNow")) $("#lockNow").addEventListener("click", () => lock());
      if ($("#exitStaffMode")) $("#exitStaffMode").addEventListener("click", async () => {
        const pw = prompt("Enter Admin password to exit Staff Mode:");
        if (!pw) return;
        const keep = state;
        try { await saving; await unlock(pw); state = keep; }
        catch (e) { state = keep; toast("Wrong Admin password."); return; }
        try { localStorage.removeItem(LOCAL_STAFF_KEY); } catch (e) {}
        applyRoleUI(); toast("Admin access restored."); show("home");
      });
      return;
    }
    if ($("#enterStaffMode")) $("#enterStaffMode").addEventListener("click", () => {
      if (!confirm("Switch this device to restricted Staff Mode?\nStaff can only access Shift Schedule, Leaves/Attendance, TA Bills, and OT Bills. Admin password will be needed to exit.")) return;
      try { localStorage.setItem(LOCAL_STAFF_KEY, "1"); } catch (e) {}
      applyRoleUI(); toast("Staff Mode enabled."); show("home");
    });
    $("#setForm").addEventListener("submit", e => {
      e.preventDefault();
      for (const [k] of SET) { const v = $("#s_" + k).value.trim(); state.settings[k] = (k === "openingBalance" || k === "startPage" || k === "sapId") && v !== "" && !isNaN(v) ? Number(v) : v; }
      state.settings.cvSerial = $("#s_cvSerial").checked;
      save(); toast("Settings saved."); renderMeta();
    });
    document.querySelectorAll("[data-ck]").forEach(b => b.addEventListener("click", () => {
      document.querySelectorAll("[data-ck]").forEach(x => x.setAttribute("aria-pressed", x === b)); ctForm(b.dataset.ck);
    }));
    ctForm("TI");
    $("#ctForm").addEventListener("submit", e => {
      e.preventDefault(); const kind = $("#ctForm").dataset.kind, out = {};
      $("#ctForm").querySelectorAll("[data-ct]").forEach(t => { if (t.value !== R.DEFAULT_COVER_TEXT[kind][t.dataset.ct]) out[t.dataset.ct] = t.value; });
      state.coverText[kind] = out; save(); toast(`${kind} covering template saved.`);
    });
    $("#fontFile").addEventListener("change", e => {
      const f = e.target.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { try { localStorage.setItem(FONT_KEY, rd.result); applyFont();
  if (LOGOS && LOGOS.msetcl) { const sp = $("#sbLogoPill"); if (sp) sp.innerHTML = `<img src="${LOGOS.msetcl}" alt="MAHATRANSCO">`; } toast("Handwriting font added."); } catch (err) { toast("Font too large to store on this phone."); } };
      rd.readAsDataURL(f);
    });
    $("#fontClear").addEventListener("click", () => { try { localStorage.removeItem(FONT_KEY); } catch (e) {} applyFont(); toast("Font removed."); });
    $("#backup").addEventListener("click", () => {
      const bkName = `imprest-backup-${todayText()}.json`, bkJson = JSON.stringify(state, null, 1);
      if (window.ImprestNative && window.ImprestNative.isNative()) {
        window.ImprestNative.shareTextFile(bkName, bkJson, "application/json")
          .then(() => toast("Backup ready to save / share."))
          .catch(() => toast("Could not share backup file."));
      } else {
        const blob = new Blob([bkJson], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a"); a.href = url; a.download = bkName; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    });
    // Add entries from a file without touching the current ones: {history:[batches]} go to
    // History (e.g. a closed TI that was lost), {bill:[rows]} are added to the current bills.
    $("#importAdd").addEventListener("change", e => {
      const f = e.target.files[0]; if (!f) return;
      f.text().then(t => importObject(JSON.parse(t))).catch(() => toast("That file is not an Imprest import file."));
      e.target.value = "";
    });
    $("#importPdf").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (f) importPdfDialog(f); });
    $("#restore").addEventListener("change", e => {
      const f = e.target.files[0]; if (!f) return;
      f.text().then(t => { const s = JSON.parse(t); if (!s.settings || !Array.isArray(s.bill)) throw new Error("not a backup"); state = Object.assign(structuredClone(DEFAULT), s); save(); toast("Backup restored."); show("bills"); })
        .catch(() => toast("That file is not an Imprest backup."));
    });
    $("#xlsx").addEventListener("change", e => importExcel(e.target.files[0]));
    document.querySelectorAll("[data-hist]").forEach(b => b.addEventListener("click", () => {
      const h = state.history[Number(b.dataset.hist)];
      state.bill = structuredClone(h.bill); state.settings = structuredClone(h.settings); save(); toast("Old batch opened (reprint)."); show("print");
    }));
    $("#newStation").addEventListener("click", newStationDialog);
    $("#lockNow").addEventListener("click", () => lock());
    $("#newRc").addEventListener("click", async () => {
      const pw = prompt("Current password taka:"); if (!pw) return;
      const keep = state;
      try { await saving; await unlock(pw); } catch (e) { state = keep; toast("Current password is wrong."); return; }
      state = keep; const code = await makeRecovery(pw); lastJSON = ""; save(); showRecoveryCode(code);
    });
    if ($("#syncNow")) $("#syncNow").addEventListener("click", pushNow);
    if ($("#signOut")) $("#signOut").addEventListener("click", async () => { await saving; await pushNow(); await Cloud.signOut(); lock("Signed out."); });
    bindSignature(); bindStaff();
    $("#pwForm").addEventListener("submit", async e => {
      e.preventDefault();
      const keep = state;
      if ($("#pwNew").value.length < 4) { toast("Use at least 4 characters."); return; }
      if ($("#pwNew").value !== $("#pwNew2").value) { toast("The new passwords are different."); return; }
      try { await saving; await unlock($("#pwOld").value); } catch (err) { state = keep; toast("Current password is wrong."); return; }
      state = keep; await setPassword($("#pwNew").value); toast("Password changed."); show("settings");
    });
  }
  // Signature photo -> transparent PNG (paper made see-through), max 600 px wide.
  function signatureFromFile(file) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const k = Math.min(1, 600 / img.width, 240 / img.height), w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const g = c.getContext("2d"); g.drawImage(img, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h), p = d.data;
        let x0 = w, y0 = h, x1 = -1, y1 = -1;
        for (let i = 0; i < p.length; i += 4) {
          const lum = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
          const a = lum > 200 ? 0 : lum < 120 ? 255 : Math.round((200 - lum) / 80 * 255);
          p[i + 3] = Math.min(p[i + 3], a);
          if (p[i + 3] > 40) { const x = (i / 4) % w, y = Math.floor(i / 4 / w); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
        if (x1 < 0) { rej(new Error("blank")); return; }
        g.putImageData(d, 0, 0);
        const pad = 4, cw = Math.min(w, x1 + pad) - Math.max(0, x0 - pad), ch = Math.min(h, y1 + pad) - Math.max(0, y0 - pad);
        const o = document.createElement("canvas"); o.width = cw; o.height = ch;
        o.getContext("2d").drawImage(c, Math.max(0, x0 - pad), Math.max(0, y0 - pad), cw, ch, 0, 0, cw, ch);
        res(o.toDataURL("image/png"));
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("not an image")); };
      img.src = url;
    });
  }
  function bindSignature() {
    $("#signFile").addEventListener("change", e => {
      const f = e.target.files[0]; if (!f) return;
      signatureFromFile(f).then(d => { state.settings.signature = d; save(); toast("Signature added."); show("settings"); })
        .catch(() => toast("Could not read a signature from that photo."));
    });
    if ($("#signClear")) $("#signClear").addEventListener("click", () => { delete state.settings.signature; save(); toast("Signature removed."); show("settings"); });
    if ($("#signCV")) $("#signCV").addEventListener("change", e => { state.settings.signOnCV = e.target.checked; save(); });
    if ($("#signF2")) $("#signF2").addEventListener("change", e => { state.settings.signOnForm2 = e.target.checked; save(); });
  }
  function bindStaff() {
    const f = $("#staffForm"); if (!f) return;
    let list = [], roles = {};
    const draw = () => {
      $("#staffList").innerHTML = list.length ? list.map((m, k) => {
        const r = roles[m] || "full";
        return `<div class="row" style="justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--line)">
          <span style="min-width:0;overflow-wrap:anywhere">${esc(m)}</span>
          <div class="row" style="gap:6px">
            <select data-srole="${k}" style="width:auto;padding:4px 8px;font-size:.82rem">
              <option value="full" ${r === "full" ? "selected" : ""}>AE / Addl. EE (Full)</option>
              <option value="tech" ${r === "tech" ? "selected" : ""}>Tech / VS (Restricted)</option>
            </select>
            <button type="button" class="danger" data-rm="${k}" style="padding:4px 10px">Remove</button>
          </div>
        </div>`;
      }).join("") : '<p class="hint">No staff yet.</p>';
      $("#staffList").querySelectorAll("[data-srole]").forEach(sel => sel.addEventListener("change", async () => {
        const m = list[Number(sel.dataset.srole)];
        const nextRoles = Object.assign({}, roles, { [m]: sel.value });
        try { const res = await Cloud.setStaff(list, nextRoles); list = res.list; roles = res.roles; draw(); toast(`${m}: ${sel.value === "tech" ? "Tech/VS Restricted" : "AE/Addl. EE Full Access"}`); }
        catch (err) { toast("Could not save: " + err.message); }
      }));
      $("#staffList").querySelectorAll("[data-rm]").forEach(b => b.addEventListener("click", async () => {
        const next = list.filter((_, k) => k !== Number(b.dataset.rm));
        try { const res = await Cloud.setStaff(next, roles); list = res.list; roles = res.roles; draw(); toast("Staff removed."); } catch (err) { toast("Could not save: " + err.message); }
      }));
    };
    Promise.all([Cloud.getStaff(), Cloud.getStaffRoles ? Cloud.getStaffRoles() : Promise.resolve({})])
      .then(([l, r]) => { list = l; roles = r || {}; draw(); }, () => { $("#staffList").innerHTML = '<p class="hint">Offline: staff list not loaded.</p>'; });
    f.addEventListener("submit", async e => {
      e.preventDefault();
      const m = $("#staffNew").value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { toast("Enter a valid e-mail."); return; }
      const role = $("#staffRole") ? $("#staffRole").value : "full";
      const nextRoles = Object.assign({}, roles, { [m]: role });
      try { const res = await Cloud.setStaff(list.concat(m), nextRoles); list = res.list; roles = res.roles; $("#staffNew").value = ""; draw(); toast("Staff added: " + m); }
      catch (err) { toast(err.code === "permission-denied" ? "That e-mail is already staff of another account." : "Could not save: " + err.message); }
    });
  }
  // Adds {history:[batches]} to History and {bill:[rows]} to the current bills; replaces nothing.
  function importObject(o, skipAsk) {
    const hs = Array.isArray(o.history) ? o.history.filter(h => h && Array.isArray(h.bill) && h.bill.length) : [], rows = Array.isArray(o.bill) ? o.bill : [];
    if (!hs.length && !rows.length) throw new Error("empty");
    const what = [hs.length ? `${hs.length} batch → History (${hs.map(h => h.label || h.closed || "batch").join(", ")})` : "", rows.length ? `${rows.length} entries → current bills` : ""].filter(Boolean).join(" + ");
    if (!skipAsk && !confirm(`Import: ${what}?`)) return;
    for (const h of hs) {
      const settings = Object.assign(histSettings(state.settings), h.settings || {}); delete settings.signature;
      state.history.push(Object.assign({}, h, { saved: h.saved || new Date().toISOString(), settings }));
      const pages = h.bill.map(r => Number(r.PG) || 0).filter(Boolean), top = Math.max(0, ...pages);
      if (h.closed && top) state.settings.lastPrinted = Math.max(Number(state.settings.lastPrinted) || 0, top);
      // a current entry locked on a page the imported batch used gives up that lock and moves after it
      if (h.closed) state.bill.forEach(r => { if (pages.includes(Number(r.PG))) delete r.PG; });
    }
    state.history.sort((a, b) => String(b.saved).localeCompare(String(a.saved)));
    state.bill = state.bill.concat(rows);
    save(); toast("Imported: " + what); show(hs.length ? "history" : "bills");
  }
  // Import from a PDF made by this app: read, let the user check / correct, then add.
  function importPdfDialog(file) {
    const dlg = $("#dlg");
    toast("Reading PDF…");
    file.arrayBuffer().then(buf => window.ImprestPdfImport.readPdf(buf)).then(r => {
      if (!r.rows.length) { toast("Hya PDF madhe entries sapadlya nahit (scan / photo PDF chalat nahi)."); return; }
      const cols = [["B", "Type"], ["E", "Date"], ["C", "Agency / paid to"], ["D", "₹"], ["G", "C.V. No."], ["F", "Purpose / towards"], ["PG", "Sheet"]];
      dlg.innerHTML = `<form method="dialog" id="pdfF"><h2 style="margin:0;font-size:1rem;color:var(--accent)">Import from PDF · ${esc(r.kind)}${r.purpose ? " · " + esc(r.purpose) : ""}</h2>
        <p class="hint">Tapasa aani chuk asel tar duruste kara. Sheet No. ${esc(r.sheets.join(", ") || "–")} · ${r.rows.length} entries.</p>
        <div style="overflow-x:auto"><table class="pdfT" style="border-collapse:collapse;font-size:.8rem"><tr>${cols.map(c => `<th style="text-align:left;padding:2px 4px">${c[1]}</th>`).join("")}<th></th></tr>
        ${r.rows.map((row, k) => `<tr data-k="${k}">${cols.map(([f]) => `<td style="padding:1px"><input data-f="${f}" value="${esc(row[f] ?? "")}" style="min-width:${f === "F" || f === "C" ? "160px" : f === "B" ? "84px" : "64px"};padding:3px"></td>`).join("")}<td><input type="checkbox" data-use checked title="Import" style="width:auto"></td></tr>`).join("")}</table></div>
        <label class="row"><input type="radio" name="dest" value="history" ${r.closed ? "checked" : ""} style="width:auto"> History madhe (closed ${esc(r.kind)})</label>
        <label class="row"><input type="radio" name="dest" value="current" ${r.closed ? "" : "checked"} style="width:auto"> Current bills madhe</label>
        <div class="row end"><button type="button" id="pdfNo">Cancel</button><button class="primary" type="submit">Import</button></div></form>`;
      $("#pdfNo").addEventListener("click", () => dlg.close());
      $("#pdfF").addEventListener("submit", e => {
        e.preventDefault();
        const rows = [...dlg.querySelectorAll("tr[data-k]")].filter(tr => tr.querySelector("[data-use]").checked).map(tr => {
          const o = Object.assign({}, r.rows[Number(tr.dataset.k)]);
          tr.querySelectorAll("[data-f]").forEach(inp => { const v = inp.value.trim(), f = inp.dataset.f; if (v === "") delete o[f]; else o[f] = (f === "D" || f === "PG" || (f === "G" && /^\d+$/.test(v))) ? Number(v) : v; });
          if (o.PG) o.T = o.PG; else delete o.T;
          return o;
        });
        if (!rows.length) { toast("Kahi nivadle nahi."); return; }
        if (rows.some(o => !o.E || !dateOK(o.E) || !(o.D > 0))) { toast("Pratyek entry la tarikh (24.09.2026) aani rakkam pahije."); return; }
        dlg.close();
        const toHistory = dlg.querySelector('[name=dest][value=history]').checked;
        importObject(toHistory ? { history: [{ saved: new Date().toISOString(), closed: r.kind, label: r.kind + (r.purpose ? " · " + r.purpose : "") + " (from PDF)", settings: r.sheets[0] ? { startPage: r.sheets[0] } : {}, bill: rows }] }
          : { bill: rows.map(o => { const c = Object.assign({}, o); delete c.PG; delete c.T; return c; }) }, true);
      });
      dlg.showModal();
    }).catch(err => toast("PDF vachta ala nahi: " + (err.message || err)));
  }
  function newStationDialog() {
    const dlg = $("#dlg");
    dlg.innerHTML = `<form method="dialog" id="ns"><h2 style="margin:0;font-size:1rem;color:var(--bad)">Setup new sub-station</h2>
      <p class="hint">Clears all entries and history on this phone. Download a backup first if you need it.</p>
      <label>Starting cash book page<input id="nsPage" type="number" value="1" min="1"></label>
      <label>Opening cash balance (₹)<input id="nsBal" type="number" value="0"></label>
      <div class="row end"><button type="button" id="nsNo">Cancel</button><button class="danger" type="submit">Clear and set up</button></div></form>`;
    $("#nsNo").addEventListener("click", () => dlg.close());
    $("#ns").addEventListener("submit", e => {
      e.preventDefault();
      state = structuredClone(DEFAULT);
      Object.assign(state.settings, { sapId: "", holderName: "", designation: "", signDesignation: "", signStation: "", openingBalance: Number($("#nsBal").value) || 0, startPage: Math.max(1, Number($("#nsPage").value) || 1) });
      save(); dlg.close(); toast("Ready for the new sub-station: fill in Settings."); show("settings");
    });
    dlg.showModal();
  }

  // Import Bill Entry + controls from the Excel workbook (SheetJS loaded on demand).
  function importExcel(file) {
    if (!file) return;
    const go = () => file.arrayBuffer().then(buf => {
      const wb = XLSX.read(buf, { type: "array" }), ws = wb.Sheets["Bill Entry"];
      if (!ws) throw new Error("Bill Entry sheet not found");
      const val = a => { const c = ws[a]; return c ? c.v : null; };
      const bill = [];
      for (let r = 2; r <= 500; r++) {
        if (val("B" + r) == null || String(val("B" + r)).trim() === "") break;
        const row = {};
        for (let c = 2; c <= 19; c++) {
          const L = String.fromCharCode(64 + c), cell = ws[L + r]; if (!cell || cell.v == null || cell.v === "") continue;
          row[L] = (cell.t === "n" && (L === "E" || L === "I") && /[dmy]/i.test(cell.z || "")) ? { serial: cell.v } : cell.v;
        }
        bill.push(row);
      }
      const s = state.settings;
      Object.assign(s, { openingBalance: Number(val("Y5")) || 0, startPage: Number(val("Y6")) || 1 });
      [["sapId", "AB13"], ["holderName", "AB14"], ["designation", "AB15"], ["signDesignation", "AB16"], ["signStation", "AB17"], ["station", "AB18"], ["eeOffice", "AB19"]]
        .forEach(([k, a]) => { if (val(a) != null) s[k] = val(a); });
      state.bill = bill; save(); toast(`Imported ${bill.length} entries from Excel.`); show("bills");
    }).catch(err => toast("Import failed: " + err.message));
    if (window.XLSX) go();
    else { const sc = document.createElement("script"); sc.src = "https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js"; sc.onload = go; sc.onerror = () => toast("Excel import needs internet once."); document.head.appendChild(sc); }
  }

  // ---------------------------------------------------------- History
  let hq = "", hm = "";
  const num = v => Number(v) || 0;
  function batchInfo(h) {
    const b = h.bill || [], rec = b.filter(r => U(r.B) === "EE RECEIPT"), bills = b.filter(r => U(r.B) === "BILL");
    const recv = rec.reduce((a, r) => a + num(r.D), 0), paid = bills.reduce((a, r) => a + num(r.D), 0);
    const ti = bills.filter(r => U(r.J) === "TI"), pi = bills.length - ti.length;
    const d = new Date(h.saved), ym = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
    const text = b.map(r => [r.C, r.F, r.G, r.D, r.H].join(" ")).join(" ").toLowerCase();
    return { recv, paid, ti: ti.length, pi, ym, text, month: d.toLocaleDateString("en-IN", { month: "short", year: "numeric" }) };
  }
  function viewHistory() {
    const items = state.history.map((h, k) => [h, k, batchInfo(h)]);
    const months = [...new Set(items.map(x => x[2].ym))];
    const q = hq.trim().toLowerCase();
    const shown = items.filter(([h, k, i]) => (!hm || i.ym === hm) && (!q || i.text.includes(q)));
    return `<section class="card"><h2>History (${state.history.length})</h2>
      <div class="grid" style="grid-template-columns:1fr auto"><input id="hq" placeholder="Search: vendor, C/V No., amount…" value="${esc(hq)}">
      <select id="hm" style="width:auto"><option value="">All months</option>${months.map(m => `<option ${m === hm ? "selected" : ""} value="${m}">${m}</option>`).join("")}</select></div>
      <p class="hint">"Start new bills" kelyavar juni batch ithe yete. View = fakt baghne / print.</p></section>
      ${shown.length ? shown.map(([h, k, i]) => {
        const badge = h.closed
          ? `<span class="chip pi">Closed · ${esc(h.label || h.closed)}</span>`
          : h.conflict ? `<span class="chip warn">Backup Copy</span>` : `<span class="chip">Archived</span>`;
        const balVal = (h.closed === "TI" ? 0 : num(h.settings.openingBalance)) + i.recv - i.paid;
        return `<section class="card">
        <div class="row" style="justify-content:space-between;align-items:center"><h2>${esc(i.month)}</h2>${badge}</div>
        ${h.conflict ? `<p class="hint" style="margin:0">Don phone/PC var eka veli badal zale tevha app ne thevleli <b>backup copy</b>. Hi batch close zali nahi – current bills tashich aahet. Current sarkhich asel tar Delete kara.</p>` : ""}
        <p class="hint" style="margin:0">Saved ${esc(new Date(h.saved).toLocaleDateString("en-IN"))} · from p.${esc(h.settings.startPage)} · PI ${i.pi} / TI ${i.ti}</p>
        <div class="kpis">
          <div class="kpi"><b>${money(i.recv)}</b><span>Received</span></div>
          <div class="kpi"><b>${money(i.paid)}</b><span>Paid</span></div>
          <div class="kpi"><b>${money(balVal)}</b><span>Balance</span></div>
        </div>
        ${q ? `<p class="hint">${h.bill.filter(r => [r.C, r.F, r.G, r.D, r.H].join(" ").toLowerCase().includes(q)).map(r => `• ${esc(r.G == null ? "" : "C/V " + r.G)} ${esc(r.C || r.B)} ₹${esc(r.D)}`).join("<br>")}</p>` : ""}
        ${h.bill.some(r => r.rejected) ? `<p class="hint" style="margin:2px 0"><span class="chip rej">Rejected · Auto-Refunded</span> ${h.bill.filter(r => r.rejected).map(r => `${esc(r.J)} ${esc(r.C || "")} (${money(r.D)})`).join(", ")}</p>` : ""}
        <div class="row"><button type="button" class="primary" data-hview="${k}">View / Print</button>${h.bill.some(r => U(r.B) === "BILL") ? `<button type="button" data-hrej="${k}">↩ Reject / Refund</button>` : ""}<button type="button" data-hrestore="${k}">${h.closed ? "Back to current" : "Restore…"}</button><button type="button" class="danger" data-hdel="${k}">Delete</button></div></section>`;
      }).join("")
        : `<section class="card"><p class="hint">${state.history.length ? "Kahi sapadle nahi." : "Ajun juni batch nahi."}</p></section>`}`;
  }
  function bindHistory() {
    $("#hq").addEventListener("input", e => { hq = e.target.value; const pos = e.target.selectionStart; show("history"); const i = $("#hq"); i.focus(); i.setSelectionRange(pos, pos); });
    $("#hm").addEventListener("change", e => { hm = e.target.value; show("history"); });
    document.querySelectorAll("[data-hview]").forEach(b => b.addEventListener("click", () => { viewing = Number(b.dataset.hview); show("print"); }));
    document.querySelectorAll("[data-hdel]").forEach(b => b.addEventListener("click", () => {
      if (prompt("Hi juni batch kayamchi pusli jail. Khatri asel tar DELETE type kara:") !== "DELETE") return;
      state.history.splice(Number(b.dataset.hdel), 1); save(); show("history");
    }));
    document.querySelectorAll("[data-hrestore]").forEach(b => b.addEventListener("click", () => {
      const hc = state.history[Number(b.dataset.hrestore)];
      if (hc.closed) {                     // a closed PI / TI: put its entries back next to the current ones
        if (!confirm(`${hc.label || hc.closed} parat current bills madhe aanaycha? (Sadhyachi entries tashich rahtil)`)) return;
        state.bill = state.bill.concat(structuredClone(hc.bill));
        if (hc.closed === "PI") state.settings.openingBalance = hc.settings.openingBalance;
        state.history.splice(Number(b.dataset.hrestore), 1);
        viewing = null; save(); toast("Restored to current bills."); show("bills"); return;
      }
      if (!confirm("Hi juni batch sadhyachya bills chya jagi yeil. Sadhyachi entries jatil (aadhi backup ghya). Pudhe jayche?")) return;
      const h = state.history[Number(b.dataset.hrestore)];
      state.bill = structuredClone(h.bill); state.settings = Object.assign(structuredClone(h.settings), { signature: state.settings.signature });
      viewing = null; save(); toast("Old batch restored."); show("bills");
    }));
    document.querySelectorAll("[data-hrej]").forEach(b => b.addEventListener("click", () => historyRejectDialog(Number(b.dataset.hrej))));
  }
  function historyRejectDialog(hk) {
    const h = state.history[hk]; if (!h) return;
    const bills = h.bill.map((r, idx) => [r, idx]).filter(([r]) => U(r.B) === "BILL");
    const dlg = $("#dlg");
    dlg.innerHTML = `<form method="dialog" id="hRejF">
      <h2 style="margin:0 0 6px;font-size:1rem;color:var(--accent)">Reject / Refund Bill from Closed Batch</h2>
      <p class="hint" style="margin:0 0 10px">If higher authority rejects a PI or TI bill, clicking <b>Reject &amp; Refund</b> automatically adds the amount back to the current PI Balance or creates a TI Balance refund credit.</p>
      <div class="list">${bills.map(([r, idx]) => `<div class="row" style="justify-content:space-between;align-items:center;padding:8px;border:1px solid var(--line);border-radius:8px;${r.rejected ? "background:rgba(220,38,38,.06)" : ""}">
        <div>
          <b>${esc(r.J)} · ${esc(r.C || "(no agency)")} — ${money(r.D)}</b>
          <div class="hint" style="margin:2px 0 0">${esc(r.E || "")}${r.G ? " · C.V. " + esc(r.G) : ""} · ${esc((r.F || "").slice(0, 60))}</div>
          ${r.rejected ? `<span class="chip rej">REJECTED &amp; REFUNDED (${esc(r.rejectedDate || "")})${r.rejectedReason ? ": " + esc(r.rejectedReason) : ""}</span>` : ""}
        </div>
        <button type="button" class="${r.rejected ? "" : "danger"}" data-hridx="${idx}" style="white-space:nowrap">${r.rejected ? "Undo" : "Reject &amp; Refund"}</button>
      </div>`).join("")}</div>
      <div class="row end" style="margin-top:12px"><button type="button" id="hRejClose" class="primary">Done</button></div>
    </form>`;
    $("#hRejClose").addEventListener("click", () => { dlg.close(); show("history"); });
    dlg.querySelectorAll("[data-hridx]").forEach(btn => btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.hridx), r = h.bill[idx], amt = Number(r.D) || 0, kind = U(r.J);
      if (r.rejected) {
        if (!confirm(`Undo rejection of ${kind} bill (${money(amt)}) and deduct it back from current ${kind} balance?`)) return;
        if (kind === "PI") {
          state.settings.openingBalance = round2((Number(state.settings.openingBalance) || 0) - amt);
        } else if (kind === "TI" && r.refundId) {
          state.bill = state.bill.filter(x => x.refundId !== r.refundId);
        }
        delete r.rejected; delete r.rejectedDate; delete r.rejectedReason; delete r.refundId;
        save(); toast(`Rejection undone for ${kind} bill (${money(amt)}).`); historyRejectDialog(hk);
      } else {
        const reason = prompt(`Reject ${kind} bill (${money(amt)})?\nAmount will be automatically added back to ${kind} Balance.\nOptional reason:`, "");
        if (reason === null) return;
        r.rejected = true; r.rejectedDate = todayText(); if (reason.trim()) r.rejectedReason = reason.trim();
        if (kind === "PI") {
          state.settings.openingBalance = round2((Number(state.settings.openingBalance) || 0) + amt);
          save(); toast(`PI bill rejected → ${money(amt)} added back to PI Opening Balance!`);
        } else {
          const rid = "ref_" + Date.now().toString(36);
          r.refundId = rid;
          const refRow = {
            B: "EE Receipt", J: "TI", D: amt, E: todayText(),
            F: `Refund of rejected TI bill (${r.C || ""}${r.F ? " - " + r.F : ""})`.slice(0, 140),
            M: r.M || "", S: r.S || "Other", L: "Not Applicable", isRefund: true, refundId: rid,
          };
          let at = 0; while (at < state.bill.length && isReceipt(state.bill[at])) at++;
          state.bill.splice(at, 0, refRow);
          save(); toast(`TI bill rejected → ${money(amt)} credited back to TI Balance!`);
        }
        historyRejectDialog(hk);
      }
    }));
    dlg.showModal();
  }

  // ---------------------------------------------------------- shell
  const IMP_TABS = new Set(["payment", "bills", "print"]);
  const MORE_TABS_ADMIN = new Set(["staff", "attendance", "ta", "ot", "history", "settings"]);
  const MORE_TABS_STAFF = new Set(["ot", "settings"]);
  function toggleTheme() {
    const cur = document.documentElement.getAttribute("data-theme");
    const sysDark = typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = cur === "dark" || (!cur && sysDark);
    const next = isDark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("imprest_theme", next); } catch {}
    if (window.ImprestNative && window.ImprestNative.setTheme) window.ImprestNative.setTheme(next).catch(() => {});
  }
  try {
    const th = localStorage.getItem("imprest_theme");
    if (th) {
      document.documentElement.setAttribute("data-theme", th);
      if (window.ImprestNative && window.ImprestNative.setTheme) window.ImprestNative.setTheme(th).catch(() => {});
    }
  } catch {}

  function applyRoleUI() {
    const staff = isStaffMode();
    document.body.classList.toggle("staff-mode", staff);
    document.querySelectorAll("aside.sidebar button[data-tab]").forEach(b => {
      b.hidden = staff && !STAFF_TABS.has(b.dataset.tab);
    });
    document.querySelectorAll("nav.tabs button[data-admin-only], #moreSheet button[data-admin-only]").forEach(b => { b.hidden = staff; });
    document.querySelectorAll("nav.tabs button[data-staff-nav]").forEach(b => { b.hidden = !staff; });
  }
  function show(t) {
    applyRoleUI();
    if (isStaffMode() && !STAFF_TABS.has(t)) {
      t = "home";
      toast("Restricted: Staff can only access Shift Schedule, Leaves, TA & OT Bills.");
    }
    const moreSheet = $("#moreSheet");
    if (moreSheet && moreSheet.open) moreSheet.close();
    if (t !== "print") viewing = null;
    tab = t;
    const isImp = IMP_TABS.has(t);
    const sub = $("#impSubnav");
    if (sub) {
      sub.hidden = !isImp;
      sub.querySelectorAll("button").forEach(b => { if (b.dataset.tab === t) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
    }
    const navKey = isImp ? "bills" : t;
    document.querySelectorAll("nav.tabs button[data-tab], aside.sidebar button[data-tab], #moreSheet button[data-tab]").forEach(b => {
      if (b.dataset.tab === navKey) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    const moreBtn = $("#moreTabBtn");
    if (moreBtn) {
      const inMore = isStaffMode() ? MORE_TABS_STAFF.has(navKey) : MORE_TABS_ADMIN.has(navKey);
      if (inMore) moreBtn.setAttribute("aria-current", "page"); else moreBtn.removeAttribute("aria-current");
    }
    const main = $("#main"), O = window.OfficeSuite, SA = window.ShiftAttendance, TA = window.TABill, OT = window.OTBill;
    const ctx = { state, save, show, dlg, toast, fitPages, logos: LOGOS };
    if (t === "home" && O) main.innerHTML = O.viewHome(state, controls(), money, LOGOS, isStaffMode());
    else if (t === "staff" && O) main.innerHTML = O.viewStaff(state);
    else if (t === "letters" && O) main.innerHTML = O.viewLetters(state, LOGOS);
    else if (t === "shift" && SA) main.innerHTML = SA.viewShift(state);
    else if (t === "attendance" && SA) main.innerHTML = SA.viewAttendance(state);
    else if (t === "ta" && TA) main.innerHTML = TA.viewTA(state, LOGOS);
    else if (t === "ot" && OT) main.innerHTML = OT.viewOT(state, LOGOS);
    else main.innerHTML = t === "payment" ? viewPayment() : t === "bills" ? viewBills() : t === "print" ? viewPrint() : t === "history" ? viewHistory() : viewSettings();
    main.classList.remove("tab-enter");
    void main.offsetWidth;
    main.classList.add("tab-enter");
    main.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => editDialog(Number(b.dataset.edit))));
    main.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => show(b.dataset.go)));
    if (t === "home") { /* hub buttons bound via data-go */ }
    else if (t === "staff" && O) O.bindStaff(ctx);
    else if (t === "letters" && O) O.bindLetters(ctx);
    else if (t === "shift" && SA) SA.bindShift(ctx);
    else if (t === "attendance" && SA) SA.bindAttendance(ctx);
    else if (t === "ta" && TA) TA.bindTA(ctx);
    else if (t === "ot" && OT) OT.bindOT(ctx);
    else if (t === "payment") bindPayment(); else if (t === "bills") bindBills(); else if (t === "print") bindPrint(); else if (t === "history") bindHistory(); else bindSettings();
    if (["shift", "attendance", "ta", "ot"].includes(t)) {
      const pa = main.querySelector("#printArea");
      if (pa && !main.querySelector(".preview-toggle")) {
        const count = pa.querySelectorAll(".pagebox").length || 1;
        const lbl = t === "ta" ? `A4 Preview (${count} page${count === 1 ? "" : "s"})` : `A4 Landscape Preview (${count} page${count === 1 ? "" : "s"})`;
        const isMobile = typeof window !== "undefined" && window.innerWidth < 920;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "preview-toggle noprint";
        const renderBtn = open => {
          btn.setAttribute("aria-expanded", String(open));
          btn.innerHTML = `<span>📄 ${lbl}</span><span class="pt-pill">${open ? "Hide" : "Show"}</span>`;
        };
        if (isMobile) pa.classList.add("m-fold");
        renderBtn(!isMobile);
        btn.addEventListener("click", () => {
          const open = pa.classList.toggle("m-fold") === false;
          renderBtn(open);
          if (open) fitPages();
        });
        pa.parentNode.insertBefore(btn, pa);
      }
    }
    renderMeta(); window.scrollTo(0, 0);
  }
  document.querySelectorAll("nav.tabs button[data-tab], aside.sidebar button[data-tab], #impSubnav button, #moreSheet button[data-tab]").forEach(b => b.addEventListener("click", () => show(b.dataset.tab)));
  const moreTabBtn = $("#moreTabBtn"), moreSheetEl = $("#moreSheet"), moreClose = $("#moreClose");
  if (moreTabBtn && moreSheetEl) {
    moreTabBtn.addEventListener("click", () => { applyRoleUI(); moreSheetEl.showModal(); });
    if (moreClose) moreClose.addEventListener("click", () => moreSheetEl.close());
    moreSheetEl.addEventListener("click", e => { if (e.target === moreSheetEl) moreSheetEl.close(); });
  }
  window.addEventListener("resize", fitPages);
  applyFont();
  try { applyPaper(); } catch {}
  if ("serviceWorker" in navigator && location.protocol === "https:" && !(window.ImprestNative && window.ImprestNative.isNative())) navigator.serviceWorker.register("sw.js").catch(() => {});
  $("#lockBtn").addEventListener("click", () => lock());
  $("#sbLockBtn") && $("#sbLockBtn").addEventListener("click", () => lock());
  $("#themeBtn") && $("#themeBtn").addEventListener("click", toggleTheme);
  $("#sbThemeBtn") && $("#sbThemeBtn").addEventListener("click", toggleTheme);
  lockScreen();
  window.ImprestApp = { get state() { return state; }, set state(s) { if (cryptoKey) { state = s; save(); show(tab); } }, show: t => { if (cryptoKey) show(t); } };
})();
