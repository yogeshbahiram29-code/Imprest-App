import * as XLSX from 'xlsx';

/**
 * Bundles SheetJS (`xlsx`) inside the Vite output so Excel workbook import
 * works fully offline inside the Android APK without cdnjs.
 */
export function installXlsxBridge(): void {
  window.XLSX = XLSX;
}
