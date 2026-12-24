/* MSETCL Office Suite — Dedicated OT Bill (OT 2025.xlsx exact A4 Landscape) + Monthly Combined OT Covering Letter.
 *   - 1. Separate Employee OT Bill Form (exact OT 2025.xlsx 9-column A4 Landscape format) + Shift Schedule OT auto-fetch
 *   - 2. Combined Monthly OT Covering Letter (exact H797_OT_Sep_24/25.docx format with RTI + MAHATRANSCO logos)
 *   - 3. 1-Click Print Full Set (OT Covering + All Entered Employees' OT Forms in 1 PDF)
 */
(function (root) {
  "use strict";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const uid = () => "ot_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function curYM() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); }
  function ymInfo(ym) {
    const [y, m] = ym.split("-").map(Number);
    const lastDay = new Date(y, m, 0).getDate();
    return {
      y, m, lastDay,
      fromStr: `01/${m}/${y}`,
      toStr: `${lastDay}/${m}/${y}`,
      monthLabel: `${MONTHS_EN[m - 1]} - ${y}`
    };
  }
  function fmtHrs(h) {
    const totalMin = Math.round(Math.max(0, num(h)) * 60);
    const hh = Math.floor(totalMin / 60), mm = totalMin % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  }
  function calcRowHrs(r) {
    if (r.hrs !== "" && r.hrs != null && Number.isFinite(Number(r.hrs))) return Math.max(0, Number(r.hrs));
    const f = num(r.otFrom), t = num(r.otTo);
    if (t > f) return t - f;
    if (f > 0 && t === 0) return 24 - f;
    return 0;
  }
  function ensureStore(state) {
    if (!state.office || typeof state.office !== "object") state.office = {};
    if (!Array.isArray(state.office.staff)) state.office.staff = [];
    if (!Array.isArray(state.office.otBills)) state.office.otBills = [];
    return state.office;
  }

  let otView = "form"; // "form" | "covering"
  let otYM = curYM();
  let otRef = "Addl EE/220kV/SS/W’Nagar/";
  let otDate = "";
  let covMode = "full"; // "full" (Covering + All Employees) | "covering"

  let cur = {
    editId: null,
    ym: otYM,
    staffId: "",
    empName: "",
    post: "Tech-I",
    sapId: "",
    remark: "-",
    rows: [
      { date: "", regFrom: "0", regTo: "8", otFrom: "8", otTo: "16", hrs: 8, work: "Shift duty / Maintenance work at 220 kV Walchandnagar S/S" }
    ]
  };

  function calcTotal(d) {
    return (d.rows || []).reduce((sum, r) => sum + calcRowHrs(r), 0);
  }

  // Exact OT 2025.xlsx A4 Landscape Form (matches SAGAR DEC 25 / image_12a58b.png verbatim)
  function renderOTFormPage(d) {
    const info = ymInfo(d.ym || otYM);
    const tot = calcTotal(d);
    const trs = (d.rows || []).map((r, i) => {
      const h = calcRowHrs(r);
      const isOff = /off/i.test(String(r.regFrom || "")) || /off/i.test(String(r.regTo || ""));
      const regCells = isOff
        ? `<td colspan="2">${esc(r.regFrom || "w|off")}</td>`
        : `<td>${esc(r.regFrom)}</td><td>${esc(r.regTo)}</td>`;
      return `<tr>
        <td><b>${i + 1}</b></td>
        <td>${esc(r.date)}</td>
        ${regCells}
        <td>${esc(r.otFrom)}</td><td>${esc(r.otTo)}</td>
        <td>${h.toFixed(2)}</td>
        <td style="text-align:left;padding:4px 6px">${esc(r.work)}</td>
        <td></td>
      </tr>`;
    }).join("");

    return `<section class="page landscape" style="width:11.69in;height:8.27in">
      <div class="regwrap" style="padding:.32in .34in;font-family:Calibri,Carlito,Arial,sans-serif;color:#000">
        <table style="width:100%;border-collapse:collapse;color:#000;font-size:10.5pt">
          <thead>
            <tr>
              <th colspan="9" style="border:1pt solid #000;padding:8pt 6pt;text-align:center;font-size:13pt;font-weight:700;line-height:1.45;background:#fff">
                MAHARASHTRA STATE ELECT.TRANS.CO.LTD<br>
                Trans (O&amp;M) Division Baramati<br>
                NAME OF S/STN :- 220/132 KV WALCHANDNAGAR
              </th>
            </tr>
            <tr>
              <th colspan="9" style="border:1pt solid #000;padding:6pt 8pt;text-align:left;font-size:11pt;font-weight:400;background:#fff">
                O.T.Bill for the period from ${esc(info.fromStr)} To ${esc(info.toStr)} of ${esc(d.empName || "________________")} ${esc(d.post || "")}. Sap.ID :- ${esc(d.sapId || "______")}
              </th>
            </tr>
            <tr>
              <th rowspan="2" style="border:.8pt solid #000;width:4.5%;padding:5pt 3pt;text-align:center;font-weight:700;background:#fff">Sr.<br>No</th>
              <th rowspan="2" style="border:.8pt solid #000;width:10.5%;padding:5pt 3pt;text-align:center;font-weight:700;background:#fff">Date</th>
              <th colspan="2" style="border:.8pt solid #000;width:14%;padding:4pt 3pt;text-align:center;font-weight:700;background:#fff">Regular Duty</th>
              <th colspan="2" style="border:.8pt solid #000;width:14%;padding:4pt 3pt;text-align:center;font-weight:700;background:#fff">OT Duty</th>
              <th rowspan="2" style="border:.8pt solid #000;width:8.5%;padding:5pt 3pt;text-align:center;font-weight:700;background:#fff">OT<br>Hours</th>
              <th rowspan="2" style="border:.8pt solid #000;width:36.5%;padding:5pt 4pt;text-align:center;font-weight:700;background:#fff">Work done during Month / Leave / Other</th>
              <th rowspan="2" style="border:.8pt solid #000;width:12%;padding:5pt 3pt;text-align:center;font-weight:700;background:#fff">Sign of<br>Employee</th>
            </tr>
            <tr>
              <th style="border:.8pt solid #000;padding:4pt 2pt;text-align:center;font-weight:700;background:#fff">From</th>
              <th style="border:.8pt solid #000;padding:4pt 2pt;text-align:center;font-weight:700;background:#fff">To</th>
              <th style="border:.8pt solid #000;padding:4pt 2pt;text-align:center;font-weight:700;background:#fff">From</th>
              <th style="border:.8pt solid #000;padding:4pt 2pt;text-align:center;font-weight:700;background:#fff">To</th>
            </tr>
          </thead>
          <tbody class="ot-exact-body">
            ${trs}
            <tr>
              <td colspan="5" style="border:0;padding:6pt 4pt"></td>
              <td style="border:0;padding:6pt 4pt;text-align:center;font-size:11pt">Total</td>
              <td style="border:0;padding:6pt 4pt;text-align:center;font-size:11pt"><b>${esc(fmtHrs(tot))}</b></td>
              <td colspan="2" style="border:0"></td>
            </tr>
          </tbody>
        </table>
        <div style="font-size:11pt;margin:14pt 0 28pt;padding-left:28pt">
          Recommended for sanction &nbsp;&nbsp; <b>${tot.toFixed(2)} Hrs</b>
        </div>
        <div style="text-align:center;font-size:10.5pt;font-weight:700;margin-left:62%;line-height:1.4">
          Additional Executive Engineer<br>
          220/132 kV Sub-Station Walchandnagar
        </div>
      </div></section>`;
  }

  // Exact H797_OT_Sep_24/25.docx Covering Letter (Portrait with RTI + MAHATRANSCO logos)
  function renderOTCoveringPage(ym, bills, logos) {
    const info = ymInfo(ym);
    const rti = logos && logos.rti ? `<img src="${logos.rti}" alt="" style="width:.82in;height:.52in">` : "";
    const ms = logos && logos.msetcl ? `<img src="${logos.msetcl}" alt="" style="width:2.2in;height:.58in">` : "";
    const trs = bills.length ? bills.map((b, i) => `<tr>
      <td>${i + 1}</td>
      <td style="text-align:left">${esc(b.empName)}${b.sapId ? " – " + esc(b.sapId) : ""}</td>
      <td>${esc(fmtHrs(b.totalHrs))}</td>
      <td>${esc(b.remark || "-")}</td>
    </tr>`).join("") : `<tr><td colspan="4">No saved OT bills for ${esc(info.monthLabel)} yet</td></tr>`;

    return `<section class="page cover" style="width:8.5in;height:11in">
      <div class="cbody" style="left:.85in;right:.75in;top:.35in;width:6.9in">
        <table class="chdr" style="width:100%"><colgroup><col style="width:52%"><col style="width:48%"></colgroup>
          <tr><td colspan="2" class="c">${rti}${ms}</td></tr>
          <tr><td colspan="2" class="c"><b>MAHARASHTRA STATE ELECTRICITY TRANSMISSION CO. LTD.</b></td></tr>
          <tr class="bot"><td colspan="2" class="c"><b><u>INTER OFFICE COMMUNICATION</u></b></td></tr>
          <tr class="top"><td class="box"><b>From:</b><br>Office of the: Additional Executive Engineer,<br>220/132 kV Sub-Station, Walchandnagar<br>Address: At Post Lasurne (Junction)<br>Tal – Indapur PIN - 413117<br>Contact No: 02118-272777 / 7447440752</td>
          <td class="box"><b>To:</b><br><b>The Executive Engineer</b><br>EHV O&amp;M Division, Baramati</td></tr>
          <tr class="bot"><td class="box">E-mail Id: <u class="ml">adeeh797@mahatransco.in</u></td><td class="box">E-mail Id: <u class="ml">ee6230@mahatransco.in</u></td></tr>
        </table>
        <p class="ref" style="margin-top:6pt">Ref No: ${esc(otRef)}<span style="position:absolute;right:0">Date: ${esc(otDate)}</span></p>
        <p class="p" style="margin:12pt 0"><b>Subject:</b> &nbsp; Submission of over time bill for the month of <b>${esc(info.monthLabel)}.</b></p>
        <p class="p15"><span class="tab"></span>With references to the above subject, please find enclosed here with over time bill of following employee. The details are as below.</p>
        <table class="ltbl" style="margin:12pt 0">
          <thead><tr><th style="width:10%">Sr. No.</th><th style="width:48%">Name of employee / SAP No.</th><th style="width:20%">Over Time Hrs</th><th style="width:22%">Remark</th></tr></thead>
          <tbody>${trs}</tbody>
        </table>
        <p class="p15" style="margin-top:14pt"><span class="tab"></span>Submitted for information and further needful please.</p>
        <p class="gap15"></p>
        <p class="p sign"><b>Additional Executive Engineer</b></p>
        <p class="p sign">220/132 kV Sub-Station Walchandnagar</p>
        <p class="p" style="margin-top:10pt"><b>Enclosed:</b><br>&nbsp;&nbsp;&nbsp;&nbsp;1. Over time bills of above employees.</p>
      </div></section>`;
  }

  function viewOT(state, logos) {
    const off = ensureStore(state);
    const activeStaff = off.staff.filter(s => s.status !== "Relieved");
    const monthBills = off.otBills.filter(b => b.ym === otYM);
    const info = ymInfo(otYM);

    let panel = "", printHtml = "";
    if (otView === "form") {
      cur.ym = otYM;
      const tot = calcTotal(cur);
      printHtml = `<div class="pagebox landbox" data-group="ot">${renderOTFormPage(cur)}</div>`;
      panel = `<details class="form-group" open><summary>👤 Employee &amp; Month Details</summary>
        <div class="grid">
          <label>Month<input type="month" id="otYMInp" value="${esc(otYM)}"></label>
          <label style="grid-column:span 2">Staff Master मधून कर्मचारी निवडा
            <select id="otStaffSel"><option value="">— कर्मचारी निवडा (किंवा खाली टाईप करा) —</option>
              ${activeStaff.map(s => `<option value="${esc(s.id)}" ${cur.staffId === s.id ? "selected" : ""}>${esc(s.name)} ${s.sapId ? "(" + esc(s.sapId) + ")" : ""}</option>`).join("")}
            </select>
          </label>
          <label>Employee Name<input data-ot="empName" value="${esc(cur.empName)}" placeholder="Shri Suresh D. Pawar"></label>
          <label>Post / Designation<input data-ot="post" value="${esc(cur.post)}" placeholder="Tech-I"></label>
          <label>SAP ID<input data-ot="sapId" value="${esc(cur.sapId)}" placeholder="14701"></label>
          <label>Covering Remark<input data-ot="remark" value="${esc(cur.remark)}" placeholder="-"></label>
        </div></details>
        <div class="row">
          <button type="button" id="otSyncShift">🔄 Fetch OT Dates from Shift Schedule</button>
          <span class="chip pi tab-num">Total OT: ${fmtHrs(tot)} Hrs</span>
        </div>
        <div class="sticky-col-wrap">
          <table class="edtbl">
            <thead><tr><th>Date</th><th>Reg From</th><th>Reg To</th><th>OT From</th><th>OT To</th><th>OT Hrs</th><th>Work done during Month / Leave / Other</th><th></th></tr></thead>
            <tbody>${cur.rows.map((r, i) => `<tr>
              <td class="sticky-col"><input data-otr="${i}:date" value="${esc(r.date)}" placeholder="13.01.2026" style="width:92px;padding:4px"></td>
              <td><input data-otr="${i}:regFrom" value="${esc(r.regFrom)}" style="width:48px;padding:4px;text-align:center"></td>
              <td><input data-otr="${i}:regTo" value="${esc(r.regTo)}" style="width:48px;padding:4px;text-align:center"></td>
              <td><input data-otr="${i}:otFrom" value="${esc(r.otFrom)}" style="width:48px;padding:4px;text-align:center"></td>
              <td><input data-otr="${i}:otTo" value="${esc(r.otTo)}" style="width:48px;padding:4px;text-align:center"></td>
              <td><input data-otr="${i}:hrs" value="${esc(r.hrs)}" style="width:48px;padding:4px;text-align:center;font-weight:700"></td>
              <td><input data-otr="${i}:work" value="${esc(r.work)}" style="min-width:190px;padding:4px"></td>
              <td><button type="button" class="danger" data-otrdel="${i}" style="padding:3px 7px">✕</button></td>
            </tr>`).join("")}</tbody>
          </table>
        </div>
        <div class="row">
          <button type="button" id="otAddRow">+ Add OT Row</button>
          <button type="button" id="otNew">+ New Employee Form</button>
        </div>
        <div class="sticky-action-bar">
          <button type="button" class="primary" id="otSave">💾 Save OT Bill</button>
          <button type="button" class="primary" id="otPrintAll">⎙ Print Full Set (${monthBills.length || 1})</button>
          <button type="button" id="otPrintOne">Preview / PDF</button>
        </div>`;
    } else {
      const covHtml = `<div class="pagebox" data-group="otcov">${renderOTCoveringPage(otYM, monthBills, logos)}</div>`;
      const allFormsHtml = covMode === "full" ? monthBills.map(b =>
        `<div class="pagebox landbox" data-group="ot">${renderOTFormPage(b.data || b)}</div>`
      ).join("") : "";
      printHtml = covHtml + allFormsHtml;
      panel = `<div class="grid">
          <label>Month<input type="month" id="otYMInp" value="${esc(otYM)}"></label>
          <label>Ref No.<input id="otRefInp" value="${esc(otRef)}"></label>
          <label>Date<input id="otDateInp" value="${esc(otDate)}" placeholder="01.02.2026"></label>
        </div>
        <div class="row">
          <button type="button" class="${covMode === "full" ? "primary" : ""}" data-otcm="full">Full Set: Covering + All ${monthBills.length} OT Forms</button>
          <button type="button" class="${covMode === "covering" ? "primary" : ""}" data-otcm="covering">Covering Only (1 Page)</button>
          <button type="button" class="primary" id="otPrintOne">⎙ Print / Save PDF</button>
        </div>
        <div class="list">${monthBills.length ? monthBills.map(b => `<div class="row" style="justify-content:space-between;padding:8px 10px;background:var(--bg);border:1px solid var(--line);border-radius:8px">
          <span><b>${esc(b.empName)}</b> ${b.sapId ? `(${esc(b.sapId)})` : ""} · <b>${esc(fmtHrs(b.totalHrs))} Hrs</b></span>
          <span class="row"><button type="button" data-otopen="${esc(b.id)}" style="padding:3px 9px;font-size:.8rem">Edit Form</button><button type="button" class="danger" data-otbdel="${esc(b.id)}" style="padding:3px 8px;font-size:.8rem">✕</button></span>
        </div>`).join("") : `<p class="hint">${esc(info.monthLabel)} साठी अजून OT Bill Save केलेले नाही. "1 · Employee OT Form" मधून Save करा.</p>`}</div>`;
    }

    return `<section class="card noprint">
      <div class="row" style="justify-content:space-between">
        <div><h2>OT Bill &amp; Monthly Covering</h2><p class="hint">प्रत्येक कर्मचाऱ्याचा वेगळा OT फॉर्म (A4 Landscape) Save करा; महिन्याचे OT Covering Letter आपोआप तयार होते.</p></div>
        <div class="seg" role="group">
          <button type="button" data-otv="form" aria-pressed="${otView === "form"}">1 · Employee OT Form</button>
          <button type="button" data-otv="covering" aria-pressed="${otView === "covering"}">2 · Monthly OT Covering (${monthBills.length})</button>
        </div>
      </div>
      ${panel}
    </section>
    <section id="printArea"><div class="pages">${printHtml}</div></section>`;
  }

  function saveCurrentOT(ctx) {
    const off = ensureStore(ctx.state);
    const id = cur.editId || uid();
    const totalHrs = calcTotal(cur);
    const rec = { id, ym: otYM, empName: cur.empName, post: cur.post, sapId: cur.sapId, remark: cur.remark || "-", totalHrs, data: structuredClone(cur) };
    const idx = off.otBills.findIndex(x => x.id === id);
    if (idx >= 0) off.otBills[idx] = rec; else off.otBills.push(rec);
    cur.editId = id;
    ctx.save();
    return rec;
  }

  function bindOT(ctx) {
    document.querySelectorAll("[data-otv]").forEach(b => b.addEventListener("click", () => { otView = b.dataset.otv; ctx.show("ot"); }));
    document.querySelectorAll("[data-otcm]").forEach(b => b.addEventListener("click", () => { covMode = b.dataset.otcm; ctx.show("ot"); }));
    const ymEl = document.querySelector("#otYMInp");
    if (ymEl) ymEl.addEventListener("change", () => { otYM = ymEl.value || curYM(); cur.ym = otYM; ctx.show("ot"); });
    const refEl = document.querySelector("#otRefInp");
    if (refEl) refEl.addEventListener("change", () => { otRef = refEl.value; ctx.show("ot"); });
    const dtEl = document.querySelector("#otDateInp");
    if (dtEl) dtEl.addEventListener("change", () => { otDate = dtEl.value; ctx.show("ot"); });

    const stSel = document.querySelector("#otStaffSel");
    if (stSel) stSel.addEventListener("change", () => {
      const st = ensureStore(ctx.state).staff.find(x => x.id === stSel.value);
      cur.staffId = stSel.value;
      if (st) { cur.empName = st.name; cur.post = st.designation || ""; cur.sapId = st.sapId || ""; }
      ctx.show("ot");
    });
    document.querySelectorAll("[data-ot]").forEach(inp => inp.addEventListener("change", () => { cur[inp.dataset.ot] = inp.value; ctx.show("ot"); }));
    document.querySelectorAll("[data-otr]").forEach(inp => inp.addEventListener("change", () => {
      const [i, k] = inp.dataset.otr.split(":");
      const r = cur.rows[Number(i)];
      r[k] = inp.value;
      if (k === "otFrom" || k === "otTo") {
        const f = num(r.otFrom), t = num(r.otTo);
        if (t > f) r.hrs = t - f;
      }
      ctx.show("ot");
    }));
    document.querySelectorAll("[data-otrdel]").forEach(b => b.addEventListener("click", () => {
      cur.rows.splice(Number(b.dataset.otrdel), 1);
      if (!cur.rows.length) cur.rows.push({ date: "", regFrom: "0", regTo: "8", otFrom: "8", otTo: "16", hrs: 8, work: "" });
      ctx.show("ot");
    }));
    const addRow = document.querySelector("#otAddRow");
    if (addRow) addRow.addEventListener("click", () => {
      cur.rows.push({ date: "", regFrom: "0", regTo: "8", otFrom: "8", otTo: "16", hrs: 8, work: "" });
      ctx.show("ot");
    });
    const syncSh = document.querySelector("#otSyncShift");
    if (syncSh) syncSh.addEventListener("click", () => {
      const off = ensureStore(ctx.state);
      const sm = (off.shifts && off.shifts[otYM]) || {};
      const allSh = [...(sm.Technician || []), ...(sm["Vidyut Sahayak"] || []), ...(sm["Assistant Engineer"] || [])];
      const m = allSh.find(x => (cur.staffId && x.staffId === cur.staffId) || (x.name && cur.empName && x.name.toLowerCase().includes(cur.empName.toLowerCase().split(" ")[0])));
      if (!m || !m.ot) { ctx.toast("Shift Schedule मध्ये या कर्मचाऱ्याची OT नोंद सापडली नाही."); return; }
      const [y, mo] = otYM.split("-");
      const found = [];
      Object.keys(m.ot).map(Number).sort((a, b) => a - b).forEach(d => {
        const v = String(m.ot[d] || "").trim();
        if (!v) return;
        const hrs = parseFloat(v) || 8;
        found.push({ date: `${String(d).padStart(2, "0")}.${mo}.${y}`, regFrom: "0", regTo: "8", otFrom: "8", otTo: String(8 + hrs), hrs, work: "Overtime duty at 220 kV Walchandnagar S/S" });
      });
      if (!found.length) { ctx.toast("Shift Schedule मध्ये OT तास भरलेले नाहीत."); return; }
      cur.rows = found; ctx.toast(`Shift Schedule मधून ${found.length} OT दिवस घेतले!`); ctx.show("ot");
    });
    const newBtn = document.querySelector("#otNew");
    if (newBtn) newBtn.addEventListener("click", () => {
      cur = { editId: null, ym: otYM, staffId: "", empName: "", post: "Tech-I", sapId: "", remark: "-", rows: [{ date: "", regFrom: "0", regTo: "8", otFrom: "8", otTo: "16", hrs: 8, work: "" }] };
      ctx.show("ot");
    });
    const saveBtn = document.querySelector("#otSave");
    if (saveBtn) saveBtn.addEventListener("click", () => {
      saveCurrentOT(ctx);
      ctx.toast("OT Bill saved!"); ctx.show("ot");
    });
    const printAll = document.querySelector("#otPrintAll");
    if (printAll) printAll.addEventListener("click", () => {
      if (String(cur.empName || "").trim()) saveCurrentOT(ctx);
      otView = "covering"; covMode = "full";
      ctx.show("ot");
      setTimeout(() => {
        if (window.ImprestPrint) window.ImprestPrint.printCurrent(`OT_Full_Set_${otYM}`);
        else window.print();
      }, 250);
    });
    const printOne = document.querySelector("#otPrintOne");
    if (printOne) printOne.addEventListener("click", () => {
      if (window.ImprestPrint) {
        const job = otView === "covering" ? `OT_Covering_${otYM}` : `OT_Bill_${cur.ym || otYM}`;
        window.ImprestPrint.printCurrent(job);
      } else {
        window.print();
      }
    });
    document.querySelectorAll("[data-otopen]").forEach(b => b.addEventListener("click", () => {
      const rec = ensureStore(ctx.state).otBills.find(x => x.id === b.dataset.otopen);
      if (rec && rec.data) { cur = structuredClone(rec.data); cur.editId = rec.id; otView = "form"; ctx.show("ot"); }
    }));
    document.querySelectorAll("[data-otbdel]").forEach(b => b.addEventListener("click", () => {
      const off = ensureStore(ctx.state);
      off.otBills = off.otBills.filter(x => x.id !== b.dataset.otbdel);
      ctx.save(); ctx.show("ot");
    }));
    ctx.fitPages();
  }

  root.OTBill = { viewOT, bindOT };
})(typeof window !== "undefined" ? window : globalThis);
