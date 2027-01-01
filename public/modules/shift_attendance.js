/* MSETCL Office Suite — Phase 3: Monthly Shift Schedule + Staff Attendance + Outsource Attendance.
 * Exact A4 Landscape printable MSETCL registers synced with Staff Master.
 */
(function (root) {
  "use strict";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function printLandscape(jobName) {
    if (window.ImprestNative && window.ImprestNative.isNative && window.ImprestNative.isNative() && window.ImprestPrint) {
      const doc = window.ImprestPrint.collectCurrentPrintDocument(jobName, "landscape");
      window.ImprestNative.printHtml(doc.html, doc.jobName, "landscape", doc.paperSize).catch(err => {
        console.error("Native landscape print failed:", err);
      });
      return;
    }
    let st = document.getElementById("dynLandPage");
    if (!st) { st = document.createElement("style"); st.id = "dynLandPage"; document.head.appendChild(st); }
    st.textContent = "@page { size: A4 landscape; margin: 5mm 6mm; }";
    const cleanup = () => { if (st && st.parentNode) st.remove(); window.removeEventListener("afterprint", cleanup); };
    window.addEventListener("afterprint", cleanup);
    window.print();
  }
  const DAYS_SHORT = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const MONTHS_MR = ["जानेवारी", "फेब्रुवारी", "मार्च", "एप्रिल", "मे", "जून", "जुलै", "ऑगस्ट", "सप्टेंबर", "ऑक्टोबर", "नोव्हेंबर", "डिसेंबर"];

  function curYM() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  }
  function daysInYM(ym) {
    const [y, m] = ym.split("-").map(Number);
    const n = new Date(y, m, 0).getDate();
    const out = [];
    for (let d = 1; d <= n; d++) out.push({ d, dow: DAYS_SHORT[new Date(y, m - 1, d).getDay()] });
    return { y, m, n, days: out, labelEn: `${MONTHS_EN[m - 1]} ${y}`, labelMr: `${MONTHS_MR[m - 1]} ${y}` };
  }
  function ensureStore(state) {
    if (!state.office || typeof state.office !== "object") state.office = {};
    if (!Array.isArray(state.office.staff)) state.office.staff = [];
    if (!state.office.shifts) state.office.shifts = {};
    if (!state.office.staffAtt) state.office.staffAtt = {};
    if (!state.office.osAtt) state.office.osAtt = {};
    return state.office;
  }

  let selYM = curYM();
  let shiftGroup = "Technician"; // Technician | Vidyut Sahayak | Assistant Engineer
  let attTab = "staff";          // staff | os

  const SHIFT_GROUPS = ["Technician", "Vidyut Sahayak", "Assistant Engineer"];
  const SHIFT_CYCLE = ["", "A", "B", "C", "G", "O"];
  const LEAVE_CYCLE = ["", "CL", "PH", "EL", "HPL", "EOL"];
  const OS_CYCLE = ["P", "O", "A", "L", ""];

  // Distinct high-contrast tinted backgrounds (works cleanly in both Light & Dark themes)
  const EMP_COLORS = [
    { bg: "rgba(14, 165, 233, 0.15)", bd: "#0284c7" },  // Sky
    { bg: "rgba(16, 185, 129, 0.15)", bd: "#059669" },  // Emerald
    { bg: "rgba(245, 158, 11, 0.16)", bd: "#d97706" },  // Amber
    { bg: "rgba(139, 92, 246, 0.15)", bd: "#7c3aed" },  // Violet
    { bg: "rgba(244, 63, 94, 0.14)",  bd: "#e11d48" },  // Rose
    { bg: "rgba(20, 184, 166, 0.15)", bd: "#0d9488" },  // Teal
    { bg: "rgba(249, 115, 22, 0.15)", bd: "#ea580c" },  // Orange
    { bg: "rgba(99, 102, 241, 0.15)", bd: "#4f46e5" },  // Indigo
    { bg: "rgba(132, 204, 22, 0.16)", bd: "#65a30d" },  // Lime
    { bg: "rgba(217, 70, 239, 0.14)", bd: "#c026d3" }   // Fuchsia
  ];
  function empBgStyle(idx) {
    const c = EMP_COLORS[idx % EMP_COLORS.length];
    return `background:linear-gradient(${c.bg},${c.bg}),var(--panel);border-left:4px solid ${c.bd};`;
  }

  function normName(s) {
    return String(s || "")
      .replace(/\([^)]*\)/g, " ")
      .replace(/\b(shri|smt|mr|mrs|ms|dr|ku|sou)\.?\s*/gi, "")
      .replace(/(श्री|सौ|कु)\.?\s*/g, "")
      .replace(/[.,_-]+/g, " ")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  }
  function namesMatch(a, b) {
    const na = normName(a), nb = normName(b);
    if (!na || !nb) return false;
    if (na === nb || na.includes(nb) || nb.includes(na)) return true;
    const wa = na.split(" ").filter(w => w.length >= 3);
    const wb = nb.split(" ").filter(w => w.length >= 3);
    if (!wa.length || !wb.length) return false;
    const common = wa.filter(w => wb.includes(w));
    return common.length >= 2 || (wa.length === 1 && wb.includes(wa[0])) || (wb.length === 1 && wa.includes(wb[0]));
  }
  function findMatchingShiftRow(attRow, allSh, staffList) {
    if (!allSh.length) return null;
    // 1. Direct staffId match
    if (attRow.staffId) {
      const byId = allSh.find(x => x.staffId && x.staffId === attRow.staffId);
      if (byId) return byId;
    }
    // 2. Cross-reference Staff Master (bridges Marathi Attendance name <-> English Shift name for Addl. EE, AE, Tech, VS)
    const sapClean = String(attRow.sap || "").trim();
    const st = (staffList || []).find(s =>
      (attRow.staffId && s.id === attRow.staffId) ||
      (sapClean && s.sapId && String(s.sapId).trim() === sapClean) ||
      namesMatch(attRow.name, s.nameMarathi) ||
      namesMatch(attRow.name, s.name)
    );
    if (st) {
      const byStId = allSh.find(x => x.staffId && x.staffId === st.id);
      if (byStId) return byStId;
      const byStName = allSh.find(x => namesMatch(x.name, st.name) || namesMatch(x.name, st.nameMarathi));
      if (byStName) return byStName;
    }
    // 3. Fallback normalized name match (ignoring honorifics like श्री./सौ./Mr.)
    return allSh.find(x => namesMatch(x.name, attRow.name)) || null;
  }

  function getShiftMonth(state, ym) {
    const off = ensureStore(state);
    if (!off.shifts[ym]) off.shifts[ym] = { Technician: [], "Vidyut Sahayak": [], "Assistant Engineer": [] };
    for (const g of SHIFT_GROUPS) if (!Array.isArray(off.shifts[ym][g])) off.shifts[ym][g] = [];
    return off.shifts[ym];
  }

  const ROT_ORDER = ["A", "C", "B"]; // A = Night (00-08), C = Evening (16-24), B = Morning (08-16)
  function fillEmployeeShift(r, info) {
    if (r.pattern === "manual") { r.shift = r.shift || {}; return; }
    r.shift = {};
    const offDow = r.offDay || "SUN";
    const startDuty = r.startShift || "A";
    const pattern = r.pattern || "rot"; // "rot" (A->C->B) | "reliever" (3G + 3 A/C/B) | "gen" (G only)

    if (pattern === "gen") {
      info.days.forEach(x => { r.shift[x.d] = x.dow === offDow ? "O" : "G"; });
      return;
    }

    let curIdx = Math.max(0, ROT_ORDER.indexOf(startDuty));
    if (pattern === "reliever") {
      // Reliever pattern (exact MSETCL 4th-man pattern):
      // Before first Weekly Off: works startDuty (or G if >3 days before off);
      // After every Weekly Off: 3 days G, then 3 days next shift in A -> C -> B!
      let seenOff = false, sinceOff = 0;
      info.days.forEach(x => {
        if (x.dow === offDow) {
          r.shift[x.d] = "O";
          if (seenOff || x.d > 1) curIdx = (curIdx + 1) % 3;
          seenOff = true; sinceOff = 0;
        } else if (!seenOff) {
          r.shift[x.d] = startDuty;
        } else {
          sinceOff++;
          r.shift[x.d] = sinceOff <= 3 ? "G" : ROT_ORDER[curIdx];
        }
      });
      return;
    }

    // Standard Substation Shift Rotation: works startDuty until Weekly Off, then rotates A -> C -> B after every O!
    let workedBeforeOff = false;
    info.days.forEach(x => {
      if (x.dow === offDow) {
        r.shift[x.d] = "O";
        if (workedBeforeOff) curIdx = (curIdx + 1) % 3;
        workedBeforeOff = false;
      } else {
        r.shift[x.d] = ROT_ORDER[curIdx];
        workedBeforeOff = true;
      }
    });
  }
  function computeNextStartShift(prevRow, prevInfo) {
    const pat = prevRow.pattern || "rot";
    const sh = prevRow.shift || {};
    const lastDayVal = String(sh[prevInfo.n] || "").trim().toUpperCase();
    const endedOnOff = lastDayVal === "O";

    // Inspect actual final days (including any manual edits)
    let lastDuty = "";
    let lastRotDuty = "";
    for (let d = prevInfo.n; d >= 1; d--) {
      const v = String(sh[d] || "").trim().toUpperCase();
      if (!lastDuty && (v === "A" || v === "B" || v === "C" || v === "G")) lastDuty = v;
      if (!lastRotDuty && (v === "A" || v === "B" || v === "C")) { lastRotDuty = v; break; }
    }

    if (pat === "gen") {
      // Respect explicit manual shift edit if user switched a General employee to A/B/C at month end
      if (lastRotDuty && lastDuty === lastRotDuty) {
        const idx = ROT_ORDER.indexOf(lastRotDuty);
        return endedOnOff ? ROT_ORDER[(idx + 1) % 3] : ROT_ORDER[idx];
      }
      return "G";
    }

    const effective = lastRotDuty || (lastDuty === "G" ? "G" : String(prevRow.startShift || "A").toUpperCase());
    if (effective === "G") return "G";
    const idx = ROT_ORDER.indexOf(effective);
    if (idx < 0) return prevRow.startShift || "A";
    return endedOnOff ? ROT_ORDER[(idx + 1) % 3] : ROT_ORDER[idx];
  }

  function isSameShiftEmployee(a, b) {
    if (a.staffId && b.staffId && a.staffId === b.staffId) return true;
    const na = normName(a.name), nb = normName(b.name);
    return !!(na && nb && na === nb);
  }

  function inferShiftGroupFromStaff(st) {
    const d = `${st.designation || ""} ${st.designationMarathi || ""}`;
    if (/\b(ae|aee|ee|addl|asst\.?\s*eng|engineer)\b|अभियंता/i.test(d)) return "Assistant Engineer";
    if (/\bvs\b|vidyut\s*sahayak|विद्युत\s*सहा/i.test(d)) return "Vidyut Sahayak";
    return "Technician";
  }

  function buildNextMonthRow(pr, prevInfo, targetInfo) {
    const nextStart = computeNextStartShift(pr, prevInfo);
    const rawPat = pr.pattern || "rot";
    let nextPat = rawPat;
    if (rawPat === "manual") {
      nextPat = nextStart === "G" ? "gen" : "rot";
    } else if (rawPat === "gen" && nextStart !== "G") {
      nextPat = "rot";
    } else if (nextPat === "rot" && nextStart === "G") {
      nextPat = "gen";
    }
    const nr = {
      staffId: pr.staffId,
      name: pr.name,
      category: pr.category || "Regular",
      offDay: pr.offDay || "SAT",
      startShift: nextStart,
      pattern: nextPat,
      shift: {},
      leave: {},
      ot: {}
    };
    fillEmployeeShift(nr, targetInfo);
    return nr;
  }

  function addMonths(ym, delta) {
    const [y, m] = String(ym).split("-").map(Number);
    const idx = y * 12 + (m - 1) + delta;
    return Math.floor(idx / 12) + "-" + String((idx % 12) + 1).padStart(2, "0");
  }
  function empKey(r) {
    if (!r) return "";
    if (r.staffId) return "id:" + String(r.staffId);
    const nm = normName(r.name);
    return nm ? "nm:" + nm : "";
  }
  function isRemovedInMonth(sm, r) {
    const k = empKey(r);
    return !!(k && sm && Array.isArray(sm._removed) && sm._removed.includes(k));
  }
  function markRemoved(sm, r) {
    const k = empKey(r);
    if (!k || !sm) return;
    if (!Array.isArray(sm._removed)) sm._removed = [];
    if (!sm._removed.includes(k)) sm._removed.push(k);
  }
  function unmarkRemoved(sm, r) {
    const k = empKey(r);
    if (!k || !sm || !Array.isArray(sm._removed)) return;
    sm._removed = sm._removed.filter(x => x !== k);
  }

  /**
   * Steps an employee's row forward month-by-month from srcYM to targetYM
   * so skipped months (e.g. 2026-10 -> 2027-01) rotate accurately.
   */
  function stepRowToMonth(srcRow, srcYM, targetYM) {
    if (!srcYM || targetYM <= srcYM) return srcRow;
    let curRow = srcRow;
    let curYM = srcYM;
    let guard = 0;
    while (curYM < targetYM && guard++ < 120) {
      const nxtYM = addMonths(curYM, 1);
      curRow = buildNextMonthRow(curRow, daysInYM(curYM), daysInYM(nxtYM));
      curYM = nxtYM;
    }
    return curRow;
  }

  /**
   * Carries forward ALL missing employees across ALL 3 shift groups (Technician,
   * Vidyut Sahayak, Assistant Engineer) from the latest previous month that has
   * rows for each respective group — even if another group or 1 row already exists.
   * Skips employees explicitly deleted from targetYM unless opts.includeRemoved is true.
   */
  function carryForwardMissing(state, targetYM, opts) {
    const off = ensureStore(state);
    const sm = getShiftMonth(state, targetYM);
    const includeRemoved = !!(opts && opts.includeRemoved);
    if (includeRemoved && Array.isArray(sm._removed)) sm._removed = [];
    let added = 0;

    SHIFT_GROUPS.forEach(g => {
      const prevMonthsForGroup = Object.keys(off.shifts)
        .filter(ym => ym < targetYM && off.shifts[ym] && Array.isArray(off.shifts[ym][g]) && off.shifts[ym][g].length > 0)
        .sort();
      if (!prevMonthsForGroup.length) return;
      const prevYM = prevMonthsForGroup[prevMonthsForGroup.length - 1];
      const srcRows = off.shifts[prevYM][g] || [];

      srcRows.forEach(pr => {
        if (!String(pr.name || "").trim() && !pr.staffId) return;
        if (!includeRemoved && isRemovedInMonth(sm, pr)) return;
        if (sm[g].some(existing => isSameShiftEmployee(pr, existing))) return;
        sm[g].push(stepRowToMonth(pr, prevYM, targetYM));
        added++;
      });
    });

    return added;
  }

  function autoCarryForwardMonth(state, targetYM) {
    return carryForwardMissing(state, targetYM) > 0;
  }

  /**
   * Propagates any manual change (offDay, startShift, pattern, category, name,
   * or shift cell edit) for a single employee from `fromYM` into ALL existing
   * upcoming months (`ym > fromYM`), preserving each future month's leave & OT.
   * Returns the number of future months updated.
   */
  function propagateEmployeeForward(state, group, fromYM, empRow) {
    if (!empRow) return 0;
    const off = ensureStore(state);
    const futureMonths = Object.keys(off.shifts)
      .filter(ym => /^\d{4}-\d{2}$/.test(ym) && ym > fromYM)
      .sort();
    if (!futureMonths.length) return 0;

    let curRow = empRow;
    let curYM = fromYM;
    let updatedMonths = 0;

    futureMonths.forEach(futYM => {
      const futSM = getShiftMonth(state, futYM);
      if (isRemovedInMonth(futSM, empRow)) return;
      const futRows = futSM[group];
      const nextRow = stepRowToMonth(curRow, curYM, futYM);
      const fi = futRows.findIndex(existing => isSameShiftEmployee(empRow, existing));
      if (fi >= 0) {
        const keepLeave = futRows[fi].leave || {};
        const keepOt = futRows[fi].ot || {};
        futRows[fi] = Object.assign({}, nextRow, { leave: keepLeave, ot: keepOt });
        curRow = futRows[fi];
      } else {
        futRows.push(nextRow);
        curRow = nextRow;
      }
      curYM = futYM;
      updatedMonths++;
    });

    return updatedMonths;
  }

  function propagateGroupForward(state, group, fromYM) {
    const sm = getShiftMonth(state, fromYM);
    const rows = sm[group] || [];
    let maxUpdated = 0;
    rows.forEach(r => {
      const n = propagateEmployeeForward(state, group, fromYM, r);
      if (n > maxUpdated) maxUpdated = n;
    });
    return maxUpdated;
  }

  let pendingAutoAdded = 0;
  let pendingAutoYM = "";

  function loadMissingFromStaffMaster(state, targetYM) {
    const off = ensureStore(state);
    const sm = getShiftMonth(state, targetYM);
    const active = off.staff.filter(s => s.status !== "Relieved");
    let loaded = 0;
    const allExisting = () => [...sm.Technician, ...sm["Vidyut Sahayak"], ...sm["Assistant Engineer"]];
    active.forEach(st => {
      const g = inferShiftGroupFromStaff(st);
      const candidate = { staffId: st.id, name: st.name + (st.designation ? ` (${st.designation})` : "") };
      if (allExisting().some(ex => isSameShiftEmployee(candidate, ex))) return;
      sm[g].push({
        staffId: st.id,
        category: st.category === "Outsource" ? "Outsource" : "Regular",
        offDay: "",
        startShift: g === "Assistant Engineer" ? "G" : "",
        pattern: g === "Assistant Engineer" ? "gen" : "",
        name: candidate.name,
        shift: {},
        leave: {},
        ot: {}
      });
      loaded++;
    });
    return loaded;
  }

  function autoFillRotation(rows, info) {
    const defaultOffs = ["SAT", "SUN", "MON", "TUE", "WED", "THU", "FRI"];
    const defaultStarts = ["A", "C", "C", "B"];
    rows.forEach((r, idx) => {
      if (!r.offDay) r.offDay = defaultOffs[idx % defaultOffs.length];
      if (!r.startShift) r.startShift = defaultStarts[idx % defaultStarts.length];
      if (!r.pattern) r.pattern = (idx === 3) ? "reliever" : "rot";
      fillEmployeeShift(r, info);
    });
  }

  function shiftPrintPageHTML(groupName, rows, info) {
    const title = groupName === "Assistant Engineer" ? "ASSISTANT ENGINEER Shift Schedule"
      : groupName === "Vidyut Sahayak" ? "Vidyut Sahayak Shift Schedule"
      : "Technician Shift Schedule";
    const dayH = info.days.map(x => `<th>${x.d}</th>`).join("");
    const dowH = info.days.map(x => `<th class="${x.dow === "SUN" ? "sun" : ""}">${x.dow}</th>`).join("");
    const body = rows.length ? rows.map((r, i) => {
      const mk = (obj, cls = "") => info.days.map(x => `<td class="${cls} ${obj && obj[x.d] === "O" ? "off" : ""}">${esc((obj && obj[x.d]) || "")}</td>`).join("");
      return `<tr><td rowspan="3">${i + 1}</td><td rowspan="3" class="nm">${esc(r.name)}</td><td class="lbl">Leave</td>${mk(r.leave)}</tr>
        <tr><td class="lbl"><b>Shift</b></td>${mk(r.shift, "sh")}</tr>
        <tr><td class="lbl">OT</td>${mk(r.ot)}</tr>`;
    }).join("") : `<tr><td colspan="${info.n + 3}">No staff added for ${esc(groupName)}</td></tr>`;

    return `<section class="page landscape" style="width:11.69in;height:8.27in">
      <div class="regwrap">
        <div class="reghdr">
          <b>MAHARASHTRA STATE ELECTRICITY TRANSMISSION CO. LTD.</b><br>
          Name of Sub-Station: 220/132 kV Sub-Station, Walchandnagar<br>
          <u>${esc(title)} for the Month of ${esc(info.labelEn)}</u>
        </div>
        <table class="regtbl shifttbl">
          <thead>
            <tr><th rowspan="2" style="width:24px">Sr.</th><th rowspan="2" style="width:135px">Name of Employee</th><th rowspan="2" style="width:36px">Type</th>${dayH}</tr>
            <tr>${dowH}</tr>
          </thead>
          <tbody>${body}</tbody>
        </table>
        <div class="regfoot">
          <table class="legtbl"><tr><th>Shift</th><th>Time</th><th>Shift</th><th>Time</th></tr>
            <tr><td><b>A</b></td><td>00:00 To 08:00</td><td><b>C</b></td><td>16:00 To 24:00</td></tr>
            <tr><td><b>B</b></td><td>08:00 To 16:00</td><td><b>G</b></td><td>09:00–13:00 / 14:00–18:00 · <b>O</b> = Off</td></tr>
          </table>
          <div class="regsig"><b>Additional Executive Engineer</b><br>220/132 kV Sub-Station, Walchandnagar</div>
        </div>
      </div></section>`;
  }

  // ---------------------------------------------------------- Shift Schedule View
  function viewShift(state) {
    const info = daysInYM(selYM);
    const autoAdded = carryForwardMissing(state, selYM);
    if (autoAdded > 0) {
      pendingAutoAdded += autoAdded;
      pendingAutoYM = selYM;
    }
    const sm = getShiftMonth(state, selYM);
    const rows = sm[shiftGroup];
    const activeStaff = ensureStore(state).staff.filter(s => s.status !== "Relieved");
    const printAllHtml = SHIFT_GROUPS.filter(g => sm[g].length).map(g =>
      `<div class="pagebox landbox" data-group="shift">${shiftPrintPageHTML(g, sm[g], info)}</div>`
    ).join("") || `<div class="pagebox landbox" data-group="shift">${shiftPrintPageHTML(shiftGroup, rows, info)}</div>`;

    return `<section class="card noprint">
      <div class="sec-toolbar">
        <label class="inline-lbl"><span>Month</span><input type="month" id="shYM" value="${esc(selYM)}"></label>
        <button type="button" class="primary" id="shPrint">⎙ Print PDF</button>
      </div>
      <div class="seg" role="group">${SHIFT_GROUPS.map(g => {
        const lbl = g === "Assistant Engineer" ? "Addl. EE / AE" : g === "Vidyut Sahayak" ? "VS" : "Tech";
        return `<button type="button" data-shg="${esc(g)}" aria-pressed="${shiftGroup === g}">${esc(lbl)} (${sm[g].length})</button>`;
      }).join("")}</div>
      <div class="action-strip cols-2">
        <button type="button" id="shAutoFill">⚡ Auto-Fill</button>
        <button type="button" id="shAddRow">+ Add Row</button>
      </div>
      ${activeStaff.length ? `<select id="shPickStaff"><option value="">+ Add from Staff Master…</option>${activeStaff.map(s => `<option value="${esc(s.id)}">${esc(s.name)}${s.designation ? " (" + esc(s.designation) + ")" : ""} [${esc(s.category || "Regular")}]</option>`).join("")}</select>` : ""}
      <p class="hint" style="margin:0">Tap cells to cycle A / B / C / G / O or leaves. Any change auto-continues to upcoming months.</p>
      <div class="sticky-col-wrap">
        <table class="edtbl">
          <thead><tr><th>Employee</th><th>Row</th>${info.days.map(x => `<th class="${x.dow === "SUN" ? "sun" : ""}">${x.d}<br><small>${x.dow[0]}</small></th>`).join("")}<th></th></tr></thead>
          <tbody>${rows.length ? rows.map((r, ri) => `
            <tr><td rowspan="3" class="sticky-col sh-emp-cell" style="${empBgStyle(ri)}">
                <input class="tint-name" data-shname="${ri}" value="${esc(r.name)}" title="${esc(r.name)}" style="font-size:.74rem">
                <div class="sh-ctl-grid">
                  <select data-shcat="${ri}" title="Category"><option value="Regular" ${r.category !== "Outsource" ? "selected" : ""}>Reg</option><option value="Outsource" ${r.category === "Outsource" ? "selected" : ""}>OS</option></select>
                  <select data-shoff="${ri}" title="Weekly Off Day">${DAYS_SHORT.map(dw => `<option value="${dw}" ${(r.offDay || "SAT") === dw ? "selected" : ""}>${dw}</option>`).join("")}</select>
                  <select data-shstart="${ri}" title="Starting Duty">${["A","B","C","G"].map(s => `<option value="${s}" ${(r.startShift || "A") === s ? "selected" : ""}>${s === "A" ? "A (Night)" : s === "B" ? "B (Morn)" : s === "C" ? "C (Eve)" : "G (Gen)"}</option>`).join("")}</select>
                  <select data-shpat="${ri}" title="Shift Pattern">
                    <option value="rot" ${(r.pattern || "rot") === "rot" ? "selected" : ""}>A→C→B</option>
                    <option value="reliever" ${r.pattern === "reliever" ? "selected" : ""}>Reliever</option>
                    <option value="gen" ${r.pattern === "gen" ? "selected" : ""}>General</option>
                    <option value="manual" ${r.pattern === "manual" ? "selected" : ""}>Manual</option>
                  </select>
                </div>
              </td>
              <td><small><b>Lv</b></small></td>${info.days.map(x => `<td><button type="button" class="cellbtn lv-${esc((r.leave && r.leave[x.d]) || "")}" data-shlv="${ri}:${x.d}" title="Click: CL / PH / EL / HPL / EOL">${esc((r.leave && r.leave[x.d]) || "·")}</button></td>`).join("")}
              <td rowspan="3"><button type="button" class="danger row-del-btn" data-shdel="${ri}" aria-label="Remove row">✕</button></td></tr>
            <tr><td><small><b>Sh</b></small></td>${info.days.map(x => `<td><button type="button" class="cellbtn sh-${esc((r.shift && r.shift[x.d]) || "")}" data-shcell="${ri}:${x.d}">${esc((r.shift && r.shift[x.d]) || "·")}</button></td>`).join("")}</tr>
            <tr><td><small>OT</small></td>${info.days.map(x => `<td><input data-shot="${ri}:${x.d}" value="${esc((r.ot && r.ot[x.d]) || "")}" placeholder=""></td>`).join("")}</tr>
          `).join("") : `<tr><td colspan="${info.n + 3}" class="hint" style="padding:14px">वर "⚡ Auto-Fill" दाबा (सर्व ३ गट आपोआप येतील) किंवा "+ Add from Staff Master" वापरा.</td></tr>`}</tbody>
        </table>
      </div>
    </section>
    <section id="printArea"><div class="pages">${printAllHtml}</div></section>`;
  }

  function autoFillAllGroups(state, targetYM) {
    const info = daysInYM(targetYM);
    const sm = getShiftMonth(state, targetYM);
    const carried = carryForwardMissing(state, targetYM, { includeRemoved: true });
    const totalBeforeMaster = SHIFT_GROUPS.reduce((sum, g) => sum + sm[g].length, 0);
    let fromMaster = 0;
    if (totalBeforeMaster === 0) {
      fromMaster = loadMissingFromStaffMaster(state, targetYM);
    } else {
      // Only fill still-empty groups from Staff Master if no previous month existed for that group
      const off = ensureStore(state);
      const active = off.staff.filter(s => s.status !== "Relieved");
      const allExisting = () => [...sm.Technician, ...sm["Vidyut Sahayak"], ...sm["Assistant Engineer"]];
      active.forEach(st => {
        const g = inferShiftGroupFromStaff(st);
        const hasPrev = Object.keys(off.shifts).some(ym => ym < targetYM && off.shifts[ym] && Array.isArray(off.shifts[ym][g]) && off.shifts[ym][g].length > 0);
        if (hasPrev || sm[g].length > 0) return;
        const candidate = { staffId: st.id, name: st.name + (st.designation ? ` (${st.designation})` : "") };
        if (allExisting().some(ex => isSameShiftEmployee(candidate, ex))) return;
        sm[g].push({
          staffId: st.id,
          category: st.category === "Outsource" ? "Outsource" : "Regular",
          offDay: "",
          startShift: g === "Assistant Engineer" ? "G" : "",
          pattern: g === "Assistant Engineer" ? "gen" : "",
          name: candidate.name,
          shift: {},
          leave: {},
          ot: {}
        });
        fromMaster++;
      });
    }
    const totalNow = SHIFT_GROUPS.reduce((sum, g) => sum + sm[g].length, 0);
    if (!totalNow) return { carried: 0, fromMaster: 0, total: 0, futureUpdated: 0 };
    const defaultOffs = ["SAT", "SUN", "MON", "TUE", "WED", "THU", "FRI"];
    const defaultStarts = ["A", "C", "C", "B"];
    let futureUpdated = 0;
    SHIFT_GROUPS.forEach(g => {
      if (!sm[g].length) return;
      sm[g].forEach((r, idx) => {
        if (!r.offDay) r.offDay = defaultOffs[idx % defaultOffs.length];
        if (!r.startShift) r.startShift = defaultStarts[idx % defaultStarts.length];
        if (!r.pattern) r.pattern = (idx === 3) ? "reliever" : "rot";
        // Preserve manual shift edits on already-populated rows; fill empty rows
        if (!r.shift || Object.keys(r.shift).length === 0) fillEmployeeShift(r, info);
      });
      const n = propagateGroupForward(state, g, targetYM);
      if (n > futureUpdated) futureUpdated = n;
    });
    return { carried, fromMaster, total: totalNow, futureUpdated };
  }

  function bindShift(ctx) {
    // Persist & notify if viewShift auto-carried forward from a previous month
    const extraAdded = carryForwardMissing(ctx.state, selYM);
    const totalAutoAdded = (pendingAutoYM === selYM ? pendingAutoAdded : 0) + extraAdded;
    pendingAutoAdded = 0;
    pendingAutoYM = "";
    if (totalAutoAdded > 0) {
      ctx.save();
      ctx.toast(`मागील महिन्यावरून ${daysInYM(selYM).labelEn} चे Shift (${totalAutoAdded} कर्मचारी) आपोआप तयार झाले!`);
    }

    const sm = getShiftMonth(ctx.state, selYM);
    const rows = sm[shiftGroup];
    const info = daysInYM(selYM);
    const ymEl = document.querySelector("#shYM");
    if (ymEl) ymEl.addEventListener("change", () => {
      selYM = ymEl.value || curYM();
      const added = carryForwardMissing(ctx.state, selYM);
      if (added > 0) {
        ctx.save();
        ctx.toast(`मागील महिन्यावरून ${daysInYM(selYM).labelEn} साठी ${added} कर्मचारी सर्व गटांत आपोआप जोडले!`);
      }
      ctx.show("shift");
    });
    document.querySelectorAll("[data-shg]").forEach(b => b.addEventListener("click", () => { shiftGroup = b.dataset.shg; ctx.show("shift"); }));
    const addBtn = document.querySelector("#shAddRow");
    if (addBtn) addBtn.addEventListener("click", () => {
      const nr = { name: "New Employee", category: "Regular", offDay: "SAT", startShift: "A", pattern: "rot", shift: {}, leave: {}, ot: {} };
      rows.push(nr);
      ctx.save();
      ctx.show("shift");
    });
    const pick = document.querySelector("#shPickStaff");
    if (pick) pick.addEventListener("change", () => {
      const st = ensureStore(ctx.state).staff.find(x => x.id === pick.value);
      if (st) {
        const cat = st.category === "Outsource" ? "Outsource" : "Regular";
        const nr = { staffId: st.id, category: cat, offDay: "SAT", startShift: shiftGroup === "Assistant Engineer" ? "G" : "A", pattern: shiftGroup === "Assistant Engineer" ? "gen" : "rot", name: st.name + (st.designation ? ` (${st.designation})` : ""), shift: {}, leave: {}, ot: {} };
        unmarkRemoved(sm, nr);
        fillEmployeeShift(nr, info);
        rows.push(nr);
        propagateEmployeeForward(ctx.state, shiftGroup, selYM, nr);
        ctx.save();
        ctx.show("shift");
      }
    });
    const autoBtn = document.querySelector("#shAutoFill");
    if (autoBtn) autoBtn.addEventListener("click", () => {
      const res = autoFillAllGroups(ctx.state, selYM);
      if (!res.total) {
        ctx.toast("आधी Staff Master मध्ये कर्मचारी किंवा किमान १ कर्मचारी जोडा.");
        return;
      }
      ctx.save();
      const extra = res.carried > 0 ? ` (${res.carried} मागील महिन्यातून जोडले)` : res.fromMaster > 0 ? ` (${res.fromMaster} Staff Master मधून घेतले)` : "";
      const fut = res.futureUpdated > 0 ? ` • पुढील ${res.futureUpdated} महिने अपडेट` : "";
      ctx.toast(`सर्व ३ गटांतील ${res.total} कर्मचाऱ्यांचे Shift Rotation भरले!${extra}${fut}`);
      ctx.show("shift");
    });
    const refreshShiftPrint = () => {
      const pagesEl = document.querySelector("#printArea .pages");
      if (!pagesEl) return;
      pagesEl.innerHTML = SHIFT_GROUPS.filter(g => sm[g].length).map(g =>
        `<div class="pagebox landbox" data-group="shift">${shiftPrintPageHTML(g, sm[g], info)}</div>`
      ).join("") || `<div class="pagebox landbox" data-group="shift">${shiftPrintPageHTML(shiftGroup, rows, info)}</div>`;
      ctx.fitPages();
    };
    const updateRowShiftCells = (ri) => {
      const r = rows[ri];
      info.days.forEach(x => {
        const btn = document.querySelector(`[data-shcell="${ri}:${x.d}"]`);
        if (!btn) return;
        const val = (r.shift && r.shift[x.d]) || "";
        btn.textContent = val || "·";
        btn.className = "cellbtn sh-" + val;
      });
    };
    const cascadeSave = (ri, notify) => {
      const r = rows[ri];
      const futN = propagateEmployeeForward(ctx.state, shiftGroup, selYM, r);
      ctx.save();
      refreshShiftPrint();
      if (notify && futN > 0) ctx.toast(`बदल पुढील ${futN} महिन्यांतही आपोआप लागू झाले!`);
    };
    document.querySelectorAll("[data-shname]").forEach(inp => inp.addEventListener("change", () => {
      const ri = Number(inp.dataset.shname);
      rows[ri].name = inp.value;
      cascadeSave(ri, false);
    }));
    document.querySelectorAll("[data-shcell]").forEach(b => b.addEventListener("click", () => {
      const [ri, d] = b.dataset.shcell.split(":").map(Number);
      rows[ri].shift = rows[ri].shift || {};
      const cur = rows[ri].shift[d] || "";
      const next = SHIFT_CYCLE[(SHIFT_CYCLE.indexOf(cur) + 1) % SHIFT_CYCLE.length];
      if (next) rows[ri].shift[d] = next; else delete rows[ri].shift[d];
      b.textContent = next || "·";
      b.className = "cellbtn sh-" + next;
      cascadeSave(ri, false);
    }));
    document.querySelectorAll("[data-shoff]").forEach(sel => sel.addEventListener("change", () => {
      const ri = Number(sel.dataset.shoff), r = rows[ri];
      r.offDay = sel.value;
      if (r.pattern !== "manual") { fillEmployeeShift(r, info); updateRowShiftCells(ri); }
      cascadeSave(ri, true);
    }));
    document.querySelectorAll("[data-shstart]").forEach(sel => sel.addEventListener("change", () => {
      const ri = Number(sel.dataset.shstart), r = rows[ri];
      r.startShift = sel.value;
      if (r.pattern !== "manual") { fillEmployeeShift(r, info); updateRowShiftCells(ri); }
      cascadeSave(ri, true);
    }));
    document.querySelectorAll("[data-shpat]").forEach(sel => sel.addEventListener("change", () => {
      const ri = Number(sel.dataset.shpat), r = rows[ri];
      r.pattern = sel.value;
      if (r.pattern !== "manual") { fillEmployeeShift(r, info); updateRowShiftCells(ri); }
      cascadeSave(ri, true);
    }));
    document.querySelectorAll("[data-shcat]").forEach(sel => sel.addEventListener("change", () => {
      const ri = Number(sel.dataset.shcat);
      rows[ri].category = sel.value;
      cascadeSave(ri, false);
    }));
    document.querySelectorAll("[data-shlv]").forEach(b => b.addEventListener("click", () => {
      const [ri, d] = b.dataset.shlv.split(":").map(Number);
      rows[ri].leave = rows[ri].leave || {};
      const cur = rows[ri].leave[d] || "";
      const next = LEAVE_CYCLE[(LEAVE_CYCLE.indexOf(cur) + 1) % LEAVE_CYCLE.length];
      if (next) rows[ri].leave[d] = next; else delete rows[ri].leave[d];
      b.textContent = next || "·";
      b.className = "cellbtn lv-" + next;
      ctx.save(); refreshShiftPrint();
    }));
    document.querySelectorAll("[data-shot]").forEach(inp => inp.addEventListener("change", () => {
      const [ri, d] = inp.dataset.shot.split(":").map(Number);
      const v = inp.value.trim();
      rows[ri].ot = rows[ri].ot || {};
      if (v) rows[ri].ot[d] = v; else delete rows[ri].ot[d];
      ctx.save(); refreshShiftPrint();
    }));
    document.querySelectorAll("[data-shdel]").forEach(b => b.addEventListener("click", () => {
      const idx = Number(b.dataset.shdel);
      const removed = rows[idx];
      if (removed) markRemoved(sm, removed);
      rows.splice(idx, 1);
      ctx.save();
      ctx.show("shift");
    }));
    const pr = document.querySelector("#shPrint");
    if (pr) pr.addEventListener("click", () => printLandscape(`Shift_Schedule_${selYM}`));
    ctx.fitPages();
  }

  // ---------------------------------------------------------- Attendance (Staff Marathi + OS English)
  function getStaffAtt(state, ym) {
    const off = ensureStore(state);
    if (!Array.isArray(off.staffAtt[ym])) {
      off.staffAtt[ym] = off.staff.filter(s => s.status !== "Relieved" && s.category !== "Outsource").map(s => ({
        staffId: s.id, name: s.nameMarathi || s.name, sap: s.sapId || "", post: s.designationMarathi || s.designation || "",
        el: "-", hpl: "-", cl: "-", abs: "-", veh: "होय", uni: "नाही", hq: "होय", qtr: "नाही", nights: "-", offs: "", remark: ""
      }));
    }
    return off.staffAtt[ym];
  }
  function getOsAtt(state, ym) {
    const off = ensureStore(state);
    if (!Array.isArray(off.osAtt[ym])) {
      const info = daysInYM(ym);
      off.osAtt[ym] = off.staff.filter(s => s.status !== "Relieved" && s.category === "Outsource").map(s => {
        const days = {}; for (let d = 1; d <= info.n; d++) days[d] = "P";
        return { staffId: s.id, name: s.name, post: s.designation || "Operator", days, ot: 0 };
      });
    }
    return off.osAtt[ym];
  }

  const MR_LOGO = "data:image/png;base64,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";
  const toMrDig = s => String(s == null ? "" : s).replace(/[0-9]/g, d => "०१२३४५६७८९"[d]);
  let attCertCustom = "";
  function formatUniformSrNos(rows) {
    const nums = [];
    rows.forEach((r, i) => {
      const v = String(r.uni || "").trim().toLowerCase();
      if (v === "होय" || v === "hoy" || v === "yes") nums.push(i + 1);
    });
    if (!nums.length) return "";
    const padMr = n => toMrDig(String(n).padStart(2, "0"));
    const ranges = [];
    let s = nums[0], e = nums[0];
    for (let k = 1; k < nums.length; k++) {
      if (nums[k] === e + 1) e = nums[k];
      else { ranges.push(s === e ? padMr(s) : `${padMr(s)} ते ${padMr(e)}`); s = e = nums[k]; }
    }
    ranges.push(s === e ? padMr(s) : `${padMr(s)} ते ${padMr(e)}`);
    return ranges.join(", ");
  }
  function autoUniformCert(rows) {
    if (attCertCustom.trim()) return attCertCustom.trim();
    const sr = formatUniformSrNos(rows);
    if (!sr) return "";
    return `प्रमाणित करण्यात येते की वरील कर्मचारी अनुक्रमांक ${sr} यांनी कामावर असताना गणवेश वापरला असून नीटनेटका ठेवला आहे.`;
  }
  let attRefDate = "";

  function staffAttPrintPagesHTML(rows, info) {
    const m2 = String(info.m).padStart(2, "0");
    const period = `०१.${toMrDig(m2)}.${toMrDig(info.y)} ते ${toMrDig(info.n)}.${toMrDig(m2)}.${toMrDig(info.y)}`;
    const thead = `<thead><tr>
      <th style="width:2.8%">अ.<br>क्र.</th>
      <th style="width:12.5%">कर्मचाऱ्याचे नाव सर्वश्री</th>
      <th style="width:8.5%">भ. नि. नि. क्र</th>
      <th style="width:8.5%">पदनाम</th>
      <th style="width:4.5%">अर्जित<br>रजा</th>
      <th style="width:6.2%">अर्धसरासरी<br>परावर्तीत<br>रजा दि.</th>
      <th style="width:9.5%">किरकोळ रजा किंवा<br>वैकल्पिक रजा दि.</th>
      <th style="width:4.2%">गैरहजर<br>दि.</th>
      <th style="width:4.8%">वाहन<br>वापरतात<br>का.</th>
      <th style="width:5.0%">गणवेश<br>परिधान<br>करतात का.</th>
      <th style="width:5.2%">मुख्यालयी<br>राहतात<br>का.</th>
      <th style="width:4.5%">निवासी<br>गाळा<br>प्रकार</th>
      <th style="width:4.5%">रात्रपाळी<br>दिवस</th>
      <th style="width:7.8%">आठवडा सुट्टी</th>
      <th style="width:11.5%">शेरा</th>
    </tr></thead>`;

    const mkRow = (r, i, rh) => `<tr style="height:${rh}pt">
      <td>${toMrDig(i + 1)}</td>
      <td class="nm">${esc(r.name)}</td>
      <td>${toMrDig(esc(r.sap)).replace(/\s*\(/, "<br>(")}</td>
      <td>${esc(r.post)}</td>
      <td>${toMrDig(esc(r.el || "-"))}</td>
      <td>${toMrDig(esc(r.hpl || "-"))}</td>
      <td>${toMrDig(esc(r.cl || "-"))}</td>
      <td>${toMrDig(esc(r.abs || "-"))}</td>
      <td>${esc(r.veh || "होय")}</td>
      <td>${esc(r.uni || "नाही")}</td>
      <td>${esc(r.hq || "होय")}</td>
      <td>${esc(r.qtr || "नाही")}</td>
      <td>${toMrDig(esc(r.nights || "-"))}</td>
      <td>${toMrDig(esc(r.offs || ""))}</td>
      <td class="nm">${esc(r.remark || "")}</td>
    </tr>`;

    const validRows = rows.filter(r => String(r.name || "").trim() || String(r.sap || "").trim() || String(r.post || "").trim());
    const PAGE1_ROWS = 14, NEXT_ROWS = 16;
    const chunks = [];
    if (!validRows.length) chunks.push([]);
    else {
      chunks.push(validRows.slice(0, PAGE1_ROWS));
      for (let i = PAGE1_ROWS; i < validRows.length; i += NEXT_ROWS) chunks.push(validRows.slice(i, i + NEXT_ROWS));
    }

    return chunks.map((chunk, ci) => {
      const offset = ci === 0 ? 0 : PAGE1_ROWS + (ci - 1) * NEXT_ROWS;
      const isLast = ci === chunks.length - 1;
      const headerBlock = ci === 0 ? `
        <div class="ae-top">
          <div><img src="${MR_LOGO}" alt="महापारेषण"></div>
          <div class="ae-titles">
            <div class="t1">अ. उ. दा. (सं. व सु.) विभाग, बारामती</div>
            <div class="t2">उप-विभाग / उपकेंद्राचे नाव : अ. उ. दा. (सं. व सु.) उप-विभाग – बारामती, &nbsp; २२०/१३२ के. व्ही. उपकेंद्र, वालचंदनगर</div>
          </div>
        </div>
        <div class="ae-ref">
          <span>संदर्भ: अति. कार्य.अभि./२२० के.व्ही./उपकेंद्र/वालचंदनगर/</span>
          <span style="min-width:190px">दिनांक: ${esc(attRefDate)}</span>
        </div>
        <div class="ae-to">प्रति,<br>मा. कार्यकारी अभियंता<br>अ. उ. दा. (सं. व सु.) विभाग, बारामती</div>
        <div class="ae-subj">विषय: हजेरी अहवाल माहे ${toMrDig(esc(info.labelMr))} हजेरी कालावधी दिनांक ${period}</div>
      ` : `<div style="text-align:right;font-size:8.5pt;margin-bottom:4pt"><b>हजेरी अहवाल माहे ${esc(info.labelMr)} (पान ${toMrDig(ci + 1)})</b></div>`;

      const certLine = autoUniformCert(validRows);
      const footerBlock = isLast ? `
        ${certLine ? `<div class="ae-cert">${esc(certLine)}</div>` : ""}
        <div class="ae-sign">अतिरिक्त कार्यकारी अभियंता<br>२२०/१३२ के. व्ही. उपकेंद्र, वालचंदनगर</div>
      ` : "";

      const rowH = chunk.length <= 10 ? 32 : chunk.length === 11 ? 29.5 : chunk.length === 12 ? 27 : 23.5;
      const trs = chunk.length ? chunk.map((r, k) => mkRow(r, offset + k, rowH)).join("") : `<tr><td colspan="15">कर्मचारी यादी रिकामी आहे</td></tr>`;
      return `<div class="pagebox landbox" data-group="att"><section class="page landscape att-exact" style="width:11.69in;height:8.22in">
        <div class="regwrap" style="padding:.22in .26in">${headerBlock}<table class="ae-tbl">${thead}<tbody>${trs}</tbody></table>${footerBlock}</div>
      </section></div>`;
    }).join("");
  }
  function osAttPrintHTML(rows, info) {
    let grandTot = 0;
    const trs = rows.length ? rows.map((r, i) => {
      let p = 0, o = 0;
      const cells = info.days.map(x => {
        const v = (r.days && r.days[x.d]) || "";
        if (v === "P") p++;
        else if (v === "O") o++;
        return `<td class="${v === "O" ? "off" : ""}">${esc(v)}</td>`;
      }).join("");
      const ot = Number(r.ot) || 0;
      const tot = p + o + ot;
      grandTot += tot;
      return `<tr><td>${i + 1}</td><td class="nm">${esc(r.name)}</td><td>${esc(r.post)}</td>${cells}<td><b>${p}</b></td><td>${ot}</td><td><b>${tot}</b></td></tr>`;
    }).join("") : `<tr><td colspan="${info.n + 6}">No outsource staff added</td></tr>`;

    return `<section class="page landscape" style="width:11.69in;height:8.27in">
      <div class="regwrap">
        <div class="reghdr">
          <b>220/132 KV Walchandnagar Sub-Station</b><br>
          <b>Outsource Attendance Sheet — Month Of ${esc(info.labelEn)}</b><br>
          WORKING PLACE: 220/132 KV WALCHANDNAGAR S/S
        </div>
        <table class="regtbl shifttbl">
          <thead><tr><th style="width:24px">Sr.</th><th style="width:140px">Full Name Of Employee</th><th style="width:52px">हुद्दा / Post</th>
            ${info.days.map(x => `<th>${x.d}</th>`).join("")}<th>P. Day</th><th>O.T.</th><th>Total</th></tr></thead>
          <tbody>${trs}
            <tr class="totrow"><td colspan="${info.n + 5}" style="text-align:right"><b>Total Days</b></td><td><b>${grandTot}</b></td></tr>
          </tbody>
        </table>
        <div class="regfoot" style="margin-top:14pt"><div></div><div class="regsig"><b>Additional Executive Engineer</b><br>220/132 kV Sub-Station, Walchandnagar</div></div>
      </div></section>`;
  }

  function viewAttendance(state) {
    const info = daysInYM(selYM);
    const staffRows = getStaffAtt(state, selYM);
    const osRows = getOsAtt(state, selYM);
    // Auto-fetch leaves (EL/HPL/CL(कि)/PH(वै)/EOL), nights (A), and offs (O) from Shift Schedule whenever Shift has entries!
    (function autoFetchFromShift() {
      const sm = getShiftMonth(state, selYM);
      const allSh = [...sm.Technician, ...sm["Vidyut Sahayak"], ...sm["Assistant Engineer"]];
      const staffList = ensureStore(state).staff;
      if (!allSh.length) return;
      staffRows.forEach(r => {
        const m = findMatchingShiftRow(r, allSh, staffList);
        if (!m) return;
        let nights = 0; const offs = [], el = [], hpl = [], cl = [], ph = [], eol = [];
        for (let d = 1; d <= info.n; d++) {
          const sh = (m.shift && m.shift[d]) || "", lv = (m.leave && m.leave[d]) || "";
          if (sh === "A" && !lv) nights++;
          if (sh === "O" && !lv) offs.push(d);
          if (lv === "EL") el.push(d); else if (lv === "HPL") hpl.push(d);
          else if (lv === "CL") cl.push(d); else if (lv === "PH") ph.push(d); else if (lv === "EOL") eol.push(d);
        }
        if (nights) r.nights = String(nights);
        if (offs.length) r.offs = offs.join(",");
        if (el.length) r.el = el.join(",");
        if (hpl.length) r.hpl = hpl.join(",");
        const clph = []; if (cl.length) clph.push(`${cl.join(",")}(कि)`); if (ph.length) clph.push(`${ph.join(",")}(वै)`);
        if (clph.length) r.cl = clph.join(", ");
        if (eol.length) r.abs = eol.join(",");
      });
    })();
    const printBoxes = attTab === "staff" ? staffAttPrintPagesHTML(staffRows, info) : `<div class="pagebox landbox" data-group="att">${osAttPrintHTML(osRows, info)}</div>`;

    let editor = "";
    if (attTab === "staff") {
      editor = `<div class="action-strip">
        <button type="button" id="attSyncShift">🔄 Sync Shift</button>
        <button type="button" id="attSyncMaster">👥 Staff List</button>
        <button type="button" id="attAddStaff">+ Add Row</button>
      </div>
      <details class="form-group"><summary>📝 Letter Date &amp; Uniform Certificate</summary>
        <div class="grid">
          <label>दिनांक (पत्रावर)<input id="attDateInp" value="${esc(attRefDate)}" placeholder="०१.०३.२०२६"></label>
          <label style="grid-column:1/-1">प्रमाणपत्र ओळ (रिकामी ठेवल्यास गणवेश = होय नुसार ऑटोमॅटिक येते)<input id="attCertInp" value="${esc(attCertCustom)}" placeholder="${esc(autoUniformCert(staffRows) || "गणवेश = होय निवडा...")}"></label>
        </div>
      </details>
      <div class="sticky-col-wrap"><table class="edtbl">
        <thead><tr><th>नाव</th><th>भ.नि.नि./SAP</th><th>पद</th><th>EL</th><th>HPL</th><th>CL / PH</th><th>EOL</th><th>Leave</th><th>वाहन</th><th>गणवेश</th><th>मुख्यालयी</th><th>निवासी</th><th>रात्रपाळी</th><th>आठवडा सुट्टी</th><th>शेरा</th><th></th></tr></thead>
        <tbody>${staffRows.map((r, i) => `<tr>
          <td class="sticky-col att-name-cell" style="${empBgStyle(i)}"><input class="tint-name" data-sa="${i}:name" value="${esc(r.name)}" placeholder="(blank row)"></td>
          <td><input data-sa="${i}:sap" value="${esc(r.sap)}" style="width:90px"></td>
          <td><input data-sa="${i}:post" value="${esc(r.post)}" style="width:96px"></td>
          <td><input data-sa="${i}:el" value="${esc(r.el)}" placeholder="-" style="width:54px;text-align:center"></td>
          <td><input data-sa="${i}:hpl" value="${esc(r.hpl)}" placeholder="-" style="width:54px;text-align:center"></td>
          <td><input data-sa="${i}:cl" value="${esc(r.cl)}" placeholder="-" style="width:100px"></td>
          <td><input data-sa="${i}:abs" value="${esc(r.abs)}" placeholder="-" style="width:50px;text-align:center"></td>
          <td><button type="button" class="mini-act-btn" data-saleave="${i}">+ Leave</button></td>
          <td><input data-sa="${i}:veh" value="${esc(r.veh)}" style="width:46px;text-align:center"></td>
          <td><select data-sa="${i}:uni" style="width:62px"><option value="नाही" ${r.uni !== "होय" ? "selected" : ""}>नाही</option><option value="होय" ${r.uni === "होय" ? "selected" : ""}>होय</option></select></td>
          <td><input data-sa="${i}:hq" value="${esc(r.hq)}" style="width:46px;text-align:center"></td>
          <td><input data-sa="${i}:qtr" value="${esc(r.qtr)}" style="width:46px;text-align:center"></td>
          <td><input data-sa="${i}:nights" value="${esc(r.nights)}" style="width:44px;text-align:center"></td>
          <td><input data-sa="${i}:offs" value="${esc(r.offs)}" style="width:82px"></td>
          <td><input data-sa="${i}:remark" value="${esc(r.remark)}" style="min-width:96px"></td>
          <td><button type="button" class="danger row-del-btn" data-sadel="${i}" aria-label="Remove row">✕</button></td>
        </tr>`).join("")}</tbody></table></div>`;
    } else {
      editor = `<div class="action-strip cols-2">
        <button type="button" id="osSyncShift">🔄 Sync Shift</button>
        <button type="button" id="osMarkAll">✓ Mark All P</button>
        <button type="button" id="osSyncMaster">👥 Staff List</button>
        <button type="button" id="osAddRow">+ Add OS</button>
      </div>
      <div class="sticky-col-wrap"><table class="edtbl">
        <thead><tr><th>Employee</th><th>Post</th>${info.days.map(x => `<th>${x.d}</th>`).join("")}<th>OT</th><th></th></tr></thead>
        <tbody>${osRows.map((r, i) => `<tr>
          <td class="sticky-col att-name-cell" style="${empBgStyle(i)}"><input class="tint-name" data-os="${i}:name" value="${esc(r.name)}"></td>
          <td><input data-os="${i}:post" value="${esc(r.post)}" style="width:76px"></td>
          ${info.days.map(x => `<td><button type="button" class="cellbtn os-${esc((r.days && r.days[x.d]) || "")}" data-oscell="${i}:${x.d}">${esc((r.days && r.days[x.d]) || "·")}</button></td>`).join("")}
          <td><input data-os="${i}:ot" value="${esc(r.ot || 0)}" style="width:44px;text-align:center"></td>
          <td><button type="button" class="danger row-del-btn" data-osdel="${i}" aria-label="Remove row">✕</button></td>
        </tr>`).join("")}</tbody></table></div>`;
    }

    return `<section class="card noprint">
      <div class="sec-toolbar">
        <label class="inline-lbl"><span>Month</span><input type="month" id="attYM" value="${esc(selYM)}"></label>
        <button type="button" class="primary" id="attPrint">⎙ Print PDF</button>
      </div>
      <div class="seg" role="group">
        <button type="button" data-atab="staff" aria-pressed="${attTab === "staff"}">Staff (${staffRows.length})</button>
        <button type="button" data-atab="os" aria-pressed="${attTab === "os"}">Outsource (${osRows.length})</button>
      </div>
      ${editor}
    </section>
    <section id="printArea"><div class="pages">${printBoxes}</div></section>`;
  }

  function bindAttendance(ctx) {
    const info = daysInYM(selYM);
    const staffRows = getStaffAtt(ctx.state, selYM);
    const osRows = getOsAtt(ctx.state, selYM);
    const ymEl = document.querySelector("#attYM");
    if (ymEl) ymEl.addEventListener("change", () => { selYM = ymEl.value || curYM(); ctx.show("attendance"); });
    document.querySelectorAll("[data-atab]").forEach(b => b.addEventListener("click", () => { attTab = b.dataset.atab; ctx.show("attendance"); }));
    const pr = document.querySelector("#attPrint");
    if (pr) pr.addEventListener("click", () => printLandscape(`${attTab === "staff" ? "Staff_Attendance" : "Outsource_Attendance"}_${selYM}`));

    // Staff Attendance bindings
    const adI = document.querySelector("#attDateInp"); if (adI) adI.addEventListener("change", () => { attRefDate = adI.value; ctx.show("attendance"); });
    const acI = document.querySelector("#attCertInp"); if (acI) acI.addEventListener("change", () => { attCertCustom = acI.value; ctx.show("attendance"); });
    document.querySelectorAll("[data-sa]").forEach(inp => inp.addEventListener("change", () => {
      const [i, k] = inp.dataset.sa.split(":"); staffRows[Number(i)][k] = inp.value; ctx.save(); ctx.show("attendance");
    }));
        document.querySelectorAll("[data-saleave]").forEach(b => b.addEventListener("click", () => {
      const idx = Number(b.dataset.saleave), r = staffRows[idx], dlg = ctx.dlg;
      if (!r || !dlg) return;
      dlg.innerHTML = `<form method="dialog" id="lvForm">
        <h2 style="margin:0;font-size:1rem;color:var(--accent)">रजा नोंदवा — ${esc(r.name)}</h2>
        <p class="hint">Excel फॉरमॅटप्रमाणे आपोआप (कि) / (वै) आणि मराठी अंक तयार होतील. एकापेक्षा जास्त तारखा कॉमा (,) देऊन टाका.</p>
        <div class="grid">
          <label>EL — अर्जित रजा तारखा<input id="lvEL" value="${esc(r.el === "-" ? "" : r.el)}" placeholder="उदा. 2,3,5"></label>
          <label>HPL — अर्धसरासरी / परावर्तीत रजा दि.<input id="lvHPL" value="${esc(r.hpl === "-" ? "" : r.hpl)}" placeholder="उदा. 2"></label>
          <label>CL — किरकोळ रजा तारखा (कि)<input id="lvCL" value="" placeholder="उदा. 3,5,20,21"></label>
          <label>PH — वैकल्पिक रजा तारखा (वै)<input id="lvPH" value="" placeholder="उदा. 6,22"></label>
          <label style="grid-column:1/-1">सध्याची CL/PH नोंद (थेट बदलण्यासाठी)<input id="lvCLRaw" value="${esc(r.cl === "-" ? "" : r.cl)}" placeholder="उदा. 3,5,20,21(कि), 6,22(वै)"></label>
          <label>EOL / गैरहजर दि.<input id="lvEOL" value="${esc(r.abs === "-" ? "" : r.abs)}" placeholder="उदा. 1"></label>
        </div>
        <div class="row end">
          <button type="button" id="lvClear" class="danger">Clear All</button>
          <button type="button" id="lvCancel">Cancel</button>
          <button type="submit" class="primary">Save Leave</button>
        </div>
      </form>`;
      const syncCLPH = () => {
        const cl = dlg.querySelector("#lvCL").value.trim();
        const ph = dlg.querySelector("#lvPH").value.trim();
        const parts = [];
        if (cl) parts.push(`${cl}(कि)`);
        if (ph) parts.push(`${ph}(वै)`);
        if (parts.length) dlg.querySelector("#lvCLRaw").value = parts.join(", ");
      };
      dlg.querySelector("#lvCL").addEventListener("input", syncCLPH);
      dlg.querySelector("#lvPH").addEventListener("input", syncCLPH);
      dlg.querySelector("#lvCancel").addEventListener("click", () => dlg.close());
      dlg.querySelector("#lvClear").addEventListener("click", () => {
        ["#lvEL","#lvHPL","#lvCL","#lvPH","#lvCLRaw","#lvEOL"].forEach(s => { dlg.querySelector(s).value = ""; });
      });
      dlg.querySelector("#lvForm").addEventListener("submit", e => {
        e.preventDefault();
        r.el = dlg.querySelector("#lvEL").value.trim() || "-";
        r.hpl = dlg.querySelector("#lvHPL").value.trim() || "-";
        r.cl = dlg.querySelector("#lvCLRaw").value.trim() || "-";
        r.abs = dlg.querySelector("#lvEOL").value.trim() || "-";
        ctx.save(); dlg.close(); ctx.show("attendance");
      });
      dlg.showModal();
    }));
    document.querySelectorAll("[data-sadel]").forEach(b => b.addEventListener("click", () => { staffRows.splice(Number(b.dataset.sadel), 1); ctx.save(); ctx.show("attendance"); }));
    const addSa = document.querySelector("#attAddStaff");
    if (addSa) addSa.addEventListener("click", () => {
      staffRows.push({ name: "नवीन कर्मचारी", sap: "", post: "", el: "-", hpl: "-", cl: "-", abs: "-", veh: "होय", uni: "नाही", hq: "होय", qtr: "नाही", nights: "-", offs: "", remark: "" });
      ctx.save(); ctx.show("attendance");
    });
    const syncMaster = document.querySelector("#attSyncMaster");
    if (syncMaster) syncMaster.addEventListener("click", () => {
      const existingIds = new Set(staffRows.map(r => r.staffId).filter(Boolean));
      ensureStore(ctx.state).staff.filter(s => s.status !== "Relieved" && s.category !== "Outsource" && !existingIds.has(s.id)).forEach(s => {
        staffRows.push({ staffId: s.id, name: s.nameMarathi || s.name, sap: s.sapId || "", post: s.designationMarathi || s.designation || "", el: "-", hpl: "-", cl: "-", abs: "-", veh: "होय", uni: "नाही", hq: "होय", qtr: "नाही", nights: "-", offs: "", remark: "" });
      });
      ctx.save(); ctx.toast("Staff Master मधून अपडेट झाले!"); ctx.show("attendance");
    });
    const applyShiftToStaff = (rows, sm) => {
      const allSh = [...sm.Technician, ...sm["Vidyut Sahayak"], ...sm["Assistant Engineer"]];
      const staffList = ensureStore(ctx.state).staff;
      let matched = 0;
      rows.forEach(r => {
        const m = findMatchingShiftRow(r, allSh, staffList);
        if (!m) return;
        let nights = 0;
        const offs = [], el = [], hpl = [], cl = [], ph = [], eol = [];
        for (let d = 1; d <= info.n; d++) {
          const sh = (m.shift && m.shift[d]) || "";
          const lv = (m.leave && m.leave[d]) || "";
          if (sh === "A" && !lv) nights++;
          if (sh === "O" && !lv) offs.push(d);
          if (lv === "EL") el.push(d);
          else if (lv === "HPL") hpl.push(d);
          else if (lv === "CL") cl.push(d);
          else if (lv === "PH") ph.push(d);
          else if (lv === "EOL") eol.push(d);
        }
        r.nights = nights ? String(nights) : "-";
        r.offs = offs.join(",");
        if (el.length) r.el = el.join(",");
        if (hpl.length) r.hpl = hpl.join(",");
        const clph = [];
        if (cl.length) clph.push(`${cl.join(",")}(कि)`);
        if (ph.length) clph.push(`${ph.join(",")}(वै)`);
        if (clph.length) r.cl = clph.join(", ");
        if (eol.length) r.abs = eol.join(",");
        matched++;
      });
      return matched;
    };
    const syncShift = document.querySelector("#attSyncShift");
    if (syncShift) syncShift.addEventListener("click", () => {
      const matched = applyShiftToStaff(staffRows, getShiftMonth(ctx.state, selYM));
      ctx.save(); ctx.toast(`Shift Schedule मधून ${matched} कर्मचाऱ्यांच्या रजा (कि/वै/EL/HPL/EOL), रात्रपाळी व सुट्ट्या भरल्या!`); ctx.show("attendance");
    });

    // OS Attendance bindings
    document.querySelectorAll("[data-os]").forEach(inp => inp.addEventListener("change", () => {
      const [i, k] = inp.dataset.os.split(":"); osRows[Number(i)][k] = k === "ot" ? Number(inp.value) || 0 : inp.value; ctx.save(); ctx.show("attendance");
    }));
    document.querySelectorAll("[data-oscell]").forEach(b => b.addEventListener("click", () => {
      const [i, d] = b.dataset.oscell.split(":").map(Number);
      osRows[i].days = osRows[i].days || {};
      const cur = osRows[i].days[d] || "";
      const next = OS_CYCLE[(OS_CYCLE.indexOf(cur) + 1) % OS_CYCLE.length];
      osRows[i].days[d] = next;
      b.textContent = next || "·";
      b.className = "cellbtn os-" + next;
      ctx.save();
      const pagesEl = document.querySelector("#printArea .pages");
      if (pagesEl) { pagesEl.innerHTML = `<div class="pagebox landbox" data-group="att">${osAttPrintHTML(osRows, info)}</div>`; ctx.fitPages(); }
    }));
    document.querySelectorAll("[data-osdel]").forEach(b => b.addEventListener("click", () => { osRows.splice(Number(b.dataset.osdel), 1); ctx.save(); ctx.show("attendance"); }));
    const osAdd = document.querySelector("#osAddRow");
    if (osAdd) osAdd.addEventListener("click", () => {
      const days = {}; for (let d = 1; d <= info.n; d++) days[d] = "P";
      osRows.push({ name: "New Outsource Staff", post: "Operator", days, ot: 0 }); ctx.save(); ctx.show("attendance");
    });
    const osSyncSh = document.querySelector("#osSyncShift");
    if (osSyncSh) osSyncSh.addEventListener("click", () => {
      const sm = getShiftMonth(ctx.state, selYM);
      const allSh = [...sm.Technician, ...sm["Vidyut Sahayak"], ...sm["Assistant Engineer"]];
      let matched = 0;
      const staffList = ensureStore(ctx.state).staff;
      osRows.forEach(r => {
        const m = findMatchingShiftRow(r, allSh, staffList);
        if (!m) return;
        r.days = r.days || {};
        for (let d = 1; d <= info.n; d++) {
          const lv = (m.leave && m.leave[d]) || "";
          const sh = (m.shift && m.shift[d]) || "";
          if (lv === "EOL") r.days[d] = "A";
          else if (lv) r.days[d] = "L";
          else if (sh === "O") r.days[d] = "O";
          else if (sh) r.days[d] = "P";
        }
        matched++;
      });
      ctx.save(); ctx.toast(`Shift Schedule मधून ${matched} Outsource कर्मचाऱ्यांची हजेरी भरली!`); ctx.show("attendance");
    });
    const osAll = document.querySelector("#osMarkAll");
    if (osAll) osAll.addEventListener("click", () => {
      osRows.forEach(r => { r.days = r.days || {}; for (let d = 1; d <= info.n; d++) r.days[d] = "P"; });
      ctx.save(); ctx.toast("सर्व दिवस Present (P) केले!"); ctx.show("attendance");
    });
    const osSync = document.querySelector("#osSyncMaster");
    if (osSync) osSync.addEventListener("click", () => {
      const ids = new Set(osRows.map(r => r.staffId).filter(Boolean));
      ensureStore(ctx.state).staff.filter(s => s.status !== "Relieved" && s.category === "Outsource" && !ids.has(s.id)).forEach(s => {
        const days = {}; for (let d = 1; d <= info.n; d++) days[d] = "P";
        osRows.push({ staffId: s.id, name: s.name, post: s.designation || "Operator", days, ot: 0 });
      });
      ctx.save(); ctx.toast("Outsource Staff अपडेट झाले!"); ctx.show("attendance");
    });
    ctx.fitPages();
  }

  root.ShiftAttendance = { viewShift, bindShift, viewAttendance, bindAttendance, fillEmployeeShift, daysInYM, findMatchingShiftRow, autoCarryForwardMonth, carryForwardMissing, computeNextStartShift, autoFillAllGroups, propagateEmployeeForward, stepRowToMonth, addMonths };
})(typeof window !== "undefined" ? window : globalThis);
