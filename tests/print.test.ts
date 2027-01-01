import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  STANDALONE_PRINT_CSS,
  buildPageRules,
  buildStandalonePrintHtml,
  detectOrientationFromHtml,
  normalizePagesForPrint,
} from '../src/print/buildPrintHtml';

const ROOT = process.cwd();
const MODULES_DIR = path.join(ROOT, 'public/modules');

function createSandbox(): Record<string, unknown> {
  const sandbox: Record<string, unknown> = {
    console,
    Date,
    Math,
    JSON,
    Object,
    Array,
    String,
    Number,
    Boolean,
    RegExp,
    Map,
    Set,
    Error,
    parseInt,
    parseFloat,
    isNaN,
    structuredClone,
    localStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {},
    },
    document: {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ style: {}, setAttribute: () => {}, addEventListener: () => {} }),
    },
    navigator: { userAgent: 'vitest', onLine: true },
    location: { hostname: 'localhost', protocol: 'https:' },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return sandbox;
}

function loadScripts(files: string[]): Record<string, unknown> {
  const sandbox = createSandbox();
  for (const f of files) {
    const mod = { exports: {} as Record<string, unknown> };
    if (f === 'templates.js' || f === 'engine.js') {
      sandbox.module = mod;
      sandbox.exports = mod.exports;
    } else {
      delete sandbox.module;
      delete sandbox.exports;
    }
    const code = fs.readFileSync(path.join(MODULES_DIR, f), 'utf8');
    vm.runInNewContext(code, sandbox, { filename: f });
    if (f === 'templates.js') sandbox.IMPREST_TEMPLATES = mod.exports;
    if (f === 'engine.js') sandbox.ImprestEngine = mod.exports;
  }
  return sandbox;
}

function extractPrintArea(html: string): string {
  const m = html.match(/<section id="printArea"><div class="pages">([\s\S]*)<\/div><\/section>/);
  expect(m, 'expected #printArea .pages markup').toBeTruthy();
  return m![1];
}

function assertCleanStandaloneHtml(doc: string): void {
  expect(doc).toContain('<meta charset="utf-8">');
  expect(doc).toContain('<meta name="color-scheme" content="light">');
  expect(doc).toContain('@page { size: A4 portrait; margin: 0; }');
  expect(doc).toContain('@page land { size: A4 landscape; margin: 5mm 6mm; }');
  expect(doc).toContain('@page a4letter { size: 8.27in 11.69in; margin: 0.55in 0.62in; }');
  expect(doc).toContain('-webkit-print-color-adjust: exact !important;');
  expect(doc).toContain('print-color-adjust: exact !important;');
  expect(doc).toContain('Noto Sans Devanagari');
  expect(doc).toContain('Noto Serif Devanagari');

  // Zero dark-mode / mobile shell leaks
  expect(doc).not.toContain('#0A0F1E');
  expect(doc).not.toContain('#131C31');
  expect(doc).not.toContain('data-theme="dark"');
  expect(doc).not.toContain('min-height: 48px');
  expect(doc).not.toContain('sticky-action-bar');
  expect(doc).not.toContain('grid-flow-bg');
  expect(doc).not.toContain('balance-heroes');
  expect(doc).not.toContain('appbar-logo');
}

describe('Standalone Print HTML Builder', () => {
  it('emits valid A4 and Letter @page rules and exact color preservation', () => {
    expect(buildPageRules('A4')).toContain('@page { size: A4 portrait; margin: 0; }');
    expect(buildPageRules('A4')).toContain('@page land { size: A4 landscape; margin: 5mm 6mm; }');
    expect(buildPageRules('Letter')).toContain('@page { size: 8.5in 11in; margin: 0; }');
    expect(buildPageRules('Letter')).toContain('@page land { size: 11in 8.5in; margin: 0; }');
    expect(STANDALONE_PRINT_CSS).toContain('#9c1b1b'); // FA-02 maroon
    expect(STANDALONE_PRINT_CSS).toContain('#0b3d91'); // FA-02 blue ink
    expect(STANDALONE_PRINT_CSS).toContain('#1f4e78'); // GST header navy
    expect(STANDALONE_PRINT_CSS).toContain('#0563c1'); // Covering letter links
  });

  it('strips fitPages preview sizing/transform while preserving .page inches and .hw scaleX', () => {
    const raw = `<div class="pagebox" style="width: 340px; height: 480px" data-group="form2">
      <section class="page" style="width:8.27in;height:11.69in;transform: scale(0.42)">
        <span class="hw" style="transform: scaleX(1.352); transform-origin: left bottom">Walchandnagar</span>
      </section>
    </div>`;
    const normalized = normalizePagesForPrint(raw);
    expect(normalized).not.toContain('width: 340px');
    expect(normalized).not.toContain('height: 480px');
    expect(normalized).not.toContain('scale(0.42)');
    expect(normalized).toMatch(/width:\s*8\.27in;\s*height:\s*11\.69in/);
    expect(normalized).toContain('scaleX(1.352)');
  });

  it('detects landscape only when all active .pagebox elements are .landbox', () => {
    expect(
      detectOrientationFromHtml(
        '<div class="pagebox landbox" data-group="shift"></div><div class="pagebox landbox" data-group="shift"></div>'
      )
    ).toBe('landscape');
    expect(
      detectOrientationFromHtml(
        '<div class="pagebox landbox" data-group="ta"></div><div class="pagebox" data-group="ta"></div>'
      )
    ).toBe('portrait');
    expect(
      detectOrientationFromHtml(
        '<div class="pagebox skip" data-group="cover"></div><div class="pagebox landbox" data-group="gst"></div>'
      )
    ).toBe('landscape');
    expect(detectOrientationFromHtml('<div class="pagebox a4flow" data-group="letter"></div>')).toBe(
      'portrait'
    );
  });

  it('preserves userFontCss and builds clean standalone HTML for all 5 modules', () => {
    const s = loadScripts([
      'templates.js',
      'engine.js',
      'render.js',
      'logos.js',
      'docs.js',
      'office.js',
      'shift_attendance.js',
      'ta_bill.js',
      'ot_bill.js',
    ]);

    const logos = (s.ImprestLogos || {}) as Record<string, string>;
    const E = s.ImprestEngine as {
      generateAll: (bill: unknown[], settings: unknown, templates: unknown, opts?: unknown) => Record<string, unknown>;
    };
    const R = s.ImprestRender as {
      setPaper: (p: string) => void;
      sheetPages: (ws: unknown, layout: string) => string[];
      gstPage: (gst: unknown) => string;
      coveringPage: (l: unknown, text: unknown, logos: unknown) => string;
    };
    const D = s.ImprestDocs as {
      appPage: (...args: unknown[]) => string;
      receiptPage: (...args: unknown[]) => string;
    };
    const T = s.IMPREST_TEMPLATES;
    const O = s.OfficeSuite as {
      renderLetterPage: (draft: Record<string, unknown>, logos: Record<string, string>, paper: string) => string;
    };
    const SA = s.ShiftAttendance as {
      viewShift: (state: Record<string, unknown>) => string;
      viewAttendance: (state: Record<string, unknown>) => string;
    };
    const TA = s.TABill as {
      viewTA: (state: Record<string, unknown>, logos: Record<string, string>) => string;
    };
    const OT = s.OTBill as {
      viewOT: (state: Record<string, unknown>, logos: Record<string, string>) => string;
    };

    // 1. Imprest Billing (Covering + C/V + Form-2 + GST + TI App + Marathi पावती)
    R.setPaper('A4');
    const fixtures = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures.json'), 'utf8')) as Array<{
      bill: unknown[];
      settings: Record<string, unknown>;
      opts?: Record<string, unknown>;
    }>;
    const fx = fixtures[0];
    const out = E.generateAll(
      JSON.parse(JSON.stringify(fx.bill)),
      { ...fx.settings, paper: 'A4' },
      T,
      fx.opts
    ) as {
      coverings: { letters: Array<{ kind: string }> };
      cv: unknown;
      form2: unknown;
      gst: unknown;
      includeGST: boolean;
    };
    const impPages: string[] = [];
    for (const l of out.coverings.letters) {
      impPages.push(`<div class="pagebox" data-group="cover">${R.coveringPage(l, null, logos)}</div>`);
    }
    for (const h of R.sheetPages(out.cv, 'cv')) {
      impPages.push(`<div class="pagebox" data-group="cv">${h}</div>`);
    }
    for (const h of R.sheetPages(out.form2, 'form2')) {
      impPages.push(`<div class="pagebox" data-group="form2">${h}</div>`);
    }
    if (out.includeGST) {
      impPages.push(`<div class="pagebox landbox" data-group="gst">${R.gstPage(out.gst)}</div>`);
    }
    impPages.push(
      `<div class="pagebox" data-group="tiapp">${D.appPage(
        { division: 'Baramati' },
        { purpose: 'Test TI', amount: 2500 },
        'December 2026',
        () => 'Two Thousand Five Hundred Only',
        logos.msetcl
      )}</div>`
    );
    impPages.push(
      `<div class="pagebox" data-group="receipt">${D.receiptPage(
        { name: 'Test', amount: 2500 },
        'December 2026'
      )}</div>`
    );
    const impDoc = buildStandalonePrintHtml({
      pagesHtml: impPages.join('\n'),
      title: 'Imprest_Bills',
      paperSize: 'A4',
      userFontCss: '@font-face{font-family:ImprestHand;src:url(data:font/ttf;base64,AAAA);}',
    });
    assertCleanStandaloneHtml(impDoc);
    expect(impDoc).toContain('ImprestHand');
    expect(impDoc).toContain('class="xg"');
    expect(impDoc).toContain('पावती');

    // 2. Official Letters — all 7 templates
    const templates = [
      'ext_letter',
      'ot_cov',
      'os_relieve',
      'trg_relieve',
      'mar_join',
      'mar_relieve',
      'mar_order',
    ];
    for (const type of templates) {
      const boxCls = type === 'ext_letter' || type === 'mar_order' ? 'pagebox a4flow' : 'pagebox';
      const html = O.renderLetterPage(
        {
          type,
          refNo: 'REF/2026/01',
          date: '24/12/2026',
          empName: 'श्री. योगेश बहिराम',
          empPost: 'स.अ.',
          otRows: [{ name: 'A. B. Test - 1234', hrs: '08:00', remark: '-' }],
          marRows: [{ name: 'श्री. टेस्ट', post: 'तंत्रज्ञ-१', detail: 'कामकाज आदेश' }],
        },
        logos,
        'A4'
      );
      const doc = buildStandalonePrintHtml({
        pagesHtml: `<div class="${boxCls}" data-group="letter">${html}</div>`,
        title: `Letter_${type}`,
        paperSize: 'A4',
      });
      assertCleanStandaloneHtml(doc);
      expect(detectOrientationFromHtml(`<div class="${boxCls}"></div>`)).toBe('portrait');
      if (type === 'mar_order') {
        expect(doc).toContain('letter-mr');
        expect(doc).toContain('flowpage');
      }
      if (type === 'ext_letter') {
        expect(doc).toContain('ext-hdr');
        expect(doc).toContain('flowpage');
      }
    }

    // 3. Shift Schedule & 15-col Marathi Staff Attendance
    const shiftArea = extractPrintArea(SA.viewShift({ bill: [], settings: {} }));
    const shiftDoc = buildStandalonePrintHtml({
      pagesHtml: shiftArea,
      title: 'Shift_Schedule',
      paperSize: 'A4',
    });
    assertCleanStandaloneHtml(shiftDoc);
    expect(detectOrientationFromHtml(shiftArea)).toBe('landscape');
    expect(shiftDoc).toContain('regtbl');

    const attArea = extractPrintArea(SA.viewAttendance({ bill: [], settings: {} }));
    const attDoc = buildStandalonePrintHtml({
      pagesHtml: attArea,
      title: 'Staff_Attendance',
      paperSize: 'A4',
    });
    assertCleanStandaloneHtml(attDoc);
    expect(detectOrientationFromHtml(attArea)).toBe('landscape');
    expect(attDoc).toContain('ae-tbl');
    expect(attDoc).toContain('कर्मचाऱ्याचे नाव सर्वश्री');

    // 4. TA Bill FA-02 (Page 1 Landscape + Page 2 Portrait)
    const taArea = extractPrintArea(TA.viewTA({ bill: [], settings: {} }, logos));
    const taDoc = buildStandalonePrintHtml({
      pagesHtml: taArea,
      title: 'TA_Bill_FA02',
      paperSize: 'A4',
    });
    assertCleanStandaloneHtml(taDoc);
    expect(detectOrientationFromHtml(taArea)).toBe('portrait'); // mixed: P1 landbox + P2 portrait
    expect(taDoc).toContain('fa02');
    expect(taDoc).toContain('fa-tbl');
    expect(taDoc).toContain('p2-grid');

    // 5. OT Bill (OT 2025 A4 Landscape)
    const otArea = extractPrintArea(OT.viewOT({ bill: [], settings: {} }, logos));
    const otDoc = buildStandalonePrintHtml({
      pagesHtml: otArea,
      title: 'OT_Bill',
      paperSize: 'A4',
    });
    assertCleanStandaloneHtml(otDoc);
    expect(detectOrientationFromHtml(otArea)).toBe('landscape');
    expect(otDoc).toContain('ot-exact-body');
  });
});

describe('CSS Print Isolation & Native ImprestPrintPlugin Wiring', () => {
  it('isolates all dark-mode / mobile styles inside @media screen with balanced braces and zero nested @media', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
    expect(styleMatch).toBeTruthy();
    const css = styleMatch![1];

    // Check balanced braces and no nested @media
    let depth = 0;
    let nestedMedia = 0;
    for (let i = 0; i < css.length; i++) {
      if (css[i] === '/' && css[i + 1] === '*') {
        i = css.indexOf('*/', i + 2) + 1;
        continue;
      }
      if (css.startsWith('@media', i) && depth > 0) nestedMedia++;
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
      expect(depth).toBeGreaterThanOrEqual(0);
    }
    expect(depth).toBe(0);
    expect(nestedMedia).toBe(0);

    // Essential print & role guards stay intact
    expect(css).toContain('main > :not(#printArea):not(.letter-studio)');
    expect(css).toContain('[hidden], .imp-subnav[hidden], nav.tabs button[hidden], aside.sidebar button[hidden] { display: none !important; }');
    expect(css).toContain('.pagebox:last-child { break-after: auto !important;');
    expect(css).toContain('-webkit-print-color-adjust: exact !important;');
    expect(css).not.toContain(':root[data-theme="dark"] body, @media');
  });

  it('registers ImprestPrintPlugin in MainActivity and wires all 5 modules to window.ImprestPrint', () => {
    const javaPath = path.join(
      ROOT,
      'android/app/src/main/java/in/mahatransco/walchandnagar/officesuite/ImprestPrintPlugin.java'
    );
    const oldJavaPath = path.join(
      ROOT,
      'android/app/src/main/java/in/mahatransco/walchandnagar/officesuite/PrintPlugin.java'
    );
    const mainActivity = fs.readFileSync(
      path.join(
        ROOT,
        'android/app/src/main/java/in/mahatransco/walchandnagar/officesuite/MainActivity.java'
      ),
      'utf8'
    );

    expect(fs.existsSync(javaPath)).toBe(true);
    expect(fs.existsSync(oldJavaPath)).toBe(false);
    const pluginSrc = fs.readFileSync(javaPath, 'utf8');
    expect(pluginSrc).toContain('@CapacitorPlugin(name = "ImprestPrint")');
    expect(pluginSrc).toContain('public void printHtml(PluginCall call)');
    expect(pluginSrc).toContain('setUseWideViewPort(true)');
    expect(pluginSrc).toContain('setLoadWithOverviewMode(true)');
    expect(pluginSrc).toContain('setTextZoom(100)');
    expect(pluginSrc).toContain('loadDataWithBaseURL("https://localhost/"');
    expect(pluginSrc).toContain('PrintAttributes.MediaSize.ISO_A4');
    expect(pluginSrc).toContain('PrintAttributes.Margins.NO_MARGINS');
    expect(mainActivity).toContain('registerPlugin(ImprestPrintPlugin.class);');

    for (const mod of ['app.js', 'office.js', 'ta_bill.js', 'ot_bill.js']) {
      const src = fs.readFileSync(path.join(MODULES_DIR, mod), 'utf8');
      expect(src, `${mod} must route printing through window.ImprestPrint`).toContain(
        'window.ImprestPrint.printCurrent'
      );
    }
    const saSrc = fs.readFileSync(path.join(MODULES_DIR, 'shift_attendance.js'), 'utf8');
    expect(saSrc).toContain('window.ImprestNative.printHtml');
    expect(saSrc).toContain('printLandscape(`Shift_Schedule_${selYM}`)');
    expect(saSrc).toContain('printLandscape(`${attTab === "staff" ? "Staff_Attendance" : "Outsource_Attendance"}_${selYM}`)');
  });

  it('matches imprest-v59 attendance layout, Addl. EE/AE sync, manual mode, colors, and auto next-month carry-forward', () => {
    const s = loadScripts(['shift_attendance.js']);
    const SA = s.ShiftAttendance as {
      viewShift: (state: Record<string, unknown>) => string;
      viewAttendance: (state: Record<string, unknown>) => string;
      fillEmployeeShift: (r: Record<string, unknown>, info: Record<string, unknown>) => void;
      daysInYM: (ym: string) => Record<string, unknown>;
      findMatchingShiftRow: (
        attRow: Record<string, unknown>,
        allSh: Array<Record<string, unknown>>,
        staffList: Array<Record<string, unknown>>
      ) => Record<string, unknown> | null;
      autoCarryForwardMonth: (state: Record<string, unknown>, targetYM: string) => boolean;
    };

    // 1. Blank ghost rows filtered out & 14 rows fit on 1 page with dynamic row height 23.5pt
    const rows14 = Array.from({ length: 14 }, (_, i) => ({
      name: `कर्मचारी ${i + 1}`,
      sap: String(1000 + i),
      post: 'तंत्रज्ञ-१',
      uni: i === 0 ? 'होय' : 'नाही',
    }));
    const ghostRows = [
      ...rows14,
      { name: '   ', sap: '', post: '' },
      { name: '', sap: '  ', post: '' },
    ];
    const now = new Date();
    const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const attHtml = SA.viewAttendance({
      bill: [],
      settings: {},
      office: {
        staff: [],
        shifts: {},
        staffAtt: { [curMonth]: ghostRows },
      },
    });
    const attArea = extractPrintArea(attHtml);
    const pageBoxes = attArea.match(/class="pagebox landbox" data-group="att"/g) || [];
    expect(pageBoxes.length).toBe(1);
    expect(attArea).toContain('height:23.5pt');
    expect(attArea).toContain('width:11.69in;height:8.22in');
    expect(attArea).toContain('अतिरिक्त कार्यकारी अभियंता');
    expect(attArea).toContain('width:2.8%');
    expect(attArea).toContain('width:12.5%');
    expect(attArea).toContain('width:11.5%');
    expect(attHtml).toContain('sticky-col-wrap');
    expect(attHtml).toMatch(/class="sticky-col\b/);
    expect(attHtml).toContain('border-left:4px solid');

    // 2. Addl. EE / AE tab label + Manual option + colored sticky column + honorific-insensitive Marathi/English Staff Master cross-ref
    const shHtml = SA.viewShift({
      bill: [],
      settings: {},
      office: {
        staff: [],
        shifts: {
          [curMonth]: {
            Technician: [{ name: 'Tech One', category: 'Regular', offDay: 'SUN', startShift: 'A', pattern: 'manual', shift: {}, leave: {}, ot: {} }],
            'Vidyut Sahayak': [],
            'Assistant Engineer': [],
          },
        },
      },
    });
    expect(shHtml).toContain('Addl. EE / AE');
    expect(shHtml).toContain('data-shg="Assistant Engineer"');
    expect(shHtml).toContain('value="manual"');
    expect(shHtml).toContain('border-left:4px solid');
    expect(shHtml).toMatch(/class="sticky-col\b/);

    const staffList = [
      { id: 's1', name: 'Mr. Yogesh Bahiram (AEE)', nameMarathi: 'श्री. योगेश बहिराम', sapId: '14681' },
    ];
    const allSh = [{ staffId: '', name: 'Yogesh Bahiram', shift: {}, leave: {} }];
    expect(
      SA.findMatchingShiftRow({ name: 'श्री. योगेश बहिराम', sap: '14681' }, allSh, staffList)
    ).toBe(allSh[0]);
    expect(
      SA.findMatchingShiftRow({ name: 'सौ. योगेश बहिराम', sap: '' }, allSh, staffList)
    ).toBe(allSh[0]);

    // 3. Manual mode does not overwrite existing shifts
    const manualRow = { pattern: 'manual', startShift: 'A', offDay: 'SUN', shift: { 1: 'B', 2: 'C' } };
    SA.fillEmployeeShift(manualRow, SA.daysInYM('2026-12'));
    expect(manualRow.shift).toEqual({ 1: 'B', 2: 'C' });

    // 4. Auto next-month shift carry-forward continues A -> C -> B when ending on O
    const state = {
      office: {
        staff: [],
        shifts: {
          '2026-11': {
            Technician: [
              { staffId: 't1', name: 'Tech 1', pattern: 'rot', offDay: 'MON', startShift: 'A', shift: { 29: 'A', 30: 'O' } },
              { staffId: 't2', name: 'Tech 2', pattern: 'manual', offDay: 'SUN', startShift: 'C', shift: { 30: 'C' } },
            ],
            'Vidyut Sahayak': [],
            'Assistant Engineer': [],
          },
        },
      },
    };
    expect(SA.autoCarryForwardMonth(state, '2026-12')).toBe(true);
    const decTech = (state.office.shifts as Record<string, { Technician: Array<Record<string, unknown>> }>)['2026-12'].Technician;
    expect(decTech.length).toBe(2);
    expect(decTech[0].startShift).toBe('C'); // A + trailing O -> C
    expect(decTech[1].pattern).toBe('rot');
    expect(decTech[1].startShift).toBe('C');
    // Calling again on non-empty month returns false
    expect(SA.autoCarryForwardMonth(state, '2026-12')).toBe(false);

    // 5. v59 CSS rules present in index.html and STANDALONE_PRINT_CSS
    const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    for (const css of [indexHtml, STANDALONE_PRINT_CSS]) {
      expect(css).toContain('table-layout: fixed;');
      expect(css).toContain('word-break: keep-all;');
      expect(css).toContain('.page.landscape, .page.landscape.att-exact');
      expect(css).toContain('.page.landscape .regwrap');
    }
    expect(indexHtml).toContain('@page land { size: A4 landscape; margin: 5mm 6mm; }');
  });

  it('carries forward all 3 shift groups on partial months, rotates manual month-end edits, and auto-fills from Staff Master', () => {
    const s = loadScripts(['shift_attendance.js']);
    const SA = s.ShiftAttendance as {
      daysInYM: (ym: string) => Record<string, unknown>;
      carryForwardMissing: (state: Record<string, unknown>, targetYM: string) => number;
      autoCarryForwardMonth: (state: Record<string, unknown>, targetYM: string) => boolean;
      computeNextStartShift: (prevRow: Record<string, unknown>, prevInfo: Record<string, unknown>) => string;
      autoFillAllGroups: (state: Record<string, unknown>, targetYM: string) => { carried: number; fromMaster: number; totalRows: number };
    };

    const nov = SA.daysInYM('2026-11');
    const dec = SA.daysInYM('2026-12');

    // Manual month-end shift continuation rules
    expect(SA.computeNextStartShift({ pattern: 'rot', startShift: 'A', shift: { 29: 'A', 30: 'O' } }, nov)).toBe('C');
    expect(SA.computeNextStartShift({ pattern: 'rot', startShift: 'C', shift: { 29: 'C', 30: 'O' } }, nov)).toBe('B');
    expect(SA.computeNextStartShift({ pattern: 'rot', startShift: 'B', shift: { 29: 'B', 30: 'O' } }, nov)).toBe('A');
    expect(SA.computeNextStartShift({ pattern: 'manual', startShift: 'A', shift: { 30: 'B', 31: 'B' } }, dec)).toBe('B');
    expect(SA.computeNextStartShift({ pattern: 'manual', startShift: 'G', shift: { 30: 'G', 31: 'G' } }, dec)).toBe('G');
    expect(SA.computeNextStartShift({ pattern: 'gen', startShift: 'G', shift: { 30: 'G', 31: 'A' } }, dec)).toBe('A');

    // Partial target month: 1 Tech already exists in 2027-01, VS & Addl. EE/AE empty
    const state: {
      office: {
        staff: Array<Record<string, unknown>>;
        shifts: Record<string, Record<string, Array<Record<string, unknown>>>>;
      };
    } = {
      office: {
        staff: [
          { id: 'vs1', name: 'VS Master One', designation: 'Vidyut Sahayak', category: 'Regular', active: true },
        ],
        shifts: {
          '2026-12': {
            Technician: [
              { staffId: 't1', name: 'Tech Existing', category: 'Regular', offDay: 'SUN', startShift: 'A', pattern: 'rot', shift: { 30: 'A', 31: 'A' } },
              { staffId: 't2', name: 'Tech Missing', category: 'Regular', offDay: 'MON', startShift: 'A', pattern: 'manual', shift: { 30: 'C', 31: 'O' } },
              { staffId: 't3', name: 'Tech General', category: 'Regular', offDay: 'SUN', startShift: 'G', pattern: 'manual', shift: { 30: 'G', 31: 'G' } },
            ],
            'Vidyut Sahayak': [
              { staffId: 'vs1', name: 'VS One', category: 'Regular', offDay: 'TUE', startShift: 'B', pattern: 'gen', shift: { 30: 'G', 31: 'A' } },
            ],
            'Assistant Engineer': [
              { staffId: 'ae1', name: 'AEE Walchandnagar', category: 'Regular', offDay: 'SUN', startShift: 'G', pattern: 'gen', shift: { 30: 'G', 31: 'G' } },
            ],
          },
          '2027-01': {
            Technician: [
              { staffId: 't1', name: 'Tech Existing', category: 'Regular', offDay: 'SUN', startShift: 'C', pattern: 'rot', shift: {} },
            ],
            'Vidyut Sahayak': [],
            'Assistant Engineer': [],
          },
        },
      },
    };

    const added = SA.carryForwardMissing(state, '2027-01');
    expect(added).toBe(4); // t2, t3, vs1, ae1 (t1 not duplicated)
    const jan = state.office.shifts['2027-01'];
    expect(jan.Technician.length).toBe(3);
    expect(jan.Technician[0].staffId).toBe('t1');
    expect(jan.Technician[0].startShift).toBe('C'); // existing row preserved
    const t2 = jan.Technician.find((r) => r.staffId === 't2')!;
    expect(t2.pattern).toBe('rot');
    expect(t2.startShift).toBe('B'); // manual ending C + O -> B
    const t3 = jan.Technician.find((r) => r.staffId === 't3')!;
    expect(t3.pattern).toBe('gen'); // purely G manual stays gen (never wrongly turned into A)
    expect(t3.startShift).toBe('G');
    expect(jan['Vidyut Sahayak'].length).toBe(1);
    expect(jan['Vidyut Sahayak'][0].pattern).toBe('rot'); // gen manually edited to A rotates
    expect(jan['Vidyut Sahayak'][0].startShift).toBe('A');
    expect(jan['Assistant Engineer'].length).toBe(1);
    expect(jan['Assistant Engineer'][0].pattern).toBe('gen');
    expect(SA.autoCarryForwardMonth(state, '2027-01')).toBe(false); // idempotent

    // autoFillAllGroups loads from Staff Master when no previous month exists
    const freshState: {
      office: {
        staff: Array<Record<string, unknown>>;
        shifts: Record<string, Record<string, Array<Record<string, unknown>>>>;
      };
    } = {
      office: {
        staff: [
          { id: 'm1', name: 'R. K. Patil', designation: 'Technician', active: true },
          { id: 'm2', name: 'S. M. Deshmukh', designation: 'Vidyut Sahayak', active: true },
          { id: 'm3', name: 'Y. V. Bahiram', designation: 'Addl. Executive Engineer', active: true },
        ],
        shifts: {},
      },
    };
    const res = SA.autoFillAllGroups(freshState, '2026-08');
    expect(res.carried).toBe(0);
    expect(res.fromMaster).toBe(3);
    expect(freshState.office.shifts['2026-08'].Technician.length).toBe(1);
    expect(freshState.office.shifts['2026-08']['Vidyut Sahayak'].length).toBe(1);
    expect(freshState.office.shifts['2026-08']['Assistant Engineer'].length).toBe(1);
  });

  it('renders mobile stacked TA journey cards with live bindings while keeping FA-02 calculations and print HTML unchanged', () => {
    const s = loadScripts(['logos.js', 'ta_bill.js']);
    const logos = (s.MSETCL_LOGOS || {}) as Record<string, string>;
    const TA = s.TABill as {
      viewTA: (state: Record<string, unknown>, logos: Record<string, string>) => string;
      calcTA: (d: Record<string, unknown>) => {
        totFare: number;
        totKm: number;
        totDA: number;
        totAct: number;
        grand: number;
        net: number;
        words: string;
        calcRows: Array<{ rowTot: number; daAmt: number; kmAmt: number }>;
      };
      rupeesMarathi: (amount: number) => string;
    };

    const bill = {
      empName: 'श्री. टेस्ट कर्मचारी',
      post: 'तंत्रज्ञ-१',
      daRate: 300,
      advance: 50,
      rows: [
        { depPlace: 'वा.नगर', depDate: '08.11.2026', depTime: '07:00', arrPlace: 'जेजुरी', arrDate: '08.11.2026', arrTime: '10:00', mode: 'ST Bus', km: 65, kmRate: 2, fareAmt: 150, actAmt: 20, daDays: 1, purpose: 'तपासणी' },
      ],
    };
    const calc = TA.calcTA(bill);
    expect(calc.totKm).toBe(130);
    expect(calc.totDA).toBe(300);
    expect(calc.totFare).toBe(150);
    expect(calc.totAct).toBe(20);
    expect(calc.grand).toBe(600);
    expect(calc.net).toBe(550);
    expect(calc.calcRows[0].rowTot).toBe(600);
    expect(calc.calcRows[0].daAmt).toBe(300);
    expect(calc.words).toContain('पाचशे पन्नास');
    expect(TA.rupeesMarathi(470)).toContain('चारशे सत्तर');

    const html = TA.viewTA({ bill: [], settings: {}, office: { taBills: [bill] } }, logos);
    // Mobile stacked cards + live update hooks present outside #printArea
    const editorPart = html.split('<section class="print-area"')[0];
    expect(editorPart).toContain('ta-mob-list');
    expect(editorPart).toContain('ta-jcard');
    expect(editorPart).toContain('प्रवास फेरी #1');
    expect(editorPart).toContain('निर्गमन');
    expect(editorPart).toContain('आगमन');
    expect(editorPart).toContain('प्रवास व भत्ता');
    expect(editorPart).toContain('data-tar-tot="0"');
    expect(editorPart).toContain('data-tar-daamt="0"');
    expect(editorPart).toContain('id="taKpiNet"');
    expect(editorPart).toContain('id="taWords"');
    expect(editorPart).toContain('ta-desk-wrap');

    // FA-02 Print area completely untouched by mobile card markup
    const taArea = extractPrintArea(html);
    expect(taArea).not.toContain('ta-mob-list');
    expect(taArea).not.toContain('ta-jcard');
    expect(taArea).toContain('fa02');
    expect(taArea).toContain('fa-tbl');
    expect(taArea).toContain('p2-grid');
  });

  it('auto-builds the current month on viewShift open, steps across skipped months, and propagates manual edits to all upcoming months while preserving leave/OT', () => {
    const s = loadScripts(['shift_attendance.js']);
    const SA = s.ShiftAttendance as {
      viewShift: (state: Record<string, unknown>) => string;
      addMonths: (ym: string, delta: number) => string;
      stepRowToMonth: (srcRow: Record<string, unknown>, srcYM: string, targetYM: string) => Record<string, unknown>;
      carryForwardMissing: (state: Record<string, unknown>, targetYM: string, opts?: { includeRemoved?: boolean }) => number;
      propagateEmployeeForward: (state: Record<string, unknown>, group: string, fromYM: string, empRow: Record<string, unknown>) => number;
      autoFillAllGroups: (state: Record<string, unknown>, targetYM: string) => { carried: number; fromMaster: number; total: number; futureUpdated: number };
      fillEmployeeShift: (r: Record<string, unknown>, info: Record<string, unknown>) => void;
      daysInYM: (ym: string) => Record<string, unknown>;
    };

    const now = new Date();
    const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const prevMonth = SA.addMonths(curMonth, -1);
    const next1 = SA.addMonths(curMonth, 1);
    const next2 = SA.addMonths(curMonth, 2);

    // 1. Opening viewShift on a brand-new current month (e.g. Jan 2027) immediately auto-populates all 3 groups from previous month
    const state: {
      bill: unknown[];
      settings: Record<string, unknown>;
      office: {
        staff: Array<Record<string, unknown>>;
        shifts: Record<string, Record<string, unknown>>;
      };
    } = {
      bill: [],
      settings: {},
      office: {
        staff: [],
        shifts: {
          [prevMonth]: {
            Technician: [
              { staffId: 't1', name: 'S. R. Kulkarni', category: 'Regular', offDay: 'SAT', startShift: 'A', pattern: 'rot', shift: {}, leave: {}, ot: {} },
            ],
            'Vidyut Sahayak': [
              { staffId: 'v1', name: 'V. M. Pawar', category: 'Regular', offDay: 'TUE', startShift: 'C', pattern: 'rot', shift: {}, leave: {}, ot: {} },
            ],
            'Assistant Engineer': [
              { staffId: 'a1', name: 'Y. V. Bahiram', category: 'Regular', offDay: 'SUN', startShift: 'G', pattern: 'gen', shift: {}, leave: {}, ot: {} },
            ],
          },
        },
      },
    };
    const prevSh = state.office.shifts[prevMonth] as Record<string, Array<Record<string, unknown>>>;
    const prevInfo = SA.daysInYM(prevMonth);
    SA.fillEmployeeShift(prevSh.Technician[0], prevInfo);
    SA.fillEmployeeShift(prevSh['Vidyut Sahayak'][0], prevInfo);
    SA.fillEmployeeShift(prevSh['Assistant Engineer'][0], prevInfo);

    const html = SA.viewShift(state);
    expect(html).toContain('Tech (1)');
    expect(html).toContain('VS (1)');
    expect(html).toContain('Addl. EE / AE (1)');
    expect(html).toContain('S. R. Kulkarni');

    // 2. Multi-month gap stepping (e.g. 3 months ahead) matches iterative month-by-month rotation
    const m0 = SA.addMonths(curMonth, -3);
    const baseRow = { staffId: 'g1', name: 'Gap Tech', category: 'Regular', offDay: 'SUN', startShift: 'A', pattern: 'rot', shift: {}, leave: {}, ot: {} };
    SA.fillEmployeeShift(baseRow, SA.daysInYM(m0));
    const stepped = SA.stepRowToMonth(baseRow, m0, curMonth);
    expect(stepped.name).toBe('Gap Tech');
    expect(Object.keys((stepped.shift || {}) as Record<string, unknown>).length).toBeGreaterThanOrEqual(28);

    // 3. Manual change in curMonth propagates into next1 & next2 while preserving existing leave & OT
    SA.carryForwardMissing(state, next1);
    SA.carryForwardMissing(state, next2);
    const curTech = (state.office.shifts[curMonth].Technician as Array<Record<string, unknown>>)[0];
    const n1Tech = (state.office.shifts[next1].Technician as Array<Record<string, unknown>>)[0];
    const n2Tech = (state.office.shifts[next2].Technician as Array<Record<string, unknown>>)[0];
    n1Tech.leave = { 5: 'CL' };
    n1Tech.ot = { 7: '4' };
    n2Tech.leave = { 2: 'EL' };

    // Change offDay & manually set last day of curMonth to C
    curTech.offDay = 'MON';
    const curInfo = SA.daysInYM(curMonth) as { n: number };
    SA.fillEmployeeShift(curTech, curInfo);
    (curTech.shift as Record<number, string>)[curInfo.n] = 'C';
    const updatedCount = SA.propagateEmployeeForward(state, 'Technician', curMonth, curTech);
    expect(updatedCount).toBe(2);

    const n1After = (state.office.shifts[next1].Technician as Array<Record<string, unknown>>)[0];
    const n2After = (state.office.shifts[next2].Technician as Array<Record<string, unknown>>)[0];
    expect(n1After.offDay).toBe('MON');
    expect(n1After.startShift).toBe('C'); // continues manual end-of-month edit C
    expect(n1After.leave).toEqual({ 5: 'CL' }); // leave preserved!
    expect(n1After.ot).toEqual({ 7: '4' }); // OT preserved!
    expect(n2After.offDay).toBe('MON');
    expect(n2After.leave).toEqual({ 2: 'EL' }); // leave preserved!

    // 4. autoFillAllGroups preserves existing manual cell edit on curMonth
    const res = SA.autoFillAllGroups(state, curMonth);
    expect(res.total).toBe(3);
    expect((curTech.shift as Record<number, string>)[curInfo.n]).toBe('C');

    // 5. Explicit removal (_removed) is respected by carryForwardMissing and restored by autoFillAllGroups
    (state.office.shifts[next1] as Record<string, unknown>)._removed = ['id:t1'];
    (state.office.shifts[next1].Technician as Array<Record<string, unknown>>).splice(0, 1);
    expect(SA.carryForwardMissing(state, next1)).toBe(0);
    expect((state.office.shifts[next1].Technician as Array<Record<string, unknown>>).length).toBe(0);
    SA.autoFillAllGroups(state, next1);
    expect((state.office.shifts[next1].Technician as Array<Record<string, unknown>>).length).toBe(1);
  });
});
