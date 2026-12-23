# MSETCL Office Suite (`Imprest-App`)

Vite + TypeScript + **Capacitor 6** Android wrapper for the **MSETCL 220/132 kV Walchandnagar Office Suite** (baselined on `imprest-v54` from `https://imprest-auto.web.app`).

- **App ID:** `in.mahatransco.walchandnagar.officesuite`
- **App Name:** `MSETCL Office Suite`
- **Firebase Project:** `imprest-auto` (Web SDK compat bundled locally in `src/config/firebase.ts` — no `google-services.json` required to build or run Auth/Firestore sync).

## Included Features

- **Imprest Billing (PI / TI):** Form-2, C/V, GST (registered/unregistered item lines), PI/TI covering letters, independent Form-2 Voucher No. (`1, 2, 3...`) per PI/TI group, and **Rejected PI/TI Bill Auto-Refund**.
- **Official Letters & Orders (`office.js`):** All 7 templates including `ext_letter`, `ot_cov`, `os_relieve`, `trg_relieve`, `mar_join`, `mar_relieve`, and `mar_order` (मराठी आदेश / पत्र).
- **Shift Schedule & Attendance (`shift_attendance.js`):** Shift rotation scheduler, Outsource attendance, and **15-column Marathi Attendance sheet + auto Uniform Certificate**.
- **TA Bill (`ta_bill.js`):** Exact FA-02 Landscape + Portrait pages and Monthly Combined TA Covering Letter.
- **OT Bill (`ot_bill.js`):** Exact A4 Landscape OT Bill form with Shift Schedule OT auto-fetch and Monthly Combined OT Covering Letter.
- **Access Control & Security:** AES-256-GCM (PBKDF2 200,000 iterations) encrypted local/cloud record, AE/Admin full access vs restricted Tech / Vidyut Sahayak mode (`home`, `shift`, `attendance`, `ta`, `ot`, `settings`).
- **Offline Bundling:** Firebase Web SDK, SheetJS (`xlsx`), and `pdf.js` (`public/lib/`) are bundled locally.
- **Capacitor 6 Plugins:** `@capacitor/app` (hardware back button + resume sync), `@capacitor/network` (offline guard), `@capacitor/preferences`, `@capacitor/filesystem`, and `@capacitor/share` (native backup sharing).

## Commands

```bash
npm install
npm test
npm run build
npx cap add android
npx cap sync android
cd android && ./gradlew assembleDebug
```

Debug APK output: `android/app/build/outputs/apk/debug/app-debug.apk`.

## Optional: Adding `google-services.json` Later

Place your Firebase Android config at `android/app/google-services.json` (gitignored) if you later enable native Google Sign-In or FCM. For Web SDK redirect/popup Auth inside Capacitor WebView (`https://localhost`), add `localhost` under Firebase Console → Authentication → Settings → Authorized domains.
