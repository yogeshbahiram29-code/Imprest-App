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
  expect(doc).toContain('@page land { size: A4 landscape; margin: 0; }');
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
    expect(buildPageRules('A4')).toContain('@page land { size: A4 landscape; margin: 0; }');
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

    for (const mod of ['app.js', 'office.js', 'shift_attendance.js', 'ta_bill.js', 'ot_bill.js']) {
      const src = fs.readFileSync(path.join(MODULES_DIR, mod), 'utf8');
      expect(src, `${mod} must route printing through window.ImprestPrint`).toContain(
        'window.ImprestPrint.printCurrent'
      );
    }
  });
});
