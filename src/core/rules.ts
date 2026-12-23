import type { BillRow } from '../types/global';

export type StaffAccessRole = 'full' | 'tech';

export const ADMIN_ONLY_TABS = new Set(['bills', 'payment', 'print', 'letters', 'staff', 'history']);
export const STAFF_ALLOWED_TABS = new Set(['home', 'shift', 'attendance', 'ta', 'ot', 'settings']);

/**
 * Checks whether a tab is accessible for the current role:
 * - AE / Admin (`role === 'owner'` or `access === 'full'`): full suite access.
 * - Tech / Vidyut Sahayak (`access === 'tech'`): Home, Shift Schedule, Leaves/Attendance, TA, OT, Settings only.
 */
export function canAccessTab(tab: string, isTechRestricted: boolean): boolean {
  if (!isTechRestricted) return true;
  return STAFF_ALLOWED_TABS.has(tab);
}

/**
 * Computes auto-refund summary for rejected PI and TI bills.
 */
export function summarizeRejectedRefunds(bill: BillRow[]): {
  count: number;
  piRefund: number;
  tiRefund: number;
} {
  let count = 0;
  let piRefund = 0;
  let tiRefund = 0;
  for (const row of bill) {
    if (!row.rejected) continue;
    if (String(row.B || '').trim().toUpperCase() !== 'BILL') continue;
    const amt = Number(row.D) || 0;
    const kind = String(row.J || '').trim().toUpperCase();
    count++;
    if (kind === 'PI') piRefund += amt;
    else if (kind === 'TI') tiRefund += amt;
  }
  return { count, piRefund, tiRefund };
}

function dateSortKey(v: BillRow['E']): number {
  if (v && typeof v === 'object' && typeof v.serial === 'number') return v.serial;
  const m = String(v == null ? '' : v).match(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) / 864e5 + 25569 : 1e9;
}

/**
 * Assigns independent Form-2 Voucher Nos (1, 2, 3...) per PI / TI group in date order,
 * without mutating the original C.V. No. stored on each row.
 */
export function computeIndependentForm2VoucherNos(
  bill: BillRow[],
  groups: Array<{ key: string; rows: number[] }>
): Map<number, number> {
  const map = new Map<number, number>();
  for (const grp of groups) {
    const entries = grp.rows
      .map((idx) => ({ idx, row: bill[idx] }))
      .filter(({ row }) => row && !row.rejected && String(row.B || '').trim().toUpperCase() === 'BILL');
    entries.sort((a, b) => dateSortKey(a.row.E) - dateSortKey(b.row.E) || a.idx - b.idx);
    entries.forEach(({ idx }, k) => map.set(idx, k + 1));
  }
  return map;
}
