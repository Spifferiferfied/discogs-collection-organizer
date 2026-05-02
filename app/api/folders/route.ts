/**
 * GET  /api/folders        — list all collection folders
 * POST /api/folders        — create a new folder
 */
import { NextRequest, NextResponse } from 'next/server';
// NextRequest is used only in POST; GET uses the implicit signature
import { getSession } from '@/lib/session';
import { getFolders, createFolder } from '@/lib/discogs';

export async function GET() {
  const session = await getSession();

  if (!session.accessToken || !session.username) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  try {
    const folders = await getFolders(
      session.username,
      session.accessToken,
      session.accessTokenSecret!
    );

    // Filter out the virtual "All" folder (id=0) — it can't be assigned to releases
    const assignableFolders = folders.filter((f) => f.id !== 0);

    return NextResponse.json({ folders: assignableFolders });
  } catch (error) {
    console.error('Folders fetch error:', error);
    const message = error instanceof Error ? error.message : 'Failed to fetch folders';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const session = await getSession();

  if (!session.accessToken || !session.username) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { name } = body as { name: string };

    if (!name?.trim()) {
      return NextResponse.json({ error: 'Folder name is required' }, { status: 400 });
    }

    const folder = await createFolder(
      session.username,
      name.trim(),
      session.accessToken,
      session.accessTokenSecret!
    );

    return NextResponse.json({ folder }, { status: 201 });
  } catch (error) {
    console.error('Folder create error:', error);
    const message = error instanceof Error ? error.message : 'Failed to create folder';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
