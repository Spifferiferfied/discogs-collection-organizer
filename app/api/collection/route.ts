/**
 * Returns a page of releases from the Uncategorized folder (folder_id = 1).
 * Query params: ?page=1&perPage=50
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { getCollectionPage } from '@/lib/discogs';

export async function GET(request: NextRequest) {
  const session = await getSession();

  if (!session.accessToken || !session.username) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const page = parseInt(searchParams.get('page') ?? '1', 10);
  const perPage = parseInt(searchParams.get('perPage') ?? '50', 10);

  try {
    // folder_id = 1 is the built-in "Uncategorized" folder
    const result = await getCollectionPage(
      session.username,
      1,
      page,
      session.accessToken,
      session.accessTokenSecret!,
      perPage
    );

    return NextResponse.json(result);
  } catch (error) {
    console.error('Collection fetch error:', error);
    const message = error instanceof Error ? error.message : 'Failed to fetch collection';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
