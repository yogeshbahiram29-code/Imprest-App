/* Turns engine output into printable pages.
 *   sheetPages(ws, layout)   Form-2 / C/V grid -> Letter pages, scaled like Excel "Fit to"
 *   gstPage(gst)             GST table (landscape)
 *   coveringPage(letter, t)  PI / TI covering letter, same geometry as the Word templates
 */
(function (root) {
  "use strict";
  const E = root.ImprestEngine;
  const PX_PER_PT = 96 / 72, EMU_PER_PX = 9525;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const FONTS = {
    "Calibri": "Calibri, Carlito, 'Liberation Sans', Arial, sans-serif",
    "Lucida Handwriting": "'Lucida Handwriting', ImprestHand, 'Segoe Script', cursive",
    "Times New Roman": "'Times New Roman', Tinos, 'Liberation Serif', serif",
  };
  const fontStack = f => FONTS[f] || FONTS.Calibri;

  // Excel page layouts (PageSetup in Build_Account_All / Build_CV_All / Build_GST_Print).
  // Paper: Letter, as in the Excel PDFs.
  const LAYOUT = {
    form2: { w: 8.5, h: 11, l: 0.2, r: 0.2, t: 0.25, b: 0.25, fitTall: true, center: true },
    cv: { w: 8.5, h: 11, l: 0.25, r: 0.25, t: 0.3, b: 0.3, fitTall: true, center: true },
    gst: { w: 11, h: 8.5, l: 0.2, r: 0.2, t: 0.3, b: 0.3 },
  };
  // Paper: "Letter" (as in Excel) or "A4". On A4 the Form-2 rows are stretched
  // to fill the taller page instead of leaving the bottom empty.
  const PAPER = { Letter: [8.5, 11], A4: [8.27, 11.69] };
  let paper = "Letter";
  function setPaper(name) {
    paper = PAPER[name] ? name : "Letter";
    const [w, h] = PAPER[paper];
    Object.assign(LAYOUT.form2, { w, h }); Object.assign(LAYOUT.cv, { w, h }); Object.assign(LAYOUT.gst, { w: h, h: w });
  }

  function cellCSS(s, v) {
    const css = [];
    css.push(`font-family:${fontStack(s.font)}`);
    css.push(`font-size:${s.size || 11}pt`);
    if (s.bold) css.push("font-weight:700");
    if (s.italic) css.push("font-style:italic");
    if (s.underline) css.push("text-decoration:underline");
    css.push(`color:${s.color || "#000"}`);
    if (s.fill) css.push(`background:${s.fill}`);
    for (const [k, side] of [["bl", "left"], ["br", "right"], ["bt", "top"], ["bb", "bottom"]])
      if (s[k]) css.push(`border-${side}:${s[k][0]}pt solid ${s[k][1]}`);
    const v2 = s.v === "top" ? "top" : s.v === "center" ? "middle" : "bottom";
    css.push(`vertical-align:${v2}`);
    let h = s.h;
    if (!h || h === "general") h = typeof v === "number" ? "right" : "left";
    css.push(`text-align:${h === "centerContinuous" ? "center" : h}`);
    return { css: css.join(";"), h };
  }

  function cellHTML(cell) {
    if (!cell || cell.v == null || cell.v === "") return "";
    if (cell.rich) return cell.rich.map(p => (p.bold ? `<b>${esc(p.t)}</b>` : esc(p.t))).join("").replace(/\n/g, "<br>");
    return esc(E.formatValue(cell.v, cell.s.nf)).replace(/\n/g, "<br>");
  }

  // One grid page: rows [r1, r2] of the sheet.
  function gridTable(ws, r1, r2) {
    const cols = ws.colPx.length, covered = new Set(), spans = new Map();
    for (const m of ws.merges) {
      if (m[2] < r1 || m[0] > r2) continue;
      const top = Math.max(m[0], r1), bot = Math.min(m[2], r2);
      spans.set(top + "," + m[1], [bot - top + 1, m[3] - m[1] + 1]);
      for (let r = top; r <= bot; r++) for (let c = m[1]; c <= m[3]; c++) if (r !== top || c !== m[1]) covered.add(r + "," + c);
    }
    const total = ws.colPx.reduce((x, y) => x + y, 0);
    let html = `<table class="xg" style="width:${total}px"><colgroup>${ws.colPx.map(w => `<col style="width:${w}px">`).join("")}</colgroup>`;
    for (let r = r1; r <= r2; r++) {
      const hpt = ws.rowPt[r] == null ? 15 : ws.rowPt[r];
      html += `<tr style="height:${(hpt * PX_PER_PT).toFixed(2)}px">`;
      for (let c = 1; c <= cols; c++) {
        if (covered.has(r + "," + c)) continue;
        const cell = ws.peek(r, c), s = cell ? cell.s : {};
        const span = spans.get(r + "," + c);
        const { css, h } = cellCSS(s, cell ? cell.v : null);
        const attrs = span ? ` rowspan="${span[0]}" colspan="${span[1]}"` : "";
        const content = cellHTML(cell);
        // Short one-line handwriting cells (holder name, SAP ID, designation) are laid
        // out like the Lucida text, so app.js can stretch the substitute font to size.
        const oneLine = s.font === "Lucida Handwriting" && content && !content.includes("<br>") && content.length <= 40;
        const wrap = (s.wrap && !oneLine) || (cell && cell.rich);
        const inner = !content ? "" : wrap
          ? `<div class="wrap">${content}</div>`
          : `<div class="nw ${h === "center" || h === "centerContinuous" ? "c" : h === "right" ? "r" : "l"}${s.shrink ? " shrink" : ""}${oneLine && s.wrap ? " one" : ""}">${content}</div>`;
        html += `<td${attrs} style="${css}">${inner}</td>`;
      }
      html += "</tr>";
    }
    return html + "</table>";
  }

  function imagesHTML(ws, r1, r2) {
    let out = "";
    const colX = c => ws.colPx.slice(0, c).reduce((a, b) => a + b, 0);
    const rowY = r => { let y = 0; for (let k = r1; k < r; k++) y += (ws.rowPt[k] == null ? 15 : ws.rowPt[k]) * PX_PER_PT; return y; };
    for (const im of ws.images) {
      const top = im.from[2] + 1 + im.rowShift;
      if (top < r1 || top > r2) continue;
      const x1 = colX(im.from[0]) + im.from[1] / EMU_PER_PX, y1 = rowY(top) + im.from[3] / EMU_PER_PX;
      const x2 = colX(im.to[0]) + im.to[1] / EMU_PER_PX, y2 = rowY(im.to[2] + 1 + im.rowShift) + im.to[3] / EMU_PER_PX;
      out += `<img class="anch" src="${im.src}" alt="" style="left:${x1}px;top:${y1}px;width:${x2 - x1}px;height:${y2 - y1}px">`;
    }
    return out;
  }

  // Signature image above the designation: C/V I39:M39 (one per 40-row page), Form-2 D:H of each signature row.
  function signatureHTML(ws, kind, r1, r2, src) {
    if (!src) return "";
    const colX = c => ws.colPx.slice(0, c - 1).reduce((a, b) => a + b, 0);
    const rowY = r => { let y = 0; for (let k = r1; k < r; k++) y += (ws.rowPt[k] == null ? 15 : ws.rowPt[k]) * PX_PER_PT; return y; };
    const spots = kind === "cv" ? [[r1 + 38, 9, 13]] : (ws.signRows || []).filter(r => r >= r1 && r <= r2).map(r => [r, 4, 8]);
    const H = 0.62 * 96;
    return spots.map(([r, c1, c2]) => {
      const x = colX(c1), w = colX(c2 + 1) - x, bottom = rowY(r) + 6;
      return `<img class="anch sig" src="${src}" alt="" style="left:${x}px;top:${bottom - H}px;width:${w}px;height:${H}px;object-fit:contain;object-position:center bottom">`;
    }).join("");
  }

  function sheetPages(ws, kind, opts = {}) {
    const L = LAYOUT[kind], pages = [];
    const widthPx = ws.colPx.reduce((a, b) => a + b, 0);
    const availW = (L.w - L.l - L.r) * 96, availH = (L.h - L.t - L.b) * 96;
    for (let p = 0; p < ws.pageCount; p++) {
      const r1 = p * ws.pageRows + 1, r2 = r1 + ws.pageRows - 1;
      let heightPx = 0; for (let r = r1; r <= r2; r++) heightPx += (ws.rowPt[r] == null ? 15 : ws.rowPt[r]) * PX_PER_PT;
      const k = Math.min(1, availW / widthPx, L.fitTall ? availH / heightPx : 1);
      const left = L.l * 96 + (L.center ? (availW - widthPx * k) / 2 : 0);
      let wsP = ws;
      if (paper === "A4" && kind === "form2" && heightPx * k < availH - 1) {   // fill the page height
        const f = availH / (heightPx * k);
        wsP = Object.create(ws); wsP.rowPt = ws.rowPt.slice();
        for (let r = r1; r <= r2; r++) wsP.rowPt[r] = (ws.rowPt[r] == null ? 15 : ws.rowPt[r]) * f;
      }
      pages.push(`<section class="page" style="width:${L.w}in;height:${L.h}in">
        <div class="sheet" style="left:${left}px;top:${L.t * 96}px;width:${widthPx}px;transform:scale(${k})">
          ${gridTable(wsP, r1, r2)}${imagesHTML(wsP, r1, r2)}${signatureHTML(wsP, kind, r1, r2, opts.signature)}</div></section>`);
    }
    return pages;
  }

  // ---------------------------------------------------------- GST (Build_GST_Print + Apply_GST_Final_Format)
  const money = n => E.groupThousands(Number(n).toFixed(2));
  const rateTxt = n => String(Number(Number(n).toFixed(2)));
  function gstParts(g) {
    const td = (v, cls = "") => `<td class="${cls}">${esc(v == null ? "" : v).replace(/\n/g, "<br>")}</td>`;
    // Item rows of one bill: the bill columns (merge) are written once with rowspan.
    const row = (x, cols, merge) => "<tr>" + cols.map((f, i) => {
      if (!merge.includes(i)) return td(f(x.cells[i]));
      if (x.span === 0) return "";
      const h = td(f(x.cells[i]));
      return x.span > 1 ? h.replace("<td ", `<td rowspan="${x.span}" `) : h;
    }).join("") + "</tr>";
    // Keep all item rows of a single bill together so rowspan is never split across pages.
    const groupBills = (rows, cols, merge) => {
      const groups = [];
      for (const x of rows) {
        const html = row(x, cols, merge);
        if (x.span === 0 && groups.length) groups[groups.length - 1].push(html);
        else groups.push([html]);
      }
      return groups;
    };
    const id = v => v;
    const regGroups = groupBills(g.regRows, [id, id, id, id, id, id, id, money, id, rateTxt, money, money, id], [0, 1, 2, 3, 4, 12]);
    const unregGroups = groupBills(g.unregRows, [id, id, id, id, id, id, money, id, rateTxt, money, money, id, () => ""], [0, 1, 2, 3, 11, 12]);
    if (!unregGroups.length) unregGroups.push([`<tr><td colspan="13">No unregistered PI bills</td></tr>`]);
    const head = hs => "<tr class=\"hd\">" + hs.map(h => `<td>${esc(h)}</td>`).join("") + "</tr>";
    const blank = "<tr class=\"gap\">" + "<td></td>".repeat(13) + "</tr>";
    const title = t => `<tr class="tt"><td></td><td colspan="2">${t}</td>${"<td></td>".repeat(10)}</tr>`;
    const totalReg = `<tr class="tot"><td colspan="7">TOTAL</td><td>${money(g.regT.base)}</td><td></td><td></td><td>${money(g.regT.tax)}</td><td>${money(g.regT.amount)}</td><td></td></tr>`;
    const totalUnreg = `<tr class="tot"><td colspan="6">TOTAL</td><td>${money(g.unregT.base)}</td><td></td><td></td><td>${money(g.unregT.tax)}</td><td>${money(g.unregT.amount)}</td><td></td><td></td></tr>`;
    const grand = `<tr class="grand"><td colspan="7">GRAND TOTAL - REGISTERED + UNREGISTERED</td><td>${money(g.grand.base)}</td><td></td><td></td><td>${money(g.grand.tax)}</td><td>${money(g.grand.amount)}</td><td></td></tr>`;
    return {
      regTitle: title("REGISTERED VENDOR"),
      regTitleCont: title("REGISTERED VENDOR (Contd.)"),
      regHead: head(g.regHeaders),
      regGroups,
      totalReg,
      unregTitle: title("UNREGISTERED VENDOR"),
      unregTitleCont: title("UNREGISTERED VENDOR (Contd.)"),
      unregHead: head(g.unregHeaders),
      unregGroups,
      totalUnreg,
      blank,
      grand,
    };
  }
  function gstPage(g) {
    const P = gstParts(g), L = LAYOUT.gst;
    const reg = P.regGroups.map(b => b.join("")).join("");
    const unreg = P.unregGroups.map(b => b.join("")).join("");
    return `<section class="page landscape" style="width:${L.w}in;height:${L.h}in">
      <div class="gstwrap" style="padding:${L.t}in ${L.r}in ${L.b}in ${L.l}in">
        <table class="gst">${P.regTitle}${P.regHead}${reg}${P.totalReg}${P.blank}${P.blank}
        ${P.unregTitle}${P.unregHead}${unreg}${P.totalUnreg}${P.blank}${P.grand}</table></div></section>`;
  }
  // Splits the GST table automatically into as many landscape pages as needed,
  // repeating section title + column headers on continuation pages.
  function paginateGST(container, g) {
    if (!container || !g) return 0;
    const existing = Array.from(container.querySelectorAll('.pagebox[data-group="gst"]'));
    if (!existing.length) return 0;
    const skipped = existing[0].classList.contains("skip");
    const P = gstParts(g), L = LAYOUT.gst;
    const availH = (L.h - L.t - L.b) * 96 - 4;

    // Measure exact column widths & row heights in an off-screen full table.
    const probe = document.createElement("div");
    probe.style.cssText = `position:fixed;left:-99999px;top:0;visibility:hidden;pointer-events:none;width:${L.w}in;`;
    probe.innerHTML = `<div class="gstwrap" style="padding:${L.t}in ${L.r}in ${L.b}in ${L.l}in;height:auto"><table class="gst"><tbody>
      ${P.regTitle}${P.regHead}${P.regGroups.map(b => b.join("")).join("")}${P.totalReg}${P.blank}${P.blank}
      ${P.unregTitle}${P.unregHead}${P.unregGroups.map(b => b.join("")).join("")}${P.totalUnreg}${P.blank}${P.grand}
    </tbody></table></div>`;
    document.body.appendChild(probe);

    const trs = Array.from(probe.querySelectorAll("tbody > tr"));
    const rowH = i => trs[i] ? trs[i].getBoundingClientRect().height : 0;
    const colW = Array.from(trs[1].children).map(td => td.getBoundingClientRect().width);
    const colgroup = "<colgroup>" + colW.map(w => `<col style="width:${w.toFixed(2)}px">`).join("") + "</colgroup>";

    let idx = 0;
    const hRegTitle = rowH(idx++), hRegHead = rowH(idx++);
    const hRegGroups = P.regGroups.map(b => { let s = 0; for (let k = 0; k < b.length; k++) s += rowH(idx++); return s; });
    const hTotalReg = rowH(idx++);
    const hBlank = rowH(idx++); idx++; // two blank rows
    const hUnregTitle = rowH(idx++), hUnregHead = rowH(idx++);
    const hUnregGroups = P.unregGroups.map(b => { let s = 0; for (let k = 0; k < b.length; k++) s += rowH(idx++); return s; });
    const hTotalUnreg = rowH(idx++);
    idx++; // blank before grand total
    const hGrand = rowH(idx++);
    probe.remove();

    const pagesHtml = [];
    let cur = [], curH = 0;
    const flush = () => {
      if (!cur.length) return;
      pagesHtml.push(`<section class="page landscape" style="width:${L.w}in;height:${L.h}in">
        <div class="gstwrap" style="padding:${L.t}in ${L.r}in ${L.b}in ${L.l}in">
          <table class="gst" style="table-layout:fixed">${colgroup}<tbody>${cur.join("")}</tbody></table></div></section>`);
      cur = []; curH = 0;
    };

    // 1. Registered Vendor section
    cur.push(P.regTitle, P.regHead); curH = hRegTitle + hRegHead;
    let regOnPage = 0;
    for (let i = 0; i < P.regGroups.length; i++) {
      if (regOnPage > 0 && curH + hRegGroups[i] > availH) {
        flush();
        cur.push(P.regTitleCont, P.regHead); curH = hRegTitle + hRegHead; regOnPage = 0;
      }
      cur.push(P.regGroups[i].join("")); curH += hRegGroups[i]; regOnPage++;
    }
    if (regOnPage > 0 && curH + hTotalReg > availH) {
      flush();
      cur.push(P.regTitleCont, P.regHead); curH = hRegTitle + hRegHead;
    }
    cur.push(P.totalReg); curH += hTotalReg;

    // 2. Unregistered Vendor section
    const unregMinH = 2 * hBlank + hUnregTitle + hUnregHead + (hUnregGroups[0] || 0);
    if (curH + unregMinH <= availH) {
      cur.push(P.blank, P.blank, P.unregTitle, P.unregHead);
      curH += 2 * hBlank + hUnregTitle + hUnregHead;
    } else {
      flush();
      cur.push(P.unregTitle, P.unregHead);
      curH = hUnregTitle + hUnregHead;
    }
    let unregOnPage = 0;
    for (let i = 0; i < P.unregGroups.length; i++) {
      if (unregOnPage > 0 && curH + hUnregGroups[i] > availH) {
        flush();
        cur.push(P.unregTitleCont, P.unregHead); curH = hUnregTitle + hUnregHead; unregOnPage = 0;
      }
      cur.push(P.unregGroups[i].join("")); curH += hUnregGroups[i]; unregOnPage++;
    }
    if (unregOnPage > 0 && curH + hTotalUnreg > availH) {
      flush();
      cur.push(P.unregTitleCont, P.unregHead); curH = hUnregTitle + hUnregHead;
    }
    cur.push(P.totalUnreg); curH += hTotalUnreg;

    // 3. Grand Total
    if (curH + hBlank + hGrand <= availH) {
      cur.push(P.blank, P.grand); curH += hBlank + hGrand;
    } else {
      flush();
      cur.push(P.grand); curH = hGrand;
    }
    flush();

    // Replace existing GST pagebox(es) in-place with the paginated landscape pageboxes.
    const anchor = existing[0];
    const frag = document.createDocumentFragment();
    for (const html of pagesHtml) {
      const box = document.createElement("div");
      box.className = "pagebox landbox" + (skipped ? " skip" : "");
      box.dataset.group = "gst";
      box.dataset.fg = "";
      box.dataset.set = "PI";
      box.innerHTML = html;
      frag.appendChild(box);
    }
    anchor.parentNode.insertBefore(frag, anchor);
    existing.forEach(el => el.remove());
    return pagesHtml.length;
  }

  // ---------------------------------------------------------- Coverings
  // Geometry of PI_COVERING_TEMPLATE.docx / TI_COVERING_TEMPLATE.docx (twips/1440 = in),
  // offsets measured against the rendered templates (see tools/compare_covering.js).
  const COVER = {
    TI: { left: "calc(1.3785in + 1.2pt)", width: "calc(6.6938in - 1.9pt)", top: ".198in", tableW: "6.4778in", c1: "3.3875in", subjInd: ".3056in", subjBlank: true, submitTab: true, signGaps: 2, date: "calc(5in - 1pt)", logoW: "3in", lead: "&nbsp;", signShift: "0pt" },
    PI: { left: "calc(1.18125in + 1.2pt)", width: "6.4972in", top: "calc(.398in + 6pt)", tableW: "6.6708in", c1: "3.3875in", subjInd: ".8125in", subjBlank: false, submitTab: false, signGaps: 3, date: "calc(5in - 1.5pt)", logoW: "2.2188in", lead: "&nbsp;&nbsp;&nbsp;", signShift: "-5.1pt" },
  };
  const DEFAULT_COVER_TEXT = {
    TI: { from: "From :", to: "To:", office: "Office of the :Additional Executive Engineer,\n220/132 kV Sub-Station, Walchandnagar", toName: "The Executive Engineer", toDiv: "EHV O&M Division, Baramati",
      addr: "Address: At Post Lasurne (Junction)\nTal – Indapur  PIN - 413117", contact: "Contact No: 02118-272777 / 7447440752", mail1: "adeeh797@mahatransco.in", mail2: "ee6230@mahatransco.in",
      ref: "Ref No: Addl EE/220kV/SS/W’Nagar/", submit: "Submitted for further needful action please.", sign1: "Additional Executive Engineer", sign2: "220/132 kV Sub-Station Walchandnagar",
      company: "MAHARASHTRA STATE ELECTRICITY TRANSMISSION CO. LTD.", ioc: "INTER OFFICE COMMUNICATION" },
  };
  DEFAULT_COVER_TEXT.PI = Object.assign({}, DEFAULT_COVER_TEXT.TI, {
    from: "From:", office: "Office of the: Additional Executive Engineer,\n220/132 kV Sub-Station, Walchandnagar", addr: "Address: At Post Lasurne (Junction)\nTal – Indapur PIN – 413117",
  });
  const TEMPLATE_KEYS = ["company", "ioc", "from", "to", "office", "toName", "toDiv", "addr", "contact", "mail1", "mail2", "ref", "submit", "sign1", "sign2"];

  function coveringPage(letter, text, logos) {
    const g = COVER[letter.kind], t = Object.assign({}, DEFAULT_COVER_TEXT[letter.kind], text || {});
    const T = k => `<span data-tmpl="${letter.kind}.${k}">${esc(t[k]).replace(/\n/g, "<br>")}</span>`;
    const subj = letter.subject.replace(/^Subject:\s*/, "");
    return `<section class="page cover" style="width:${PAPER[paper][0]}in;height:${PAPER[paper][1]}in">
      <div class="cbody" style="left:${g.left};top:${g.top};width:${g.width}">
        <table class="chdr" style="width:${g.tableW}"><colgroup><col style="width:${g.c1}"><col></colgroup>
          <tr><td colspan="2" class="c">${g.lead}<img src="${logos.rti}" alt="" style="width:.8535in;height:.5417in"><img src="${logos.msetcl}" alt="" style="width:${g.logoW};height:.6153in"></td></tr>
          <tr><td colspan="2" class="c"><b>${T("company")}</b></td></tr>
          <tr class="bot"><td colspan="2" class="c"><b><u>${T("ioc")}</u></b></td></tr>
          <tr class="top"><td class="box">${T("from")}</td><td class="box"><b>${T("to")}</b></td></tr>
          <tr><td class="box">${T("office")}</td><td class="box"><b>${T("toName")}</b><br>${T("toDiv")}</td></tr>
          <tr><td class="box">${T("addr")}</td><td class="box"></td></tr>
          <tr><td class="box">${T("contact")}</td><td class="box"></td></tr>
          <tr class="bot"><td class="box">E-mail Id: <u class="ml">${T("mail1")}</u></td><td class="box">E-mail Id: <u class="ml">${T("mail2")}</u></td></tr>
        </table>
        <p class="ref">${T("ref")}<span style="position:absolute;left:${g.date}">Date:</span></p>
        ${g.subjBlank ? '<p class="gap"></p>' : ""}
        <p class="p subj" style="padding-left:${g.subjInd};text-indent:-${g.subjInd}"><b>Subject: ${esc(subj)}</b></p>
        <p class="gap"></p><p class="gap"></p>
        <p class="p15"><span class="tab"></span>${esc(letter.body)}</p>
        <p class="p15">${g.submitTab ? '<span class="tab"></span>' : "&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;"}${T("submit")}</p>
        ${'<p class="gap15"></p>'.repeat(g.signGaps)}
        <p class="p sign" style="margin-top:${g.signShift}"><b>${T("sign1")}</b></p>
        <p class="p sign">${T("sign2")}</p>
        <p class="p"><b>Enclosed: </b></p>
        <ol class="enc"><li>${esc(letter.enclosed)}</li></ol>
      </div></section>`;
  }

  root.ImprestRender = { setPaper, sheetPages, gstPage, paginateGST, coveringPage, DEFAULT_COVER_TEXT, TEMPLATE_KEYS, LAYOUT };
})(typeof window !== "undefined" ? window : globalThis);
