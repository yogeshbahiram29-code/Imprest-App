/* Standalone Print / PDF HTML builder for MSETCL Office Suite.
 * Isolates printable pages from all mobile, dark-mode, and Material 3 screen CSS
 * so Android PrintManager's offscreen WebView (and desktop checks) render pixel-accurate
 * A4 / Letter sheets identical to live imprest-v54.
 */

export type PrintOrientation = 'portrait' | 'landscape';
export type PrintPaperSize = 'A4' | 'Letter';

export interface BuildPrintHtmlOptions {
  /** HTML containing one or more `.pagebox` elements (or raw `.page` elements). */
  pagesHtml: string;
  /** Document title used for the print job / PDF metadata. */
  title?: string;
  /** Paper size (`A4` default). */
  paperSize?: PrintPaperSize;
  /** Optional custom `@font-face` CSS (e.g. user-loaded Lucida Handwriting `ImprestHand`). */
  userFontCss?: string;
  /** Optional override for whether to include the Google Fonts stylesheet link. */
  includeFontLinks?: boolean;
}

export interface CollectedPrintDocument {
  html: string;
  jobName: string;
  orientation: PrintOrientation;
  paperSize: PrintPaperSize;
  pageCount: number;
}

export const GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Carlito:ital,wght@0,400;0,700;1,400;1,700&family=Tinos:ital,wght@0,400;0,700;1,400&family=Noto+Serif+Devanagari:wght@400;700&family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap';

export const STANDALONE_PRINT_CSS = `/* Standalone A4/Letter Print CSS — verbatim imprest-v54 print geometry (zero mobile/dark-mode styles) */
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: #ffffff !important;
  color: #000000;
  font-family: "Noto Sans Devanagari", "Carlito", Calibri, Arial, sans-serif;
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}
*, *::before, *::after {
  -webkit-print-color-adjust: exact !important;
  print-color-adjust: exact !important;
}
body::before, body::after { display: none !important; content: none !important; }
[hidden] { display: none !important; }

/* ---- printed pages ---- */
.pages { display: grid; gap: 14px; justify-items: center; }
.pagebox { overflow: hidden; box-shadow: 0 1px 6px rgba(0,0,0,.25); background: #fff; }
.page { position: relative; background: #fff; color: #000; overflow: hidden; transform-origin: top left; }
.sheet { position: absolute; transform-origin: top left; }
.xg { border-collapse: collapse; table-layout: fixed; }
.xg td { padding: 0 2px; overflow: visible; white-space: nowrap; line-height: 1.2; }
.xg td .nw { display: flex; width: 100%; white-space: pre; }
.xg td .nw.c { justify-content: center; }
.xg td .hw { display: inline-block; white-space: pre; }
.xg td .nw.r { justify-content: flex-end; }
.xg td .wrap { white-space: normal; overflow-wrap: anywhere; }
.anch { position: absolute; }
.gstwrap { box-sizing: border-box; height: 100%; }
.gst { border-collapse: collapse; width: 100%; font: 11pt Calibri, Carlito, Arial, sans-serif; color: #000; }
.gst td { border: .75pt solid #000; padding: 2px 3px; text-align: center; vertical-align: middle; }
.gst tr.tt td { font-size: 12pt; font-weight: 700; background: #1f4e78; color: #fff; height: 22pt; }
.gst tr.hd td { font-weight: 700; background: #d9eaf7; height: 34pt; }
.gst tr.tot td { font-weight: 700; background: #fff2cc; }
.gst tr.grand td { font-weight: 700; background: #e2efda; }
.gst tr.gap td { height: 15pt; }
.cover { font-family: "Times New Roman", Tinos, "Liberation Serif", serif; font-size: 12pt; line-height: 1.15; font-kerning: none; letter-spacing: 0; }
.cover .cbody { position: absolute; }
.cover p { margin: 0; }
.cover .chdr { margin: 0 0 .04in calc(-.075in - 1pt); border-collapse: collapse; table-layout: fixed; }
.cover .chdr td { padding: 0 .075in; vertical-align: top; line-height: 1.15; }
.cover .chdr .c { text-align: center; }
.cover .chdr img { display: inline-block; vertical-align: bottom; }
.cover .chdr .box { border-left: 1.5pt solid #000; border-right: 1.5pt solid #000; }
.cover .chdr .top td { border-top: 1.5pt solid #000; }
.cover .chdr .bot td { border-bottom: 1.5pt solid #000; }
.cover .ml { color: #0563c1; }
.cover .p { line-height: 1.15; min-height: 1.15em; }
.cover .p15 { line-height: 1.725; text-align: justify; min-height: 1.725em; }
.cover .ref { position: relative; margin: 0 0 11.4pt; line-height: 1.3225; }
.cover .gap { height: 12.15pt; }
.cover .gap15 { height: 23.3pt; }
.cover .tab { display: inline-block; width: .5in; }
.cover .sign { margin-left: 3.8125in; text-align: center; }
.cover .enc { margin: 0; padding-left: .25in; list-style: none; }
.cover .enc li { position: relative; padding-left: .25in; }
.cover .enc li::before { content: "1."; position: absolute; left: 0; }

.tiapp, .rcpage { font-family: Calibri, Carlito, Arial, sans-serif; }
.tiw { position: absolute; left: .6in; right: .5in; top: .4in; font-size: 11.5pt; }
.tih { text-align: center; } .tih .big { font-size: 13pt; }
.tih2 { display: flex; align-items: center; margin-top: 2pt; } .tih2 img { width: 1.75in; } .tih2 > div { flex: 1; padding-right: 1.75in; line-height: 1.6; }
.tir { display: flex; justify-content: space-between; margin: 16pt 0 8pt; } .tid { min-width: 2.1in; }
.tit { width: 100%; border-collapse: collapse; }
.tit td { border: 0; border-bottom: 1pt dotted #000; padding: 3pt 5pt; vertical-align: middle; }
.tit tr:first-child td { border-top: 1pt dotted #000; } .tit .mid { text-align: center; }
.tit .n { width: 5%; text-align: center; } .tit .l { width: 45%; } .tit .c { width: 2%; } .tit .v { width: 48%; }
.tit tr { height: 30pt; }
.tis { width: 100%; margin-top: 14pt; border-collapse: collapse; }
.tis td { width: 50%; vertical-align: bottom; padding: 10pt 4pt 4pt; text-align: center; }
.tisig { display: block; margin: 0 auto; max-height: .6in; max-width: 2in; }
.rcpage { font-family: 'Noto Serif Devanagari', 'Nirmala UI', 'Mangal', serif; }
.rcp { padding: .45in .7in .2in; font-size: 14pt; line-height: 1.7; height: 5.4in; box-sizing: border-box; }
.rcp h3 { text-align: center; font-size: 22pt; margin: 0 0 8pt; text-decoration: underline; }
.rcp p { text-align: justify; margin: 0 0 8pt; text-indent: .5in; }
.rsg { display: flex; justify-content: space-between; margin-top: 18pt; } .rsg > div:last-child { text-align: center; }
.cut { border: 0; border-top: 1px dashed #999; margin: 0 .4in; }

.ltbl { width: 100%; border-collapse: collapse; margin: 10pt 0; font-size: 11pt; }
.ltbl th, .ltbl td { border: .8pt solid #000; padding: 4pt 5pt; text-align: center; vertical-align: middle; }
.ltbl th { background: #f2f5f9; font-weight: 700; }
.cover.letter-mr { font-family: 'Noto Serif Devanagari', 'Nirmala UI', 'Mangal', serif; font-size: 11.5pt; line-height: 1.35; }

.regwrap { padding: .28in .25in; box-sizing: border-box; height: 100%; font-family: Calibri, Carlito, Arial, sans-serif; color: #000; }
.reghdr { text-align: center; font-size: 11pt; line-height: 1.3; margin-bottom: 6pt; }
.regtbl { border-collapse: collapse; width: 100%; font-size: 8.5pt; color: #000; }
.regtbl th, .regtbl td { border: .65pt solid #000; padding: 2px 2.5px; text-align: center; vertical-align: middle; }
.regtbl th { background: #d9eaf7; font-weight: 700; }
.regtbl th.sun { background: #fde0e2; }
.regtbl td.nm { text-align: left; padding-left: 4px; }
.regtbl td.lbl { font-size: 7.5pt; background: #f8fafc; }
.regtbl td.sh { font-weight: 700; }
.regtbl td.off { background: #fff2cc; font-weight: 700; }
.regtbl tr.totrow td { background: #e2efda; font-weight: 700; }
.atttbl { font-size: 8pt; }
.regfoot { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 8pt; }
.legtbl { border-collapse: collapse; font-size: 8pt; }
.legtbl th, .legtbl td { border: .6pt solid #000; padding: 2px 6px; }
.legtbl th { background: #f2f5f9; }
.regsig { text-align: center; font-size: 9.5pt; }


.ta-meta { display: flex; flex-wrap: wrap; gap: 4pt 14pt; font-size: 9pt; margin-bottom: 5pt; }
.tatbl { font-size: 7.4pt; }
.tatbl tr.numrow th { font-size: 7pt; background: #eef4fa; padding: 1px; }


/* ---- Exact MSETCL FA-02 Pre-printed Red/Maroon Form + Blue Ink Data ---- */
.fa02 { font-family: 'Noto Serif Devanagari', 'Nirmala UI', 'Mangal', serif; color: #9c1b1b; }
.fa-wrap { padding: .24in .24in; box-sizing: border-box; height: 100%; }
.fa02 .fl { color: #9c1b1b; font-weight: 700; }
.fa02 .bv { color: #0b3d91; font-weight: 600; }
.fa-hdr { width: 100%; border-collapse: collapse; margin-bottom: 5pt; font-size: 8.5pt; }
.fa-hdr td { padding: 2pt 3pt; vertical-align: bottom; }
.fa-hdr .fv { color: #0b3d91; font-weight: 700; border-bottom: 1pt dotted #9c1b1b; }
.fa-hdr .fv-in { color: #0b3d91; font-weight: 700; border-bottom: 1pt dotted #9c1b1b; padding: 0 6pt; }
.fa-tbl { width: 100%; border-collapse: collapse; font-size: 7.4pt; color: #9c1b1b; }
.fa-tbl th, .fa-tbl td { border: .75pt solid #9c1b1b; padding: 2px 2.5px; text-align: center; vertical-align: middle; line-height: 1.2; }
.fa-tbl th { font-weight: 700; background: #fff; color: #9c1b1b; }
.fa-tbl tr.fnum th { font-size: 7pt; padding: 1px; }
.fa-tbl tr.erow td { height: 18pt; }
.fa-tbl tr.ftot td { background: #fff8f8; font-weight: 700; }
.fa-tbl td.nm { text-align: left; padding-left: 4px; }
.fa-tbl td.dig { width: 15px; font-family: monospace; font-size: 8.5pt; }
.fa-notes { margin-top: 8pt; font-size: 8.2pt; }
.fa-bottom { display: flex; justify-content: flex-end; gap: 22pt; margin-top: 10pt; font-size: 9pt; }
.fa-cert { border: .75pt solid #9c1b1b; padding: 6pt 8pt; font-size: 8.2pt; line-height: 1.45; color: #9c1b1b; }


.p2-grid { border-collapse: collapse; table-layout: fixed; font-size: 7pt; color: #000; }
.p2-grid th, .p2-grid td { border: .65pt solid #000; padding: 1px 2px; text-align: center; vertical-align: middle; }
.p2-grid tr.gnum td, .p2-grid tr.gnum th { font-size: 6.5pt; color: #000; padding: 1px; }
.p2-grid tr.gbox td { height: 13pt; }
.p2-grid tr.glbl td, .p2-grid tr.glbl th { font-size: 7pt; font-weight: 700; color: #9c1b1b; }
.p2-acct td { height: 14pt; font-size: 7.5pt; }
.p2-acct td.nm { text-align: left; padding-left: 4px; }
.p2-cert { font-size: 7.8pt; line-height: 1.4; color: #0b3d91; margin-top: 3pt; }
.p2-signgrid { display: grid; grid-template-columns: 28% 72%; border-top: 1pt solid #000; padding-top: 5pt; }
.p2-left { border-right: 1pt solid #000; padding-right: 8pt; font-size: 7.8pt; color: #000; }
.p2-right { padding-left: 10pt; font-size: 7.8pt; color: #000; display: grid; gap: 5pt; align-content: start; }
.stamp-box { width: 64px; height: 64px; border: .85pt solid #000; margin: 0 auto; }
.sline { display: flex; align-items: baseline; gap: 4pt; white-space: nowrap; }
.sline .dots { flex: 1; border-bottom: .75pt dotted #000; min-width: 24px; }


/* ---- Exact H797_Attendance_Staff_2026.xlsx Marathi Format ---- */
.att-exact { font-family: 'Noto Serif Devanagari', 'Nirmala UI', 'Mangal', serif; color: #000; }
.att-exact .ae-top { display: grid; grid-template-columns: 120px 1fr; align-items: center; border-bottom: 1.5pt solid #000; padding-bottom: 4pt; margin-bottom: 4pt; }
.att-exact .ae-top img { max-width: 112px; max-height: 58px; object-fit: contain; }
.att-exact .ae-titles { text-align: center; line-height: 1.35; }
.att-exact .ae-titles .t1 { font-size: 13pt; font-weight: 700; }
.att-exact .ae-titles .t2 { font-size: 9.8pt; font-weight: 700; }
.att-exact .ae-ref { display: flex; justify-content: space-between; font-size: 9pt; margin: 2pt 0 4pt; }
.att-exact .ae-to { font-size: 9.2pt; font-weight: 700; line-height: 1.35; margin-bottom: 4pt; }
.att-exact .ae-subj { text-align: center; font-size: 9.8pt; font-weight: 700; margin-bottom: 4pt; }
.att-exact .ae-tbl { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 9.2pt; color: #000; word-wrap: break-word; overflow-wrap: break-word; }
.att-exact .ae-tbl th, .att-exact .ae-tbl td { border: .75pt solid #000; padding: 3pt 3pt; text-align: center; vertical-align: middle; line-height: 1.32; overflow: hidden; }
.att-exact .ae-tbl th { background: #fff; font-weight: 700; word-break: keep-all; overflow-wrap: normal; font-size: 8.4pt; line-height: 1.25; padding: 4pt 2pt; }
.att-exact .ae-tbl td.nm { text-align: left; padding-left: 5px; }
.att-exact .ae-cert { font-size: 8.8pt; margin-top: 6pt; }
.att-exact .ae-sign { text-align: center; font-size: 9.5pt; font-weight: 700; margin-top: 16pt; margin-left: 62%; line-height: 1.35; }

.ot-exact-body td { border: .8pt solid #000; padding: 5pt 4pt; text-align: center; vertical-align: middle; font-size: 10.5pt; }

.ext-hdr { width: 100%; border-collapse: collapse; margin-bottom: 6pt; }
.ext-hdr td { border: 1pt solid #000; padding: 5pt 6pt; vertical-align: middle; }

.page.flowpage {
  width: 8.27in !important;
  min-height: 11.69in !important;
  height: auto !important;
  overflow: visible !important;
  background-image: none !important;
}

.flowbody { position: relative !important; padding: .5in .62in .55in !important; width: 100% !important; box-sizing: border-box; }

.rcpage, .cover.letter-mr, .fa02, .att-exact {
  font-family: 'Noto Serif Devanagari', 'Noto Sans Devanagari', 'Nirmala UI', 'Mangal', serif;
}

/* Remove screen preview chrome inside the standalone offscreen print WebView */
.pages { display: block !important; gap: 0 !important; margin: 0 !important; padding: 0 !important; }
.pagebox {
  box-shadow: none !important;
  border: 0 !important;
  border-radius: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  background: #ffffff !important;
  width: auto !important;
  height: auto !important;
  overflow: visible !important;
  break-after: page;
  page-break-after: always;
}
.pagebox.landbox { page: land; width: 100% !important; height: auto !important; margin: 0 !important; padding: 0 !important; }
.pagebox.a4flow { page: a4letter; break-after: page; page-break-after: always; overflow: visible !important; }
.pagebox.skip { display: none !important; }
.pagebox:last-child { break-after: auto !important; page-break-after: auto !important; }
.page {
  transform: none !important;
  box-shadow: none !important;
  border-radius: 0 !important;
  margin: 0 !important;
}
.page.landscape, .page.landscape.att-exact {
  width: 100% !important;
  max-width: 100% !important;
  height: auto !important;
  min-height: 0 !important;
  contain: none !important;
  overflow: visible !important;
  margin: 0 !important;
  box-shadow: none !important;
}
.page.landscape .regwrap {
  width: 100% !important;
  height: auto !important;
  padding: 0 !important;
}
.xg, .gst, .chdr, .tit, .tis, .ltbl, .regtbl, .legtbl, .fa-hdr, .fa-tbl, .p2-grid, .ae-tbl, .ext-hdr { display: table !important; }
.xg tr, .gst tr, .chdr tr, .tit tr, .tis tr, .ltbl tr, .regtbl tr, .legtbl tr, .fa-hdr tr, .fa-tbl tr, .p2-grid tr, .ae-tbl tr, .ext-hdr tr, .ot-exact-body tr { display: table-row !important; }
.xg td, .xg th, .gst td, .gst th, .chdr td, .chdr th, .tit td, .tit th, .tis td, .tis th, .ltbl td, .ltbl th, .regtbl td, .regtbl th, .legtbl td, .legtbl th, .fa-hdr td, .fa-hdr th, .fa-tbl td, .fa-tbl th, .p2-grid td, .p2-grid th, .ae-tbl td, .ae-tbl th, .ext-hdr td, .ext-hdr th, .ot-exact-body td, .ot-exact-body th { display: table-cell !important; }
@media print {
  html, body { background: #ffffff !important; background-image: none !important; padding: 0 !important; margin: 0 !important; }
  .page { contain: strict; break-inside: avoid; page-break-inside: avoid; }
  .page.landscape, .page.landscape.att-exact { width: 100% !important; max-width: 100% !important; height: auto !important; min-height: 0 !important; contain: none !important; overflow: visible !important; margin: 0 !important; box-shadow: none !important; }
  .page.landscape .regwrap { width: 100% !important; height: auto !important; padding: 0 !important; }
  .page.flowpage { width: auto !important; min-height: 0 !important; height: auto !important; overflow: visible !important; contain: none !important; break-inside: auto !important; page-break-inside: auto !important; background-image: none !important; }
  .page.flowpage .flowbody { padding: 0 !important; }
  .page.flowpage p, .page.flowpage li { orphans: 3; widows: 3; }
  .pagebox.skip { display: none !important; }
  .pagebox:last-child { break-after: auto !important; page-break-after: auto !important; }
}`;

export function buildPageRules(paperSize: PrintPaperSize = 'A4'): string {
  if (paperSize === 'Letter') {
    return [
      '@page { size: 8.5in 11in; margin: 0; }',
      '@page land { size: 11in 8.5in; margin: 0; }',
      '@page a4letter { size: 8.27in 11.69in; margin: 0.55in 0.62in; }',
    ].join('\n');
  }
  return [
    '@page { size: A4 portrait; margin: 0; }',
    '@page land { size: A4 landscape; margin: 5mm 6mm; }',
    '@page a4letter { size: 8.27in 11.69in; margin: 0.55in 0.62in; }',
  ].join('\n');
}

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripInlineProps(styleVal: string, propNames: string[]): string {
  const drop = new Set(propNames.map((p) => p.toLowerCase()));
  return styleVal
    .split(';')
    .map((part) => part.trim())
    .filter((part) => {
      if (!part) return false;
      const idx = part.indexOf(':');
      if (idx === -1) return true;
      const prop = part.slice(0, idx).trim().toLowerCase();
      return !drop.has(prop);
    })
    .join('; ');
}

/**
 * Strips ONLY preview-only sizing/scaling added by `fitPages()`:
 * - inline `width` / `height` on `.pagebox`
 * - inline `transform` on `.page`
 * Preserves `.page` physical inch dimensions (`style="width:8.27in;height:11.69in"`)
 * and preserves Lucida Handwriting `.hw` `scaleX(...)` stretch transforms!
 */
export function normalizePagesForPrint(rawHtml: string): string {
  let out = rawHtml.replace(
    /<div\b([^>]*\bclass="[^"]*\bpagebox\b[^"]*"[^>]*)>/gi,
    (_match, attrs: string) => {
      const updated = attrs.replace(/\sstyle="([^"]*)"/i, (_m, styleVal: string) => {
        const kept = stripInlineProps(styleVal, ['width', 'height']);
        return kept ? ` style="${kept}"` : '';
      });
      return `<div${updated}>`;
    }
  );

  out = out.replace(
    /<(section|div)\b([^>]*\bclass="[^"]*\bpage\b[^"]*"[^>]*)>/gi,
    (_match, tag: string, attrs: string) => {
      const updated = attrs.replace(/\sstyle="([^"]*)"/i, (_m, styleVal: string) => {
        const kept = stripInlineProps(styleVal, ['transform']);
        return kept ? ` style="${kept}"` : '';
      });
      return `<${tag}${updated}>`;
    }
  );

  return out;
}

/**
 * Returns `'landscape'` ONLY when every active (non-skipped) `.pagebox` is a `.landbox`,
 * and `'portrait'` for portrait-only or mixed-orientation sets (where CSS `@page land`
 * rotates individual landscape pages such as FA-02 Page 1 or GST Sheet).
 */
export function detectOrientationFromHtml(pagesHtml: string): PrintOrientation {
  const boxTags = Array.from(
    pagesHtml.matchAll(/<div\b[^>]*\bclass="([^"]*\bpagebox\b[^"]*)"[^>]*>/gi)
  );
  const active = boxTags.filter((m) => !/\bskip\b/i.test(m[1]));
  if (!active.length) return 'portrait';
  return active.every((m) => /\blandbox\b/i.test(m[1])) ? 'landscape' : 'portrait';
}

export function buildStandalonePrintHtml(options: BuildPrintHtmlOptions): string {
  const paperSize: PrintPaperSize = options.paperSize === 'Letter' ? 'Letter' : 'A4';
  const title = escapeHtml(options.title || 'MSETCL Office Suite');
  const fontLink =
    options.includeFontLinks === false
      ? ''
      : `<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="stylesheet" href="${GOOGLE_FONTS_HREF}">`;
  const userFont = options.userFontCss?.trim()
    ? `<style id="userFont">${options.userFontCss}</style>`
    : '';
  const pagesHtml = normalizePagesForPrint(options.pagesHtml);
  const pageRules = buildPageRules(paperSize);

  return [
    '<!doctype html>',
    '<html lang="mr">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light">',
    `<title>${title}</title>`,
    fontLink,
    `<style>${STANDALONE_PRINT_CSS}\n${pageRules}</style>`,
    userFont,
    '</head>',
    '<body style="background:#ffffff;margin:0;padding:0">',
    `<div class="pages">${pagesHtml}</div>`,
    '</body>',
    '</html>',
  ]
    .filter(Boolean)
    .join('\n');
}

function defaultJobName(): string {
  const heading = (
    (typeof document !== 'undefined' && document.querySelector('header.top h1')?.textContent) ||
    'MSETCL_Office_Suite'
  )
    .trim()
    .replace(/[^a-zA-Z0-9._\-]+/g, '_');
  const d = new Date();
  const stamp = `${String(d.getDate()).padStart(2, '0')}_${String(d.getMonth() + 1).padStart(2, '0')}_${d.getFullYear()}`;
  return `${heading}_${stamp}`;
}

export function sanitizeJobName(jobName?: string): string {
  const raw = (jobName || defaultJobName()).trim();
  const clean = raw.replace(/[^a-zA-Z0-9._\- ]+/g, '_').replace(/_+/g, '_').trim();
  return clean || 'MSETCL_Office_Suite';
}

export function detectPaperSize(): PrintPaperSize {
  if (typeof document === 'undefined') return 'A4';
  const paperStyle = document.querySelector('#paperCSS');
  return paperStyle && !paperStyle.textContent?.trim() ? 'Letter' : 'A4';
}

/**
 * Clones active (non-skipped) `.pagebox` elements from `#printArea .pages`, strips
 * `fitPages()` preview transforms/dimensions, and wraps them into a completely isolated,
 * light-mode A4/Letter standalone HTML document.
 */
export function collectCurrentPrintDocument(
  jobName?: string,
  orientationOverride?: PrintOrientation,
  paperSizeOverride?: PrintPaperSize
): CollectedPrintDocument {
  const paperSize = paperSizeOverride || detectPaperSize();
  const resolvedJob = sanitizeJobName(jobName);
  const printArea = document.querySelector('#printArea .pages') || document.querySelector('#printArea');
  if (!printArea) {
    return {
      html: buildStandalonePrintHtml({ pagesHtml: '', title: resolvedJob, paperSize }),
      jobName: resolvedJob,
      orientation: orientationOverride || 'portrait',
      paperSize,
      pageCount: 0,
    };
  }

  const allBoxes = Array.from(printArea.querySelectorAll('.pagebox')) as HTMLElement[];
  const activeBoxes = allBoxes.filter((b) => !b.classList.contains('skip'));
  const clonedParts: string[] = [];

  for (const box of activeBoxes) {
    const clone = box.cloneNode(true) as HTMLElement;
    clone.style.removeProperty('width');
    clone.style.removeProperty('height');
    const pageEl = clone.querySelector('.page') as HTMLElement | null;
    if (pageEl) {
      pageEl.style.removeProperty('transform');
    }
    clonedParts.push(clone.outerHTML);
  }

  const pagesHtml = clonedParts.join('\n');
  const orientation = orientationOverride || detectOrientationFromHtml(pagesHtml);
  const userFontCss = document.querySelector('#userFont')?.textContent || '';

  return {
    html: buildStandalonePrintHtml({
      pagesHtml,
      title: resolvedJob,
      paperSize,
      userFontCss,
    }),
    jobName: resolvedJob,
    orientation,
    paperSize,
    pageCount: activeBoxes.length,
  };
}
