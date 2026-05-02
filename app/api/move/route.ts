/**
 * POST /api/move
 *
 * Move a release instance to a different folder.
 * Body: { releaseId, instanceId, currentFolderId, targetFolderId }
 *
 * If targetFolderId is not provided but newFolderName is, creates the folder first.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';
import { moveRelease, createFolder } from '@/lib/discogs';

interface MoveBody {
  releaseId: number;
  instanceId: number;
  currentFolderId: number;
  targetFolderId?: number;
  newFolderName?: string;
}

export async function POST(request: NextRequest) {
  const session = await getSession();

  if (!session.accessToken || !session.username) {
    return NextResponse.json({ error: 'Not authenticated' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as MoveBody;
    const { releaseId, instanceId, currentFolderId, targetFolderId, newFolderName } = body;

    if (!releaseId || !instanceId || !currentFolderId) {
      return NextResponse.json(
        { error: 'releaseId, instanceId, and currentFolderId are required' },
        { status: 400 }
      );
    }

    let folderId = targetFolderId;

    // Create a new folder if requested
    if (!folderId && newFolderName?.trim()) {
      const newFolder = await createFolder(
        session.username,
        newFolderName.trim(),
        session.accessToken,
        session.accessTokenSecret!
      );
      folderId = newFolder.id;
    }

    if (!folderId) {
      return NextResponse.json(
        { error: 'Either targetFolderId or newFolderName must be provided' },
        { status: 400 }
      );
    }

    await moveRelease(
      session.username,
      releaseId,
      instanceId,
      currentFolderId,
      folderId,
      session.accessToken,
      session.accessTokenSecret!
    );

    return NextResponse.json({ success: true, folderId });
  } catch (error) {
    console.error('Move error:', error);
    const message = error instanceof Error ? error.message : 'Failed to move release';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
