/**
 * Step 2 of OAuth: Discogs redirects here after the user authorizes.
 * Exchange the request token + verifier for a permanent access token.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getAccessToken, getIdentity } from '@/lib/discogs';

export async function GET(request: NextRequest) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL!;

  try {
    const { searchParams } = new URL(request.url);
    const oauthToken = searchParams.get('oauth_token');
    const oauthVerifier = searchParams.get('oauth_verifier');

    if (!oauthToken || !oauthVerifier) {
      return NextResponse.redirect(`${appUrl}/?error=Missing+OAuth+parameters`);
    }

    // Retrieve the request token secret we stored earlier
    const session = await getSession();

    if (!session.requestToken || !session.requestTokenSecret) {
      return NextResponse.redirect(`${appUrl}/?error=Session+expired,+please+try+again`);
    }

    if (session.requestToken !== oauthToken) {
      return NextResponse.redirect(`${appUrl}/?error=OAuth+token+mismatch`);
    }

    // Exchange for access token
    const { token: accessToken, tokenSecret: accessTokenSecret } = await getAccessToken(
      session.requestToken,
      session.requestTokenSecret,
      oauthVerifier
    );

    // Get user identity
    const identity = await getIdentity(accessToken, accessTokenSecret);

    // Persist access token in session
    session.accessToken = accessToken;
    session.accessTokenSecret = accessTokenSecret;
    session.username = identity.username;
    // Clear temporary request token
    session.requestToken = undefined;
    session.requestTokenSecret = undefined;
    await session.save();

    return NextResponse.redirect(`${appUrl}/organize`);
  } catch (error) {
    console.error('OAuth callback error:', error);
    const message = error instanceof Error ? error.message : 'Authorization failed';
    return NextResponse.redirect(`${appUrl}/?error=${encodeURIComponent(message)}`);
  }
}
