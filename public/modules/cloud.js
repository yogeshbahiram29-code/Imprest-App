/* Google login + sync through Firebase (Auth + Firestore).
 * Only the already-encrypted record {salt, iv, data, t} is uploaded, to
 * users/{uid}; the password never leaves the phone, so Google cannot read the
 * entries either. Without firebase-config.js values the app stays local-only.
 *
 * Staff: the owner lists staff e-mails (users/{uid}.staff, max 10) and a
 * pointer staff/{email} = {owner}. A staff member who signs in with that
 * Google account works on the owner's record (same app password). */
(function () {
  "use strict";
  const cfg = typeof IMPREST_FIREBASE !== "undefined" ? IMPREST_FIREBASE : null;
  const enabled = !!(cfg && window.firebase);
  const MAX_STAFF = 10;
  let auth = null, db = null, ws = null;          // ws = {uid, role: "owner"|"staff", ownerEmail}
  if (enabled) {
    // On Firebase Hosting use this site as authDomain (same-origin /__/auth/handler):
    // sign-in by redirect then works in phones, the Android app and storage-partitioned browsers.
    const h = location.hostname;
    if (!firebase.apps.length) firebase.initializeApp(/\.(web\.app|firebaseapp\.com)$/.test(h) ? Object.assign({}, cfg, { authDomain: h }) : cfg);
    auth = firebase.auth(); db = firebase.firestore();
    auth.onAuthStateChanged(() => { ws = null; });
  }
  const mail = () => String(auth.currentUser.email || "").trim().toLowerCase();
  const own = () => db.collection("users").doc(auth.currentUser.uid);
  const doc = () => db.collection("users").doc(ws ? ws.uid : auth.currentUser.uid);
  // Which record this account works on: its own, or the owner's that lists it as staff.
  async function workspace() {
    if (ws && ws.forUid === auth.currentUser.uid) return ws;
    const me = { uid: auth.currentUser.uid, role: "owner", forUid: auth.currentUser.uid };
    try {
      const p = await db.collection("staff").doc(mail()).get();
      const owner = p.exists ? p.data().owner : null;
      if (owner && owner !== me.uid) {
        const o = await db.collection("users").doc(owner).get();   // allowed only if the owner really lists us
        const pData = p.data() || {};
        const oData = o.exists ? o.data() : {};
        const rolesMap = oData.staffRoles || {};
        const access = pData.access || rolesMap[mail()] || "full";
        ws = { uid: owner, role: "staff", access, forUid: me.uid, ownerEmail: oData.ownerEmail || oData.email || "" };
        return ws;
      }
    } catch (e) { if (e.code === "unavailable") throw e; /* not staff (or removed) */ }
    ws = me; return ws;
  }
  window.ImprestCloud = {
    enabled, MAX_STAFF,
    // Error from a finished redirect sign-in (if any), so the sign-in screen can show it.
    redirectError() {
      const native = window.ImprestNative && window.ImprestNative.isNative && window.ImprestNative.isNative();
      return enabled && !native ? auth.getRedirectResult().then(() => null, e => e) : Promise.resolve(null);
    },
    ready() { return enabled ? new Promise(res => { const off = auth.onAuthStateChanged(u => { off(); res(u); }); }) : Promise.resolve(null); },
    get user() { return enabled ? auth.currentUser : null; },
    get workspace() { return ws; },
    workspaceFor: workspace,
    async signIn() {
      if (window.ImprestNative && window.ImprestNative.isNative && window.ImprestNative.isNative() && window.ImprestNative.signInWithGoogle) {
        const res = await window.ImprestNative.signInWithGoogle();
        if (!res || !res.idToken) return null;
        const cred = res.accessToken
          ? firebase.auth.GoogleAuthProvider.credential(res.idToken, res.accessToken)
          : firebase.auth.GoogleAuthProvider.credential(res.idToken);
        await auth.signInWithCredential(cred);
        return auth.currentUser;
      }
      const p = new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account" });
      // Web on phones: popups are unreliable there, use a full-page redirect.
      const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || matchMedia("(display-mode: standalone)").matches;
      if (mobile) { await auth.signInWithRedirect(p); return null; }
      try { await auth.signInWithPopup(p); }
      catch (e) {
        if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment" || e.code === "auth/cancelled-popup-request") { await auth.signInWithRedirect(p); return null; }
        throw e;
      }
      return auth.currentUser;
    },
    async signOut() {
      ws = null;
      if (window.ImprestNative && window.ImprestNative.isNative && window.ImprestNative.isNative() && window.ImprestNative.signOut) {
        await window.ImprestNative.signOut().catch(() => {});
      }
      if (enabled) await auth.signOut();
    },
    async pull() { await workspace(); const s = await doc().get(); return s.exists ? s.data().rec || null : null; },
    async info() { await workspace(); const s = await doc().get(); return s.exists ? s.data() : {}; },
    async remove() { await workspace(); if (ws.role !== "owner") throw new Error("Only the owner can erase the cloud copy."); await doc().delete(); },
    // Saves rec unless someone else saved a newer copy since `baseT`; then returns that copy instead.
    async push(rec, baseT) {
      await workspace();
      const ref = doc(), who = mail();
      return db.runTransaction(async tx => {
        const s = await tx.get(ref), cur = s.exists ? s.data().rec : null;
        if (cur && baseT != null && (cur.t || 0) > baseT && cur.t !== rec.t) return { conflict: cur, by: s.data().email || "" };
        const data = { rec, email: who, updated: firebase.firestore.FieldValue.serverTimestamp() };
        if (ws.role === "owner") data.ownerEmail = who;
        tx.set(ref, data, { merge: true });
        return { ok: true };
      });
    },
    // Live updates of the shared record (other staff / devices).
    watch(cb) { return doc().onSnapshot(s => { if (s.exists && !s.metadata.hasPendingWrites) cb(s.data().rec || null, s.data().email || ""); }, () => {}); },
    async getStaff() { const s = await own().get(); return (s.exists && s.data().staff) || []; },
    async getStaffRoles() { const s = await own().get(); return (s.exists && s.data().staffRoles) || {}; },
    async setStaff(list, rolesMap) {
      const clean = [...new Set(list.map(e => String(e).trim().toLowerCase()).filter(Boolean))];
      if (clean.length > MAX_STAFF) throw new Error(`At most ${MAX_STAFF} staff.`);
      if (clean.includes(mail())) throw new Error("Your own e-mail cannot be staff.");
      const s = await own().get();
      const prevRoles = (s.exists && s.data().staffRoles) || {};
      const nextRoles = {};
      for (const e of clean) nextRoles[e] = (rolesMap && rolesMap[e]) || prevRoles[e] || "full";
      const before = (s.exists && s.data().staff) || [], uid = auth.currentUser.uid, b = db.batch();
      b.set(own(), { staff: clean, staffRoles: nextRoles, ownerEmail: mail() }, { merge: true });
      for (const e of clean) b.set(db.collection("staff").doc(e), { owner: uid, access: nextRoles[e], added: firebase.firestore.FieldValue.serverTimestamp() });
      for (const e of before) if (!clean.includes(e)) b.delete(db.collection("staff").doc(e));
      await b.commit();
      return { list: clean, roles: nextRoles };
    },
  };
})();
