/* Imprest engine: a line-by-line port of src/modImprestAutomation.bas.
 *
 * Every function names the VBA procedure it ports. The worksheets are
 * modelled as grids (Sheet) so the same row/column arithmetic as the VBA
 * produces the same pages. Nothing here touches the page or storage:
 * the app (app.js) and the Node tests (tools/test_engine.js) both call it.
 *
 * Bill rows use the Bill Entry column letters as keys:
 *   B Entry Type, C Agency, D Amount, E Date, F Purpose, G C.V. No.,
 *   H M.B. No., I M.B. Date, J PI/TI, K Allocation, L GST Category,
 *   M Invoice No., N GSTIN, O Qty, P HSN/SAC, Q Tax Rate, R GL/AC Head,
 *   S TI Application Type, T Cash Book Page (output), U Running Balance
 *   (output), V Validation Status (output).
 * Bill row n (0-based) is Bill Entry sheet row n + 2.
 */
(function (root) {
  "use strict";

  const MIN_CASH_BOOK_PAGE = 1;
  const PI_SANCTIONED_AMOUNT = 10000;
  const INVALID_DATE = 2958465;
  // Form-2 writing rows. Excel uses 36pt, which makes "fit to page" shrink the
  // sheet to 58% and leaves wide side margins; 27.5pt lets it fill the paper
  // width (about 74%). Only the row height changes, not the lines or pages.
  // The two-line signature row keeps 36pt.
  const FORM2_ROW_PT = 27.5;

  // ---------------------------------------------------------- VBA helpers
  const vbTrim = s => String(s == null ? "" : s).replace(/^ +| +$/g, "");          // Trim$
  const appTrim = s => vbTrim(String(s == null ? "" : s)).replace(/ {2,}/g, " ");   // Application.Trim
  const U = s => vbTrim(s).toUpperCase();
  const isNumeric = v => typeof v === "number" ? isFinite(v)
    : (typeof v === "string" && v.trim() !== "" && isFinite(Number(v.replace(/,/g, ""))));
  const numberValue = v => isNumeric(v) ? Number(typeof v === "string" ? v.replace(/,/g, "") : v) : 0; // Number_Value
  function bankersRound(x, d = 0) {                                                  // VBA Round
    const m = Math.pow(10, d), y = x * m, f = Math.floor(y), diff = y - f;
    let r;
    if (Math.abs(diff - 0.5) < 1e-9) r = (f % 2 === 0) ? f : f + 1;
    else r = Math.round(y);
    return r / m;
  }
  const excelRound = (x, d) => {                                                     // WorksheetFunction.Round
    const m = Math.pow(10, d); return Math.sign(x) * Math.round(Math.abs(x) * m + 1e-9) / m;
  };
  function serialFromYMD(y, m, d) {
    const t = Date.UTC(y, m - 1, d), base = Date.UTC(1899, 11, 30);
    const dt = new Date(t);
    if (dt.getUTCFullYear() !== y && !(y < 100)) { /* DateSerial rolls over; keep JS behaviour */ }
    return Math.round((t - base) / 86400000);
  }
  function serialToDMY(n) {
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 86400000);
    return [dt.getUTCDate(), dt.getUTCMonth() + 1, dt.getUTCFullYear()];
  }
  const pad2 = n => String(n).padStart(2, "0");
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // A date cell holds either {serial:n} (a real Excel date) or the text the user typed.
  const isDateObj = v => v && typeof v === "object" && typeof v.serial === "number";

  function tiDateValue(bill, i) {                                                    // TI_Date_Value
    const v = bill[i].E;
    if (isDateObj(v)) return v.serial;
    if (typeof v === "number" && v > 0) return v;
    let s = vbTrim(v);
    if (s.length > 0) {
      if (isNumeric(s) && Number(s) > 0) return Number(s);
      s = s.replace(/\./g, "/").replace(/-/g, "/").replace(/\\/g, "/");
      const p = s.split("/");
      if (p.length === 3 && p.every(x => isNumeric(x))) {
        let d = parseInt(p[0], 10), m = parseInt(p[1], 10), y = parseInt(p[2], 10);
        if (y < 100) y += 2000;
        if (m >= 1 && m <= 12) return serialFromYMD(y, m, d);
      }
    }
    return INVALID_DATE + (i + 2) / 100000;   // invalid/missing date: after all dated rows
  }

  function coverDateValue(v) {                                                       // Cover_Date_Value
    if (isDateObj(v)) return v.serial;
    let s = vbTrim(v);
    if (s) {
      const p = s.replace(/\./g, "/").replace(/-/g, "/").split("/");
      if (p.length === 3 && p.every(x => isNumeric(x))) {
        let y = parseInt(p[2], 10); if (y < 100) y += 2000;
        return serialFromYMD(y, parseInt(p[1], 10), parseInt(p[0], 10));
      }
    }
    const t = new Date();
    return serialFromYMD(t.getFullYear(), t.getMonth() + 1, t.getDate());
  }

  // Text shown for a value with a number format, as Excel would print it.
  function formatValue(v, nf) {
    if (v == null || v === "") return "";
    if (isDateObj(v)) {
      const [d, m, y] = serialToDMY(v.serial);
      if (nf && /dd.?\.mm.?\.yyyy/.test(nf.replace(/\\/g, ""))) return `${pad2(d)}.${pad2(m)}.${y}`;
      return `${pad2(d)}-${pad2(m)}-${y}`;
    }
    if (typeof v === "number") {
      if (nf === "#,##0.00") return groupThousands(v.toFixed(2));
      if (nf === "#,##0") return groupThousands(String(Math.round(v)));
      if (nf === "00") return pad2(Math.round(v));
      if (nf === "0") return String(Math.round(v));
      if (nf === "0.##") return String(Number(v.toFixed(2)));
      return String(Number(v.toFixed(10)));
    }
    return String(v);
  }
  function groupThousands(s) {
    const neg = s.startsWith("-"); if (neg) s = s.slice(1);
    const [i, f] = s.split(".");
    const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (neg ? "-" : "") + g + (f != null ? "." + f : "");
  }

  // ---------------------------------------------------------- Sheet model
  class Sheet {
    constructor(name) { this.name = name; this.cells = new Map(); this.merges = []; this.rowPt = []; this.colPx = []; this.images = []; this.breaks = []; }
    key(r, c) { return r + "," + c; }
    cell(r, c) { let x = this.cells.get(this.key(r, c)); if (!x) { x = { v: null, s: {} }; this.cells.set(this.key(r, c), x); } return x; }
    peek(r, c) { return this.cells.get(this.key(r, c)); }
    get(r, c) { const x = this.peek(r, c); return x ? x.v : null; }
    set(r, c, v) { this.cell(r, c).v = (v === undefined ? null : v); }
    style(r1, c1, r2, c2, props) {
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) Object.assign(this.cell(r, c).s, props);
    }
    clear(r1, c1, r2, c2) {                     // ClearContents
      for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) { const x = this.peek(r, c); if (x) { x.v = null; delete x.rich; } }
    }
    unmerge(r1, c1, r2, c2) {
      this.merges = this.merges.filter(m => m[2] < r1 || m[0] > r2 || m[3] < c1 || m[1] > c2);
    }
    merge(r1, c1, r2, c2) { this.unmerge(r1, c1, r2, c2); this.merges.push([r1, c1, r2, c2]); }
    mergeAreaOf(r, c) { return this.merges.find(m => r >= m[0] && r <= m[2] && c >= m[1] && c <= m[3]); }
    clearSafe(r, c) {                           // Clear_Cell_Safe
      const m = this.mergeAreaOf(r, c);
      if (m) this.clear(m[0], m[1], m[2], m[3]); else this.clear(r, c, r, c);
    }
    pasteTemplate(tpl, startRow) {              // Range.Copy Destination (values, formats, merges, pictures)
      for (let r = 1; r <= tpl.rows; r++) for (let c = 1; c <= tpl.cols; c++) {
        const src = tpl.cells[r + "," + c];
        this.cells.set(this.key(startRow + r - 1, c), { v: src && src.v !== undefined ? src.v : null, s: Object.assign({}, src ? src.s : {}) });
      }
      this.unmerge(startRow, 1, startRow + tpl.rows - 1, tpl.cols);
      for (const m of tpl.merges) this.merges.push([m[0] + startRow - 1, m[1], m[2] + startRow - 1, m[3]]);
      for (const im of tpl.images) this.images.push(Object.assign({}, im, { rowShift: startRow - 1 }));
    }
    text(r, c) { const x = this.peek(r, c); return x ? formatValue(x.v, x.s.nf) : ""; }
  }

  // Write_Money
  function writeMoney(ws, row, cR, cP, amount) {
    let rupees = Math.trunc(amount);
    let paise = bankersRound((amount - rupees) * 100, 0);
    if (paise === 100) { rupees += 1; paise = 0; }
    ws.set(row, cR, rupees); ws.set(row, cP, paise);
    ws.style(row, cR, row, cR, { nf: "0" }); ws.style(row, cP, row, cP, { nf: "00" });
  }

  const COL = L => L.split("").reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);

  // ---------------------------------------------------------- TI matching
  const normalizeLink = v => { const s = U(v); return (s === "" || s === "NOT APPLICABLE" || s === "N/A" || s === "NA") ? "" : s; }; // Normalize_TI_Link_Text
  const normalizeRef = v => { const s = U(v); return ["", "NOT APPLICABLE", "N/A", "NA", "WATER", "SWEEPING", "OTHER"].includes(s) ? "" : s; }; // Normalize_TI_Explicit_Ref

  function sortedByDate(bill, idx) {                                                // Add_Row_Sorted_By_Date
    return idx.slice().sort((a, b) => (tiDateValue(bill, a) - tiDateValue(bill, b)) || (a - b));
  }
  function receiptFirst(bill, idx) {                                                // Add_Row_Receipt_First
    const rank = i => U(bill[i].B) === "EE RECEIPT" ? 0 : 1;
    return idx.slice().sort((a, b) => (rank(a) - rank(b)) || (tiDateValue(bill, a) - tiDateValue(bill, b)) || (a - b));
  }

  // Build_TI_Group_Map. opts.receiptDateGate = true reproduces the ORIGINAL
  // rule (receipt date must be on/before the bill date); default is the new,
  // date-independent Payment Received.
  function buildTIGroupMap(bill, opts = {}) {
    const gate = !!opts.receiptDateGate;
    const rec = [], bil = [];
    bill.forEach((row, i) => {
      if (U(row.J) !== "TI" || row.rejected) return;
      if (U(row.B) === "EE RECEIPT") rec.push(i); else if (U(row.B) !== "") bil.push(i);
    });
    const rowToKey = new Map(), remaining = new Map(), rDate = new Map(), rRow = new Map(), rInv = new Map(), rRef = new Map();
    const gDate = new Map(), gFirst = new Map();
    const reg = (k, d, r) => {                                                       // Register_TI_Group_Date
      if (!gDate.has(k) || d < gDate.get(k)) { gDate.set(k, d); gFirst.set(k, r); }
      else if (Math.abs(d - gDate.get(k)) < 1e-7 && r < gFirst.get(k)) gFirst.set(k, r);
    };
    for (const i of sortedByDate(bill, rec)) {
      const k = "TI_RECEIPT|" + (i + 2);
      rowToKey.set(i, k); remaining.set(k, numberValue(bill[i].D)); rDate.set(k, tiDateValue(bill, i));
      rRow.set(k, i); rInv.set(k, normalizeLink(bill[i].M)); rRef.set(k, normalizeRef(bill[i].S));
      reg(k, tiDateValue(bill, i), i);
    }
    for (const i of sortedByDate(bill, bil)) {
      const amt = numberValue(bill[i].D), bd = tiDateValue(bill, i);
      const inv = normalizeLink(bill[i].M), ref = normalizeRef(bill[i].S);
      const pick = cond => {
        let best = null, bestDate = 1e30;
        for (const k of remaining.keys()) {
          if (!cond(k)) continue;
          const d = rDate.get(k);
          if (gate && !(d <= bd)) continue;
          if (best === null || d < bestDate) { best = k; bestDate = d; }
          else if (Math.abs(d - bestDate) < 1e-7 && rRow.get(k) < rRow.get(best)) { best = k; bestDate = d; }
        }
        return best;
      };
      let best = null;
      if (inv) best = pick(k => rInv.get(k) === inv);
      if (best === null && ref) best = pick(k => rRef.get(k) === ref);
      if (best === null) best = pick(k => remaining.get(k) + 0.005 >= amt);
      if (best === null) best = pick(k => remaining.get(k) > 0.005);
      if (best === null) { const k = "UNMATCHED_TI|" + (i + 2); rowToKey.set(i, k); reg(k, bd, i); }
      else { rowToKey.set(i, best); remaining.set(best, remaining.get(best) - amt); reg(best, bd, i); }
    }
    const keys = [...gDate.keys()].sort((a, b) => (gDate.get(a) - gDate.get(b)) || (gFirst.get(a) - gFirst.get(b))); // Insert_TI_Key_By_Date
    return { rowToKey, keys };
  }
  const tiKeyFor = (map, i) => map.rowToKey.has(i) ? map.rowToKey.get(i) : "__UNASSIGNED_ROW_" + (i + 2); // TI_Key_For_Row

  // ---------------------------------------------------------- Refresh
  function missingRequired(bill, i, entryType, amount, imprestType) {               // Missing_Required_Input
    if (amount <= 0 || imprestType === "") return true;
    if (U(entryType) === "EE RECEIPT") return false;
    return vbTrim(bill[i].C) === "" || tiDateValue(bill, i) >= INVALID_DATE;
  }
  function gstRatePercent(v) {                                                       // GST_Rate_Percent
    if (v == null || v === "") return 0;
    if (typeof v === "number") return (v > 0 && v <= 1) ? v * 100 : v;
    let s = vbTrim(v).replace(/%/g, "").replace(/,/g, "").trim();
    if (isNumeric(s)) { let n = Number(s); if (n > 0 && n <= 1) n *= 100; return n; }
    return 0;
  }

  // Refresh_Bill_Calculations_Core: fills A (Sr. No.), U, V on the rows and
  // returns the controls Y6..Y10.
  function refresh(bill, settings, opts = {}) {
    const map = buildTIGroupMap(bill, opts);
    const tiRec = new Map(), tiPay = new Map(), tiRecN = new Map(), tiBillN = new Map(), tiLast = new Map();
    bill.forEach((row, i) => {
      if (row.rejected) return;
      const et = U(row.B), it = U(row.J);
      if (et !== "" && it === "TI") {
        const k = tiKeyFor(map, i), a = numberValue(row.D);
        if (!tiRec.has(k)) { tiRec.set(k, 0); tiPay.set(k, 0); tiRecN.set(k, 0); tiBillN.set(k, 0); tiLast.set(k, i); }
        if (et === "EE RECEIPT") { tiRec.set(k, tiRec.get(k) + a); tiRecN.set(k, tiRecN.get(k) + 1); }
        else { tiPay.set(k, tiPay.get(k) + a); tiBillN.set(k, tiBillN.get(k) + 1); }
        tiLast.set(k, i);
      }
    });
    const opening = numberValue(settings.openingBalance);
    let startPage = Math.trunc(numberValue(settings.startPage));
    if (startPage < MIN_CASH_BOOK_PAGE) startPage = MIN_CASH_BOOK_PAGE;
    let running = opening, txn = 0, piBills = 0, piRec = 0, tiBills = 0, tiReceipts = 0;
    bill.forEach((row, i) => {
      const entryType = vbTrim(row.B);
      if (entryType === "") { row.A = null; row.T = null; row.U = null; row.V = null; return; }
      if (row.rejected) { row.A = null; row.T = null; row.U = running; row.V = "REJECTED (REFUNDED)"; return; }
      txn++;
      const amount = numberValue(row.D), it = U(row.J), gst = vbTrim(row.L);
      row.A = txn;
      if (U(entryType) === "EE RECEIPT") {
        running += amount;
        if (it === "PI") piRec += amount; else if (it === "TI") tiReceipts += amount;
      } else {
        running -= amount;
        if (it === "PI") piBills += amount; else if (it === "TI") tiBills += amount;
      }
      if (it === "TI") {
        const k = tiKeyFor(map, i);
        if (tiLast.has(k) && tiLast.get(k) === i && tiRec.get(k) > 0.005 && tiPay.get(k) > 0.005 && tiRec.get(k) >= tiPay.get(k)) {
          running -= (tiRec.get(k) - tiPay.get(k));
        }
      }
      row.U = running;
      let st = "OK";
      if (missingRequired(bill, i, entryType, amount, it)) st = "MISSING REQUIRED INPUT";
      else if (U(entryType) === "BILL" && it === "PI" && amount > 1000) st = "WARNING: PI BILL > RS.1,000";
      else if (U(entryType) === "BILL" && it === "TI" && U(gst) !== "NOT APPLICABLE") st = "WARNING: TI GST MUST BE N/A";
      else if (U(entryType) === "BILL" && it === "PI" && U(gst) !== "REGISTERED" && U(gst) !== "UNREGISTERED") st = "SELECT GST CATEGORY (REGISTERED / UNREGISTERED)";
      else if (U(entryType) === "BILL" && it === "PI" && U(gst) === "REGISTERED") {
        const miss = [vbTrim(row.M) === "" ? "Invoice No." : "", vbTrim(row.N) === "" ? "GSTIN" : "", gstRatePercent(row.Q) <= 0 ? "Tax Rate" : ""].filter(Boolean);
        if (miss.length) st = "MISSING GST DETAILS: " + miss.join(", ");
      } else if (U(entryType) === "EE RECEIPT" && U(gst) !== "NOT APPLICABLE") st = "WARNING: RECEIPT GST MUST BE N/A";
      else if (it === "TI") {
        const k = tiKeyFor(map, i);
        if (tiRecN.has(k)) {
          if (U(entryType) === "BILL" && tiRec.get(k) <= 0.005) st = "CHECK: NO MATCHING TI RECEIPT";
          else if (tiPay.get(k) > tiRec.get(k) + 0.005) st = "CHECK: TI BILLS EXCEED RECEIPT";
        }
      }
      row.V = st;
    });
    // TI_Closing_Check_From_Totals
    let tiOut = 0;
    for (const k of tiRec.keys()) {
      const r = tiRec.get(k), p = tiPay.get(k);
      if (tiRecN.get(k) === 0 && tiBillN.get(k) > 0) tiOut += p;
      else if (tiRecN.get(k) > 0 && tiBillN.get(k) === 0) tiOut += r;
      else if (p > r + 0.005) tiOut += p - r;
    }
    let overall;
    if (Math.abs(tiOut) > 0.005) overall = "CHECK: TI NOT CLOSED";
    else if ((opening + piRec - piBills) < -0.005 || (opening + piRec - piBills) > PI_SANCTIONED_AMOUNT + 0.005) overall = "PI REIMBURSEMENT DUE";
    else if (piBills - piRec > 0.005) overall = "PI REIMBURSEMENT PENDING";
    else overall = "OK";
    return { startPage, currentBalance: running, piPending: piBills - piRec, tiOutstanding: tiOut, overall, tiMap: map };
  }

  // ---------------------------------------------------------- text helpers
  function accountTransactionText(entryType, imprestType, agency, purpose, settings) { // Account_Transaction_Text
    if (U(entryType) === "EE RECEIPT") {
      const office = vbTrim(settings.eeOffice) || "EHV O&M Division, Baramati";
      return U(imprestType) === "TI"
        ? "Received Temporary Imprest from Executive Engineer, " + office + "."
        : "Received recoupment of Permanent Imprest from Executive Engineer, " + office + ".";
    }
    return "Paid to " + vbTrim(agency) + "\n" + "Towards " + vbTrim(purpose);
  }

  function wrapAccountText(fullText, maxChars) {                                     // Wrap_Account_Text
    const result = [];
    if (maxChars < 6) maxChars = 6;
    const paragraphs = String(fullText).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    for (let paragraph of paragraphs) {
      paragraph = appTrim(vbTrim(paragraph));
      if (paragraph.length === 0) { if (result.length > 0) result.push(""); continue; }
      const words = paragraph.split(" ");
      let cur = "";
      for (const word of words) {
        let rem = vbTrim(word);
        while (rem.length > 0) {
          if (cur.length === 0) {
            if (rem.length <= maxChars) { cur = rem; rem = ""; }
            else if (rem.length <= 4) { cur = rem; rem = ""; }
            else { const take = maxChars - 1; result.push(rem.slice(0, take) + "-"); rem = rem.slice(take); }
          } else if (cur.length + 1 + rem.length <= maxChars) { cur = cur + " " + rem; rem = ""; }
          else {
            const available = maxChars - cur.length - 1;
            if (rem.length <= 4) { result.push(cur); cur = ""; }
            else if (available >= 5) {
              const take = available - 1;
              if (take >= 4) { result.push(cur + " " + rem.slice(0, take) + "-"); rem = rem.slice(take); cur = ""; }
              else { result.push(cur); cur = ""; }
            } else { result.push(cur); cur = ""; }
          }
        }
      }
      if (cur.length > 0) result.push(cur);
    }
    if (result.length === 0) result.push("");
    return result;
  }

  function formatCertificateAmount(a) {                                              // Format_Certificate_Amount
    if (Math.abs(a - bankersRound(a, 0)) < 0.005) return groupThousands(String(bankersRound(a, 0)));
    return groupThousands(a.toFixed(2));
  }
  function piCertificateText(b) {                                                    // PI_Certificate_Text
    if (b > 0.005) return "Certificate : - Balance in hand Rs. " + formatCertificateAmount(b) + "/- Available.";
    if (b < -0.005) return "Certificate : - Rs. " + formatCertificateAmount(Math.abs(b)) + "/- paid from my own pocket. Kindly reimburse the same.";
    return "Certificate : - Balance in hand NIL.";
  }
  function tiCertificateText(b) {                                                    // TI_Certificate_Text
    if (b > 0.005) return "Certificate : - Balance in hand Rs. " + formatCertificateAmount(b) + "/-; Remitted to Division Office.";
    if (b < -0.005) return "Certificate : - Rs. " + formatCertificateAmount(Math.abs(b)) + "/- paid from my own pocket. Kindly reimburse the same.";
    return "Certificate : - Balance in hand NIL.";
  }
  function romanPageNo(n) {                                                          // Roman_Page_No
    const v = [1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1], s = ["M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"];
    if (n <= 0) return ""; let r = "";
    for (let i = 0; i < v.length; i++) while (n >= v[i]) { r += s[i]; n -= v[i]; }
    return r;
  }

  // ---------------------------------------------------------- Form-2
  const NAVY = "#1F4E79", BLACK = "#000000", WHITE = "#FFFFFF", CREAM = "#FFF2CC", DARKBLUE = "#002060", RED = "#C00000", MAROON = "#800000";
  const HAND = { font: "Lucida Handwriting", size: 14, bold: false, italic: false, color: NAVY, v: "bottom" }; // Apply_Handwritten_*_Style
  const RULE = [0.75, "#606060"];

  function holder(settings) {
    return {
      sap: settings.sapId === "" || settings.sapId == null ? 14681 : settings.sapId,
      name: vbTrim(settings.holderName) || "Shri. Santosh N. Bhosale",
      desig: vbTrim(settings.designation) || "AEE",
      signDesig: vbTrim(settings.signDesignation) || "Additional Executive Engineer",
      signStation: vbTrim(settings.signStation) || "220/132 kV Sub-Station Walchandnagar",
    };
  }

  function styleAccountPage(ws, s) {                                                 // Style_Account_Page
    ws.style(s + 1, 2, s + 1, 2, { font: "Lucida Handwriting", size: 16, bold: false, color: MAROON, h: "center", v: "bottom" });
    ws.style(s + 1, 7, s + 1, 8, { font: "Lucida Handwriting", size: 16, bold: false, italic: false, color: RED, h: "left", v: "bottom" });
    ws.style(s + 2, 3, s + 2, 5, { font: "Lucida Handwriting", size: 16, bold: false, color: NAVY, h: "center", v: "bottom" });
    ws.style(s + 2, 8, s + 2, 8, { font: "Lucida Handwriting", size: 16, bold: false, color: NAVY, h: "center", v: "bottom" });
    ws.style(s + 4, 1, s + 5, 8, { font: "Calibri", size: 14, bold: true, color: BLACK, h: "center", v: "center", wrap: true });
    ws.style(s + 36, 1, s + 36, 1, { font: "Calibri", size: 10, bold: false, italic: true, color: BLACK, h: "left" });
    ws.style(s + 37, 1, s + 37, 1, { font: "Calibri", size: 12, bold: true, italic: true, color: BLACK, h: "right" });
  }

  function startAccountPage(tpl, ws, st, h, pageIndex, pageNo, groupType, isCont, opening, prevPage) { // Start_Account_Page
    const s = (pageIndex - 1) * 38 + 1;
    ws.pasteTemplate(tpl, s);
    for (let r = 1; r <= 38; r++) ws.rowPt[s + r - 1] = tpl.rowPt[r - 1];
    ws.unmerge(s + 6, 1, s + 37, 8);
    ws.clear(s + 6, 1, s + 37, 8);
    for (let r = s + 6; r <= s + 37; r++) ws.rowPt[r] = FORM2_ROW_PT;
    ws.style(s, 1, s + 37, 8, { font: "Calibri" });
    ws.style(s + 6, 1, s + 37, 8, { fill: WHITE, bl: RULE, br: RULE, bt: RULE, bb: RULE });     // Apply_Print_Ruled_Lines
    ws.set(s + 1, 7, pageNo);
    ws.set(s + 1, 2, h.sap); ws.set(s + 2, 3, h.name); ws.set(s + 2, 8, h.desig);
    ws.style(s + 1, 2, s + 1, 2, { font: "Lucida Handwriting", size: 16, bold: false, color: MAROON, h: "center", v: "bottom" });
    ws.style(s + 2, 3, s + 2, 5, { font: "Lucida Handwriting", size: 16, bold: false, color: NAVY, h: "center", v: "bottom" });
    ws.style(s + 2, 8, s + 2, 8, { font: "Lucida Handwriting", size: 16, bold: false, color: NAVY, h: "center", v: "bottom" });
    ws.style(s + 1, 7, s + 1, 8, { font: "Lucida Handwriting", size: 16, bold: false, italic: false, color: RED, h: "left", v: "bottom" });
    if (U(groupType) === "TI") {
      if (isCont) {
        ws.set(s + 6, 1, "C/F"); ws.set(s + 6, 3, "Temporary imprest balance carried forward");
        writeMoney(ws, s + 6, 6, 7, opening);
      }
    } else {
      if (isCont) {
        ws.set(s + 6, 1, "B/F");
        ws.set(s + 6, 3, prevPage > 0 ? "Payment total B/F from page " + prevPage : "Payment total B/F");
      } else ws.set(s + 6, 3, "Previous Balance");
      writeMoney(ws, s + 6, 6, 7, opening);
    }
    ws.style(s + 6, 1, s + 6, 8, { font: "Calibri", size: 14, color: BLACK, fill: WHITE, h: "center", v: "center", shrink: false, wrap: false });
    ws.style(s + 6, 1, s + 6, 8, HAND);
    if (pageIndex > 1) ws.breaks.push(s);
    st.startRow = s; st.currentRow = s + 7; st.detailLastRow = s + 36; st.pagePayments = 0;
  }

  function finalizeAccountPage(ws, s, groupType, closing, pagePayments, closingBalance) { // Finalize_Account_Page
    const carry = s + 37, ord = Math.floor((s - 1) / 38) + 1;
    if (!closing) {
      ws.unmerge(carry, 1, carry, 8); ws.clear(carry, 1, carry, 8); ws.style(carry, 1, carry, 8, { fill: WHITE });
      ws.merge(carry, 1, carry, 3);
      ws.set(carry, 1, "SUB TOTAL - " + romanPageNo(ord));
      writeMoney(ws, carry, 4, 5, pagePayments);
      if (U(groupType) === "TI") { writeMoney(ws, carry, 6, 7, closingBalance); ws.style(carry, 4, carry, 7, HAND); }
      else { ws.style(carry, 4, carry, 5, HAND); ws.clear(carry, 6, carry, 7); }
      ws.style(carry, 1, carry, 8, { fill: CREAM, font: "Calibri", size: 14, bold: true, v: "center" });
      ws.style(carry, 1, carry, 3, { h: "center", v: "center" });
      ws.style(carry, 1, carry, 1, { size: 12 });
      ws.style(carry, 1, carry, 3, { color: BLACK });
      ws.style(carry, 4, carry, 7, { color: DARKBLUE });
    }
    styleAccountPage(ws, s);
  }

  function writeAccountEntry(ws, bill, i, row, lineCount, desc, head, st, pageNo) { // Write_Account_Entry
    const et = U(bill[i].B), amount = numberValue(bill[i].D);
    bill[i].T = pageNo;
    ws.clear(row, 1, row + lineCount - 1, 8);
    ws.set(row, 1, bill[i].E == null ? null : bill[i].E); ws.style(row, 1, row, 1, { nf: "dd-mm-yyyy" });
    if (et === "EE RECEIPT") {
      ws.set(row, 2, "R"); st.groupBalance += amount; writeMoney(ws, row, 6, 7, amount);
    } else {
      ws.set(row, 2, bill[i].G == null ? null : bill[i].G);
      writeMoney(ws, row, 4, 5, amount);
      st.pagePayments += amount; st.groupBalance -= amount;
      ws.clear(row, 6, row, 7);
    }
    for (let n = 1; n <= lineCount; n++) {
      const r = row + n - 1;
      if (n <= desc.length) ws.set(r, 3, desc[n - 1]);
      if (n <= head.length) ws.set(r, 8, head[n - 1]);
      ws.style(r, 1, r, 8, { font: "Calibri", size: 14, bold: false, italic: false, color: BLACK, fill: WHITE, h: "center", v: "bottom", shrink: false, wrap: false });
      ws.style(r, 1, r, 8, HAND);
    }
  }

  function placeInlineSignature(ws, certRow, h) {                                   // Place_Inline_Signature
    const r = certRow + 3;
    ws.unmerge(r, 4, r, 8); ws.clear(r, 4, r, 8); ws.merge(r, 4, r, 8);
    ws.set(r, 4, h.signDesig + "\n" + h.signStation);
    ws.cell(r, 4).rich = [{ t: h.signDesig, bold: true }, { t: "\n" + h.signStation }];
    ws.style(r, 4, r, 8, { fill: WHITE, font: "Calibri", size: 14, bold: false, italic: false, color: BLACK, h: "center", v: "center", wrap: true });
    ws.rowPt[r] = 36;
    (ws.signRows || (ws.signRows = [])).push(r);                                   // app: signature image goes above this row
  }

  function writeInlineClose(ws, row, paid, total, certText, h, piStyle) {           // Write_PI_Inline_Close / Write_TI_Inline_Close
    ws.unmerge(row, 1, row, 8); ws.clear(row, 1, row, 8);
    ws.set(row, 3, "Total");
    writeMoney(ws, row, 4, 5, paid); writeMoney(ws, row, 6, 7, total);
    ws.style(row, 4, row, 7, HAND);
    ws.style(row, 1, row, 8, { fill: CREAM, font: "Calibri", size: 14, bold: true, v: "center" });
    if (piStyle) ws.style(row, 3, row, 3, { h: "right" });
    ws.style(row, 3, row, 3, { size: 12 });
    ws.style(row, 1, row, 3, { color: BLACK });
    ws.style(row, 4, row, 7, { color: DARKBLUE });
    ws.unmerge(row + 1, 1, row + 1, 8); ws.clear(row + 1, 1, row + 1, 8); ws.merge(row + 1, 1, row + 1, 8);
    ws.set(row + 1, 1, certText);
    if (piStyle) ws.style(row + 1, 1, row + 1, 8, { fill: WHITE });
    ws.style(row + 1, 1, row + 1, 1, { font: "Calibri", size: 14, bold: false, italic: true, color: BLACK, h: "left", v: "center", wrap: true });
    placeInlineSignature(ws, row + 1, h);
  }

  function finalizeTIIncomplete(ws, s, tiReceived, tiPaid) {                         // Finalize_TI_Incomplete_Page
    const r = s + 35;
    ws.unmerge(r, 1, r, 8); ws.clear(r, 1, r, 8);
    ws.set(r, 1, "CHECK: TI NOT CLOSED");
    writeMoney(ws, r, 4, 5, tiPaid); writeMoney(ws, r, 6, 7, tiReceived);
    ws.style(r, 1, r, 8, { fill: CREAM, font: "Calibri", size: 14, bold: true, v: "center" });
    ws.style(r, 1, r, 1, { size: 12 });
    ws.style(r, 1, r, 3, { color: RED });
    ws.style(r, 4, r, 7, { color: DARKBLUE });
    ws.unmerge(r + 1, 1, r + 1, 8); ws.clear(r + 1, 1, r + 1, 8);
    styleAccountPage(ws, s);
  }

  // Build_Account_All. Writes column T (page) on the bill rows.
  function buildAccountAll(bill, settings, tpl, opts = {}) {
    const order = opts.receiptFirst === false ? sortedByDate : receiptFirst;
    const h = holder(settings);
    const ws = new Sheet("ACCOUNT_ALL"); ws.colPx = tpl.colPx.slice();
    const map = buildTIGroupMap(bill, opts);
    const piIdx = [];
    bill.forEach((row, i) => { if (U(row.B) !== "" && U(row.J) === "PI" && !row.rejected) piIdx.push(i); });
    const piRows = order(bill, piIdx);
    let startPage = Math.trunc(numberValue(settings.startPage)); if (startPage < MIN_CASH_BOOK_PAGE) startPage = MIN_CASH_BOOK_PAGE;
    const opening = numberValue(settings.openingBalance);
    const st = { groupBalance: opening, pagePayments: 0, startRow: 0, currentRow: 0, detailLastRow: 0 };
    let pageIndex = 0, pageNo = 0, lastPIPage = 0, lastTIPage = 0, piCycle = 0;
    // Printed pages stay fixed (field PG = page printed on, set by the app when
    // printing; P is the HSN column). Pages not yet printed go after the last printed page, so a
    // group printed first keeps its numbers whatever is added later.
    const lockedOf = idxs => [...new Set(idxs.map(i => Math.trunc(numberValue(bill[i].PG))).filter(n => n > 0))].sort((a, b) => a - b);
    const allLocked = lockedOf(bill.map((r, i) => i));
    const lastClosed = Math.trunc(numberValue(settings.lastPrinted));      // highest page of groups already closed
    let nextFree = allLocked.length || lastClosed > 0 ? Math.max(startPage, (allLocked[allLocked.length - 1] || 0) + 1, lastClosed + 1) : 0;
    let grpLocked = [], grpK = 0;
    ws.pageGroup = []; ws.groups = [];               // for the app: which group each page belongs to
    let curGrp = "";
    const nextPage = () => { ws.pageGroup.push(curGrp); grpK++; return grpK <= grpLocked.length ? grpLocked[grpK - 1] : nextFree ? nextFree++ : startPage + pageIndex - 1; };
    const wrapChars = 27, headChars = 11;
    const linesFor = i => {
      const desc = wrapAccountText(accountTransactionText(U(bill[i].B), U(bill[i].J), String(bill[i].C == null ? "" : bill[i].C), String(bill[i].F == null ? "" : bill[i].F), settings), wrapChars);
      let headText = vbTrim(bill[i].R); if (headText === "") headText = vbTrim(bill[i].K);
      const head = wrapAccountText(headText, headChars);
      return { desc, head, n: Math.max(1, desc.length, head.length) };
    };

    // ----- PERMANENT IMPREST
    if (piRows.length > 0) {
      grpLocked = lockedOf(piRows); grpK = 0; curGrp = "PI";
      ws.groups.push({ key: "PI", label: "PI", rows: piRows.slice() });
      pageIndex++; pageNo = nextPage(); piCycle = 0;
      startAccountPage(tpl, ws, st, h, pageIndex, pageNo, "PI", false, st.groupBalance, 0);
      for (let idx = 0; idx < piRows.length; idx++) {
        const i = piRows[idx], et = U(bill[i].B), isLast = idx === piRows.length - 1;
        const blankAfter = idx < piRows.length - 1;                                    // Blank_Row_After_Bill
        const L = linesFor(i);
        if (st.currentRow + L.n - 1 > st.detailLastRow) {
          finalizeAccountPage(ws, st.startRow, "PI", false, piCycle, 0);
          lastPIPage = pageNo; pageIndex++; pageNo = nextPage();
          startAccountPage(tpl, ws, st, h, pageIndex, pageNo, "PI", true, piCycle, lastPIPage);
        }
        writeAccountEntry(ws, bill, i, st.currentRow, L.n, L.desc, L.head, st, pageNo);
        if (et !== "EE RECEIPT") piCycle += numberValue(bill[i].D);
        st.currentRow += L.n;
        if (blankAfter && st.currentRow <= st.detailLastRow) {
          ws.clear(st.currentRow, 1, st.currentRow, 8); ws.style(st.currentRow, 1, st.currentRow, 8, { fill: WHITE });
          st.currentRow++;
        }
        if (isLast) {
          if (st.currentRow + 5 > st.startRow + 37) {
            finalizeAccountPage(ws, st.startRow, "PI", false, piCycle, 0);
            lastPIPage = pageNo; pageIndex++; pageNo = nextPage();
            startAccountPage(tpl, ws, st, h, pageIndex, pageNo, "PI", true, piCycle, lastPIPage);
          }
          ws.clear(st.currentRow, 1, st.currentRow, 8); ws.style(st.currentRow, 1, st.currentRow, 8, { fill: WHITE });
          writeInlineClose(ws, st.currentRow + 1, piCycle, st.groupBalance + piCycle, piCertificateText(st.groupBalance), h, true);
          st.currentRow += 3; piCycle = 0;
        }
      }
      finalizeAccountPage(ws, st.startRow, "PI", true, st.pagePayments, st.groupBalance);
      lastPIPage = pageNo;
    }

    // ----- TEMPORARY IMPREST: one block per resolved TI group
    for (const key of map.keys) {
      const idxs = []; let rec = 0, paid = 0;
      bill.forEach((row, i) => {
        if (U(row.J) === "TI" && tiKeyFor(map, i) === key && U(row.B) !== "" && !row.rejected) {
          idxs.push(i);
          if (U(row.B) === "EE RECEIPT") rec += numberValue(row.D); else paid += numberValue(row.D);
        }
      });
      const tiRows = order(bill, idxs);
      if (tiRows.length === 0) continue;
      grpLocked = lockedOf(tiRows); grpK = 0; curGrp = key;
      ws.groups.push({ key, label: "TI · " + vbTrim(bill[tiRows.find(i => U(bill[i].B) !== "EE RECEIPT") ?? tiRows[0]].F || ""), rows: tiRows.slice() });
      pageIndex++; pageNo = nextPage();
      st.groupBalance = 0;
      startAccountPage(tpl, ws, st, h, pageIndex, pageNo, "TI", false, 0, 0);
      st.groupBalance = 0;
      for (let idx = 0; idx < tiRows.length; idx++) {
        const i = tiRows[idx], isLast = idx === tiRows.length - 1;
        const closeTI = rec > 0.005 && paid > 0.005 && isLast;
        const blankAfter = idx < tiRows.length - 1, extra = blankAfter ? 1 : 0;
        const L = linesFor(i);
        if (closeTI) {
          if (st.currentRow + L.n + 4 > st.detailLastRow) {
            finalizeAccountPage(ws, st.startRow, "TI", false, st.pagePayments, st.groupBalance);
            lastTIPage = pageNo; pageIndex++; pageNo = nextPage();
            startAccountPage(tpl, ws, st, h, pageIndex, pageNo, "TI", true, st.groupBalance, lastTIPage);
          }
        } else if (st.currentRow + L.n - 1 + extra > st.detailLastRow) {
          finalizeAccountPage(ws, st.startRow, "TI", false, st.pagePayments, st.groupBalance);
          lastTIPage = pageNo; pageIndex++; pageNo = nextPage();
          startAccountPage(tpl, ws, st, h, pageIndex, pageNo, "TI", true, st.groupBalance, lastTIPage);
        }
        writeAccountEntry(ws, bill, i, st.currentRow, L.n, L.desc, L.head, st, pageNo);
        st.currentRow += L.n;
        if (blankAfter) {
          ws.clear(st.currentRow, 1, st.currentRow, 8); ws.style(st.currentRow, 1, st.currentRow, 8, { fill: WHITE });
          st.currentRow++;
        }
        if (closeTI) {
          writeInlineClose(ws, st.currentRow, paid, rec, tiCertificateText(st.groupBalance), h, false);
          st.currentRow += 2;
        }
      }
      if (rec > 0.005 && paid > 0.005) finalizeAccountPage(ws, st.startRow, "TI", true, st.pagePayments, st.groupBalance);
      else finalizeTIIncomplete(ws, st.startRow, rec, paid);
      lastTIPage = pageNo;
    }

    if (pageIndex === 0) {
      pageIndex = 1; pageNo = startPage;
      startAccountPage(tpl, ws, st, h, pageIndex, pageNo, "PI", false, st.groupBalance, 0);
      finalizeAccountPage(ws, st.startRow, "PI", true, st.pagePayments, st.groupBalance);
    }
    for (let p = 2; p <= pageIndex; p++) for (let r = 1; r <= 38; r++) ws.rowPt[(p - 1) * 38 + r] = ws.rowPt[r]; // Apply_First_Account_Page_Size_To_All
    ws.pageCount = pageIndex; ws.pageRows = 38;
    return ws;
  }

  // ---------------------------------------------------------- C/V
  function splitCVTowards(fullText) {                                                 // Split_CV_Towards_Text
    const FIRST = 66, SECOND = 80;
    fullText = appTrim(vbTrim(fullText));
    let line1 = "", line2 = "";
    if (fullText.length === 0) return [line1, line2];
    const words = fullText.split(" ");
    let cur = "", remaining = "", i;
    let goSecond = false;
    for (i = 0; i < words.length; i++) {
      const w = vbTrim(words[i]);
      if (w.length === 0) continue;
      if (cur.length === 0) {
        if (w.length <= FIRST) cur = w;
        else { const take = FIRST - 1; line1 = w.slice(0, take) + "-"; remaining = w.slice(take); goSecond = true; break; }
      } else if (cur.length + 1 + w.length <= FIRST) cur = cur + " " + w;
      else {
        const available = FIRST - cur.length - 1;
        if (w.length <= 4) { line1 = cur; remaining = w; }
        else if (available >= 5) {
          const take = available - 1;
          if (take >= 4) { line1 = cur + " " + w.slice(0, take) + "-"; remaining = w.slice(take); }
          else { line1 = cur; remaining = w; }
        } else { line1 = cur; remaining = w; }
        goSecond = true; break;
      }
    }
    if (!goSecond) return [cur, ""];
    for (let j = i + 1; j < words.length; j++) {
      const w = vbTrim(words[j]);
      if (w.length > 0) remaining = remaining.length > 0 ? remaining + " " + w : w;
    }
    line2 = remaining.length <= SECOND ? vbTrim(remaining) : remaining.slice(0, SECOND);
    return [line1, line2];
  }

  function styleCVPage(ws, s) {                                                       // Style_CV_Page
    const o = r => r + s - 1;
    ws.style(o(5), 2, o(5), 2, { font: "Calibri", size: 16, bold: true, color: BLACK, h: "center", v: "center" });
    if (!ws.mergeAreaOf(o(20), 8)) ws.merge(o(20), 8, o(20), 9);
    for (const a of ["B6", "B8", "B10", "B12", "B14", "B18", "B20", "B22", "B24", "B26"]) {
      const c = COL(a[0]), r = o(parseInt(a.slice(1), 10));
      ws.style(r, c, r, c, { font: "Calibri", size: 16, bold: true, italic: false, color: BLACK, v: "center" });
    }
    for (const a of ["E6", "F10", "I12", "D14", "B16", "G18", "H20", "G22", "K22", "E24", "K24", "E26"]) {
      const c = COL(a[0]), r = o(parseInt(a.slice(1), 10));
      ws.style(r, c, r, c, { font: "Lucida Handwriting", size: 14, bold: false, italic: false, color: NAVY, v: "bottom", shrink: false });
    }
    ws.style(o(6), 5, o(6), 5, { font: "Lucida Handwriting", size: 14, color: NAVY, h: "left", v: "bottom", indent: 0, shrink: true });
    ws.style(o(14), 4, o(14), 4, { h: "left", v: "bottom", indent: 0 });
    ws.style(o(16), 2, o(16), 2, { h: "left", v: "bottom", indent: 0 });
    ws.style(o(12), 9, o(12), 9, { h: "center", v: "bottom" });
    ws.style(o(22), 10, o(22), 10, { font: "Calibri", size: 16, bold: true, color: BLACK });
    ws.style(o(24), 10, o(24), 10, { font: "Calibri", size: 16, bold: true, color: BLACK });
  }

  // Build_CV_All. opts.tiShowsPage = true reproduces older outputs that printed
  // the Form-2 page on TI C/Vs; the current rule leaves it blank.
  function buildCVAll(bill, tpl, opts = {}) {
    const ws = new Sheet("CV_ALL"); ws.colPx = tpl.colPx.slice();
    const bills = [];
    bill.forEach((row, i) => { if (U(row.B) === "BILL" && !row.rejected) bills.push(i); });          // Bill_Rows
    if (bills.length === 0) bills.push(-1);
    bills.forEach((i, k) => {
      const s = k * 40 + 1, o = r => r + s - 1;
      ws.pasteTemplate(tpl, s);
      for (let r = 1; r <= 40; r++) ws.rowPt[s + r - 1] = tpl.rowPt[r - 1];
      ws.clear(s, 1, s, 3);
      // A1:C1 is the manual "Select Bill Sr. No." picker; it is empty here and
      // does not appear on the printed C/V (Excel PDFs), so drop its box too.
      ws.style(s, 1, s, 3, { fill: null, bl: null, br: null, bt: null, bb: null });
      ws.clearSafe(o(20), 8); ws.clearSafe(o(24), 11);
      if (i >= 0) {
        const b = bill[i];
        ws.set(o(6), 5, "Paid to " + (b.C == null ? "" : b.C)); ws.style(o(6), 5, o(6), 5, { h: "left", indent: 0 });
        ws.set(o(10), 6, b.K == null ? null : b.K);
        ws.set(o(12), 9, b.D == null ? null : b.D); ws.style(o(12), 9, o(12), 9, { h: "center", v: "center" });
        const [l1, l2] = splitCVTowards(vbTrim(b.F));
        ws.set(o(14), 4, l1); ws.set(o(16), 2, l2);
        ws.style(o(14), 4, o(14), 4, { h: "left", indent: 0 }); ws.style(o(16), 2, o(16), 2, { h: "left", indent: 0 });
        ws.set(o(18), 7, b.D == null ? null : b.D);
        ws.clearSafe(o(20), 8);
        ws.set(o(22), 7, b.G == null ? null : b.G);
        ws.set(o(22), 11, b.E == null ? null : b.E);
        ws.set(o(24), 5, b.H == null ? null : b.H);
        ws.clearSafe(o(24), 11);
        // 8. Page No. stays blank on every C/V (user rule). opts.cvShowsPage /
        // opts.tiShowsPage reproduce older outputs in the tests.
        if (opts.cvShowsPage || (opts.tiShowsPage && U(b.J) === "TI")) ws.set(o(26), 5, b.T == null ? null : b.T);
        else ws.clearSafe(o(26), 5);
      }
      ws.style(o(12), 9, o(12), 9, { nf: "#,##0.00" });
      ws.style(o(18), 7, o(18), 7, { nf: "#,##0.00" });
      ws.style(o(22), 11, o(22), 11, { nf: "dd-mm-yyyy" });
      ws.style(s, 1, s + 39, 14, { font: "Calibri" });
      styleCVPage(ws, s);
      if (k > 0) ws.breaks.push(s);
    });
    ws.pageCount = bills.length; ws.pageRows = 40;
    return ws;
  }

  // ---------------------------------------------------------- GST
  function calculateGSTFromGross(gross, rate) {                                       // Calculate_GST_From_Gross
    gross = Math.abs(gross);
    if (rate > 0) { const base = excelRound(gross / (1 + rate / 100), 2); return [base, excelRound(gross - base, 2)]; }
    return [excelRound(gross, 2), 0];
  }
  function fmtDDMMYYYYdots(v) {                                                       // Format(E, "dd.mm.yyyy")
    if (isDateObj(v)) { const [d, m, y] = serialToDMY(v.serial); return `${pad2(d)}.${pad2(m)}.${y}`; }
    return v == null ? "" : String(v);
  }
  // Build_GST_Print: returns the two sections as plain rows for the GST page.
  function buildGST(bill) {
    const reg = [], unreg = [];
    bill.forEach((row, i) => {
      if (U(row.B) !== "BILL" || U(row.J) !== "PI" || row.rejected) return;
      if (U(row.L) === "REGISTERED") reg.push(i); else if (U(row.L) === "UNREGISTERED") unreg.push(i);
    });
    // A bill with items (different HSN / GST % / qty) gives one row per item; the
    // bill columns (Sr., invoice, vendor, work, GSTIN, head) are shown once (span).
    const mk = (i, n, registered) => {
      const b = bill[i];
      const inv = (b.M == null ? "" : String(b.M)) + "\nDt. " + fmtDDMMYYYYdots(b.E);
      const items = Array.isArray(b.items) ? b.items.filter(it => numberValue(it.amount) > 0) : [];
      const lines = items.length ? items.map(it => ({ amt: it.amount, rate: it.rate, qty: it.qty, hsn: it.hsn })) : [{ amt: b.D, rate: b.Q, qty: b.O, hsn: b.P }];
      return lines.map((l, k) => {
        const amount = Math.abs(numberValue(l.amt)), rate = gstRatePercent(l.rate);
        const [base, tax] = calculateGSTFromGross(amount, rate);
        const qty = l.qty == null || l.qty === "" ? null : l.qty, hsn = l.hsn == null || l.hsn === "" ? null : l.hsn;
        const span = k === 0 ? lines.length : 0;
        return registered
          ? { cells: [n, inv, b.C, b.F, b.N, qty, hsn, base, "GST", rate, tax, amount, b.R], base, tax, amount, span }
          : { cells: [n, inv, b.C, b.F, hsn, qty, base, "GST", rate, tax, amount, b.R, ""], base, tax, amount, span };
      });
    };
    const regRows = reg.flatMap((i, k) => mk(i, k + 1, true)), unregRows = unreg.flatMap((i, k) => mk(i, k + 1, false));
    const sum = (rs, f) => rs.reduce((a, r) => a + r[f], 0);
    const regT = { base: sum(regRows, "base"), tax: sum(regRows, "tax"), amount: sum(regRows, "amount") };
    const unregT = { base: sum(unregRows, "base"), tax: sum(unregRows, "tax"), amount: sum(unregRows, "amount") };
    return {
      regHeaders: ["Sr. No.", "Invoice No.", "Name of Vendor", "Work Type", "GST Number", "Qty", "HSN/SAC", "Base Amount", "Type of Tax", "Rate of Tax (%)", "Tax Amount", "Total Amount", "GL / AC Head"],
      unregHeaders: ["Sr. No.", "Invoice No.", "Name of Vendor", "Work Type", "HSN/SAC", "Qty", "Base Amount", "Type of Tax", "Rate of Tax (%)", "Tax Amount", "Total Amount", "GL / AC Head", ""],
      regRows, unregRows, regT, unregT,
      grand: { base: regT.base + unregT.base, tax: regT.tax + unregT.tax, amount: regT.amount + unregT.amount },
    };
  }
  // Output_Sheet_Names: GST only when the batch has a PI Bill.
  const batchHasPIBill = bill => bill.some(r => U(r.B) === "BILL" && U(r.J) === "PI" && !r.rejected);

  // ---------------------------------------------------------- Coverings
  const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
  const TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
  const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
  function belowThousand(n) {                                                         // Cover_Below_Thousand
    let r = "";
    if (n >= 100) { r = ONES[Math.floor(n / 100)] + " hundred "; n %= 100; }
    if (n >= 20) { r += TENS[Math.floor(n / 10)]; if (n % 10) r += " " + ONES[n % 10]; }
    else if (n >= 10) r += TEENS[n - 10];
    else if (n > 0) r += ONES[n];
    return r.trim();
  }
  function indianWords(n) {                                                           // Cover_Integer_To_Indian_Words
    if (n === 0) return "zero";
    let r = "";
    for (const [d, w] of [[1e7, " crore "], [1e5, " lakh "], [1e3, " thousand "], [100, " hundred "]]) {
      const q = Math.floor(n / d); n %= d; if (q > 0) r += belowThousand(q) + w;
    }
    if (n > 0) r += belowThousand(n);
    return r.trim();
  }
  function amountInWords(a) {                                                         // Cover_Amount_In_Words
    a = Math.abs(a); const rupees = Math.trunc(a), paise = bankersRound((a - rupees) * 100, 0);
    let s = indianWords(rupees);
    if (paise > 0) s += " and " + indianWords(paise) + " paise";
    s = s.trim(); return s ? s[0].toUpperCase() + s.slice(1) : s;
  }
  function cleanCoverTIPurpose(v) {                                                   // Clean_Cover_TI_Purpose
    let s = appTrim(vbTrim(v));
    if (!s) return "";
    if (s.slice(0, 8).toLowerCase() === "towards ") s = vbTrim(s.slice(8));
    while (s.length > 0 && (s.endsWith(".") || s.endsWith(","))) s = vbTrim(s.slice(0, -1));
    return s;
  }
  const STATION_VARIANTS = ["at", "for"].flatMap(p => ["220 kV Sub-Station, Walchandnagar", "220 kV Sub-Station Walchandnagar",
    "220 kV Sub Station, Walchandnagar", "220 kV Sub Station Walchandnagar", "220 kV Substation, Walchandnagar",
    "220 kV Substation Walchandnagar", "220 kV Walchandnagar", "220 kV Walchand nagar"].map(x => p + " " + x));
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  function cleanTIPurposeStation(v, settings) {                                        // Clean_TI_Purpose_Station
    let s = appTrim(vbTrim(v));
    if (!s) return s;
    for (const x of STATION_VARIANTS) s = s.replace(new RegExp(escRe(x), "gi"), "");
    const st = vbTrim(settings.station);
    if (st) { s = s.replace(new RegExp(escRe("at " + st), "gi"), ""); s = s.replace(new RegExp(escRe("for " + st), "gi"), ""); }
    s = appTrim(s);
    while (s.length > 0 && /[.,\-:;]$/.test(s)) s = vbTrim(s.slice(0, -1));
    return appTrim(s);
  }
  function pageListText(pages) {                                                      // Cover_Page_List_Text
    const n = [...pages].map(Number).sort((a, b) => a - b);
    if (n.length === 0) return "";
    if (n.length === 1) return String(n[0]);
    if (n.length === 2) return n[0] + " & " + n[1];
    return n.slice(0, -1).join(", ") + " & " + n[n.length - 1];
  }
  const enclosedText = (p, cv) => cv === 1 ? `Sheet No. ${p} with CV 01 No.` : `Sheet No. ${p} with CV ${pad2(cv)} Nos.`; // Cover_Enclosed_Text
  function typeTag(v) {                                                               // Cover_TI_Type_Tag
    const s = vbTrim(v);
    if (["", "NOT APPLICABLE", "N/A", "NA"].includes(s.toUpperCase())) return "";
    let out = "";
    for (const ch of s) { if (/[A-Za-z0-9-]/.test(ch)) out += ch; else if (out && !out.endsWith("-")) out += "-"; }
    return out.replace(/-+$/, "").slice(0, 30);
  }
  function dateTag(serial, fmt) {
    const [d, m, y] = serialToDMY(serial);
    return fmt === "mmm_yyyy" ? `${MONTHS[m - 1]}_${y}` : `${pad2(d)}_${MONTHS[m - 1]}_${y}`;
  }

  // Generate_PI_Covering_Auto + Generate_TI_Coverings_Auto. Needs column T,
  // so run buildAccountAll first.
  function coverings(bill, settings, opts = {}) {
    const h = holder(settings), out = [], skipped = [];
    const piSt = vbTrim(settings.station) || "220 kV Sub-Station Walchandnagar";
    const tiSt = vbTrim(settings.station) || "220 kV Sub-Station, Walchandnagar";
    // PI
    let amount = 0, cv = 0, first = null; const pages = new Set();
    bill.forEach(r => {
      if (U(r.J) === "PI" && U(r.B) === "BILL" && !r.rejected) {
        amount += numberValue(r.D); cv++;
        const p = Math.trunc(numberValue(r.T)); if (p > 0) pages.add(p);
        if (first === null) first = coverDateValue(r.E);
      }
    });
    if (cv > 0) {
      if (pages.size === 0) skipped.push("PI covering skipped: Form-2 Sheet No. is blank.");
      else out.push({
        kind: "PI",
        subject: `Subject: Recoupment of permanent imprest of ${h.name} (${h.desig}) for ${piSt}.`,
        body: `In connection to the above please find enclosed herewith the recoupment of permanent imprest of ${h.name} Amount Rs ${amountInWords(amount)} only for ${piSt}.`,
        enclosed: enclosedText(pageListText(pages), cv), amount, cv,
        fileName: `PI_Covering_${dateTag(first, "mmm_yyyy")}.docx`,
      });
    }
    // TI
    const map = buildTIGroupMap(bill, opts);
    for (const key of map.keys) {
      let paid = 0, cvn = 0, purpose = "", tag = "", billDate = null, anyDate = null; const pg = new Set();
      bill.forEach((r, i) => {
        if (U(r.J) !== "TI" || tiKeyFor(map, i) !== key || r.rejected) return;
        const et = U(r.B);
        if (et === "EE RECEIPT") { if (!purpose) purpose = cleanCoverTIPurpose(r.F); }
        else if (et !== "") {
          paid += numberValue(r.D); cvn++;
          if (billDate === null) billDate = coverDateValue(r.E);
          if (!purpose) purpose = cleanCoverTIPurpose(r.F);
        }
        if (anyDate === null) anyDate = coverDateValue(r.E);
        if (!tag) tag = typeTag(r.S);
        const p = Math.trunc(numberValue(r.T)); if (p > 0) pg.add(p);
      });
      if (cvn === 0) continue;
      if (pg.size === 0) { skipped.push(key + ": TI covering skipped - Form-2 Sheet No. blank."); continue; }
      if (!purpose) { skipped.push(key + ": TI covering skipped - Purpose / Towards blank."); continue; }
      purpose = cleanTIPurposeStation(purpose, settings);
      const d = billDate !== null ? billDate : anyDate;
      out.push({
        kind: "TI", group: key,
        subject: `Subject: Submission of temporary imprest of ${h.name} (${h.desig}) towards ${purpose} at ${tiSt}.`,
        body: `In connection to the above please find enclosed herewith the temporary imprest of ${h.name} Amount Rs. ${amountInWords(paid)} Rupees only towards ${purpose} at ${tiSt}.`,
        enclosed: enclosedText(pageListText(pg), cvn), amount: paid, cv: cvn,
        fileName: `TI_Covering_${dateTag(d)}_${tag ? tag + "_" : ""}${pageListText(pg).replace(/ /g, "")}.docx`,
      });
    }
    return { letters: out, skipped };
  }

  // ---------------------------------------------------------- Start_New_Bill_Batch
  function nextBatch(bill, settings) {
    let maxPage = Math.trunc(numberValue(settings.startPage));
    bill.forEach(r => { if (numberValue(r.T) > maxPage) maxPage = Math.trunc(numberValue(r.T)); });
    let next = maxPage + 1; if (next < MIN_CASH_BOOK_PAGE) next = MIN_CASH_BOOK_PAGE;
    let pi = numberValue(settings.openingBalance);
    bill.forEach(r => {
      if (U(r.J) !== "PI" || r.rejected) return;
      if (U(r.B) === "EE RECEIPT") pi += numberValue(r.D); else if (U(r.B) !== "") pi -= numberValue(r.D);
    });
    return { openingBalance: pi, startPage: next };
  }

  // One call that runs GENERATE + SAVE ALL in the VBA order.
  function generateAll(bill, settings, templates, opts = {}) {
    const controls = refresh(bill, settings, opts);
    const form2 = buildAccountAll(bill, settings, templates.form2, opts);
    const cv = buildCVAll(bill, templates.cv, opts);
    const gst = buildGST(bill);
    const cov = coverings(bill, settings, opts);
    return { controls, form2, cv, gst, includeGST: batchHasPIBill(bill), coverings: cov };
  }

  const api = {
    Sheet, formatValue, groupThousands, isDateObj, tiDateValue, buildTIGroupMap, refresh, wrapAccountText,
    splitCVTowards, accountTransactionText, piCertificateText, tiCertificateText, buildAccountAll, buildCVAll,
    buildGST, batchHasPIBill, coverings, amountInWords, nextBatch, generateAll, serialFromYMD, serialToDMY,
  };
  if (typeof module !== "undefined") module.exports = api; else root.ImprestEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
