import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import {
  computeIndependentForm2VoucherNos,
  summarizeRejectedRefunds,
} from '../src/core/rules';
import type { BillRow } from '../src/types/global';
import fixtures from './fixtures.json';

function loadCjsModule(relPath: string): Record<string, unknown> {
  const fullPath = path.resolve(process.cwd(), relPath);
  const code = fs.readFileSync(fullPath, 'utf8');
  const mod = { exports: {} as Record<string, unknown> };
  const sandbox: Record<string, unknown> = { module: mod, exports: mod.exports, console, Date, Math, JSON, Object, Array, String, Number, Boolean, RegExp, Map, Set, Error, parseInt, parseFloat, isNaN, isFinite };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(code, sandbox, { filename: relPath });
  return mod.exports;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const E: any = loadCjsModule('public/modules/engine.js');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const T: any = loadCjsModule('public/modules/templates.js');

const clone = <V>(o: V): V => JSON.parse(JSON.stringify(o));
const norm = (v: unknown) =>
  v === null || v === undefined || v === ''
    ? null
    : typeof v === 'object' && v !== null && 'serial' in v
      ? `D${(v as { serial: number }).serial}`
      : v;

function sheetDiffs(ws: { get: (r: number, c: number) => unknown }, expected: Record<string, unknown>, rows: number, cols: number): string[] {
  const diffs: string[] = [];
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      const want = norm(expected[`${r},${c}`]);
      const got = norm(ws.get(r, c));
      if (want !== got && !(typeof want === 'number' && typeof got === 'number' && Math.abs(want - got) < 1e-9)) {
        diffs.push(`${String.fromCharCode(64 + c)}${r}: excel=${JSON.stringify(want)} engine=${JSON.stringify(got)}`);
      }
    }
  }
  return diffs;
}

const R = (j: string, d: number, date: string | null, more: Record<string, unknown> = {}): BillRow => ({
  B: 'EE Receipt',
  J: j,
  D: d,
  E: date,
  L: 'Not Applicable',
  ...more,
});

const B = (j: string, d: number, date: string, more: Record<string, unknown> = {}): BillRow => ({
  B: 'Bill',
  J: j,
  D: d,
  E: date,
  C: 'Vendor',
  F: 'Work',
  G: 1,
  L: 'Not Applicable',
  ...more,
});

const S = { openingBalance: 0, startPage: 1 };

describe('Imprest Engine — Excel VBA parity fixtures', () => {
  for (const f of fixtures as Array<{
    name: string;
    bill: BillRow[];
    settings: Record<string, unknown>;
    opts?: Record<string, unknown>;
    form2Rows: number;
    form2: Record<string, unknown>;
    cvRows: number;
    cv: Record<string, unknown>;
    letter?: { file: string; subject: string; body: string; enclosed: string };
  }>) {
    it(`${f.name}: matches Excel Form-2, C/V, and covering text`, () => {
      const bill = clone(f.bill);
      const out = E.generateAll(bill, f.settings, T, f.opts);
      expect(out.form2.pageCount * 38).toBe(f.form2Rows);
      expect(sheetDiffs(out.form2, f.form2, f.form2Rows, 8)).toEqual([]);
      expect(sheetDiffs(out.cv, f.cv, f.cvRows, 14)).toEqual([]);
      if (f.letter) {
        const c = out.coverings.letters[0] || {};
        expect(c.subject).toBe(f.letter.subject);
        expect(c.body).toBe(f.letter.body);
        expect(c.enclosed).toBe(f.letter.enclosed);
      }
    });
  }
});

describe('Imprest Engine — Core business rules', () => {
  it('TI receipt dated after bill still funds it with no GST and blank C/V page no.', () => {
    const bill = [
      R('TI', 1850, '25.09.2026', { F: 'SCADA PC repair', S: 'Other' }),
      B('TI', 1850, '24.09.2026', { S: 'Other' }),
    ];
    const out = E.generateAll(bill, S, T);
    expect(out.form2.pageCount).toBe(1);
    expect(out.form2.get(8, 2)).toBe('R');
    expect(out.form2.get(15, 1)).toBe('Certificate : - Balance in hand NIL.');
    expect(out.coverings.letters).toHaveLength(1);
    expect(out.coverings.letters[0].amount).toBe(1850);
    expect(out.includeGST).toBe(false);
    expect(out.cv.get(26, 5)).toBeNull();
    expect(out.form2.get(2, 7)).toBe(1);
  });

  it('PI undated receipt prints first, bills in date order, own-pocket cert, GST included', () => {
    const bill = [
      B('PI', 600, '02.10.2026', { L: 'Unregistered' }),
      R('PI', 500, null),
      B('PI', 300, '01.10.2026', { L: 'Unregistered' }),
    ];
    const out = E.generateAll(bill, { openingBalance: 200, startPage: 5 }, T);
    expect(out.form2.get(8, 2)).toBe('R');
    expect(out.form2.get(13, 4)).toBe(300);
    expect(out.form2.get(16, 4)).toBe(600);
    const certRow = Array.from({ length: 38 }, (_, i) => i + 1).find((r) =>
      String(out.form2.get(r, 1) || '').startsWith('Certificate')
    )!;
    expect(out.form2.get(certRow, 1)).toBe(
      'Certificate : - Rs. 200/- paid from my own pocket. Kindly reimburse the same.'
    );
    expect(out.coverings.letters[0].amount).toBe(900);
    expect(out.coverings.letters[0].enclosed).toMatch(/CV 02 Nos\./);
    expect(out.includeGST).toBe(true);
    expect(bill[1].V).toBe('OK');
  });

  it('Three TI types with invoice links produce distinct TI coverings and no PI covering', () => {
    const bill = [
      R('TI', 1500, '01.09.2026', { S: 'Water', M: 'W1', F: 'Water Aug' }),
      R('TI', 1700, '02.09.2026', { S: 'Water', M: 'W2', F: 'Water Sep' }),
      R('TI', 900, '03.09.2026', { S: 'Sweeping', F: 'Sweeping work' }),
      B('TI', 1700, '04.09.2026', { S: 'Water', M: 'W2' }),
      B('TI', 1500, '05.09.2026', { S: 'Water', M: 'W1' }),
      B('TI', 1000, '06.09.2026', { S: 'Sweeping' }),
    ];
    const out = E.generateAll(bill, S, T);
    const letters = out.coverings.letters;
    expect(letters).toHaveLength(3);
    expect(letters.every((x: { kind: string }) => x.kind === 'TI')).toBe(true);
    expect(
      letters.some((x: { amount: number; subject: string }) => x.amount === 1700 && /Water Sep/.test(x.subject))
    ).toBe(true);
    expect(new Set(letters.map((x: { fileName: string }) => x.fileName)).size).toBe(3);
    expect(letters.every((x: { fileName: string }) => /_(Water|Sweeping)_/.test(x.fileName))).toBe(true);
  });

  it('Long PI batch spills over pages with SUB TOTAL / B/F and nextBatch carries balance', () => {
    const bill: BillRow[] = [R('PI', 9000, '01.09.2026')];
    for (let k = 0; k < 18; k++) {
      bill.push(
        B('PI', 100 + k, `${String(k + 2).padStart(2, '0')}.09.2026`, {
          L: 'Unregistered',
          F: 'Supply of office stationery items for day to day use',
        })
      );
    }
    const out = E.generateAll(bill, { openingBalance: 1000, startPage: 1 }, T);
    expect(out.form2.pageCount).toBeGreaterThanOrEqual(3);
    expect(out.form2.get(38, 1)).toBe('SUB TOTAL - I');
    expect(out.form2.get(45, 1)).toBe('B/F');
    expect(out.form2.get(2, 7)).toBe(1);
    expect(out.form2.get(40, 7)).toBe(2);
    expect(out.form2.get(78, 7)).toBe(3);
    const next = E.nextBatch(bill, { openingBalance: 1000, startPage: 1 });
    const spent = bill.filter((b) => b.B === 'Bill').reduce((a, b) => a + Number(b.D), 0);
    expect(next.openingBalance).toBe(1000 + 9000 - spent);
    expect(next.startPage).toBe(out.form2.pageCount + 1);
  });

  it('GST gross calculation and validation messages work as required', () => {
    const bill: BillRow[] = [
      B('PI', 1180, '01.09.2026', { L: 'Registered', M: 'INV1', N: '27ABC', Q: 18 }),
      B('PI', 500, '02.09.2026', { L: 'Unregistered', Q: '0' }),
    ];
    const g = E.buildGST(bill);
    expect(g.regRows[0].base).toBe(1000);
    expect(g.regRows[0].tax).toBe(180);
    expect(g.grand.amount).toBe(1680);

    const missingBill: BillRow[] = [
      R('PI', 2000, '01.09.2026'),
      B('PI', 1000, '11.10.2025', { L: 'Registered', N: '27AAECM2933K1ZE', Q: '18%' }),
    ];
    const out = E.generateAll(missingBill, S, T);
    expect(out.cv.get(26, 5)).toBeNull();
    expect(missingBill[1].V).toBe('MISSING GST DETAILS: Invoice No.');
    missingBill[1].M = 'INV-7';
    E.refresh(missingBill, S);
    expect(['OK', 'WARNING: PI BILL > RS.1,000']).toContain(missingBill[1].V);

    const missingCat: BillRow[] = [B('PI', 250, '12.10.2025', { L: '' })];
    E.refresh(missingCat, S);
    expect(missingCat[0].V).toBe('SELECT GST CATEGORY (REGISTERED / UNREGISTERED)');
  });
});

describe('Rejected PI/TI Bill Auto-Refund & Independent Form-2 TI Numbering', () => {
  it('excludes rejected PI and TI bills from Form-2, C/V, GST, coverings, and auto-refunds balance', () => {
    const bill: BillRow[] = [
      R('PI', 2000, '01.09.2026'),
      B('PI', 400, '02.09.2026', { G: 101, L: 'Unregistered', F: 'Accepted PI' }),
      B('PI', 600, '03.09.2026', { G: 102, L: 'Registered', M: 'INV-R', N: '27ABC', Q: 18, rejected: true, rejectedReason: 'Audit query' }),
      R('TI', 1500, '04.09.2026', { S: 'Water', F: 'Water Supply' }),
      B('TI', 500, '05.09.2026', { G: 201, S: 'Water', F: 'Rejected TI', rejected: true, rejectedReason: 'Duplicate' }),
      B('TI', 1000, '06.09.2026', { G: 202, S: 'Water', F: 'Valid TI' }),
    ];

    const out = E.generateAll(bill, { openingBalance: 1000, startPage: 1 }, T);
    expect(bill[2].V).toBe('REJECTED (REFUNDED)');
    expect(bill[4].V).toBe('REJECTED (REFUNDED)');

    // Rejected PI bill refunded: 1000 + 2000 - 400 = 2600
    const next = E.nextBatch(bill, { openingBalance: 1000, startPage: 1 });
    expect(next.openingBalance).toBe(2600);

    // Rejected PI bill excluded from GST & PI covering
    const gst = E.buildGST(bill);
    expect(gst.regRows).toHaveLength(0);
    expect(gst.unregRows).toHaveLength(1);
    expect(gst.grand.amount).toBe(400);

    const piCov = out.coverings.letters.find((l: { kind: string }) => l.kind === 'PI');
    const tiCov = out.coverings.letters.find((l: { kind: string }) => l.kind === 'TI');
    expect(piCov.amount).toBe(400);
    expect(tiCov.amount).toBe(1000);

    // Summary helper check
    expect(summarizeRejectedRefunds(bill)).toEqual({
      count: 2,
      piRefund: 600,
      tiRefund: 500,
    });
  });

  it('numbers PI and each TI group independently on Form-2 (1, 2, 3...) without changing stored C.V. Nos', () => {
    const bill: BillRow[] = [
      R('PI', 5000, '01.09.2026'),
      B('PI', 200, '05.09.2026', { G: 50, L: 'Unregistered' }),
      B('PI', 300, '02.09.2026', { G: 49, L: 'Unregistered' }),
      R('TI', 2000, '01.09.2026', { S: 'Water', F: 'Water' }),
      B('TI', 800, '06.09.2026', { G: 12, S: 'Water' }),
      B('TI', 700, '03.09.2026', { G: 11, S: 'Water' }),
      B('TI', 500, '04.09.2026', { G: 13, S: 'Water', rejected: true }),
      R('TI', 900, '01.09.2026', { S: 'Sweeping', F: 'Sweeping' }),
      B('TI', 900, '07.09.2026', { G: 99, S: 'Sweeping' }),
    ];
    const out = E.generateAll(bill, S, T);
    const serials = computeIndependentForm2VoucherNos(bill, out.form2.groups);

    // PI group: date 02.09 (idx 2) -> 1, date 05.09 (idx 1) -> 2
    expect(serials.get(2)).toBe(1);
    expect(serials.get(1)).toBe(2);
    // TI Water group: date 03.09 (idx 5) -> 1, date 06.09 (idx 4) -> 2; rejected idx 6 omitted
    expect(serials.get(5)).toBe(1);
    expect(serials.get(4)).toBe(2);
    expect(serials.has(6)).toBe(false);
    // TI Sweeping group: independent reset to 1
    expect(serials.get(8)).toBe(1);

    // Original C.V. Nos untouched
    expect(bill[1].G).toBe(50);
    expect(bill[4].G).toBe(12);
    expect(bill[8].G).toBe(99);
  });
});
