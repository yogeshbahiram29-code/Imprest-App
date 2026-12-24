export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface NativeGoogleCredential {
  idToken: string;
  accessToken?: string;
}

export interface ImprestNativeBridge {
  isNative(): boolean;
  isOnline(): boolean;
  getPref(key: string): Promise<string | null>;
  setPref(key: string, value: string): Promise<void>;
  removePref(key: string): Promise<void>;
  shareTextFile(fileName: string, content: string, mimeType?: string): Promise<boolean>;
  shareDataUrlFile(fileName: string, base64Data: string, mimeType?: string): Promise<boolean>;
  onNetworkChange(cb: (connected: boolean) => void): () => void;
  signInWithGoogle(): Promise<NativeGoogleCredential | null>;
  signOut(): Promise<void>;
  setTheme(theme: 'light' | 'dark'): Promise<void>;
  printHtml(
    html: string,
    jobName?: string,
    orientation?: 'portrait' | 'landscape',
    paperSize?: 'A4' | 'Letter'
  ): Promise<void>;
  print(jobName?: string, paperSize?: 'A4' | 'Letter', landscape?: boolean): Promise<void>;
}

export interface ImprestPrintAPI {
  buildStandalonePrintHtml: typeof import('../print/buildPrintHtml').buildStandalonePrintHtml;
  collectCurrentPrintDocument: typeof import('../print/buildPrintHtml').collectCurrentPrintDocument;
  detectOrientationFromHtml: typeof import('../print/buildPrintHtml').detectOrientationFromHtml;
  printCurrent: (
    jobName?: string,
    orientation?: 'portrait' | 'landscape',
    paperSize?: 'A4' | 'Letter'
  ) => Promise<void>;
}

export interface BillRow {
  A?: number | null;
  B?: string | null;
  C?: string | null;
  D?: number | string | null;
  E?: string | { serial: number } | null;
  F?: string | null;
  G?: number | string | null;
  H?: string | null;
  I?: string | null;
  J?: string | null;
  K?: string | null;
  L?: string | null;
  M?: string | null;
  N?: string | null;
  O?: string | null;
  P?: string | null;
  Q?: number | string | null;
  R?: number | string | null;
  S?: string | null;
  T?: number | null;
  U?: number | null;
  V?: string | null;
  PG?: number | null;
  rejected?: boolean;
  rejectedDate?: string;
  rejectedReason?: string;
  isRefund?: boolean;
  refundId?: string;
  [key: string]: unknown;
}

export interface ImprestSettings {
  openingBalance?: number;
  startPage?: number;
  cvSerial?: boolean;
  paper?: 'A4' | 'Letter';
  [key: string]: unknown;
}

declare global {
  interface Window {
    IMPREST_FIREBASE?: FirebaseWebConfig | null;
    XLSX?: unknown;
    ImprestNative?: ImprestNativeBridge;
    ImprestPrint?: ImprestPrintAPI;
    ImprestCloud?: Record<string, unknown>;
    ImprestEngine?: Record<string, unknown>;
    ImprestRender?: Record<string, unknown>;
    ImprestTemplates?: Record<string, unknown>;
    ImprestLogos?: Record<string, unknown>;
    ImprestApp?: {
      readonly state: unknown;
      show: (tab: string) => void;
    };
    OfficeSuite?: Record<string, unknown>;
    ShiftAttendance?: Record<string, unknown>;
    TABill?: Record<string, unknown>;
    OTBill?: Record<string, unknown>;
  }
}

export {};
