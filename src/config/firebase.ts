import firebase from 'firebase/compat/app';
import 'firebase/compat/auth';
import 'firebase/compat/firestore';
import type { FirebaseWebConfig } from '../types/global';

/**
 * Firebase Web SDK config for project `imprest-auto`
 * (same config as `Automation/mobile/firebase-config.js` / `https://imprest-auto.web.app`).
 * These values identify the Firebase web app; data access is enforced by Firestore rules
 * and client-side AES-256-GCM encryption (PBKDF2 200,000 iterations).
 */
export const FIREBASE_CONFIG: FirebaseWebConfig = {
  apiKey: 'AIzaSyAcG97o2CENgbLk19K6bpiPtoco-df-I5Q',
  authDomain: 'imprest-auto.firebaseapp.com',
  projectId: 'imprest-auto',
  storageBucket: 'imprest-auto.firebasestorage.app',
  messagingSenderId: '1077158407458',
  appId: '1:1077158407458:web:bac2e7b1f0b6e53271897b',
};

/**
 * Exposes the bundled Firebase Web SDK (compat) and config on `window` so
 * `public/modules/cloud.js` works offline-first inside Capacitor without CDN scripts
 * and without requiring native `google-services.json`.
 */
export function prepareFirebaseGlobals(): void {
  window.IMPREST_FIREBASE = FIREBASE_CONFIG;
  Object.assign(window, { firebase });
}
