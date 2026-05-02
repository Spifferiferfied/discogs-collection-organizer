import { NextResponse } from 'next/server';
import { getSession } from '@/lib/session';

export async function GET() {
  const session = await getSession();

  if (session.accessToken && session.username) {
    return NextResponse.json({ authenticated: true, username: session.username });
  }

  return NextResponse.json({ authenticated: false });
}
