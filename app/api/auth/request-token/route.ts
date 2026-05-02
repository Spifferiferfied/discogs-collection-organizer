/**
 * Step 1 of OAuth: Get a temporary request token and redirect the user
 * to Discogs to authorize the app.
 */
import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getRequestToken, getAuthorizeUrl } from '@/lib/discogs';

export async function GET() {
  try {
    const callbackUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/auth/callback`;

    // Fetch temporary request token from Discogs
    const { token, tokenSecret } = await getRequestToken(callbackUrl);

    // Store in session for use in the callback
    const session = await getSession();
    session.requestToken = token;
    session.requestTokenSecret = tokenSecret;
    await session.save();

    // Redirect user to Discogs authorization page
    const authorizeUrl = getAuthorizeUrl(token);
    return NextResponse.redirect(authorizeUrl);
  } catch (error) {
    console.error('Request token error:', error);
    const message = error instanceof Error ? error.message : 'Unknown error';
    return NextResponse.redirect(
      `${process.env.NEXT_PUBLIC_APP_URL}/?error=${encodeURIComponent(message)}`
    );
  }
}
