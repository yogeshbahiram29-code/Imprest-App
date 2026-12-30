import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { FIREBASE_CONFIG } from '../src/config/firebase';
import { ADMIN_ONLY_TABS, STAFF_ALLOWED_TABS, canAccessTab } from '../src/core/rules';

const MODULES_DIR = path.resolve(process.cwd(), 'public/modules');

function loadBrowserModule<T>(fileName: string, globalName: string): T {
  const code = fs.readFileSync(path.join(MODULES_DIR, fileName), 'utf8');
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
  vm.runInNewContext(code, sandbox, { filename: fileName });
  return sandbox[globalName] as T;
}

describe('MSETCL Office Suite — Firebase Web Config', () => {
  it('uses the imprest-auto Firebase project without requiring google-services.json', () => {
    expect(FIREBASE_CONFIG.projectId).toBe('imprest-auto');
    expect(FIREBASE_CONFIG.authDomain).toBe('imprest-auto.firebaseapp.com');
    expect(FIREBASE_CONFIG.appId).toContain('1:1077158407458:web:');
  });
});

describe('MSETCL Office Suite — AE Full vs Tech/VS Restricted Staff Access', () => {
  it('grants AE/Admin full access to all tabs', () => {
    for (const tab of [...ADMIN_ONLY_TABS, ...STAFF_ALLOWED_TABS]) {
      expect(canAccessTab(tab, false)).toBe(true);
    }
  });

  it('restricts Tech / Vidyut Sahayak role to Shift, Leaves/Attendance, TA, OT, Home, Settings', () => {
    for (const tab of STAFF_ALLOWED_TABS) {
      expect(canAccessTab(tab, true)).toBe(true);
    }
    for (const tab of ADMIN_ONLY_TABS) {
      expect(canAccessTab(tab, true)).toBe(false);
    }
  });
});

describe('MSETCL Office Suite — Official Letters, Shift/Attendance, TA FA-02, OT Bill modules', () => {
  it('office.js defines all 7 Official Letters/Orders including Marathi Office Order', () => {
    const officeSrc = fs.readFileSync(path.join(MODULES_DIR, 'office.js'), 'utf8');
    const expectedIds = [
      'ext_letter',
      'ot_cov',
      'os_relieve',
      'trg_relieve',
      'mar_join',
      'mar_relieve',
      'mar_order',
    ];
    for (const id of expectedIds) {
      expect(officeSrc).toContain(`id: "${id}"`);
    }
    expect(officeSrc).toContain('मराठी आदेश / पत्र (Office Order)');

    const O = loadBrowserModule<{
      viewLetters: (state: Record<string, unknown>, logos: Record<string, unknown>) => string;
      viewHome: (
        state: Record<string, unknown>,
        ctrl: Record<string, unknown>,
        money: (n: number) => string,
        logos: Record<string, unknown>,
        staffMode: boolean
      ) => string;
    }>('office.js', 'OfficeSuite');
    const lettersHtml = O.viewLetters({ bill: [], settings: {} }, {});
    expect(lettersHtml).toContain('mar_order');
    expect(lettersHtml).toContain('ext_letter');
  });

  it('shift_attendance.js renders Shift Schedule and 15-col Marathi Attendance with Uniform Cert', () => {
    const SA = loadBrowserModule<{
      viewShift: (state: Record<string, unknown>) => string;
      viewAttendance: (state: Record<string, unknown>) => string;
    }>('shift_attendance.js', 'ShiftAttendance');

    const attHtml = SA.viewAttendance({ bill: [], settings: {} });
    expect(attHtml).toContain('कर्मचाऱ्याचे नाव सर्वश्री');
    expect(attHtml).toContain('गणवेश');
    expect(attHtml).toContain('रात्रपाळी');
    expect(attHtml).toContain('आठवडा सुट्टी');
    expect(attHtml).toContain('शेरा');

    const src = fs.readFileSync(path.join(MODULES_DIR, 'shift_attendance.js'), 'utf8');
    expect(src).toContain(
      'प्रमाणित करण्यात येते की वरील कर्मचारी अनुक्रमांक ${sr} यांनी कामावर असताना गणवेश वापरला असून नीटनेटका ठेवला आहे.'
    );
    expect(SA.viewShift({ bill: [], settings: {} })).toContain('Shift Schedule');
  });

  it('ta_bill.js renders exact FA-02 TA Bill and Monthly Combined TA Covering Letter', () => {
    const TA = loadBrowserModule<{
      viewTA: (state: Record<string, unknown>, logos: Record<string, unknown>) => string;
    }>('ta_bill.js', 'TABill');
    const html = TA.viewTA({ bill: [], settings: {} }, {});
    expect(html).toContain('FA-02');
    expect(html).toContain('Monthly TA Covering');
  });

  it('ot_bill.js renders A4 Landscape OT Form and Monthly Combined OT Covering Letter', () => {
    const OT = loadBrowserModule<{
      viewOT: (state: Record<string, unknown>, logos: Record<string, unknown>) => string;
    }>('ot_bill.js', 'OTBill');
    const html = OT.viewOT({ bill: [], settings: {} }, {});
    expect(html).toContain('O.T.Bill');
    expect(html).toContain('1 · OT Form');
    expect(html).toContain('data-otv="covering"');
    expect(html).toContain('Covering');
  });
});

describe('MSETCL Office Suite — Native Capacitor Google Sign-In bridge', () => {
  it('cloud.js uses ImprestNative.signInWithGoogle + signInWithCredential and calls native signOut', async () => {
    const calls: string[] = [];
    const code = fs.readFileSync(path.join(MODULES_DIR, 'cloud.js'), 'utf8');
    const mockUser = { uid: 'u1', email: 'ae@mahatransco.in' };
    const authMock = {
      currentUser: null as typeof mockUser | null,
      onAuthStateChanged: () => () => {},
      signInWithRedirect: async () => {
        calls.push('redirect');
      },
      signInWithPopup: async () => {
        calls.push('popup');
      },
      signInWithCredential: async (cred: unknown) => {
        calls.push(`credential:${JSON.stringify(cred)}`);
        authMock.currentUser = mockUser;
      },
      signOut: async () => {
        calls.push('webSignOut');
        authMock.currentUser = null;
      },
    };
    const firebaseMock = {
      apps: [] as unknown[],
      initializeApp: () => {
        firebaseMock.apps.push({});
      },
      auth: Object.assign(() => authMock, {
        GoogleAuthProvider: {
          credential: (idToken: string, accessToken?: string) => ({ idToken, accessToken }),
        },
      }),
      firestore: () => ({}),
    };
    const sandbox: Record<string, unknown> = {
      console,
      Promise,
      Object,
      Array,
      String,
      RegExp,
      Set,
      Error,
      matchMedia: () => ({ matches: false }),
      IMPREST_FIREBASE: FIREBASE_CONFIG,
      firebase: firebaseMock,
      location: { hostname: 'localhost', protocol: 'https:' },
      navigator: { userAgent: 'Android', onLine: true },
      ImprestNative: {
        isNative: () => true,
        signInWithGoogle: async () => {
          calls.push('nativeSignIn');
          return { idToken: 'mock-id-token', accessToken: 'mock-access-token' };
        },
        signOut: async () => {
          calls.push('nativeSignOut');
        },
      },
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    vm.runInNewContext(code, sandbox, { filename: 'cloud.js' });

    const cloud = sandbox.ImprestCloud as {
      signIn: () => Promise<typeof mockUser | null>;
      signOut: () => Promise<void>;
      redirectError: () => Promise<unknown>;
    };

    expect(await cloud.redirectError()).toBeNull();
    const user = await cloud.signIn();
    expect(user).toEqual(mockUser);
    expect(calls).toEqual([
      'nativeSignIn',
      'credential:{"idToken":"mock-id-token","accessToken":"mock-access-token"}',
    ]);

    await cloud.signOut();
    expect(calls.slice(-2)).toEqual(['nativeSignOut', 'webSignOut']);
  });

  it('registers Android ImprestPrint PrintManager plugin and overrides window.print natively', () => {
    const pluginPath = path.resolve(
      process.cwd(),
      'android/app/src/main/java/in/mahatransco/walchandnagar/officesuite/ImprestPrintPlugin.java'
    );
    const mainActivityPath = path.resolve(
      process.cwd(),
      'android/app/src/main/java/in/mahatransco/walchandnagar/officesuite/MainActivity.java'
    );
    const capTs = fs.readFileSync(path.resolve(process.cwd(), 'src/native/capacitor.ts'), 'utf8');
    const appJs = fs.readFileSync(path.join(MODULES_DIR, 'app.js'), 'utf8');

    expect(fs.readFileSync(pluginPath, 'utf8')).toContain('@CapacitorPlugin(name = "ImprestPrint")');
    expect(fs.readFileSync(pluginPath, 'utf8')).toContain('PrintManager');
    expect(fs.readFileSync(mainActivityPath, 'utf8')).toContain('registerPlugin(ImprestPrintPlugin.class)');
    expect(capTs).toContain("registerPlugin<ImprestPrintPlugin>('ImprestPrint')");
    expect(capTs).toContain('window.print = () =>');
    expect(appJs).not.toContain('URL.revokeObjectURL(a.href)');

    const indexHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(indexHtml).toContain('main > :not(#printArea):not(.letter-studio)');
    expect(indexHtml).toContain('.letter-studio { display: block !important;');
    expect(indexHtml).toContain('.pagebox:last-child { break-after: auto !important;');
  });
});
