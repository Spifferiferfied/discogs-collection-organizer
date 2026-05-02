import { getIronSession, type IronSession } from 'iron-session';
import { cookies } from 'next/headers';

export interface SessionData {
  /** Temporary request token (before OAuth callback) */
  requestToken?: string;
  requestTokenSecret?: string;

  /** Permanent access token (after OAuth callback) */
  accessToken?: string;
  accessTokenSecret?: string;

  /** Discogs username (set after getting identity) */
  username?: string;
}

export const sessionOptions = {
  password: process.env.SESSION_SECRET as string,
  cookieName: 'discogs-organizer-session',
  cookieOptions: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    sameSite: 'lax' as const,
    maxAge: 60 * 60 * 24 * 7, // 1 week
  },
};

export async function getSession(): Promise<IronSession<SessionData>> {
  const cookieStore = await cookies();
  return getIronSession<SessionData>(cookieStore, sessionOptions);
}
