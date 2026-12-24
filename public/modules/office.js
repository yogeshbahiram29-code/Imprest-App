/* MSETCL Office Suite — Modular Home Hub, Staff Master & Official Letters/Orders Studio.
 * Plugs cleanly into ImprestApp without altering Imprest engine, templates, or cloud sync.
 */
(function (root) {
  "use strict";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const uid = () => "id_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const todayDMY = () => { const d = new Date(); return String(d.getDate()).padStart(2, "0") + "." + String(d.getMonth() + 1).padStart(2, "0") + "." + d.getFullYear(); };

  function ensureOffice(state) {
    if (!state.office || typeof state.office !== "object") state.office = {};
    if (!Array.isArray(state.office.staff)) state.office.staff = [];
    if (!Array.isArray(state.office.letters)) state.office.letters = [];
    return state.office;
  }

  // ---------------------------------------------------------- Home Hub
  function viewHome(state, controls, money, logos, isStaff) {
    const sbPill = document.querySelector("#sbLogoPill");
    if (sbPill && logos && logos.msetcl) sbPill.innerHTML = `<img src="${logos.msetcl}" alt="MAHATRANSCO">`;
    const off = ensureOffice(state);
    const activeStaff = off.staff.filter(s => s.status !== "Relieved").length;
    const bills = state.bill.filter(r => String(r.B || "").toUpperCase() === "BILL" && !r.rejected).length;
    const bal = controls ? money(controls.currentBalance) : "₹0.00";
    if (isStaff) {
      return `<section class="card hub-hero">
        <div class="hub-top">
          <div>
            ${logos && logos.msetcl ? `<div class="hub-brand-pill"><img src="${logos.msetcl}" alt="MAHATRANSCO"></div>` : ""}
            <p class="hint" style="margin:0;text-transform:uppercase;letter-spacing:.06em;font-weight:600">220/132 kV Sub-Station, Walchandnagar</p>
            <h2 style="font-size:1.25rem;margin:2px 0 0">MSETCL Staff Portal</h2>
          </div>
          <span class="chip" style="background:rgba(255,255,255,.16);color:#fff;border:1px solid rgba(255,255,255,.28)">Staff Access</span>
        </div>
        <p class="hint" style="margin:6px 0 0">You have access to Shift Schedules, Leaves / Attendance, TA Bills, and OT Bills.</p>
      </section>
      <section class="hub-grid">
        <button type="button" class="svc-card active" data-go="shift">
          <span class="svc-badge ok">Active</span>
          <div class="svc-ico">📅</div>
          <b>Shift Schedule &amp; Leaves</b>
          <span>Monthly Technician, VS &amp; AE Shift Chart + Daily Leave Entry</span>
        </button>
        <button type="button" class="svc-card active" data-go="attendance">
          <span class="svc-badge ok">Leaves</span>
          <div class="svc-ico">📋</div>
          <b>Attendance &amp; Leave Entry</b>
          <span>Enter CL / PH / EL / HPL / EOL &amp; View Attendance Register</span>
        </button>
        <button type="button" class="svc-card active" data-go="ta">
          <span class="svc-badge ok">FA-02</span>
          <div class="svc-ico">🚆</div>
          <b>TA Bill (FA-02)</b>
          <span>प्रवास तपशील (Landscape) &amp; हिशोब प्रमाणपत्र (Portrait)</span>
        </button>
        <button type="button" class="svc-card active" data-go="ot">
          <span class="svc-badge ok">OT + Cov</span>
          <div class="svc-ico">⏱</div>
          <b>OT Bill &amp; Covering</b>
          <span>Employee OT Forms (Landscape) + Monthly OT Covering</span>
        </button>
      </section>`;
    }
    return `<section class="card hub-hero">
      <div class="hub-top">
        <div>
          ${logos && logos.msetcl ? `<div class="hub-brand-pill"><img src="${logos.msetcl}" alt="MAHATRANSCO"></div>` : ""}
          <p class="hint" style="margin:0;text-transform:uppercase;letter-spacing:.06em;font-weight:600">220/132 kV Sub-Station, Walchandnagar</p>
          <h2 style="font-size:1.25rem;margin:2px 0 0">MSETCL Office Suite</h2>
        </div>
        <button type="button" class="primary" data-go="bills">+ New Bill</button>
      </div>
      <div class="row" style="justify-content:space-between;align-items:center">
        <span class="hero-live-pill"><span class="hero-live-dot"></span>220/132 kV LIVE GRID FLOW</span>
      </div>
      <svg class="hero-flow-svg" viewBox="0 0 800 62" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <!-- 220 kV Bus -->
        <path class="cf-line" d="M 16 24 H 376"/>
        <path class="cf-pulse" d="M 16 24 H 376"/>
        <!-- Standard IEC Interlocking ICT Transformer Symbol (220/132 kV) -->
        <circle cx="390" cy="24" r="14" fill="rgba(13,37,63,0.65)" stroke="#38bdf8" stroke-width="2.2"/>
        <circle cx="410" cy="24" r="14" fill="rgba(13,37,63,0.45)" stroke="#f59e0b" stroke-width="2.2"/>
        <circle cx="390" cy="24" r="14" fill="none" stroke="#38bdf8" stroke-width="2.2"/>
        <!-- 132 kV Bus -->
        <path class="cf-line red" d="M 424 24 H 784"/>
        <path class="cf-pulse p3" d="M 424 24 H 784"/>
        <!-- Bus End Nodes -->
        <circle class="cf-node" cx="16" cy="24" r="4"/>
        <circle class="cf-node amber" cx="784" cy="24" r="4"/>
        <!-- Clean Non-Overlapping Labels -->
        <text x="190" y="14" text-anchor="middle" fill="#93c5fd" font-size="11" font-family="sans-serif" font-weight="700" letter-spacing="0.5">220 kV BUS</text>
        <text x="400" y="55" text-anchor="middle" fill="#fde68a" font-size="11" font-family="sans-serif" font-weight="700" letter-spacing="1">ICT</text>
        <text x="610" y="14" text-anchor="middle" fill="#fca5a5" font-size="11" font-family="sans-serif" font-weight="700" letter-spacing="0.5">132 kV BUS</text>
      </svg>
      <div class="kpis">
        <div class="kpi"><span>Imprest Cash in Hand</span><b>${bal}</b></div>
        <div class="kpi"><span>Active Bills</span><b>${bills}</b></div>
        <div class="kpi"><span>Active Staff</span><b>${activeStaff}</b></div>
        <div class="kpi"><span>Saved Letters</span><b>${off.letters.length}</b></div>
      </div>
    </section>
    <section class="hub-grid">
      <button type="button" class="svc-card active" data-go="bills">
        <span class="svc-badge ok">Active</span>
        <div class="svc-ico">₹</div>
        <b>Imprest Billing</b>
        <span>PI / TI Bills, C/V, Form-2, GST &amp; Covering Letters</span>
      </button>
      <button type="button" class="svc-card active" data-go="letters">
        <span class="svc-badge ok">7 Formats</span>
        <div class="svc-ico">✉</div>
        <b>Official Letters &amp; Orders</b>
        <span>OT Covering, Relieving, Training &amp; Marathi Orders</span>
      </button>
      <button type="button" class="svc-card active" data-go="staff">
        <span class="svc-badge ok">${activeStaff} Active</span>
        <div class="svc-ico">👥</div>
        <b>Staff Master</b>
        <span>Regular &amp; Outsource, Joining, Training &amp; Relieved</span>
      </button>
      <button type="button" class="svc-card active" data-go="history">
        <span class="svc-badge pi">${state.history.length} Saved</span>
        <div class="svc-ico">🕘</div>
        <b>Imprest History</b>
        <span>Closed PI / TI batches, search &amp; reprint PDFs</span>
      </button>
      <button type="button" class="svc-card active" data-go="shift">
        <span class="svc-badge ok">Active</span>
        <div class="svc-ico">📅</div>
        <b>Shift Schedule</b>
        <span>Monthly Technician, VS &amp; AE Shift Chart (A4 Landscape)</span>
      </button>
      <button type="button" class="svc-card active" data-go="attendance">
        <span class="svc-badge ok">Staff &amp; OS</span>
        <div class="svc-ico">📋</div>
        <b>Attendance Registers</b>
        <span>मराठी Staff Attendance &amp; Outsource Attendance + Shift Sync</span>
      </button>
      <button type="button" class="svc-card active" data-go="ot">
        <span class="svc-badge ok">OT + Cov</span>
        <div class="svc-ico">⏱</div>
        <b>OT Bill &amp; Covering</b>
        <span>Employee OT Forms (Landscape) + Monthly OT Covering</span>
      </button>
      <button type="button" class="svc-card active" data-go="ta">
        <span class="svc-badge ok">FA-02</span>
        <div class="svc-ico">🚆</div>
        <b>TA Bill (FA-02)</b>
        <span>प्रवास तपशील (Landscape) &amp; हिशोब प्रमाणपत्र (Portrait)</span>
      </button>
    </section>`;
  }

  // ---------------------------------------------------------- Staff Master
  let staffFilter = "Active", staffQuery = "";
  function viewStaff(state) {
    const off = ensureOffice(state);
    const regActive = off.staff.filter(s => s.status !== "Relieved" && s.category !== "Outsource").length;
    const osActive = off.staff.filter(s => s.status !== "Relieved" && s.category === "Outsource").length;
    const relCount = off.staff.filter(s => s.status === "Relieved").length;
    const q = staffQuery.trim().toLowerCase();
    const list = off.staff.filter(s => {
      if (staffFilter === "Active" && (s.status === "Relieved" || s.category === "Outsource")) return false;
      if (staffFilter === "Outsource" && (s.status === "Relieved" || s.category !== "Outsource")) return false;
      if (staffFilter === "Relieved" && s.status !== "Relieved") return false;
      if (!q) return true;
      return [s.name, s.nameMarathi, s.sapId, s.designation].join(" ").toLowerCase().includes(q);
    });
    const statusChip = s => s.status === "Relieved" ? `<span class="chip bad">Relieved${s.relievingDate ? " · " + esc(s.relievingDate) : ""}</span>`
      : s.status === "Training" ? `<span class="chip warn">Training</span>` : `<span class="chip">Active</span>`;
    return `<section class="card">
      <div class="row" style="justify-content:space-between">
        <div><h2>Staff Master</h2><p class="hint">Relieve केलेले कर्मचारी delete होत नाहीत—जुने रेकॉर्ड सुरक्षित राहतात.</p></div>
        <button type="button" class="primary" id="addStaffBtn">+ Add / Join Staff</button>
      </div>
      <div class="row">
        <div class="seg" role="group">
          <button type="button" data-sflt="Active" aria-pressed="${staffFilter === "Active"}">Regular (${regActive})</button>
          <button type="button" data-sflt="Outsource" aria-pressed="${staffFilter === "Outsource"}">Outsource (${osActive})</button>
          <button type="button" data-sflt="Relieved" aria-pressed="${staffFilter === "Relieved"}">Relieved (${relCount})</button>
        </div>
        <input id="staffQ" placeholder="Search name, SAP ID, post…" value="${esc(staffQuery)}" style="flex:1;min-width:160px">
      </div>
      <div class="list">
        ${list.length ? list.map(s => `<div class="staff-row">
          <div class="staff-info">
            <b>${esc(s.name)}${s.sapId ? ` <span class="hint">(${esc(s.sapId)})</span>` : ""}</b>
            <div class="staff-sub">${esc(s.designation || "—")} · <span class="chip pi">${esc(s.category || "Regular")}</span> ${statusChip(s)}${s.joiningDate ? ` · Joined ${esc(s.joiningDate)}` : ""}</div>
          </div>
          <div class="row">
            <button type="button" data-sedit="${esc(s.id)}">Edit</button>
            ${s.status !== "Relieved" ? `<button type="button" data-srel="${esc(s.id)}">Relieve Order</button><button type="button" data-strg="${esc(s.id)}">Training</button>` : ""}
          </div>
        </div>`).join("") : `<p class="hint">या यादीत सध्या कर्मचारी नाहीत. वर "+ Add / Join Staff" वरून जोडा.</p>`}
      </div>
    </section>`;
  }

  function openStaffDialog(ctx, id) {
    const off = ensureOffice(ctx.state);
    const existing = id ? off.staff.find(s => s.id === id) : null;
    const s = existing || { category: "Regular", status: "Active", joiningDate: todayDMY() };
    const dlg = ctx.dlg;
    dlg.innerHTML = `<form method="dialog" id="staffForm">
      <h2 style="margin:0;font-size:1rem;color:var(--accent)">${existing ? "Edit Staff" : "Add / Join Staff"}</h2>
      <div class="grid">
        <label>Full Name (English) *<input id="sfName" required value="${esc(s.name || "")}" placeholder="Shri Rajesh Kumar"></label>
        <label>पूर्ण नाव (मराठी - पर्यायी)<input id="sfNameMr" value="${esc(s.nameMarathi || "")}" placeholder="श्री. राजेश कुमार"></label>
        <label>SAP ID / Emp No.<input id="sfSap" value="${esc(s.sapId || "")}" placeholder="15176"></label>
        <label>Designation (English)<input id="sfDesig" value="${esc(s.designation || "")}" placeholder="A.E / Operator"></label>
        <label>पद (मराठी - पर्यायी)<input id="sfDesigMr" value="${esc(s.designationMarathi || "")}" placeholder="सहाय्यक अभियंता"></label>
        <label>Category<select id="sfCat"><option ${s.category !== "Outsource" ? "selected" : ""}>Regular</option><option ${s.category === "Outsource" ? "selected" : ""}>Outsource</option></select></label>
        <label>Status<select id="sfStat"><option ${s.status === "Active" ? "selected" : ""}>Active</option><option ${s.status === "Training" ? "selected" : ""}>Training</option><option ${s.status === "Relieved" ? "selected" : ""}>Relieved</option></select></label>
        <label>Joining Date<input id="sfJoin" value="${esc(s.joiningDate || "")}" placeholder="24.02.2026"></label>
        <label>Relieving Date (if relieved)<input id="sfRel" value="${esc(s.relievingDate || "")}" placeholder="24.11.2025"></label>
      </div>
      <div class="row end">
        ${existing ? '<button type="button" class="danger" id="sfDel">Remove</button>' : ""}
        <button type="button" id="sfCancel">Cancel</button>
        <button type="submit" class="primary">Save Staff</button>
      </div>
    </form>`;
    dlg.querySelector("#sfCancel").addEventListener("click", () => dlg.close());
    if (existing) {
      dlg.querySelector("#sfDel").addEventListener("click", () => {
        if (!confirm("हा कर्मचारी यादीतून काढायचा का? (Relieved ठेवणे अधिक सुरक्षित आहे)")) return;
        off.staff = off.staff.filter(x => x.id !== existing.id);
        ctx.save(); dlg.close(); ctx.show("staff");
      });
    }
    dlg.querySelector("#staffForm").addEventListener("submit", e => {
      e.preventDefault();
      const rec = {
        id: existing ? existing.id : uid(),
        name: dlg.querySelector("#sfName").value.trim(),
        nameMarathi: dlg.querySelector("#sfNameMr").value.trim(),
        sapId: dlg.querySelector("#sfSap").value.trim(),
        designation: dlg.querySelector("#sfDesig").value.trim(),
        designationMarathi: dlg.querySelector("#sfDesigMr").value.trim(),
        category: dlg.querySelector("#sfCat").value,
        status: dlg.querySelector("#sfStat").value,
        joiningDate: dlg.querySelector("#sfJoin").value.trim(),
        relievingDate: dlg.querySelector("#sfRel").value.trim(),
      };
      if (existing) Object.assign(existing, rec); else off.staff.push(rec);
      ctx.save(); dlg.close(); ctx.show("staff");
    });
    dlg.showModal();
  }

  function bindStaff(ctx) {
    const qEl = document.querySelector("#staffQ");
    if (qEl) qEl.addEventListener("input", e => { staffQuery = e.target.value; const p = e.target.selectionStart; ctx.show("staff"); const n = document.querySelector("#staffQ"); if (n) { n.focus(); n.setSelectionRange(p, p); } });
    document.querySelectorAll("[data-sflt]").forEach(b => b.addEventListener("click", () => { staffFilter = b.dataset.sflt; ctx.show("staff"); }));
    const add = document.querySelector("#addStaffBtn");
    if (add) add.addEventListener("click", () => openStaffDialog(ctx, null));
    document.querySelectorAll("[data-sedit]").forEach(b => b.addEventListener("click", () => openStaffDialog(ctx, b.dataset.sedit)));
    document.querySelectorAll("[data-srel]").forEach(b => b.addEventListener("click", () => {
      const st = ensureOffice(ctx.state).staff.find(x => x.id === b.dataset.srel);
      if (!st) return;
      draft.type = st.category === "Outsource" ? "os_relieve" : "mar_relieve";
      draft.staffId = st.id;
      draft.empName = st.category === "Outsource" ? st.name : (st.nameMarathi || st.name);
      draft.empPost = st.category === "Outsource" ? (st.designation || "Operator (Outsource)") : (st.designationMarathi || st.designation || "");
      draft.sapId = st.sapId || "";
      draft.relDate = todayDMY();
      draft.markRelieved = true;
      ctx.show("letters");
    }));
    document.querySelectorAll("[data-strg]").forEach(b => b.addEventListener("click", () => {
      const st = ensureOffice(ctx.state).staff.find(x => x.id === b.dataset.strg);
      if (!st) return;
      draft.type = "trg_relieve";
      draft.staffId = st.id;
      draft.empName = st.name;
      draft.empPost = `${st.designation || "A.E"}${st.sapId ? "(" + st.sapId + ")" : ""}`;
      draft.relDate = todayDMY();
      ctx.show("letters");
    }));
  }

  // ---------------------------------------------------------- Official Letters & Orders Studio (5 Templates)
  const TEMPLATES = [
    { id: "ext_letter", label: "Official Letter (External)" },
    { id: "ot_cov", label: "OT Bill Covering" },
    { id: "os_relieve", label: "Outsource Relieving" },
    { id: "trg_relieve", label: "Training Relieving" },
    { id: "mar_join", label: "Marathi Joining" },
    { id: "mar_relieve", label: "Marathi Relieving" },
    { id: "mar_order", label: "मराठी आदेश / पत्र (Office Order)" },
  ];
  const EXT_LOGOS = { left: "data:image/jpeg;base64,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", right: "data:image/jpeg;base64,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" };

  let draft = {
    type: "ot_cov",
    refNo: "Addl EE/220kV/SS/W’Nagar/",
    date: todayDMY(),
    month: "November - 2026",
    staffId: "",
    empName: "",
    empPost: "",
    sapId: "",
    relDate: todayDMY(),
    newPosting: "220 kV Sub-Station, Jejuri",
    refOrder1: "MSETCL/Trg./2026-27/SE/...",
    refOrder2: "",
    trgName: "Residential Five Days Training Program on Electrical Operation Safety",
    trgPeriod: "17.11.2026 to 21.11.2026",
    trgPlace: "Siemens, Kalwa",
    substitute: "",
    remark: "-",
    markRelieved: false,
    otRows: [{ name: "", hrs: "08:00", remark: "-" }],
    extTo: "M/s. ATLANTA ELECTRICALS PVT LTD\nPLOT No. 1503-04, PHASE-IV, GIDC,\nESTATE, VITHAL UDYOG NAGAR,\nDIST ANAND, GUJRAT-388121",
    extSubject: "Regarding alternate ICT arrangement and financial liabilities during warranty repair of 220/132 kV, 200 MVA ICT-2 at 220 kV Walchandnagar Substation.",
    extRefs: "Your letter No. ...\nEarlier correspondence regarding abnormal DGA values.",
    extSalutation: "Dear Sir,",
    extBody: "With reference to the above, your request has been received.\n\nKindly submit your written confirmation and clarification on the matter at the earliest.\n\nYour early response in this matter is solicited.",
    extCopyTo: "The Executive Engineer, EHV O&M Division, Baramati.\nThe Superintending Engineer, EHV O&M Circle, Solapur.",
    marRefPrefix: "अति का अभि/220 के.व्ही./उपकेंद्र/वानगर/",
    marToTitle: "कार्यकारी अभियंता",
    marToOffice: "अ.उ.दा. सं. व सु. विभाग\nबारामती",
    marToEmail: "ee6230@mahatransco.in",
    marHeading: "",
    marSubject: "220 के. व्ही. उपकेंद्र वालचंदनगर येथील कर्मचाऱ्यांचे भविष्य निर्वाह निधी नामनिर्देशन अर्ज आवश्यक दुरुस्तीसह फेरसादर करणेबाबत.",
    marRefText: "सांघिक कार्यालय, मुंबई यांचेकडून प्राप्त ई-मेल व त्या अनुषंगाने आपल्या कार्यालयाकडून प्राप्त सूचना.",
    marBody: "उपरोक्त विषयान्वये व आपल्या कार्यालयाकडून प्राप्त सूचनेनुसार, 220 के. व्ही. उपकेंद्र वाळचंदनगर येथील खालील कर्मचाऱ्याच्या भविष्य निर्वाह निधी नामनिर्देशन अर्जामध्ये आवश्यक ती दुरुस्ती करण्यात आलेली असून, सदर अर्ज पुढील आवश्यक कार्यवाहीस्तव या पत्रासोबत फेरसादर करण्यात येत आहे.",
    marCol4Title: "अर्जाचा प्रकार",
    marRows: [{ name: "श्रीमती तेजस्विनी रमेश आत्राम\n02929988 (27621)", post: "विद्युत सहाय्यक", detail: "भविष्य निर्वाह निधी नामनिर्देशन अर्ज आवश्यक दुरुस्तीसह फेरसादर करणेबाबत." }],
    marEnclosed: "वरील प्रमाणे",
  };

  function iocHeaderHTML(logos, marathi) {
    const rti = logos && logos.rti ? `<img src="${logos.rti}" alt="" style="width:.82in;height:.52in">` : "";
    const ms = logos && logos.msetcl ? `<img src="${logos.msetcl}" alt="" style="width:2.2in;height:.58in">` : "";
    if (marathi) {
      return `<table class="chdr" style="width:100%"><colgroup><col style="width:52%"><col style="width:48%"></colgroup>
        <tr><td colspan="2" class="c">${rti}${ms}</td></tr>
        <tr><td colspan="2" class="c"><b>महाराष्ट्र राज्य विद्युत पारेषण कंपनी मर्यादित</b></td></tr>
        <tr class="bot"><td colspan="2" class="c"><b><u>अंतर्गत कार्यालयीन पत्रव्यवहार</u></b></td></tr>
        <tr class="top"><td class="box"><b>प्रेषक:</b><br>अतिरिक्त कार्यकारी अभियंता यांचे कार्यालय,<br>२२०/१३२ के.व्ही. उपकेंद्र, वालचंदनगर<br>पत्ता: मु.पो. लासुर्णे (जंक्शन), ता. इंदापूर, पिन - ४१३११७<br>दूरध्वनी: ०२११८-२७२७७७ / ७४४७४४०७५२</td>
        <td class="box"><b>प्रति,</b><br><b>कार्यकारी अभियंता</b><br>अतिउच्चदाब संचलन व सुव्यवस्था विभाग,<br>बारामती</td></tr>
        <tr class="bot"><td class="box">ई-मेल: <u class="ml">adeeh797@mahatransco.in</u></td><td class="box">ई-मेल: <u class="ml">ee6230@mahatransco.in</u></td></tr>
      </table>`;
    }
    return `<table class="chdr" style="width:100%"><colgroup><col style="width:52%"><col style="width:48%"></colgroup>
      <tr><td colspan="2" class="c">${rti}${ms}</td></tr>
      <tr><td colspan="2" class="c"><b>MAHARASHTRA STATE ELECTRICITY TRANSMISSION CO. LTD.</b></td></tr>
      <tr class="bot"><td colspan="2" class="c"><b><u>INTER OFFICE COMMUNICATION</u></b></td></tr>
      <tr class="top"><td class="box"><b>From:</b><br>Office of the: Additional Executive Engineer,<br>220/132 kV Sub-Station, Walchandnagar<br>Address: At Post Lasurne (Junction)<br>Tal – Indapur PIN - 413117<br>Contact No: 02118-272777 / 7447440752</td>
      <td class="box"><b>To:</b><br><b>The Executive Engineer</b><br>EHV O&amp;M Division, Baramati</td></tr>
      <tr class="bot"><td class="box">E-mail Id: <u class="ml">adeeh797@mahatransco.in</u></td><td class="box">E-mail Id: <u class="ml">ee6230@mahatransco.in</u></td></tr>
    </table>`;
  }

  function singleBoxHeaderHTML(logos, marathi) {
    const rti = logos && logos.rti ? `<img src="${logos.rti}" alt="" style="width:.82in;height:.52in">` : "";
    const ms = logos && logos.msetcl ? `<img src="${logos.msetcl}" alt="" style="width:2.2in;height:.58in">` : "";
    if (marathi) {
      return `<table class="chdr" style="width:100%">
        <tr><td class="c">${rti}${ms}</td></tr>
        <tr><td class="c"><b>महाराष्ट्र राज्य विद्युत पारेषण कंपनी मर्यादित</b></td></tr>
        <tr class="top bot"><td class="box c" style="padding:4pt 8pt">
          <b style="font-size:13pt">अतिरिक्त कार्यकारी अभियंता यांचे कार्यालय</b><br>
          २२०/१३२ के.व्ही. उपकेंद्र, वालचंदनगर<br>
          मु.पो. लासुर्णे (जंक्शन), ता. इंदापूर, पिन - ४१३११७ · दूरध्वनी: ०२११८-२७२७७७<br>
          ई-मेल: <u class="ml">adeeh797@mahatransco.in</u>
        </td></tr>
      </table>`;
    }
    return `<table class="chdr" style="width:100%">
      <tr><td class="c">${rti}${ms}</td></tr>
      <tr><td class="c"><b>MAHARASHTRA STATE ELECTRICITY TRANSMISSION CO. LTD.</b></td></tr>
      <tr class="top bot"><td class="box c" style="padding:4pt 8pt">
        <b style="font-size:13pt">Office of the Additional Executive Engineer</b><br>
        220/132 kV Sub-Station, Walchandnagar<br>
        At Post Lasurne (Junction), Tal-Indapur, PIN-413117<br>
        Contact No: 02118-272777 / 7447440752 · Email Id: <u class="ml">adeeh797@mahatransco.in</u>
      </td></tr>
    </table>`;
  }

  function renderLetterPage(d, logos, paper) {
    const [w, h] = paper === "Letter" ? [8.5, 11] : [8.27, 11.69];
    const isMar = d.type === "mar_join" || d.type === "mar_relieve" || d.type === "mar_order";
    const fontCls = isMar ? "cover letter-mr" : "cover";
    let body = "";
    if (d.type === "ext_letter") {
      const refs = String(d.extRefs || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      const copies = String(d.extCopyTo || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      const paras = String(d.extBody || "").split(/\r?\n\s*\r?\n/).map(p => p.trim()).filter(Boolean);
      const bodyHtml = paras.map(p => {
        const isHeading = /^\d+\./.test(p) && p.length < 95 && !p.includes("\n");
        return isHeading
          ? `<p class="p" style="margin:10pt 0 4pt"><b>${esc(p)}</b></p>`
          : `<p class="p" style="margin:0 0 9pt;text-align:justify;line-height:1.3">${esc(p).replace(/\n/g, "<br>")}</p>`;
      }).join("");
      const extBody = `
        <table class="ext-hdr">
          <tr>
            <td style="width:18%;text-align:center"><img src="${EXT_LOGOS.left}" alt="MAHATRANSCO" style="max-width:100%;max-height:76px;object-fit:contain"></td>
            <td style="width:62%;text-align:center;line-height:1.25;font-size:10.5pt">
              <b style="font-size:11pt">MAHARASHTRA STATE ELECTRICITY<br>TRANSMISSION CO. LTD.</b><br>
              <b>Government of Maharashtra (Undertaking)</b><br>
              <b>(CIN: U40109MH2005SGC153646)</b><br>
              <b>OFFICE OF THE ADDITIONAL EXECUTIVE ENGINEER</b><br>
              <b style="font-size:11pt">220/132 kV Sub-Station, Walchandnagar</b><br>
              <b>Address: At Post Lasurne (Junction)</b><br>
              <b>Tal – Indapur &nbsp; PIN - 413117</b><br>
              <b>Contact No: 7447440725</b><br>
              EHV O&amp;M Division Baramati, Pune<br>
              E mail: <u class="ml">adeeh797@mahatransco.in</u>,
            </td>
            <td style="width:20%;text-align:center"><img src="${EXT_LOGOS.right}" alt="पुण्यश्लोक ३००" style="max-width:100%;max-height:78px;object-fit:contain"></td>
          </tr>
        </table>
        <p class="ref" style="margin:10pt 0 12pt;font-weight:700">Ref No: ${esc(d.refNo)}<span style="position:absolute;right:0">Date: ${esc(d.date)}</span></p>
        <p class="p" style="margin:0 0 10pt"><b>To,</b><br>${esc(d.extTo || "").replace(/\n/g, "<br>")}</p>
        <p class="p" style="margin:0 0 10pt;text-align:justify"><b>Subject: ${esc(d.extSubject || "")}</b></p>
        ${refs.length ? `<p class="p" style="margin:0 0 4pt"><b>Reference:</b></p><ol style="margin:0 0 10pt;padding-left:22pt;line-height:1.35">${refs.map(r => `<li>${esc(r)}</li>`).join("")}</ol>` : ""}
        <p class="p" style="margin:0 0 8pt">${esc(d.extSalutation || "Dear Sir,")}</p>
        ${bodyHtml}
        <div style="margin:26pt 0 16pt;margin-left:56%;text-align:center;line-height:1.35;break-inside:avoid">
          Yours faithfully,<br><br>
          Additional Executive Engineer<br>
          <b>220/132 kV Substation, Walchandnagar</b>
        </div>
        ${copies.length ? `<div style="break-inside:avoid"><p class="p" style="margin:0 0 4pt"><b>Copy submitted to:</b></p><ol style="margin:0;padding-left:22pt;line-height:1.35">${copies.map(c => `<li>${esc(c)}</li>`).join("")}</ol></div>` : ""}`;
      return `<section class="page cover flowpage" style="width:8.27in;min-height:11.69in"><div class="cbody flowbody">${extBody}</div></section>`;
    }
    if (d.type === "ot_cov") {
      const rows = (d.otRows || []).filter(r => r.name || r.hrs).map((r, i) =>
        `<tr><td>${i + 1}</td><td style="text-align:left">${esc(r.name)}</td><td>${esc(r.hrs)}</td><td>${esc(r.remark || "-")}</td></tr>`
      ).join("") || `<tr><td>1</td><td style="text-align:left">—</td><td>08:00</td><td>-</td></tr>`;
      body = `${iocHeaderHTML(logos, false)}
        <p class="ref" style="margin-top:6pt">Ref No: ${esc(d.refNo)}<span style="position:absolute;right:0">Date: ${esc(d.date)}</span></p>
        <p class="p" style="margin:10pt 0"><b>Subject:</b> &nbsp; <b>Submission of over time bill for the month of ${esc(d.month)}.</b></p>
        <p class="p15"><span class="tab"></span>With reference to the above subject, please find enclosed herewith over time bill of following employee(s). The details are as below.</p>
        <table class="ltbl"><thead><tr><th style="width:9%">Sr. No.</th><th style="width:49%">Name of employee / SAP No.</th><th style="width:20%">Over Time Hrs</th><th style="width:22%">Remark</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="p15" style="margin-top:14pt"><span class="tab"></span>Submitted for information and further needful please.</p>
        <p class="gap15"></p>
        <p class="p sign"><b>Additional Executive Engineer</b></p>
        <p class="p sign">220/132 kV Sub-Station Walchandnagar</p>
        <p class="p" style="margin-top:10pt"><b>Enclosed:</b></p>
        <ol class="enc"><li>Over time bills of above employees.</li></ol>`;
    } else if (d.type === "os_relieve") {
      body = `${iocHeaderHTML(logos, false)}
        <p class="ref" style="margin-top:6pt">Ref No: ${esc(d.refNo)}<span style="position:absolute;right:0">Date: ${esc(d.date)}</span></p>
        <p class="p" style="text-align:center;font-size:13pt;margin:16pt 0"><b><u>OFFICE ORDER</u></b></p>
        <p class="p">To,<br>${esc(d.empName || "Employee Name")}<br>${esc(d.empPost || "Operator (Outsource)")}<br>220/132 kV Sub-Station, Walchandnagar</p>
        <p class="p" style="margin:14pt 0 12pt;text-align:center"><b>Subject: Relieving Order</b></p>
        <p class="p15"><span class="tab"></span>This is to inform you that you are hereby relieved from your duties at 220/132 kV Sub-Station, Walchandnagar with effect from <b>${esc(d.relDate)}</b>, as per the instructions received from the competent authority.</p>
        <p class="p15" style="margin-top:8pt"><span class="tab"></span>You are directed to report to <b>${esc(d.newPosting)}</b> and join your duties there immediately. All your responsibilities at the current location stand transferred.</p>
        <p class="p15" style="margin-top:8pt"><span class="tab"></span>We appreciate your work and wish you the best at your new place of posting.</p>
        <p class="gap15"></p><p class="gap15"></p>
        <p class="p sign"><b>Additional Executive Engineer</b></p>
        <p class="p sign">220/132 kV Sub-Station Walchandnagar</p>`;
    } else if (d.type === "trg_relieve") {
      body = `${singleBoxHeaderHTML(logos, false)}
        <p class="ref" style="margin-top:6pt">Ref No: ${esc(d.refNo)}<span style="position:absolute;right:0">Date: ${esc(d.date)}</span></p>
        <p class="p" style="text-align:center;font-size:13pt;margin:14pt 0"><b><u>OFFICE ORDER</u></b></p>
        <p class="p15"><span class="tab"></span>As per reference order No. <b>${esc(d.refOrder1)}</b> for <b>${esc(d.trgName)}</b> scheduled from dtd. <b>${esc(d.trgPeriod)}</b> at <b>${esc(d.trgPlace)}</b>, following employee is relieved for attending the above training.</p>
        <table class="ltbl"><thead><tr><th style="width:7%">Sr.</th><th style="width:24%">Employee Name</th><th style="width:16%">Post / SAP No</th><th style="width:20%">Training Period</th><th style="width:14%">Relieved on</th><th style="width:19%">Remark</th></tr></thead>
          <tbody><tr><td>1</td><td><b>${esc(d.empName || "—")}</b></td><td><b>${esc(d.empPost || "—")}</b></td><td><b>${esc(d.trgPeriod)}</b></td><td><b>${esc(d.relDate)}</b></td><td>${d.substitute ? "Substitute of <b>" + esc(d.substitute) + "</b>" : esc(d.remark || "-")}</td></tr></tbody></table>
        <p class="p15" style="margin-top:14pt">Submitted for further needful please.</p>
        <p class="gap15"></p>
        <p class="p sign"><b>Additional Executive Engineer</b></p>
        <p class="p sign">220/132 kV Sub-Station Walchandnagar</p>
        <p class="p" style="margin-top:10pt"><b>Enclosed:</b><br>&nbsp;&nbsp;&nbsp;&nbsp;1) Training order<br>&nbsp;&nbsp;&nbsp;&nbsp;2) Substitute Mail</p>`;
    } else if (d.type === "mar_order") {
      const rti = logos && logos.rti ? `<img src="${logos.rti}" alt="" style="width:.82in;height:.52in;margin-right:6pt">` : "";
      const ms = logos && logos.msetcl ? `<img src="${logos.msetcl}" alt="" style="width:2.2in;height:.58in">` : "";
      const rows = (d.marRows || []).filter(r => (r.name || "").trim() || (r.post || "").trim() || (r.detail || "").trim());
      const tblHtml = rows.length ? `<table class="ltbl" style="margin:12pt 0"><thead><tr><th style="width:8%">अ. क्र.</th><th style="width:30%">नाव</th><th style="width:20%">पदनाम</th><th style="width:42%">${esc(d.marCol4Title || "अर्जाचा प्रकार")}</th></tr></thead><tbody>${rows.map((r, idx) =>
        `<tr><td>${idx + 1}</td><td style="text-align:center">${esc(r.name).replace(/\n/g, "<br>")}</td><td>${esc(r.post).replace(/\n/g, "<br>")}</td><td style="text-align:left">${esc(r.detail).replace(/\n/g, "<br>")}</td></tr>`
      ).join("")}</tbody></table>` : "";
      const paras = String(d.marBody || "").split(/\r?\n\s*\r?\n/).map(p => p.trim()).filter(Boolean);
      const bodyParas = paras.map(p => `<p class="p15" style="margin:8pt 0;text-align:justify"><span class="tab"></span>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
      const marBodyHtml = `
        <table class="chdr" style="width:100%;margin-bottom:6pt"><colgroup><col style="width:58%"><col style="width:42%"></colgroup>
          <tr><td colspan="2" class="c">${rti}${ms}</td></tr>
          <tr class="bot"><td colspan="2" class="c" style="padding-bottom:4pt"><b style="font-size:12pt">महाराष्ट्र राज्य विद्युत पारेषण कंपनी लि.</b></td></tr>
          <tr class="top bot">
            <td class="box" style="vertical-align:top;padding:5pt 6pt;line-height:1.3">
              <b>द्वारा:</b><br>
              <b>अति. कार्यकारी अभियंता</b><br>
              220/132 के. व्ही. उपकेंद्र वालचंदनगर<br>
              पत्ता: 220 के. व्ही. उपकेंद्र वालचंदनगर<br>
              जंक्शन (आनंदघन) ता - इंदापूर जिल्हा - पुणे,<br>
              पिन - 413 117 फोन - 02118 272777<br>
              E-mail Id: <u class="ml">adeeh797@mahatransco.in</u>
            </td>
            <td class="box" style="vertical-align:top;padding:5pt 6pt;line-height:1.3">
              <b>प्रति,</b><br>
              <b>${esc(d.marToTitle || "कार्यकारी अभियंता")}</b><br>
              ${esc(d.marToOffice || "अ.उ.दा. सं. व सु. विभाग\nबारामती").replace(/\n/g, "<br>")}<br><br>
              ${d.marToEmail ? `E-mail Id: <u class="ml">${esc(d.marToEmail)}</u>` : ""}
            </td>
          </tr>
        </table>
        <p class="ref" style="margin:8pt 0 10pt">संदर्भ: ${esc(d.marRefPrefix != null ? d.marRefPrefix : "अति का अभि/220 के.व्ही./उपकेंद्र/वानगर/")}<span style="position:absolute;right:0">दिनांक: ${esc(d.date)}</span></p>
        ${(d.marHeading || "").trim() ? `<p class="p" style="text-align:center;font-size:13.5pt;margin:10pt 0"><b><u>${esc(d.marHeading)}</u></b></p>` : ""}
        ${(d.marSubject || "").trim() ? `<p class="p" style="margin:8pt 0;text-align:justify"><b>विषय: ${esc(d.marSubject)}</b></p>` : ""}
        ${(d.marRefText || "").trim() ? `<p class="p" style="margin:6pt 0 10pt;text-align:justify"><b>संदर्भ:</b> ${esc(d.marRefText).replace(/\n/g, "<br>")}</p>` : ""}
        ${bodyParas}
        ${tblHtml}
        <div style="margin:26pt 0 10pt;margin-left:52%;text-align:center;line-height:1.35;break-inside:avoid">
          <b>अतिरिक्त कार्यकारी अभियंता</b><br>
          220/132 के. व्ही. उपकेंद्र वालचंदनगर
        </div>
        ${(d.marEnclosed || "").trim() ? `<p class="p" style="margin-top:8pt"><b>सोबत:</b> ${esc(d.marEnclosed)}</p>` : ""}`;
      return `<section class="page cover letter-mr flowpage" style="width:8.27in;min-height:11.69in"><div class="cbody flowbody">${marBodyHtml}</div></section>`;
    } else if (d.type === "mar_join") {
      body = `${iocHeaderHTML(logos, true)}
        <p class="ref" style="margin-top:6pt">जा.क्र.: अति.का.अ./२२० के.व्ही.उपकेंद्र/वालचंदनगर/<span style="position:absolute;right:0">दिनांक: ${esc(d.date)}</span></p>
        <p class="p" style="margin:10pt 0 4pt"><b>विषय: रुजू अहवाल सादर करणेबाबत.</b></p>
        <p class="p"><b>संदर्भ:</b> १) ${esc(d.refOrder1 || "कार्यालयीन आदेश क्र. ...")}${d.refOrder2 ? `<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;२) ${esc(d.refOrder2)}` : ""}</p>
        <p class="p15" style="margin-top:10pt"><span class="tab"></span>उपरोक्त संदर्भीय विषयान्वये कळविण्यात येते की, २२०/१३२ के.व्ही. उपकेंद्र वालचंदनगर येथे खालील कर्मचारी दिलेल्या दिनांकास कर्तव्यावर रुजू झाले आहेत. त्यांचा रुजू अहवाल पुढील योग्य त्या कार्यवाहीसाठी सविनय सादर करण्यात येत आहे.</p>
        <table class="ltbl"><thead><tr><th style="width:10%">अ.क्र.</th><th style="width:42%">कर्मचाऱ्याचे नाव व SAP क्र.</th><th style="width:48%">तपशील</th></tr></thead>
          <tbody><tr><td>१</td><td><b>${esc(d.empName || "—")}</b>${d.sapId ? `<br>(SAP: ${esc(d.sapId)})` : ""}</td><td style="text-align:left">दि. <b>${esc(d.relDate)}</b> रोजी ${esc(d.empPost || "")} या पदावर २२०/१३२ के.व्ही. उपकेंद्र वालचंदनगर येथे रुजू झाले आहेत.</td></tr></tbody></table>
        <p class="gap15"></p>
        <p class="p sign"><b>अतिरिक्त कार्यकारी अभियंता</b></p>
        <p class="p sign">२२०/१३२ के.व्ही. उपकेंद्र, वालचंदनगर</p>
        <p class="p" style="margin-top:8pt"><b>सोबत:</b> रुजू अहवाल प्रत.</p>`;
    } else {
      body = `${singleBoxHeaderHTML(logos, true)}
        <p class="ref" style="margin-top:6pt">जा.क्र.: अति.का.अ./२२० के.व्ही.उपकेंद्र/वालचंदनगर/<span style="position:absolute;right:0">दिनांक: ${esc(d.date)}</span></p>
        <p class="p" style="text-align:center;font-size:13.5pt;margin:14pt 0"><b><u>कार्यमुक्ती आदेश</u></b></p>
        <p class="p15"><span class="tab"></span>संदर्भीय कार्यालयीन आदेश क्र. <b>${esc(d.refOrder1 || "...")}</b> अन्वये, २२०/१३२ के.व्ही. उपकेंद्र वालचंदनगर येथे कार्यरत असलेले <b>${esc(d.empName || "—")}</b> (${esc(d.empPost || "पद")}${d.sapId ? `, SAP क्र. ${esc(d.sapId)}` : ""}) यांना <b>${esc(d.newPosting)}</b> येथे बदली / नेमणूक झाल्याने दि. <b>${esc(d.relDate)}</b> रोजी कार्यालयीन वेळेनंतर या कार्यालयातून कार्यमुक्त (Relieve) करण्यात येत आहे.</p>
        <p class="p15" style="margin-top:8pt"><span class="tab"></span>त्यांना सूचित करण्यात येते की त्यांनी आपला संपूर्ण कार्यभार सुपूर्द करून नवीन नेमणुकीच्या ठिकाणी तात्काळ रुजू व्हावे.</p>
        <p class="gap15"></p>
        <p class="p sign"><b>अतिरिक्त कार्यकारी अभियंता</b></p>
        <p class="p sign">२२०/१३२ के.व्ही. उपकेंद्र, वालचंदनगर</p>
        <p class="p" style="margin-top:12pt"><b>प्रत:</b><br><b>${esc(d.empName || "—")}</b> (${esc(d.empPost || "")}), २२०/१३२ के.व्ही. उपकेंद्र, वालचंदनगर.</p>
        <p class="p" style="margin-top:8pt"><b>प्रत सविनय सादर:</b><br>कार्यकारी अभियंता, अतिउच्चदाब संचलन व सुव्यवस्था विभाग, बारामती यांना माहितीसाठी सविनय सादर.</p>`;
    }
    return `<section class="page ${fontCls}" style="width:${w}in;height:${h}in"><div class="cbody" style="left:.85in;right:.75in;top:.35in;width:calc(${w}in - 1.6in)">${body}</div></section>`;
  }

  function viewLetters(state, logos) {
    const off = ensureOffice(state);
    const activeStaff = off.staff.filter(s => s.status !== "Relieved");
    const staffOpts = `<option value="">— Staff Master मधून निवडा (किंवा खाली टाईप करा) —</option>` +
      activeStaff.map(s => `<option value="${esc(s.id)}" ${draft.staffId === s.id ? "selected" : ""}>${esc(s.name)} ${s.sapId ? "(" + esc(s.sapId) + ")" : ""} · ${esc(s.category)}</option>`).join("");
    const paper = (state.settings && state.settings.paper) || "A4";
    const previewHtml = renderLetterPage(draft, logos, paper);

    let extraFields = "";
    if (draft.type === "ext_letter") {
      extraFields = `
        <label style="grid-column:1/-1">To (Recipient Name &amp; Address)<textarea data-lf="extTo" rows="3">${esc(draft.extTo)}</textarea></label>
        <label style="grid-column:1/-1">Subject<textarea data-lf="extSubject" rows="2">${esc(draft.extSubject)}</textarea></label>
        <label style="grid-column:1/-1">Reference (one per line)<textarea data-lf="extRefs" rows="3">${esc(draft.extRefs)}</textarea></label>
        <label>Salutation<input data-lf="extSalutation" value="${esc(draft.extSalutation)}"></label>
        <label style="grid-column:1/-1">Letter Body (blank line = new paragraph; multi-page supported!)<textarea data-lf="extBody" rows="8">${esc(draft.extBody)}</textarea></label>
        <label style="grid-column:1/-1">Copy submitted to (one per line)<textarea data-lf="extCopyTo" rows="2">${esc(draft.extCopyTo)}</textarea></label>`;
    } else if (draft.type === "ot_cov") {
      extraFields = `<label>OT Month<input data-lf="month" value="${esc(draft.month)}"></label>
        <div style="grid-column:1/-1"><b>OT Employees</b>
          <div id="otList" class="list" style="margin:6px 0">${draft.otRows.map((r, k) => `<div class="row" style="flex-wrap:nowrap">
            <input data-ot="${k}:name" placeholder="Name - SAP No." value="${esc(r.name)}" style="flex:3">
            <input data-ot="${k}:hrs" placeholder="08:00" value="${esc(r.hrs)}" style="flex:1">
            <input data-ot="${k}:remark" placeholder="Remark" value="${esc(r.remark)}" style="flex:1">
            <button type="button" data-otdel="${k}" style="padding:4px 8px">✕</button></div>`).join("")}</div>
          <div class="row"><button type="button" id="otAddRow">+ Add Row</button>
            ${activeStaff.length ? `<select id="otPickStaff" style="width:auto"><option value="">+ Pick from Staff Master…</option>${activeStaff.map(s => `<option value="${esc(s.id)}">${esc(s.name)}${s.sapId ? " - " + esc(s.sapId) : ""}</option>`).join("")}</select>` : ""}
          </div></div>`;
    } else if (draft.type === "os_relieve" || draft.type === "mar_relieve") {
      extraFields = `<label style="grid-column:1/-1">Staff Master<select id="lfStaff">${staffOpts}</select></label>
        <label>Employee Name<input data-lf="empName" value="${esc(draft.empName)}"></label>
        <label>Designation / Post<input data-lf="empPost" value="${esc(draft.empPost)}"></label>
        ${draft.type === "mar_relieve" ? `<label>SAP ID<input data-lf="sapId" value="${esc(draft.sapId)}"></label><label>संदर्भ आदेश क्र.<input data-lf="refOrder1" value="${esc(draft.refOrder1)}"></label>` : ""}
        <label>Relieving Date<input data-lf="relDate" value="${esc(draft.relDate)}"></label>
        <label>New Substation / Posting<input data-lf="newPosting" value="${esc(draft.newPosting)}"></label>
        ${draft.staffId ? `<label style="grid-column:1/-1;display:flex;gap:8px;align-items:center;font-size:.86rem;color:var(--ink)"><input type="checkbox" id="lfMarkRel" ${draft.markRelieved ? "checked" : ""} style="width:auto"> Save केल्यावर या कर्मचाऱ्याचा स्टेटस Staff Master मध्ये <b>Relieved</b> करा</label>` : ""}`;
    } else if (draft.type === "trg_relieve") {
      extraFields = `<label style="grid-column:1/-1">Staff Master<select id="lfStaff">${staffOpts}</select></label>
        <label>Employee Name<input data-lf="empName" value="${esc(draft.empName)}"></label>
        <label>Post / SAP No<input data-lf="empPost" value="${esc(draft.empPost)}"></label>
        <label>Ref. Training Order No.<input data-lf="refOrder1" value="${esc(draft.refOrder1)}"></label>
        <label>Training Program Name<input data-lf="trgName" value="${esc(draft.trgName)}"></label>
        <label>Training Period<input data-lf="trgPeriod" value="${esc(draft.trgPeriod)}"></label>
        <label>Training Venue<input data-lf="trgPlace" value="${esc(draft.trgPlace)}"></label>
        <label>Relieved on Date<input data-lf="relDate" value="${esc(draft.relDate)}"></label>
        <label>Substitute Name<input data-lf="substitute" value="${esc(draft.substitute)}"></label>`;
    } else if (draft.type === "mar_order") {
      extraFields = `
        <label style="grid-column:1/-1">संदर्भ / जा.क्र. (Ref Prefix)<input data-lf="marRefPrefix" value="${esc(draft.marRefPrefix)}"></label>
        <label>प्रति (पदनाम)<input data-lf="marToTitle" value="${esc(draft.marToTitle)}"></label>
        <label>प्रति (ई-मेल)<input data-lf="marToEmail" value="${esc(draft.marToEmail)}"></label>
        <label style="grid-column:1/-1">प्रति (कार्यालय व पत्ता)<textarea data-lf="marToOffice" rows="2">${esc(draft.marToOffice)}</textarea></label>
        <label style="grid-column:1/-1">शीर्षक (पर्यायी — उदा. कार्यालयीन आदेश; Covering साठी रिकामे ठेवा)<input data-lf="marHeading" placeholder="कार्यालयीन आदेश (पर्यायी)" value="${esc(draft.marHeading)}"></label>
        <label style="grid-column:1/-1">विषय<textarea data-lf="marSubject" rows="2">${esc(draft.marSubject)}</textarea></label>
        <label style="grid-column:1/-1">संदर्भ (पर्यायी)<textarea data-lf="marRefText" rows="2">${esc(draft.marRefText)}</textarea></label>
        <label style="grid-column:1/-1">मजकूर (नवीन परिच्छेदासाठी रिकामी ओळ सोडा)<textarea data-lf="marBody" rows="4">${esc(draft.marBody)}</textarea></label>
        <label>टेबल कॉलम ४ शीर्षक<input data-lf="marCol4Title" value="${esc(draft.marCol4Title)}"></label>
        <label>सोबत (पर्यायी)<input data-lf="marEnclosed" value="${esc(draft.marEnclosed)}"></label>
        <div style="grid-column:1/-1"><b>कर्मचारी तपशील टेबल (पर्यायी — सर्व ओळी रिकाम्या ठेवल्यास टेबल लपेल)</b>
          <div id="marList" class="list" style="margin:6px 0">${(draft.marRows || []).map((r, k) => `<div class="grid" style="grid-template-columns:2fr 1.2fr 2.4fr auto;gap:6px;align-items:start">
            <textarea data-mr="${k}:name" rows="2" placeholder="नाव व SAP क्र.">${esc(r.name)}</textarea>
            <input data-mr="${k}:post" placeholder="पदनाम" value="${esc(r.post)}">
            <textarea data-mr="${k}:detail" rows="2" placeholder="अर्जाचा प्रकार / तपशील">${esc(r.detail)}</textarea>
            <button type="button" data-mrdel="${k}" style="padding:4px 8px">✕</button></div>`).join("")}</div>
          <div class="row"><button type="button" id="marAddRow">+ Add Row</button>
            ${activeStaff.length ? `<select id="marPickStaff" style="width:auto"><option value="">+ Staff Master मधून निवडा…</option>${activeStaff.map(s => `<option value="${esc(s.id)}">${esc(s.nameMarathi || s.name)}${s.sapId ? " (" + esc(s.sapId) + ")" : ""}</option>`).join("")}</select>` : ""}
          </div></div>`;
    } else {
      extraFields = `<label style="grid-column:1/-1">Staff Master (किंवा नवीन नाव)<select id="lfStaff">${staffOpts}</select></label>
        <label>कर्मचाऱ्याचे नाव (मराठी)<input data-lf="empName" value="${esc(draft.empName)}"></label>
        <label>SAP क्र.<input data-lf="sapId" value="${esc(draft.sapId)}"></label>
        <label>पद (मराठी)<input data-lf="empPost" value="${esc(draft.empPost)}"></label>
        <label>रुजू दिनांक<input data-lf="relDate" value="${esc(draft.relDate)}"></label>
        <label>संदर्भ १<input data-lf="refOrder1" value="${esc(draft.refOrder1)}"></label>
        <label>संदर्भ २ (पर्यायी)<input data-lf="refOrder2" value="${esc(draft.refOrder2)}"></label>`;
    }

    return `<div class="letter-studio">
      <section class="card noprint">
        <h2>Official Letters &amp; Orders</h2>
        <div class="tpl-picker" role="tablist" aria-label="Letter formats">${TEMPLATES.map(t => `<button type="button" class="${draft.type === t.id ? "primary" : ""}" data-ltpl="${t.id}">${esc(t.label)}</button>`).join("")}</div>
        <details class="form-group" open><summary>✎ Letter Details</summary>
          <div class="grid">
            <label>Ref No.<input data-lf="refNo" value="${esc(draft.refNo)}"></label>
            <label>Date<input data-lf="date" value="${esc(draft.date)}"></label>
            ${extraFields}
          </div>
        </details>
        <div class="sticky-action-bar">
          <button type="button" class="primary" id="letterPrint">⎙ Preview / Print / PDF</button>
          <button type="button" id="letterSave">💾 Save to History</button>
        </div>
        ${off.letters.length ? `<details><summary>Saved Letters (${off.letters.length})</summary>
          <div class="list" style="margin-top:8px">${off.letters.slice(0, 15).map((l, k) => `<div class="row" style="justify-content:space-between;padding:6px 8px;background:var(--bg);border-radius:6px">
            <span style="font-size:.84rem"><b>${esc(l.title)}</b> · ${esc(l.date)}</span>
            <span class="row"><button type="button" data-lopen="${k}" style="padding:3px 8px;font-size:.78rem">Open</button><button type="button" class="danger" data-ldel="${k}" style="padding:3px 8px;font-size:.78rem">✕</button></span>
          </div>`).join("")}</div></details>` : ""}
      </section>
      <section id="printArea"><div class="pages"><div class="pagebox ${draft.type === "ext_letter" || draft.type === "mar_order" ? "a4flow" : ""}" data-group="letter">${previewHtml}</div></div></section>
    </div>`;
  }

  function bindLetters(ctx) {
    const refreshPreview = () => {
      const box = document.querySelector('#printArea .pagebox[data-group="letter"]');
      if (box) {
        box.innerHTML = renderLetterPage(draft, ctx.logos, (ctx.state.settings && ctx.state.settings.paper) || "A4");
        ctx.fitPages();
      }
    };
    document.querySelectorAll("[data-ltpl]").forEach(b => b.addEventListener("click", () => { draft.type = b.dataset.ltpl; ctx.show("letters"); }));
    document.querySelectorAll("[data-lf]").forEach(inp => inp.addEventListener("input", () => { draft[inp.dataset.lf] = inp.value; refreshPreview(); }));
    const markRel = document.querySelector("#lfMarkRel");
    if (markRel) markRel.addEventListener("change", () => { draft.markRelieved = markRel.checked; });
    const staffSel = document.querySelector("#lfStaff");
    if (staffSel) staffSel.addEventListener("change", () => {
      const st = ensureOffice(ctx.state).staff.find(x => x.id === staffSel.value);
      draft.staffId = staffSel.value;
      if (st) {
        const isMar = draft.type === "mar_join" || draft.type === "mar_relieve";
        draft.empName = isMar ? (st.nameMarathi || st.name) : st.name;
        draft.empPost = draft.type === "trg_relieve" ? `${st.designation || "A.E"}${st.sapId ? "(" + st.sapId + ")" : ""}` : (isMar ? (st.designationMarathi || st.designation || "") : (st.designation || ""));
        draft.sapId = st.sapId || "";
      }
      ctx.show("letters");
    });
    document.querySelectorAll("[data-ot]").forEach(inp => inp.addEventListener("input", () => {
      const [idx, k] = inp.dataset.ot.split(":");
      draft.otRows[Number(idx)][k] = inp.value; refreshPreview();
    }));
    document.querySelectorAll("[data-otdel]").forEach(b => b.addEventListener("click", () => {
      draft.otRows.splice(Number(b.dataset.otdel), 1);
      if (!draft.otRows.length) draft.otRows.push({ name: "", hrs: "08:00", remark: "-" });
      ctx.show("letters");
    }));
    const otAdd = document.querySelector("#otAddRow");
    if (otAdd) otAdd.addEventListener("click", () => { draft.otRows.push({ name: "", hrs: "08:00", remark: "-" }); ctx.show("letters"); });
    const otPick = document.querySelector("#otPickStaff");
    if (otPick) otPick.addEventListener("change", () => {
      const st = ensureOffice(ctx.state).staff.find(x => x.id === otPick.value);
      if (st) {
        const label = st.name + (st.sapId ? " - " + st.sapId : "");
        if (draft.otRows.length === 1 && !draft.otRows[0].name) draft.otRows[0].name = label;
        else draft.otRows.push({ name: label, hrs: "08:00", remark: "-" });
        ctx.show("letters");
      }
    });
    document.querySelectorAll("[data-mr]").forEach(inp => inp.addEventListener("input", () => {
      const [idx, k] = inp.dataset.mr.split(":");
      draft.marRows[Number(idx)][k] = inp.value; refreshPreview();
    }));
    document.querySelectorAll("[data-mrdel]").forEach(b => b.addEventListener("click", () => {
      draft.marRows.splice(Number(b.dataset.mrdel), 1);
      if (!draft.marRows.length) draft.marRows.push({ name: "", post: "", detail: "" });
      ctx.show("letters");
    }));
    const marAdd = document.querySelector("#marAddRow");
    if (marAdd) marAdd.addEventListener("click", () => { draft.marRows.push({ name: "", post: "", detail: "" }); ctx.show("letters"); });
    const marPick = document.querySelector("#marPickStaff");
    if (marPick) marPick.addEventListener("change", () => {
      const st = ensureOffice(ctx.state).staff.find(x => x.id === marPick.value);
      if (st) {
        const nm = (st.nameMarathi || st.name) + (st.sapId ? "\n(" + st.sapId + ")" : "");
        const post = st.designationMarathi || st.designation || "";
        const det = draft.marSubject || "";
        if (draft.marRows.length === 1 && !draft.marRows[0].name) draft.marRows[0] = { name: nm, post, detail: det };
        else draft.marRows.push({ name: nm, post, detail: det });
        ctx.show("letters");
      }
    });
    const saveBtn = document.querySelector("#letterSave");
    if (saveBtn) saveBtn.addEventListener("click", () => {
      const off = ensureOffice(ctx.state);
      const t = (TEMPLATES.find(x => x.id === draft.type) || {}).label || draft.type;
      off.letters.unshift({ id: uid(), title: `${t}${draft.empName ? " — " + draft.empName : ""}`, date: draft.date, data: structuredClone(draft) });
      if (draft.markRelieved && draft.staffId && (draft.type === "os_relieve" || draft.type === "mar_relieve")) {
        const st = off.staff.find(x => x.id === draft.staffId);
        if (st) { st.status = "Relieved"; st.relievingDate = draft.relDate; }
      }
      ctx.save(); ctx.toast("Letter saved!"); ctx.show("letters");
    });
    const printBtn = document.querySelector("#letterPrint");
    if (printBtn) printBtn.addEventListener("click", () => {
      if (window.ImprestPrint) window.ImprestPrint.printCurrent(`Letter_${draft.type || "Official"}`, "portrait");
      else window.print();
    });
    document.querySelectorAll("[data-lopen]").forEach(b => b.addEventListener("click", () => {
      const rec = ensureOffice(ctx.state).letters[Number(b.dataset.lopen)];
      if (rec && rec.data) { draft = structuredClone(rec.data); ctx.show("letters"); }
    }));
    document.querySelectorAll("[data-ldel]").forEach(b => b.addEventListener("click", () => {
      ensureOffice(ctx.state).letters.splice(Number(b.dataset.ldel), 1);
      ctx.save(); ctx.show("letters");
    }));
    ctx.fitPages();
  }

  root.OfficeSuite = { ensureOffice, viewHome, viewStaff, bindStaff, viewLetters, bindLetters, renderLetterPage };
})(typeof window !== "undefined" ? window : globalThis);
