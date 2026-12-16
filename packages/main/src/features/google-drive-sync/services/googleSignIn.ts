import { SyncError } from '../types.ts';
import type { Session } from './sessionStore.ts';

const SCRIPT_URL = 'https://accounts.google.com/gsi/client';
/** Only the app's own hidden folder, not the user's files. */
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

interface TokenResponse {
  access_token?: string;
  /** Seconds. */
  expires_in?: number | string;
  error?: string;
  scope?: string;
}

interface TokenClient {
  requestAccessToken: (options?: { prompt?: string }) => void;
}

interface GoogleOAuth {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback: (error: { type?: string }) => void;
  }) => TokenClient;
}

declare global {
  interface Window {
    google?: { accounts?: { oauth2?: GoogleOAuth } };
  }
}

let scriptLoading: Promise<void> | null = null;

/** Call it ahead of `requestToken`, which must run directly in a click. */
export const loadGoogleSignIn = (): Promise<void> => {
  scriptLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      resolve();
    };
    script.onerror = () => {
      // Forgotten, so that the next attempt loads it again.
      scriptLoading = null;
      script.remove();
      reject(new SyncError('signIn', 'Google sign-in did not load.'));
    };
    document.head.append(script);
  });
  return scriptLoading;
};

/**
 * Opens Google's window. Resolves to null when the user closes it. Browsers
 * block the window unless this runs directly in a click handler.
 */
export const requestToken = (clientId: string): Promise<Session | null> =>
  new Promise((resolve, reject) => {
    const oauth = window.google?.accounts?.oauth2;
    if (!oauth) {
      reject(new SyncError('signIn', 'Google sign-in is not loaded.'));
      return;
    }
    oauth
      .initTokenClient({
        client_id: clientId,
        scope: SCOPE,
        callback: ({
          access_token: token,
          expires_in: lifetime,
          error,
          scope,
        }) => {
          if (error === 'access_denied') {
            resolve(null);
          } else if (error !== undefined || token === undefined) {
            reject(new SyncError('signIn', `Google sign-in failed: ${error}`));
          } else if (!scope?.split(' ').includes(SCOPE)) {
            reject(new SyncError('permission', 'Drive access was not given.'));
          } else {
            // Without a lifetime it counts as expired, so it is not remembered.
            const expiresAt = Date.now() + Number(lifetime ?? 0) * 1000;
            resolve({ token, expiresAt });
          }
        },
        error_callback: ({ type }) => {
          if (type === 'popup_closed') {
            resolve(null);
          } else {
            reject(new SyncError('signIn', `Google sign-in failed: ${type}`));
          }
        },
      })
      // An empty prompt asks for consent the first time only.
      .requestAccessToken({ prompt: '' });
  });
