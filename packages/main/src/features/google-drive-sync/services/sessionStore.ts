import { z } from 'zod';

export const SESSION_KEY = 'google-drive-sync.session';
/** Stops using a token slightly early, so it cannot expire mid-request. */
const MARGIN_MS = 60_000;

const SessionSchema = z.object({ token: z.string(), expiresAt: z.number() });
export type Session = z.infer<typeof SessionSchema>;

/**
 * Remembers the access token until it expires (about an hour), so that a reload
 * stays connected. Other pages on the same origin can read it; it only opens
 * the app's hidden Drive folder.
 */
export const sessionStore = {
  read: (): string | null => {
    try {
      const stored = localStorage.getItem(SESSION_KEY);
      if (stored === null) {
        return null;
      }
      const session = SessionSchema.safeParse(JSON.parse(stored));
      if (session.success && session.data.expiresAt - MARGIN_MS > Date.now()) {
        return session.data.token;
      }
    } catch {
      // Unreadable: removed below.
    }
    sessionStore.clear();
    return null;
  },

  write: (session: Session) => {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch {
      // Still connected, only not after a reload.
    }
  },

  clear: () => {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch {
      // Storage is blocked, so nothing was stored either.
    }
  },
};
