import { prepareFirebaseGlobals } from './config/firebase';
import { installXlsxBridge } from './lib/xlsx-bridge';
import { initCapacitorBridge } from './native/capacitor';
import {
  buildStandalonePrintHtml,
  collectCurrentPrintDocument,
  detectOrientationFromHtml,
  type PrintOrientation,
  type PrintPaperSize,
} from './print/buildPrintHtml';

const MODULE_ORDER = [
  'modules/cloud.js',
  'modules/templates.js',
  'modules/engine.js',
  'modules/render.js',
  'modules/logos.js',
  'modules/docs.js',
  'modules/pdfimport.js',
  'modules/office.js',
  'modules/shift_attendance.js',
  'modules/ta_bill.js',
  'modules/ot_bill.js',
  'modules/app.js',
] as const;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.async = false;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`Failed to load module: ${src}`));
    document.head.appendChild(el);
  });
}

async function bootstrap(): Promise<void> {
  prepareFirebaseGlobals();
  installXlsxBridge();
  const bridge = await initCapacitorBridge();

  window.ImprestPrint = {
    buildStandalonePrintHtml,
    collectCurrentPrintDocument,
    detectOrientationFromHtml,
    async printCurrent(
      jobName?: string,
      orientation?: PrintOrientation,
      paperSize?: PrintPaperSize
    ): Promise<void> {
      if (!bridge.isNative()) {
        await bridge.print(jobName, paperSize, orientation ? orientation === 'landscape' : undefined);
        return;
      }
      const doc = collectCurrentPrintDocument(jobName, orientation, paperSize);
      await bridge.printHtml(doc.html, doc.jobName, doc.orientation, doc.paperSize);
    },
  };

  for (const src of MODULE_ORDER) {
    await loadScript(src);
  }
}

bootstrap().catch((err) => {
  console.error('MSETCL Office Suite bootstrap failed:', err);
  const main = document.getElementById('main');
  if (main) {
    main.innerHTML = `<div class="card"><div class="msg" style="background:var(--bad-bg);color:var(--bad)">Failed to initialize app: ${String(err)}</div></div>`;
  }
});
