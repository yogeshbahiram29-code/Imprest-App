/* Monthly documents: Temporary Imprest application (English, as the Division
 * Excel form) and the cash receipt (पावती, Marathi) for sweeping. A4 pages.
 * {month} -> "July - 2025", {from}/{to} -> 01.07.2025 / 31.07.2025. */
(function (root) {
  "use strict";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/\n/g, "<br>");
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const p2 = n => String(n).padStart(2, "0");
  const money = n => Number(n || 0).toLocaleString("en-IN");
  function fill(t, ym) {
    const [y, m] = ym.split("-").map(Number), last = new Date(y, m, 0).getDate();
    return String(t || "").replace(/\{month\}/g, `${MONTHS[m - 1]} - ${y}`)
      .replace(/\{from\}/g, `01.${p2(m)}.${y}`).replace(/\{to\}/g, `${last}.${p2(m)}.${y}`);
  }
  const DEFAULTS = {
    head: { company: "MAHARASHTRA STATE ELECTRICITY TRANSMISSION COMPANY LTD.", division: "EHV O&M Division, Baramati",
      ref: "Ref: Addl.EE/220kV/W'nagar/SS/", holder: "Shri Santosh Narayan Bhosale\nAdditional Executive Engineer",
      place: "220/132 kV Sub-Station Walchandnagar", approver: "Executive Engineer,\nEHV (O&M) Division, Baramati",
      fa: "Dy. Manager (F&A)\nEHV (O&M) Division, Baramati", prepared: "EHV (O&M) Division, Baramati" },
    apps: [
      { name: "Water charges", monthly: true, purpose: "Drinking water charges at 220/132 kV Sub-Station Walchandnagar for month of {month}", particulars: "", last: "-", justification: "-", amount: 2000, words: "" },
      { name: "Sweeping charges", monthly: true, purpose: "Sweeping charges for the month of {month} @220 kV Sub-Station Walchandnagar", particulars: "", last: "-", justification: "-", amount: 4000, words: "", receipt: true },
      { name: "Other work", monthly: false, purpose: "", particulars: "", last: "NA", justification: "", amount: 0, words: "" },
    ],
    receipt: { payee: "विजय दत्तू केंगार", village: "लासुर्णे", taluka: "इंदापूर", officer: "मा. अतिरिक्त कार्यकारी अभियंता, 220/132 के. व्ही. उपकेंद्र, वालचंदनगर ता. - इंदापूर",
      work: "220/132 के. व्ही. उपकेंद्र, वालचंदनगर येथे दि. {from} ते {to} या कालावधीकरीता कंट्रोल रुम, बी. सी. आर. रुम, स्वच्छता गृह यांची झाडलोट करणे व फरशी पुसणे यासाठी",
      amount: 4000, words: "चार हजार", place: "वालचंदनगर", copies: 2 },
  };
  // Month in bold, as in the Excel form.
  const bm = (t, ym) => esc(fill(String(t || "").replace(/\{month\}/g, "\u0001{month}\u0002"), ym)).replace(/\u0001/g, "<b>").replace(/\u0002/g, "</b>");
  const dash = v => !v || v === "-" || v === "NA" ? "mid" : "";
  function appPage(h, a, ym, words, logo) {
    const amt = Number(a.amount || 0);
    const w = a.words || `Rs. ${words(amt)} only`;
    const row = (n, label, val, cls = "") => `<tr><td class="n">${n}</td><td class="l">${label}</td><td class="c">:</td><td class="v ${cls}">${val}</td></tr>`;
    return `<section class="page tiapp" style="width:8.27in;height:11.69in"><div class="tiw">
      <div class="tih"><b class="big">${esc(h.company)}</b><div class="tih2">${logo ? `<img src="${logo}" alt="">` : ""}<div><b>${esc(h.division)}</b><br><b>Form for application of Temporary Imprest</b></div></div></div>
      <div class="tir"><b>${esc(h.ref)}</b><b class="tid">Date: ${esc(a.date || "")}</b></div>
      <table class="tit">
        ${row(1, "Name &amp; Designation of the Temporary imprest Holder", esc(h.holder).replace(/^([^<]*)/, "<b>$1</b>"))}
        ${row(2, "Place of Working", esc(h.place))}
        ${row(3, "Purpose of Temporary Imprest", bm(a.purpose, ym))}
        ${row(4, "Particulars of work for which Temporary Imprest is asked for", bm(a.particulars || a.purpose, ym))}
        ${row(5, "Last Temporary Imprest Taken for the said purpose", esc(a.last || "-"), dash(a.last))}
        ${row(6, "Necessary Justification and reason for urgency of Temporary Imprest", esc(a.justification || "-"), dash(a.justification))}
        ${row(7, "Amount required for Temporary Imprest Rs.", `${esc(w)}<br>(Rs. ${money(amt)}/-)`)}
        ${row(8, "Amount recommended by Controlling Officer", "")}
        ${row(9, "Total outstanding Temporary Imprest with the imprest holder at this stage during the month.", "")}
      </table>
      <table class="tis">
        <tr><td>Recommended by Controlling Officer<br>i.e. Signature &amp; Designation</td><td>${a.sign ? `<img class="tisig" src="${a.sign}" alt="">` : ""}Signature of the Permanent Imprest Holder</td></tr>
        <tr><td></td><td>Approving Authority<br><br><br><b>${esc(h.approver)}</b></td></tr>
        <tr><td>D. V. Prepared by<br><br><br><br>${esc(h.prepared)}</td><td>D. V. Audited by<br><br><br><b>${esc(h.fa)}</b></td></tr>
      </table></div></section>`;
  }
  // Rupees in Marathi words (Indian grouping): 4000 -> "चार हजार".
  const MW = "शून्य एक दोन तीन चार पाच सहा सात आठ नऊ दहा अकरा बारा तेरा चौदा पंधरा सोळा सतरा अठरा एकोणीस वीस एकवीस बावीस तेवीस चोवीस पंचवीस सव्वीस सत्तावीस अठ्ठावीस एकोणतीस तीस एकतीस बत्तीस तेहेतीस चौतीस पस्तीस छत्तीस सदतीस अडतीस एकोणचाळीस चाळीस एक्केचाळीस बेचाळीस त्रेचाळीस चव्वेचाळीस पंचेचाळीस सेहेचाळीस सत्तेचाळीस अठ्ठेचाळीस एकोणपन्नास पन्नास एक्कावन्न बावन्न त्रेपन्न चोपन्न पंचावन्न छप्पन्न सत्तावन्न अठ्ठावन्न एकोणसाठ साठ एकसष्ठ बासष्ठ त्रेसष्ठ चौसष्ठ पासष्ठ सहासष्ठ सदुसष्ठ अडुसष्ठ एकोणसत्तर सत्तर एक्काहत्तर बाहत्तर त्र्याहत्तर चौऱ्याहत्तर पंच्याहत्तर शहात्तर सत्याहत्तर अठ्ठ्याहत्तर एकोणऐंशी ऐंशी एक्याऐंशी ब्याऐंशी त्र्याऐंशी चौऱ्याऐंशी पंच्याऐंशी शहाऐंशी सत्त्याऐंशी अठ्ठ्याऐंशी एकोणनव्वद नव्वद एक्याण्णव ब्याण्णव त्र्याण्णव चौऱ्याण्णव पंच्याण्णव शहाण्णव सत्त्याण्णव अठ्ठ्याण्णव नव्व्याण्णव".split(" ");
  function marathiWords(n) {
    n = Math.floor(Math.abs(Number(n) || 0)); if (!n) return MW[0];
    const out = [], part = (v, w) => { if (v) out.push(MW[v] + " " + w); };
    part(Math.floor(n / 1e7), "कोटी"); n %= 1e7; part(Math.floor(n / 1e5), "लाख"); n %= 1e5;
    part(Math.floor(n / 1e3), "हजार"); n %= 1e3;
    if (n >= 100) { out.push(MW[Math.floor(n / 100)] + "शे"); n %= 100; }
    if (n) out.push(MW[n]);
    return out.join(" ");
  }
  function receiptBlock(r, ym) {
    return `<div class="rcp"><h3>पावती</h3>
      <p>${esc(r.officer)} यांस मी ${esc(r.payee)} राहणार - ${esc(r.village)} ता. ${esc(r.taluka)} यावरून ही पावती लिहून देतो की, आज रोजी तुमच्याकडून खालील तपशीलाप्रमाणे :</p>
      <p>${esc(fill(r.work, ym))} एकूण रुपये ${money(r.amount)}/- (अक्षरी रु. ${esc(marathiWords(r.amount))} फक्त) रोख मिळाले त्याबद्दल काही तक्रार नाही. ही पावती लिहून दिली.</p>
      <div class="rsg"><div>दिनांक : ${esc(r.date || "")}<br>स्थळ : ${esc(r.place)}</div><div>रक्कम घेणाराची सही :<br><br><br>(${esc(r.payee)})</div></div></div>`;
  }
  function receiptPage(r, ym) {
    // Top: chosen month, bottom: the next month (as on the paper receipts).
    const [y, m] = ym.split("-").map(Number), next = m === 12 ? `${y + 1}-01` : `${y}-${p2(m + 1)}`;
    return `<section class="page rcpage" style="width:8.27in;height:11.69in">${receiptBlock(r, ym)}<hr class="cut">${receiptBlock(r, next)}</section>`;
  }
  root.ImprestDocs = { marathiWords, DEFAULTS, fill, appPage, receiptPage };
})(this);
