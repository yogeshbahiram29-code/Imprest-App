/* Import from PDF: reads PDFs made by this app (Print → Save as PDF) and turns the
 * C/V, Form-2 and covering pages back into entries. Scanned / photo PDFs have no text
 * and cannot be read. pdf.js (lib/) is loaded only when needed. */
(function (root) {
  "use strict";
  let loading = null;
  function loadPdfJs() {
    if (root.pdfjsLib) return Promise.resolve(root.pdfjsLib);
    return loading || (loading = new Promise((res, rej) => {
      const sc = document.createElement("script"); sc.src = "lib/pdf.min.js";
      sc.onload = () => { root.pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js"; res(root.pdfjsLib); };
      sc.onerror = () => { loading = null; rej(new Error("PDF reader could not load (internet?)")); };
      document.head.appendChild(sc);
    }));
  }
  // Text of one page as visual lines (items with the same baseline, left to right).
  async function pageLines(page) {
    const tc = await page.getTextContent();
    const items = tc.items.filter(it => it.str && it.str.trim()).map(it => ({ s: it.str, x: it.transform[4], y: it.transform[5], h: Math.abs(it.transform[3]) || 10 }));
    items.sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    for (const it of items) {
      const l = lines.find(l => Math.abs(l.y - it.y) <= Math.max(3, it.h * 0.45));
      if (l) l.items.push(it); else lines.push({ y: it.y, items: [it] });
    }
    lines.sort((a, b) => b.y - a.y);
    return lines.map(l => l.items.sort((a, b) => a.x - b.x).map(i => i.s).join(" ").replace(/\s+/g, " ").trim());
  }
  async function readLines(buf) {
    const pdfjs = await loadPdfJs();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n++) pages.push(await pageLines(await doc.getPage(n)));
    return pages;
  }
  const num = v => Number(String(v).replace(/,/g, "")) || 0;
  const DATE = /\d{2}\.\d{2}\.\d{4}/;
  // Pages -> entries. kind = PI / TI (from the covering or Form-2), rows ready for the app.
  function parse(pages) {
    let kind = "", purpose = "";
    const cvs = [], f2bills = [], receipts = [], sheets = [];
    for (const lines of pages) {
      const all = lines.join("\n");
      if (/INTER OFFICE COMMUNICATION/i.test(all)) {                       // covering
        const flat = lines.join(" ");
        if (/Submission of temporary imprest/i.test(flat)) kind = "TI"; else if (/permanent imprest/i.test(flat)) kind = kind || "PI";
        const m = flat.match(/Subject:.*?\btowards\s+(.+?)\s+at\s+220/i); if (m && !purpose) purpose = m[1].trim();
      } else if (/IMPREST C\/V FORM/i.test(all)) {                          // C/V
        const at = re => lines.findIndex(l => re.test(l));
        const ia = at(/^1\.\s*Agency/i);
        let agency = (lines[ia] || "").replace(/^1\.\s*Agency\s*:?\s*/i, "");
        if (!agency && ia >= 0) agency = lines[ia + 1] || "";
        agency = agency.replace(/^Paid to\s*/i, "").trim();
        const amt = (all.match(/Being an amount paid Rs\.?\s*([\d,]+(?:\.\d+)?)/i) || [])[1];
        const it = at(/^Towards\b/i), i5 = at(/^5\.\s*Amount/i);
        let towards = it >= 0 ? lines.slice(it, i5 > it ? i5 : it + 1).join(" ").replace(/^Towards\s*/i, "").trim() : "";
        const cv = all.match(/Under C\.V\. No\.\s*(.*?)\s*Date\s*:\s*(\d{2}\.\d{2}\.\d{4})?/i) || [];
        const mb = all.match(/7\.\s*M\.B\.\s*No\.\s*(.*?)\s*Date\s*:\s*(\d{2}\.\d{2}\.\d{4})?/i) || [];
        cvs.push({ C: agency, D: num(amt), F: towards, G: (cv[1] || "").trim(), E: cv[2] || "", H: (mb[1] || "").trim(), I: mb[2] || "" });
      } else if (/FORM 2 - IMPREST CASH ACCOUNT/i.test(all)) {                // Form-2
        const sheet = num((all.match(/IMPREST CASH ACCOUNT\s+No\.\s*(\d+)/i) || [])[1]); if (sheet) sheets.push(sheet);
        for (let k = 0; k < lines.length; k++) {
          const l = lines[k];
          let m = l.match(/^(\d{2}\.\d{2}\.\d{4})\s+R\s+Received\s+(Temporary|recoupment).*?([\d,]+)\s+(\d{2})$/i);
          if (m) { receipts.push({ E: m[1], D: num(m[3]) + num(m[4]) / 100, ti: /Temporary/i.test(m[2]), page: sheet }); continue; }
          m = l.match(/^(\d{2}\.\d{2}\.\d{4})\s+(\S+)\s+Paid to\s+(.*?)\s+([\d,]+)\s+(\d{2})$/i);
          if (!m) continue;
          let vendor = m[3], towards = "", n = k + 1;                          // wrapped vendor text, then "Towards …"
          for (; n < lines.length && !DATE.test(lines[n].slice(0, 10)) && !/^Total\b/i.test(lines[n]); n++) {
            if (/^Towards\b/i.test(lines[n]) || towards) towards += " " + lines[n];
            else vendor = /-$/.test(vendor) ? vendor.slice(0, -1) + lines[n] : vendor + " " + lines[n];
          }
          f2bills.push({ E: m[1], C: vendor.trim(), D: num(m[4]) + num(m[5]) / 100, F: towards.replace(/^\s*Towards\s*/i, "").replace(/(\S)- (\S)/g, "$1$2").trim(), page: sheet });
        }
      }
    }
    if (!kind) kind = receipts.some(r => r.ti) ? "TI" : "PI";
    const firstSheet = sheets[0] || null;
    const pageOf = b => { const f = f2bills.find(x => x.E === b.E && Math.abs(x.D - b.D) < 0.01 && !x.used); if (f) { f.used = true; return f.page; } return firstSheet; };
    const bills = (cvs.length ? cvs : f2bills).map(b => {
      const page = cvs.length ? pageOf(b) : b.page;
      const r = { B: "Bill", J: kind, C: b.C, D: b.D, E: b.E, F: b.F, L: "Not Applicable" };
      if (b.G) r.G = /^\d+$/.test(b.G) ? Number(b.G) : b.G;
      if (b.H) r.H = b.H; if (b.I) r.I = b.I;
      if (page) { r.T = page; r.PG = page; }
      return r;
    });
    if (!purpose && kind === "TI" && bills[0]) purpose = bills[0].F || "";
    const rec = receipts.map(x => { const r = { B: "EE Receipt", J: x.ti ? "TI" : "PI", D: x.D, E: x.E, L: "Not Applicable" }; if (r.J === "TI" && purpose) r.F = purpose; if (x.page) { r.T = x.page; r.PG = x.page; } return r; });
    const closed = pages.some(l => /Balance in hand NIL/i.test(l.join(" "))) || pages.some(l => /INTER OFFICE COMMUNICATION/i.test(l.join(" ")));
    return { kind, purpose, sheets, closed, rows: rec.concat(bills), cvCount: cvs.length };
  }
  async function readPdf(buf) { return parse(await readLines(buf)); }
  root.ImprestPdfImport = { readLines, parse, readPdf };
})(this);
