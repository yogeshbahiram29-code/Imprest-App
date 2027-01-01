/* MSETCL Office Suite — Phase 4 (Exact FA-02 Format + Monthly Combined TA Covering Letter).
 *   - Page 1 (A4 Landscape): Exact red/maroon pre-printed FA-02 प्रवास तपशील + blue ink values, 10 fixed rows.
 *   - Page 2 (A4 Portrait):  Exact red/maroon FORM NO FA - 02 (हिशोब व प्रमाणपत्र) + digit boxes + certificates.
 *   - Monthly TA Covering Letter (exact cov_H797_TA_Bill_Oct_2024.docx format) auto-combining all employees of a month.
 */
(function (root) {
  "use strict";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const uid = () => "ta_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const fmt2 = v => (v !== "" && v != null && Number.isFinite(Number(v)) && Number(v) !== 0) ? Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
  const fmt1 = v => (v !== "" && v != null && Number.isFinite(Number(v))) ? Number(v).toFixed(1) : "";

  const MR_0_99 = [
    "शून्य","एक","दोन","तीन","चार","पाच","सहा","सात","आठ","नऊ",
    "दहा","अकरा","बारा","तेरा","चौदा","पंधरा","सोळा","सतरा","अठरा","एकोणीस",
    "वीस","एकवीस","बावीस","तेवीस","चोवीस","पंचवीस","सव्वीस","सत्तावीस","अठ्ठावीस","एकोणतीस",
    "तीस","एकतीस","बत्तीस","तेहतीस","चौतीस","पस्तीस","छत्तीस","सदतीस","अडतीस","एकोणचाळीस",
    "चाळीस","एक्केचाळीस","बेचाळीस","त्रेचाळीस","चव्वेचाळीस","पंचेचाळीस","सेहेचाळीस","सत्तेचाळीस","अठ्ठेचाळीस","एकोणपन्नास",
    "पन्नास","एक्कावन्न","बावन्न","त्रेपन्न","चोपन्न","पंचावन्न","छप्पन्न","सत्तावन्न","अठ्ठावन्न","एकोणसाठ",
    "साठ","एकसष्ठ","बासष्ठ","त्रेसष्ठ","चौसष्ठ","पासष्ठ","सहासष्ठ","सदुसष्ठ","अडुसष्ठ","एकोणसत्तर",
    "सत्तर","एक्काहत्तर","बाहत्तर","त्र्याहत्तर","चौऱ्याहत्तर","पंच्याहत्तर","शहात्तर","सत्त्याहत्तर","अठ्ठ्याहत्तर","एकोणऐंशी",
    "ऐंशी","एक्क्याऐंशी","ब्याऐंशी","त्र्याऐंशी","चौऱ्याऐंशी","पंच्याऐंशी","शहाऐंशी","सत्त्याऐंशी","अठ्ठ्याऐंशी","एकोणनव्वद",
    "नव्वद","एक्क्याण्णव","ब्याण्णव","त्र्याण्णव","चौऱ्याण्णव","पंच्याण्णव","शहाण्णव","सत्त्याण्णव","अठ्ठ्याण्णव","नव्व्याण्णव"
  ];
  const MR_HUND = ["","एकशे","दोनशे","तीनशे","चारशे","पाचशे","सहाशे","सातशे","आठशे","नऊशे"];
  function intToMarathi(n) {
    n = Math.floor(Math.abs(n));
    if (n === 0) return "शून्य";
    const parts = [];
    const cr = Math.floor(n / 10000000); n %= 10000000;
    const lk = Math.floor(n / 100000); n %= 100000;
    const th = Math.floor(n / 1000); n %= 1000;
    const hu = Math.floor(n / 100); n %= 100;
    if (cr) parts.push(MR_0_99[cr] + " कोटी");
    if (lk) parts.push(MR_0_99[lk] + " लाख");
    if (th) parts.push(MR_0_99[th] + " हजार");
    if (hu) parts.push(MR_HUND[hu]);
    if (n) parts.push(MR_0_99[n]);
    return parts.join(" ");
  }
  function rupeesMarathi(amount) {
    const r = Math.round(Math.max(0, num(amount)) * 100);
    const rs = Math.floor(r / 100), ps = r % 100;
    if (ps > 0) return `${intToMarathi(rs)} रुपये आणि ${MR_0_99[ps]} पैसे फक्त`;
    return `${intToMarathi(rs)} रुपये फक्त`;
  }

  function ensureStore(state) {
    if (!state.office || typeof state.office !== "object") state.office = {};
    if (!Array.isArray(state.office.staff)) state.office.staff = [];
    if (!Array.isArray(state.office.taBills)) state.office.taBills = [];
    return state.office;
  }

  let taView = "form"; // "form" (separate employee FA-02) | "covering" (monthly combined covering + full set)
  let covMonth = "Nov - 2026";
  let covRef = "Addl EE/220kV/SS/W’Nagar/";
  let covDate = "";
  let covMode = "full"; // "covering" | "full"

  let ta = {
    editId: null,
    division: "220 KV / वा.नगर",
    hq: "बारामती",
    grade: "द्वितीय",
    payGrade: "द्वितीय",
    prevAdvance: "",
    basicPay: "",
    staffId: "",
    empName: "श्री योगेश धनलाल बहिरम",
    empNameEn: "Shri Yogesh D. Bahiram",
    post: "स.अभियंता",
    sapId: "27000",
    month: "नोव्हेंबर-2026",
    covMonth: "Nov - 2026",
    daRate: 110,
    advance: 0,
    notes: [
      "१) हा प्रवास कंपनीच्या कामासाठी केला.",
      "२) सदर प्रवास दुचाकीने केला.",
      "३) या प्रवासासाठी Advance घेतला नाही."
    ],
    rows: [
      { depPlace: "वा.नगर", depDate: "08.11.2026", depTime: "07:00", arrPlace: "जेजुरी", arrDate: "08.11.2026", arrTime: "10:00", mode: "सडक", cls: "", fareQty: "", fareAmt: "", veh: "दुचाकी", km: 80, kmRate: 3.5, daDays: "", actDesc: "", actAmt: "", purpose: "जेजुरी येथे प्रशिक्षणासाठी जाणे", remark: "" },
      { depPlace: "जेजुरी", depDate: "08.11.2026", depTime: "17:00", arrPlace: "जेजुरी", arrDate: "12.11.2026", arrTime: "17:00", mode: "", cls: "", fareQty: "", fareAmt: "", veh: "", km: "", kmRate: "", daDays: 5, actDesc: "", actAmt: "", purpose: "प्रशिक्षणासाठी जेजुरी येथे मुक्काम", remark: "" },
      { depPlace: "जेजुरी", depDate: "12.11.2026", depTime: "17:00", arrPlace: "वा.नगर", arrDate: "12.11.2026", arrTime: "20:00", mode: "सडक", cls: "", fareQty: "", fareAmt: "", veh: "दुचाकी", km: 80, kmRate: 3.5, daDays: "", actDesc: "", actAmt: "", purpose: "प्रशिक्षण पूर्ण करून वा.नगर येथे परत", remark: "" },
    ]
  };

  function getNotes(d) {
    if (Array.isArray(d.notes)) return d.notes;
    return [d.note1, d.note2, d.note3].filter(Boolean);
  }
  function calcTA(d) {
    let totFare = 0, totKm = 0, totDA = 0, totAct = 0, grand = 0;
    const daRate = num(d.daRate);
    const calcRows = (d.rows || []).map(r => {
      const fareAmt = num(r.fareAmt);
      const kmAmt = (r.km !== "" && r.kmRate !== "") ? Math.round(num(r.km) * num(r.kmRate) * 100) / 100 : 0;
      const daAmt = r.daDays !== "" ? Math.round(num(r.daDays) * daRate * 100) / 100 : 0;
      const actAmt = num(r.actAmt);
      const rowTot = Math.round((fareAmt + kmAmt + daAmt + actAmt) * 100) / 100;
      totFare += fareAmt; totKm += kmAmt; totDA += daAmt; totAct += actAmt; grand += rowTot;
      return Object.assign({}, r, { fareAmt, kmAmt, daAmt, actAmt, rowTot });
    });
    const net = Math.max(0, Math.round((grand - num(d.advance)) * 100) / 100);
    return { calcRows, totFare, totKm, totDA, totAct, grand, advance: num(d.advance), net, words: rupeesMarathi(net) };
  }

  // Exact FA-02 Page 1 (A4 Landscape — Red/Maroon pre-printed ink + Blue filled values + 10 fixed rows)
  function renderPage1(d, c) {
    const FIXED_ROWS = Math.max(10, c.calcRows.length);
    let bodyRows = "";
    for (let i = 0; i < FIXED_ROWS; i++) {
      const r = c.calcRows[i];
      if (r) {
        bodyRows += `<tr>
          <td class="bv">${esc(r.depPlace)}</td><td class="bv">${esc(r.depDate)}</td><td class="bv">${esc(r.depTime)}</td>
          <td class="bv">${esc(r.arrPlace)}</td><td class="bv">${esc(r.arrDate)}</td><td class="bv">${esc(r.arrTime)}</td>
          <td class="bv">${esc(r.mode)}</td><td class="bv">${esc(r.cls)}</td><td class="bv">${esc(r.fareQty)}</td><td class="bv">${fmt2(r.fareAmt)}</td>
          <td class="bv">${esc(r.veh)}</td><td class="bv">${r.km !== "" ? fmt1(r.km) : ""}</td><td class="bv">${r.kmRate !== "" ? Number(r.kmRate).toFixed(2) : ""}</td><td class="bv">${fmt2(r.kmAmt)}</td>
          <td class="bv">${esc(r.daDays)}</td><td class="bv">${fmt2(r.daAmt)}</td>
          <td class="bv">${esc(r.actDesc)}</td><td class="bv">${fmt2(r.actAmt)}</td>
          <td class="bv nm">${esc(r.purpose)}</td><td class="bv"><b>${fmt2(r.rowTot)}</b></td><td class="bv">${esc(r.remark)}</td>
        </tr>`;
      } else {
        bodyRows += `<tr class="erow">${"<td></td>".repeat(21)}</tr>`;
      }
    }

    return `<section class="page landscape fa02" style="width:11.69in;height:8.27in">
      <div class="fa-wrap">
        <table class="fa-hdr">
          <tr>
            <td class="fl" style="width:9%">संभाग :</td><td class="fv" style="width:17%">${esc(d.division)}</td>
            <td class="fl" style="width:6%">श्रेणी :</td><td class="fv" style="width:18%">${esc(d.grade)}</td>
            <td class="fl" style="width:14%">पूर्व प्रवास भत्ता आगर :</td><td class="fv" style="width:14%">${esc(d.prevAdvance)}</td>
            <td class="fl" style="width:9%">मुळ वेतन रु :</td><td class="fv" style="width:13%">${esc(d.basicPay)}</td>
          </tr>
          <tr>
            <td class="fl">मुख्य कार्यालय :</td><td class="fv">${esc(d.hq)}</td>
            <td class="fl">नांव :</td><td class="fv">${esc(d.empName)}</td>
            <td class="fl">हुद्दा : <span class="fv-in">${esc(d.post)}</span></td>
            <td class="fl">वेतन श्रेणी : <span class="fv-in">${esc(d.payGrade || d.grade)}</span></td>
            <td class="fl">महिना :</td><td class="fv">${esc(d.month)}</td>
          </tr>
        </table>
        <table class="fa-tbl">
          <thead>
            <tr>
              <th colspan="6">प्रवास आणि मुक्कामाचा तपशील</th>
              <th colspan="4">रेल्वे / बोटीचे / विमानाचे</th>
              <th colspan="6">दर कि.मी. मागणी करण्यात येणारा भत्ता</th>
              <th colspan="2">प्रत्यक्ष खर्च</th>
              <th>प्रवासाचे अगर</th>
              <th rowspan="3" style="width:52px">एकूण</th>
              <th rowspan="3" style="width:34px">शेरा</th>
            </tr>
            <tr>
              <th colspan="3">निर्गमन</th><th colspan="3">आगमन</th>
              <th colspan="4">प्रवास भाडे</th>
              <th colspan="6">येणारा भत्ता</th>
              <th rowspan="2" style="width:36px">तपशील</th><th rowspan="2" style="width:44px">रक्कम</th>
              <th rowspan="2" style="width:115px">मुक्कामाचे प्रयोजन</th>
            </tr>
            <tr>
              <th>ठिकाण</th><th>तारीख</th><th>वेळ</th><th>ठिकाण</th><th>तारीख</th><th>वेळ</th>
              <th style="width:66px">प्रवासाचा प्रकार रेल्वे (मेल अगर पॅसेंजर) बोट अगर सडक विमान</th>
              <th style="width:24px">वर्ग</th><th style="width:34px">प्रवास भाडे संख्या</th><th style="width:44px">रक्कम</th>
              <th style="width:40px">वाहनांचा प्रकार</th><th style="width:34px">कि.मी. संख्या</th><th style="width:34px">लागू असणारा दर</th><th style="width:48px">रक्कम</th>
              <th style="width:44px">दैनिक भत्त्याची मागणी केलेल्या दिवसाची संख्या</th><th style="width:46px">दैनिक भत्त्याची रक्कम</th>
            </tr>
            <tr class="fnum">${Array.from({ length: 21 }, (_, i) => `<th>${i + 1}</th>`).join("")}</tr>
          </thead>
          <tbody>
            ${bodyRows}
            <tr class="ftot">
              <td colspan="9" style="text-align:right"><b>एकूण (TOTAL)</b></td>
              <td class="bv"><b>${c.totFare.toFixed(2)}</b></td>
              <td colspan="3"></td><td class="bv"><b>${c.totKm.toFixed(2)}</b></td>
              <td></td><td class="bv"><b>${c.totDA.toFixed(2)}</b></td>
              <td></td><td class="bv"><b>${c.totAct.toFixed(2)}</b></td>
              <td></td><td class="bv"><b>${c.grand.toFixed(2)}</b></td><td></td>
            </tr>
          </tbody>
        </table>
        ${getNotes(d).filter(x => String(x || "").trim()).length ? `<div class="fa-notes">
          <div class="fl"><b>टिप :-</b></div>
          <div class="bv" style="padding-left:22pt;line-height:1.5">${getNotes(d).filter(x => String(x || "").trim()).map(n => esc(n)).join("<br>")}</div>
        </div>` : ""}
        <div class="fa-bottom">
          <span><b class="fl">एकूण देय रक्कम (अंकी) :</b> <b class="bv" style="text-decoration:underline;margin-left:6pt">₹ ${c.net.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></span>
          <span><b class="fl">रुपये (शब्दात) :</b> <b class="bv" style="margin-left:4pt">${esc(c.words)}</b></span>
        </div>
      </div></section>`;
  }

  // Exact FA-02 Page 2 (A4 Portrait — matches MSETCL_TA_Bill_FA-02.xlsm 'हिशोब व प्रमाणपत्र' verbatim)
  function digitCells(amount, showZero) {
    const n = Math.round(Math.max(0, num(amount)));
    if (!showZero && n === 0) return "<td></td>".repeat(10);
    const s = String(n).padStart(10, "0");
    return s.split("").map(ch => `<td class="bv dig">${ch}</td>`).join("");
  }
  function renderPage2(d, c) {
    const emptyBoxes = n => "<td></td>".repeat(n);
    return `<section class="page fa02 fa-p2" style="width:8.27in;height:11.69in">
      <div class="fa-wrap" style="padding:.28in .36in">
        <div style="display:flex;justify-content:center;position:relative;margin-bottom:4pt">
          <b class="fl" style="font-size:12pt">महाराष्ट्र राज्य विद्युत पारेषण कंपनी मर्यादित</b>
          <b class="fl" style="font-size:9.5pt;position:absolute;right:0">FORM NO FA - 02</b>
        </div>
        <div style="border-top:1pt solid #000;padding-top:4pt;margin-bottom:4pt;font-size:9pt;line-height:1.6">
          <div><b class="fl">प्रवास भत्ता माहे :</b> <span class="bv" style="display:inline-block;min-width:65%;border-bottom:.75pt solid #000;padding:0 6pt">${esc(d.month)}</span></div>
          <div style="display:flex;gap:12pt">
            <span style="flex:1.4"><b class="fl">नांव :</b> <span class="bv" style="display:inline-block;width:82%;border-bottom:.75pt solid #000;padding:0 4pt">${esc(d.empName)}</span></span>
            <span style="flex:1"><b class="fl">हुद्दा :</b> <span class="bv" style="display:inline-block;width:78%;border-bottom:.75pt solid #000;padding:0 4pt">${esc(d.post)}</span></span>
          </div>
        </div>

        <!-- Row 1 Box Grid: CC / TC / A/C UNIT / Sub Dn. / D.V.No. / D.V.DATE / D.N. -->
        <table class="p2-grid" style="width:76%;margin-bottom:5pt">
          <tr class="gnum"><td>1</td><td colspan="2">2 &nbsp; 3</td><td colspan="4">4 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 7</td><td></td><td colspan="2">9 &nbsp; 10</td><td colspan="7">11 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 17</td><td colspan="5"></td><td colspan="2">24 &nbsp; 26</td><td>25</td></tr>
          <tr class="gbox">${emptyBoxes(25)}</tr>
          <tr class="glbl"><td>CC</td><td colspan="2">TC</td><td colspan="4">A/C UNIT</td><td></td><td colspan="2">Sub Dn.</td><td colspan="7">D.V.No.</td><td colspan="5">D.V.DATE</td><td colspan="2">D. N.</td><td></td></tr>
        </table>

        <!-- Row 2 Box Grid: PARTICULARS / T.A / MM / YY -->
        <table class="p2-grid" style="width:100%;margin-bottom:5pt">
          <tr class="gnum"><td colspan="24">27</td><td colspan="6">56</td><td colspan="2"></td><td colspan="2"></td></tr>
          <tr class="gbox">${emptyBoxes(34)}</tr>
          <tr class="glbl"><td colspan="22">PARTICULARS</td><td colspan="6">T.A</td><td colspan="3">MM</td><td colspan="3">YY</td></tr>
        </table>

        <!-- Row 3 Box Grid: EMPLOYEE No. -->
        <div style="display:flex;justify-content:space-between;gap:10pt;margin-bottom:5pt">
          <table class="p2-grid" style="width:66%">
            <tr class="gnum"><td colspan="8">57 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 64</td><td colspan="5">65 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 69</td><td colspan="5">70 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 74</td><td colspan="4">75 &nbsp;&nbsp;&nbsp; 78</td></tr>
            <tr class="gbox">${emptyBoxes(22)}</tr>
            <tr class="glbl"><td colspan="13">EMPLOYEE No. <span class="bv" style="margin-left:6pt">${esc(d.sapId)}</span></td><td colspan="9"></td></tr>
          </table>
          <table class="p2-grid" style="width:20%">
            <tr class="gnum"><td colspan="5">86 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 90</td></tr>
            <tr class="gbox">${emptyBoxes(5)}</tr>
            <tr class="glbl"><td colspan="5">&nbsp;</td></tr>
          </table>
        </div>

        <!-- Main Accounting Table (तपशील + 79..85 + A/C HEAD + 10-digit AMOUNT Rs + P. + D.) -->
        <table class="p2-grid p2-acct" style="width:100%;margin-bottom:5pt">
          <thead>
            <tr class="gnum"><th rowspan="2" class="fl" style="width:25%;font-size:8.5pt">तपशील</th><th colspan="7">79 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 85</th><th colspan="6">100 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 105</th><th colspan="10">109</th><th colspan="2">121</th><th>122</th></tr>
            <tr class="glbl"><th colspan="7"></th><th colspan="6" style="color:#000">A/C HEAD</th><th colspan="8" style="color:#000">AMOUNT</th><th colspan="2" style="color:#000">Rs</th><th colspan="2" style="color:#000">P.</th><th style="color:#000">D.</th></tr>
          </thead>
          <tbody>
            <tr><td class="nm bv">प्रवास भत्ता</td>${emptyBoxes(7)}${emptyBoxes(6)}${digitCells(c.totKm, true)}<td></td><td></td><td></td></tr>
            <tr><td class="nm bv">रजेचा प्रवास भत्ता</td>${emptyBoxes(7)}${emptyBoxes(6)}${digitCells(c.totDA, true)}<td></td><td></td><td></td></tr>
            <tr><td class="nm bv">रेल्वे/बोट/विमान भाडे</td>${emptyBoxes(7)}${emptyBoxes(6)}${digitCells(c.totFare, false)}<td></td><td></td><td></td></tr>
            <tr><td class="nm bv">प्रत्यक्ष खर्च</td>${emptyBoxes(7)}${emptyBoxes(6)}${digitCells(c.totAct, false)}<td></td><td></td><td></td></tr>
            <tr><td class="nm bv">प्रवास भत्ता आगाऊ रक्कम</td>${emptyBoxes(7)}${emptyBoxes(6)}${digitCells(c.advance, false)}<td></td><td></td><td></td></tr>
            <tr><td class="nm bv">रजा प्रवास भत्ता आगाऊ रक्कम</td>${emptyBoxes(7)}${emptyBoxes(6)}${emptyBoxes(10)}<td></td><td></td><td></td></tr>
            <tr class="ftot"><td class="fl" style="font-size:8.5pt">देय रक्कम</td><td colspan="7" class="bv"><b>₹0.00</b></td><td colspan="6"></td><td colspan="10" class="bv" style="font-size:9pt"><b>${c.net.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b></td><td colspan="3"></td></tr>
          </tbody>
        </table>

        <div style="font-size:8.8pt;margin:4pt 0 5pt;padding-bottom:3pt;border-bottom:.75pt solid #000">
          <b class="fl">देय रक्कम (अक्षरामध्ये) रू.</b> <b class="bv" style="margin-left:8pt">${esc(c.words)}</b>
        </div>

        <!-- Cash Code / Cheque No. / A/C Head / Amount strip -->
        <table class="p2-grid" style="width:100%;margin-bottom:5pt">
          <tr class="gnum"><td colspan="4">91 &nbsp;&nbsp; 93</td><td colspan="6">94 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 99</td><td colspan="6">100 &nbsp;&nbsp;&nbsp;&nbsp;&nbsp; 105</td><td colspan="10"></td><td colspan="2">P.</td></tr>
          <tr class="glbl" style="color:#000"><td colspan="4" style="color:#000">CASH CODE BANK</td><td colspan="6" style="color:#000">CHEQUE NO.</td><td colspan="6" style="color:#000">A/C HEAD</td><td colspan="10" style="color:#000">AMOUNT</td><td colspan="2" style="color:#000">P.</td></tr>
          <tr class="gbox">${emptyBoxes(28)}</tr>
        </table>

        <!-- Certificates (Blue ink text, matching image_0648a7.png) -->
        <div class="p2-cert">
          <div><b class="fl">प्रमाणपत्रे : असे प्रमाणित करण्यात येते की,</b></div>
          <div>२) सडकने केलेल्या प्रवासाच्या निश्चित अंतराबद्दल मी खात्री देत आहे.</div>
          <div>३) विहितमध्ये माझ्या कंपनीकडून प्रवासाचा प्रत्यक्ष खर्च केलेल्या रकमेचा पावत्या सादर करणे शक्य नसते तरी माझ्या माहितीप्रमाणे ती रक्कम अचूक होती.</div>
          <div>४) ज्या प्रवासाबद्दल झालेल्या खर्चाची मागणी करण्यात आली आहे. तो प्रवास जनसेवेकरीता करण्यात आला असून मागणी करण्यात आलेल्या खर्चाइतकाच प्रत्यक्ष खर्च आला आहे.</div>
          <div>५) प्रवास केलेल्या सडकेच्या अंतराबाबत प्रमाणीत करण्यात येत आहे. मी प्रवास केला मोटारगाडी / मोटारसायकल (वाहनाचे नांव येथे लिहावा) स्वतःच्या/भाडेपट्टीचे / उसने घेतलेले वाहनातून मी प्रत्यक्ष केलेल्या प्रवास खर्चाच्या पावत्या सादर केलेल्या आहेत.</div>
          <div style="margin-top:3pt">६) शिल्लक रक्कम रु. _______________ &nbsp;&nbsp; रोख पावती क्र. ___________________ &nbsp;&nbsp; व्दारे भरली. ____________</div>
        </div>

        <div style="text-align:right;font-size:8.5pt;color:#000;margin:14pt 0 2pt"><b>अर्जदाराची सही आणि हुद्दा</b></div>

        <!-- Bottom 2-Column Cash Receipt + Audit/Approval Block (exact image_0648a7.png) -->
        <div class="p2-signgrid">
          <div class="p2-left">
            <div class="fl" style="text-align:center;font-size:8.5pt">रोख पावती क्र.</div>
            <div style="text-align:center;font-size:8pt;color:#000;font-weight:700;margin:2pt 0 6pt">रक्कम रोख/चेकने मिळाली</div>
            <div class="stamp-box"></div>
            <div style="text-align:center;font-size:8pt;color:#000;margin:4pt 0 6pt">रक्कम स्विकारणाऱ्याची सही</div>
            <div class="sline">रोख/चेक नं. <span class="dots"></span></div>
            <div class="sline"><span class="dots"></span> रक्कम दिली.</div>
            <div class="sline">दिनांक <span class="dots"></span></div>
            <div class="sline">सही <span class="dots"></span></div>
            <div style="text-align:right;font-size:8pt;color:#000;font-weight:700;margin-top:6pt">रोखपाल</div>
          </div>
          <div class="p2-right">
            <div class="sline"><b class="fl">यांनी तयार केले</b> <span class="dots"></span> <span>यांनी तपासले</span> <span class="dots"></span></div>
            <div class="sline">इतर सक्षम अधिकारी <span class="dots"></span></div>
            <div class="sline">मंजूर करणाऱ्या अधिकाऱ्याची सही <span class="dots"></span></div>
            <div class="sline">आणि हुद्दा <span class="dots"></span></div>
            <div class="sline">खास प्रमाणपत्र (जेथे आवश्यक असेल तेथे) <span class="dots"></span></div>
            <div class="sline">सक्षम अधिकाऱ्याची सही आणि <span class="dots"></span></div>
            <div class="sline">हुद्दा <span class="dots"></span></div>
            <div class="sline">यांनी लेखा परीक्षा केली रू. <span class="dots"></span></div>
            <div class="sline">रक्कम संमत करण्यात आली रु. <span class="dots"></span></div>
            <div style="display:flex;justify-content:space-between;margin-top:12pt;font-size:8pt;color:#000;font-weight:700">
              <span>अधिक्षक/कार्यकारी अभियंता / लेखाधिकारी</span>
              <span>विभागीय लेखापाल/सहाय्यक लेखापरिक्षक</span>
            </div>
          </div>
        </div>
      </div></section>`;
  }

  // Exact Monthly Combined TA Covering Letter (cov_H797_TA_Bill_Oct_2024.docx format)
  function renderTACovering(monthLabel, bills, logos) {
    const rti = logos && logos.rti ? `<img src="${logos.rti}" alt="" style="width:.82in;height:.52in">` : "";
    const ms = logos && logos.msetcl ? `<img src="${logos.msetcl}" alt="" style="width:2.2in;height:.58in">` : "";
    const trs = bills.length ? bills.map((b, i) => `<tr>
      <td>${i + 1}</td>
      <td style="text-align:left">${esc(b.empNameEn || b.empName)}${b.sapId ? " – " + esc(b.sapId) : ""}</td>
      <td>${esc(b.covMonth || monthLabel)}</td>
      <td>${Math.round(num(b.net))}/-</td>
    </tr>`).join("") : `<tr><td colspan="4">No saved TA bills for ${esc(monthLabel)} yet</td></tr>`;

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
        <p class="ref" style="margin-top:6pt">Ref No: ${esc(covRef)}<span style="position:absolute;right:0">Date: ${esc(covDate)}</span></p>
        <p class="p" style="margin:12pt 0"><b>Subject:</b> &nbsp; Submission of T. A. bill for the month of <b>${esc(monthLabel)}.</b></p>
        <p class="p15"><span class="tab"></span>With references to the above subject, please find enclosed here with TA bill of following employees working at 220/132 kV Sub-Station, Walchandnagar details are as below.</p>
        <table class="ltbl" style="margin:12pt 0">
          <thead><tr><th style="width:10%">Sr. No.</th><th style="width:52%">Name of employee / SAP ID.</th><th style="width:18%">Month</th><th style="width:20%">T. A. Bill Amount</th></tr></thead>
          <tbody>${trs}</tbody>
        </table>
        <p class="p15" style="margin-top:14pt"><span class="tab"></span>Submitted for further needful please.</p>
        <p class="gap15"></p>
        <p class="p sign"><b>Additional Executive Engineer</b></p>
        <p class="p sign">220/132 kV Sub-Station Walchandnagar</p>
        <p class="p" style="margin-top:10pt"><b>Enclosed:</b><br>&nbsp;&nbsp;&nbsp;&nbsp;1) T. A. Bills of above employees.</p>
      </div></section>`;
  }

  function viewTA(state, logos) {
    const off = ensureStore(state);
    const activeStaff = off.staff.filter(s => s.status !== "Relieved");
    const months = [...new Set([covMonth, ta.covMonth, ...off.taBills.map(b => b.covMonth || b.month)].filter(Boolean))];
    const monthBills = off.taBills.filter(b => (b.covMonth || b.month) === covMonth);

    let panel = "", printHtml = "";
    if (taView === "form") {
      const c = calcTA(ta);
      printHtml = `<div class="pagebox landbox" data-group="ta">${renderPage1(ta, c)}</div>
        <div class="pagebox" data-group="ta">${renderPage2(ta, c)}</div>`;
      panel = `<div class="kpis">
          <div class="kpi"><span>कि.मी. भत्ता</span><b id="taKpiKm">₹${c.totKm.toFixed(2)}</b></div>
          <div class="kpi"><span>दैनिक भत्ता (DA)</span><b id="taKpiDA">₹${c.totDA.toFixed(2)}</b></div>
          <div class="kpi"><span>भाडे + प्रत्यक्ष खर्च</span><b id="taKpiFare">₹${(c.totFare + c.totAct).toFixed(2)}</b></div>
          <div class="kpi"><span>एकूण देय रक्कम</span><b id="taKpiNet">₹${c.net.toFixed(2)}</b></div>
        </div>
        <details class="form-group" open><summary>👤 Employee &amp; Pay Details</summary>
        <div class="grid">
          <label style="grid-column:1/-1">Staff Master मधून कर्मचारी निवडा
            <select id="taStaff"><option value="">— कर्मचारी निवडा (किंवा खाली टाईप करा) —</option>
              ${activeStaff.map(s => `<option value="${esc(s.id)}" ${ta.staffId === s.id ? "selected" : ""}>${esc(s.name)} / ${esc(s.nameMarathi || "")} (${esc(s.sapId || "-")})</option>`).join("")}
            </select>
          </label>
          <label>नांव (मराठी — FA-02 साठी)<input data-ta="empName" value="${esc(ta.empName)}"></label>
          <label>Name (English — Covering साठी)<input data-ta="empNameEn" value="${esc(ta.empNameEn)}"></label>
          <label>हुद्दा (मराठी)<input data-ta="post" value="${esc(ta.post)}"></label>
          <label>SAP ID<input data-ta="sapId" value="${esc(ta.sapId)}"></label>
          <label>महिना (FA-02 मराठी)<input data-ta="month" value="${esc(ta.month)}"></label>
          <label>Covering Month (ग्रुपिंगसाठी)<input data-ta="covMonth" value="${esc(ta.covMonth)}" placeholder="Oct - 2026"></label>
          <label>संभाग<input data-ta="division" value="${esc(ta.division)}"></label>
          <label>मुख्य कार्यालय<input data-ta="hq" value="${esc(ta.hq)}"></label>
          <label>श्रेणी<input data-ta="grade" value="${esc(ta.grade)}"></label>
          <label>मुळ वेतन रु<input data-ta="basicPay" value="${esc(ta.basicPay)}"></label>
          <label>दैनिक भत्ता दर (₹/दिवस)<input type="number" data-ta="daRate" value="${esc(ta.daRate)}"></label>
          <label>आगाऊ रक्कम / Advance (₹)<input type="number" data-ta="advance" value="${esc(ta.advance)}"></label>
        </div></details>
        <div class="ta-mob-list" aria-label="Journey Entries">
          ${ta.rows.map((r, i) => `<article class="ta-jcard" data-tacard="${i}">
            <div class="ta-jc-head">
              <span class="ta-jc-title"><span class="ta-jc-badge">प्रवास फेरी #${i + 1}</span></span>
              <span class="ta-jc-right">
                <span class="ta-jc-tot" data-tar-tot="${i}">₹${c.calcRows[i].rowTot.toFixed(2)}</span>
                <button type="button" class="danger ta-jc-del" data-tadel="${i}" aria-label="Delete journey ${i + 1}">✕</button>
              </span>
            </div>
            <div class="ta-jc-block">
              <div class="ta-jc-blbl"><span>↑ निर्गमन (Departure)</span></div>
              <label>निर्गमन ठिकाण<input data-tar="${i}:depPlace" value="${esc(r.depPlace)}" placeholder="वा.नगर"></label>
              <div class="ta-jc-2col">
                <label>निर्गमन तारीख<input data-tar="${i}:depDate" value="${esc(r.depDate)}" placeholder="DD.MM.YYYY" inputmode="decimal"></label>
                <label>निर्गमन वेळ<input data-tar="${i}:depTime" value="${esc(r.depTime)}" placeholder="HH:MM" inputmode="decimal"></label>
              </div>
            </div>
            <div class="ta-jc-block">
              <div class="ta-jc-blbl arr"><span>↓ आगमन (Arrival)</span></div>
              <label>आगमन ठिकाण<input data-tar="${i}:arrPlace" value="${esc(r.arrPlace)}" placeholder="जेजुरी"></label>
              <div class="ta-jc-2col">
                <label>आगमन तारीख<input data-tar="${i}:arrDate" value="${esc(r.arrDate)}" placeholder="DD.MM.YYYY" inputmode="decimal"></label>
                <label>आगमन वेळ<input data-tar="${i}:arrTime" value="${esc(r.arrTime)}" placeholder="HH:MM" inputmode="decimal"></label>
              </div>
            </div>
            <div class="ta-jc-block">
              <div class="ta-jc-blbl exp"><span>₹ प्रवास व भत्ता (Mode, KM, Fare &amp; DA)</span></div>
              <div class="ta-jc-2col">
                <label>प्रवास प्रकार (Mode)<input data-tar="${i}:mode" value="${esc(r.mode)}" placeholder="सडक / रेल्वे"></label>
                <label>वाहन (Vehicle)<input data-tar="${i}:veh" value="${esc(r.veh)}" placeholder="दुचाकी / बस"></label>
                <label>कि.मी. (KM)<input type="number" step="any" inputmode="decimal" data-tar="${i}:km" value="${esc(r.km)}" placeholder="0"></label>
                <label>दर (₹/KM)<input type="number" step="any" inputmode="decimal" data-tar="${i}:kmRate" value="${esc(r.kmRate)}" placeholder="3.5"></label>
                <label>प्रवास खर्च / भाडे (₹)<input type="number" step="any" inputmode="decimal" data-tar="${i}:fareAmt" value="${esc(r.fareAmt)}" placeholder="0"></label>
                <label>प्रत्यक्ष खर्च (₹)<input type="number" step="any" inputmode="decimal" data-tar="${i}:actAmt" value="${esc(r.actAmt)}" placeholder="0"></label>
                <label>दैनिक भत्ता दिवस (DA Days)<input type="number" step="any" inputmode="decimal" data-tar="${i}:daDays" value="${esc(r.daDays)}" placeholder="0"></label>
                <label>दैनिक भत्ता / DA (₹)<span class="ta-da-readout" data-tar-daamt="${i}">₹${c.calcRows[i].daAmt.toFixed(2)}</span></label>
              </div>
              <label>प्रवासाचे कारण (Purpose)<input data-tar="${i}:purpose" value="${esc(r.purpose)}" placeholder="प्रवासाचे प्रयोजन / कारण"></label>
            </div>
          </article>`).join("")}
        </div>
        <div class="sticky-col-wrap ta-desk-wrap">
          <table class="edtbl">
            <thead><tr><th>निर्गमन (ठिकाण / ता. / वेळ)</th><th>आगमन (ठिकाण / ता. / वेळ)</th><th>प्रकार / वाहन / कि.मी. / दर</th><th>DA दिवस</th><th>भाडे / खर्च</th><th>प्रयोजन</th><th>एकूण</th><th></th></tr></thead>
            <tbody>${ta.rows.map((r, i) => `<tr>
              <td class="sticky-col"><input data-tar="${i}:depPlace" value="${esc(r.depPlace)}" placeholder="ठिकाण" style="width:74px;padding:4px"><input data-tar="${i}:depDate" value="${esc(r.depDate)}" placeholder="तारीख" style="width:78px;padding:4px"><input data-tar="${i}:depTime" value="${esc(r.depTime)}" placeholder="वेळ" style="width:50px;padding:4px"></td>
              <td><input data-tar="${i}:arrPlace" value="${esc(r.arrPlace)}" placeholder="ठिकाण" style="width:74px;padding:4px"><input data-tar="${i}:arrDate" value="${esc(r.arrDate)}" placeholder="तारीख" style="width:78px;padding:4px"><input data-tar="${i}:arrTime" value="${esc(r.arrTime)}" placeholder="वेळ" style="width:50px;padding:4px"></td>
              <td><input data-tar="${i}:mode" value="${esc(r.mode)}" placeholder="सडक" style="width:50px;padding:4px"><input data-tar="${i}:veh" value="${esc(r.veh)}" placeholder="दुचाकी" style="width:60px;padding:4px"><input data-tar="${i}:km" value="${esc(r.km)}" placeholder="Km" style="width:44px;padding:4px"><input data-tar="${i}:kmRate" value="${esc(r.kmRate)}" placeholder="दर" style="width:40px;padding:4px"></td>
              <td><input data-tar="${i}:daDays" value="${esc(r.daDays)}" placeholder="दिवस" style="width:44px;padding:4px;text-align:center"></td>
              <td><input data-tar="${i}:fareAmt" value="${esc(r.fareAmt)}" placeholder="भाडे" style="width:52px;padding:4px"><input data-tar="${i}:actAmt" value="${esc(r.actAmt)}" placeholder="खर्च" style="width:52px;padding:4px"></td>
              <td><input data-tar="${i}:purpose" value="${esc(r.purpose)}" placeholder="प्रयोजन" style="min-width:120px;padding:4px"></td>
              <td><b class="tab-num" data-tar-tot="${i}">₹${c.calcRows[i].rowTot.toFixed(2)}</b></td>
              <td><button type="button" class="danger" data-tadel="${i}" style="padding:3px 7px">✕</button></td>
            </tr>`).join("")}</tbody>
          </table>
        </div>
        <details class="form-group"><summary>📝 टिप / Notes (${getNotes(ta).length})</summary>
          <div class="row" style="justify-content:flex-end;margin-bottom:6px">
            <button type="button" id="taAddNote">+ टिप जोडा</button>
          </div>
          <div class="list">${getNotes(ta).map((n, ni) => `<div class="row" style="flex-wrap:nowrap">
            <input data-tanote="${ni}" value="${esc(n)}" style="flex:1;padding:8px 10px;font-size:.86rem">
            <button type="button" class="danger" data-tanotedel="${ni}" style="padding:4px 10px">✕</button>
          </div>`).join("") || '<span class="hint">कोणतीही टिप नाही. वर "+ टिप जोडा" वरून जोडा.</span>'}</div>
        </details>
        <div class="row">
          <button type="button" id="taAddRow">+ प्रवास फेरी जोडा</button>
          <button type="button" id="taNew">+ New Employee Form</button>
        </div>
        <div class="sticky-action-bar">
          <button type="button" class="primary" id="taSave">💾 Save</button>
          <button type="button" class="primary" id="taPrintAll">⎙ Full Set (${monthBills.length || 1})</button>
          <button type="button" id="taPrint">⎙ PDF</button>
        </div>
        <p class="hint">शब्दात: <b id="taWords">${esc(c.words)}</b> · Save केल्यावर हा कर्मचारी आपोआप <b>Monthly TA Covering</b> मध्ये जोडला जातो.</p>`;
    } else {
      const covHtml = `<div class="pagebox" data-group="tacov">${renderTACovering(covMonth, monthBills, logos)}</div>`;
      const allFormsHtml = covMode === "full" ? monthBills.map(b => {
        const d = b.data || b, c = calcTA(d);
        return `<div class="pagebox landbox" data-group="ta">${renderPage1(d, c)}</div><div class="pagebox" data-group="ta">${renderPage2(d, c)}</div>`;
      }).join("") : "";
      printHtml = covHtml + allFormsHtml;
      panel = `<div class="grid">
          <label>Select Month (एका महिन्यातील सर्व कर्मचारी)
            <select id="taCovMon">${months.map(m => `<option value="${esc(m)}" ${m === covMonth ? "selected" : ""}>${esc(m)}</option>`).join("")}</select>
          </label>
          <label>Ref No.<input id="taCovRef" value="${esc(covRef)}"></label>
          <label>Date<input id="taCovDate" value="${esc(covDate)}" placeholder="06.12.2026"></label>
        </div>
        <div class="row">
          <button type="button" class="${covMode === "covering" ? "primary" : ""}" data-covm="covering">Covering Only (1 Page)</button>
          <button type="button" class="${covMode === "full" ? "primary" : ""}" data-covm="full">Full Set: Covering + All ${monthBills.length} FA-02 Bills</button>
          <button type="button" class="primary" id="taPrint">⎙ Print / Save PDF</button>
        </div>
        <div class="list">${monthBills.length ? monthBills.map(b => `<div class="row" style="justify-content:space-between;padding:8px 10px;background:var(--bg);border:1px solid var(--line);border-radius:8px">
          <span><b>${esc(b.empNameEn || b.empName)}</b> ${b.sapId ? `(${esc(b.sapId)})` : ""} · <b>₹${Math.round(num(b.net))}/-</b></span>
          <span class="row"><button type="button" data-taopen="${esc(b.id)}" style="padding:3px 9px;font-size:.8rem">Edit FA-02</button><button type="button" class="danger" data-tabdel="${esc(b.id)}" style="padding:3px 8px;font-size:.8rem">✕</button></span>
        </div>`).join("") : `<p class="hint">या महिन्यासाठी अजून एकही TA Bill Save केलेले नाही. वर "1 · Individual TA Bill (FA-02)" मधून प्रत्येक कर्मचाऱ्याचा फॉर्म भरून Save करा.</p>`}</div>`;
    }

    return `<section class="card noprint">
      <div class="seg" role="group">
        <button type="button" data-tav="form" aria-pressed="${taView === "form"}">1 · FA-02 Form</button>
        <button type="button" data-tav="covering" aria-pressed="${taView === "covering"}">2 · Covering (${monthBills.length})</button>
      </div>
      ${panel}
    </section>
    <section id="printArea"><div class="pages">${printHtml}</div></section>`;
  }

  function bindTA(ctx) {
    document.querySelectorAll("[data-tav]").forEach(b => b.addEventListener("click", () => { taView = b.dataset.tav; ctx.show("ta"); }));
    document.querySelectorAll("[data-covm]").forEach(b => b.addEventListener("click", () => { covMode = b.dataset.covm; ctx.show("ta"); }));
    const pr = document.querySelector("#taPrint");
    if (pr) pr.addEventListener("click", () => {
      if (window.ImprestPrint) {
        const job = taView === "covering" ? `TA_Covering_${covMonth}` : `TA_Bill_${ta.month || covMonth}`;
        window.ImprestPrint.printCurrent(job);
      } else {
        window.print();
      }
    });

    const cm = document.querySelector("#taCovMon");
    if (cm) cm.addEventListener("change", () => { covMonth = cm.value; ctx.show("ta"); });
    const cr = document.querySelector("#taCovRef");
    if (cr) cr.addEventListener("change", () => { covRef = cr.value; ctx.show("ta"); });
    const cd = document.querySelector("#taCovDate");
    if (cd) cd.addEventListener("change", () => { covDate = cd.value; ctx.show("ta"); });

    const staffSel = document.querySelector("#taStaff");
    if (staffSel) staffSel.addEventListener("change", () => {
      const st = ensureStore(ctx.state).staff.find(x => x.id === staffSel.value);
      ta.staffId = staffSel.value;
      if (st) {
        ta.empName = st.nameMarathi || st.name;
        ta.empNameEn = st.name;
        ta.post = st.designationMarathi || st.designation || "";
        ta.sapId = st.sapId || "";
      }
      ctx.show("ta");
    });
    const refreshTALive = () => {
      const c = calcTA(ta);
      const setTxt = (sel, val) => { const el = document.querySelector(sel); if (el) el.textContent = val; };
      setTxt("#taKpiKm", `₹${c.totKm.toFixed(2)}`);
      setTxt("#taKpiDA", `₹${c.totDA.toFixed(2)}`);
      setTxt("#taKpiFare", `₹${(c.totFare + c.totAct).toFixed(2)}`);
      setTxt("#taKpiNet", `₹${c.net.toFixed(2)}`);
      setTxt("#taWords", c.words);
      c.calcRows.forEach((cr, idx) => {
        document.querySelectorAll(`[data-tar-tot="${idx}"]`).forEach(el => { el.textContent = `₹${cr.rowTot.toFixed(2)}`; });
        document.querySelectorAll(`[data-tar-daamt="${idx}"]`).forEach(el => { el.textContent = `₹${cr.daAmt.toFixed(2)}`; });
      });
      if (taView === "form") {
        const pagesEl = document.querySelector("#printArea .pages");
        if (pagesEl) {
          pagesEl.innerHTML = `<div class="pagebox landbox" data-group="ta">${renderPage1(ta, c)}</div><div class="pagebox" data-group="ta">${renderPage2(ta, c)}</div>`;
          ctx.fitPages();
        }
      }
    };
    document.querySelectorAll("[data-ta]").forEach(inp => {
      inp.addEventListener("input", () => {
        ta[inp.dataset.ta] = inp.value;
        if (inp.dataset.ta === "covMonth") covMonth = inp.value;
        refreshTALive();
      });
      inp.addEventListener("change", () => {
        ta[inp.dataset.ta] = inp.value;
        if (inp.dataset.ta === "covMonth") covMonth = inp.value;
        refreshTALive();
      });
    });
    document.querySelectorAll("[data-tar]").forEach(inp => {
      const handleRowInput = () => {
        const key = inp.dataset.tar;
        const [i, k] = key.split(":");
        ta.rows[Number(i)][k] = inp.value;
        // Keep paired mobile card / desktop table input synchronized
        document.querySelectorAll(`[data-tar="${key}"]`).forEach(other => {
          if (other !== inp && other.value !== inp.value) other.value = inp.value;
        });
        refreshTALive();
      };
      inp.addEventListener("input", handleRowInput);
      inp.addEventListener("change", handleRowInput);
    });
    document.querySelectorAll("[data-tadel]").forEach(b => b.addEventListener("click", () => {
      ta.rows.splice(Number(b.dataset.tadel), 1);
      if (!ta.rows.length) ta.rows.push({ depPlace: "", depDate: "", depTime: "", arrPlace: "", arrDate: "", arrTime: "", mode: "सडक", cls: "", fareQty: "", fareAmt: "", veh: "दुचाकी", km: "", kmRate: 3.5, daDays: "", actDesc: "", actAmt: "", purpose: "", remark: "" });
      ctx.show("ta");
    }));
    const addBtn = document.querySelector("#taAddRow");
    if (addBtn) addBtn.addEventListener("click", () => {
      ta.rows.push({ depPlace: "वा.नगर", depDate: "", depTime: "", arrPlace: "", arrDate: "", arrTime: "", mode: "सडक", cls: "", fareQty: "", fareAmt: "", veh: "दुचाकी", km: "", kmRate: 3.5, daDays: "", actDesc: "", actAmt: "", purpose: "", remark: "" });
      ctx.show("ta");
    });
    if (!Array.isArray(ta.notes)) ta.notes = getNotes(ta);
    document.querySelectorAll("[data-tanote]").forEach(inp => inp.addEventListener("change", () => {
      ta.notes[Number(inp.dataset.tanote)] = inp.value; ctx.show("ta");
    }));
    document.querySelectorAll("[data-tanotedel]").forEach(b => b.addEventListener("click", () => {
      ta.notes.splice(Number(b.dataset.tanotedel), 1); ctx.show("ta");
    }));
    const addNoteBtn = document.querySelector("#taAddNote");
    if (addNoteBtn) addNoteBtn.addEventListener("click", () => {
      const nextNum = ta.notes.length + 1;
      ta.notes.push(nextNum + ") ");
      ctx.show("ta");
    });
    const printAllBtn = document.querySelector("#taPrintAll");
    if (printAllBtn) printAllBtn.addEventListener("click", () => {
      // Auto-save current employee form if name is entered so it is included in the full print set!
      if (String(ta.empName || ta.empNameEn || "").trim()) {
        const off = ensureStore(ctx.state), c = calcTA(ta);
        const id = ta.editId || uid();
        const rec = { id, empName: ta.empName, empNameEn: ta.empNameEn || ta.empName, sapId: ta.sapId, month: ta.month, covMonth: ta.covMonth || covMonth, net: c.net, data: structuredClone(ta) };
        const idx = off.taBills.findIndex(x => x.id === id);
        if (idx >= 0) off.taBills[idx] = rec; else off.taBills.push(rec);
        ta.editId = id; covMonth = rec.covMonth;
        ctx.save();
      }
      taView = "covering"; covMode = "full";
      ctx.show("ta");
      setTimeout(() => {
        if (window.ImprestPrint) window.ImprestPrint.printCurrent(`TA_Full_Set_${covMonth}`);
        else window.print();
      }, 250);
    });
    const newBtn = document.querySelector("#taNew");
    if (newBtn) newBtn.addEventListener("click", () => {
      ta.editId = null; ta.staffId = ""; ta.empName = ""; ta.empNameEn = ""; ta.post = ""; ta.sapId = "";
      ta.rows = [{ depPlace: "वा.नगर", depDate: "", depTime: "", arrPlace: "", arrDate: "", arrTime: "", mode: "सडक", cls: "", fareQty: "", fareAmt: "", veh: "दुचाकी", km: "", kmRate: 3.5, daDays: "", actDesc: "", actAmt: "", purpose: "", remark: "" }];
      ctx.show("ta");
    });
    const saveBtn = document.querySelector("#taSave");
    if (saveBtn) saveBtn.addEventListener("click", () => {
      const off = ensureStore(ctx.state), c = calcTA(ta);
      const id = ta.editId || uid();
      const rec = { id, empName: ta.empName, empNameEn: ta.empNameEn || ta.empName, sapId: ta.sapId, month: ta.month, covMonth: ta.covMonth || covMonth, net: c.net, data: structuredClone(ta) };
      const idx = off.taBills.findIndex(x => x.id === id);
      if (idx >= 0) off.taBills[idx] = rec; else off.taBills.push(rec);
      ta.editId = id; covMonth = rec.covMonth;
      ctx.save(); ctx.toast("Employee TA Bill saved to " + rec.covMonth + "!"); ctx.show("ta");
    });
    document.querySelectorAll("[data-taopen]").forEach(b => b.addEventListener("click", () => {
      const rec = ensureStore(ctx.state).taBills.find(x => x.id === b.dataset.taopen);
      if (rec && rec.data) { ta = structuredClone(rec.data); ta.editId = rec.id; taView = "form"; ctx.show("ta"); }
    }));
    document.querySelectorAll("[data-tabdel]").forEach(b => b.addEventListener("click", () => {
      const off = ensureStore(ctx.state);
      off.taBills = off.taBills.filter(x => x.id !== b.dataset.tabdel);
      ctx.save(); ctx.show("ta");
    }));
    ctx.fitPages();
  }

  root.TABill = { viewTA, bindTA, rupeesMarathi, calcTA };
})(typeof window !== "undefined" ? window : globalThis);
