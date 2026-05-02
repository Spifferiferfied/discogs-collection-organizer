'use client';

import { useEffect, useState, useCallback, useRef, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import type { DiscogsFolder, DiscogsRelease } from '@/lib/discogs';

// ─── Types ─────────────────────────────────────────────────────────────────────

interface CollectionState {
  releases: DiscogsRelease[];
  currentIndex: number;
  totalItems: number;
  currentPage: number;
  totalPages: number;
  loading: boolean;
  loadingMore: boolean;
}

type ActionState = 'idle' | 'saving' | 'saved' | 'error';

// ─── Helpers ───────────────────────────────────────────────────────────────────

function formatArtists(artists: Array<{ name: string }>): string {
  return artists
    .map((a) => a.name.replace(/\s*\(\d+\)$/, '').trim())
    .join(', ');
}

function formatFormats(formats: Array<{ name: string; descriptions?: string[] }>): string {
  return formats
    .map((f) => [f.name, ...(f.descriptions ?? [])].join(' '))
    .join(', ');
}

// ─── Sub-components ─────────────────────────────────────────────────────────────

function Spinner({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const sizes = { sm: 'w-4 h-4', md: 'w-8 h-8', lg: 'w-16 h-16' };
  return (
    <svg
      className={`animate-spin text-discogs-yellow ${sizes[size]}`}
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

function AlbumCover({ src, alt, className = '' }: { src: string; alt: string; className?: string }) {
  const [imgSrc, setImgSrc] = useState(src);

  return (
    <div className={`relative aspect-square rounded-xl overflow-hidden bg-discogs-light shadow-2xl ${className}`}>
      {imgSrc ? (
        <Image
          src={imgSrc}
          alt={alt}
          fill
          className="object-cover"
          sizes="(max-width: 1024px) 96px, 320px"
          onError={() => setImgSrc('')}
          unoptimized
        />
      ) : (
        <div className="flex items-center justify-center h-full">
          <svg className="w-8 h-8 lg:w-24 lg:h-24 text-gray-600" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 3v10.55A4 4 0 1014 17V7h4V3h-6z" />
          </svg>
        </div>
      )}
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────

export default function OrganizePage() {
  const router = useRouter();

  const [username, setUsername] = useState<string | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [collection, setCollection] = useState<CollectionState>({
    releases: [],
    currentIndex: 0,
    totalItems: 0,
    currentPage: 1,
    totalPages: 1,
    loading: true,
    loadingMore: false,
  });

  const [folders, setFolders] = useState<DiscogsFolder[]>([]);
  const [foldersLoading, setFoldersLoading] = useState(true);

  // pendingFolderId: an existing folder is selected and will auto-save after 1.5s
  const [pendingFolderId, setPendingFolderId] = useState<number | null>(null);
  const autoSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [newFolderName, setNewFolderName] = useState('');
  const [useNewFolder, setUseNewFolder] = useState(false);

  const [actionState, setActionState] = useState<ActionState>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  // ── Auth check ──────────────────────────────────────────────────────────────

  useEffect(() => {
    fetch('/api/auth/status')
      .then((r) => r.json())
      .then((data) => {
        if (!data.authenticated) {
          router.replace('/');
        } else {
          setUsername(data.username);
          setAuthChecked(true);
        }
      })
      .catch(() => router.replace('/'));
  }, [router]);

  // ── Load folders ────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!authChecked) return;
    setFoldersLoading(true);
    fetch('/api/folders')
      .then((r) => r.json())
      .then((data) => {
        setFolders(data.folders ?? []);
        setFoldersLoading(false);
      })
      .catch(() => setFoldersLoading(false));
  }, [authChecked]);

  // ── Load collection page ────────────────────────────────────────────────────

  const loadPage = useCallback(
    async (page: number, append = false) => {
      if (!authChecked) return;

      setCollection((prev) => ({
        ...prev,
        loading: !append,
        loadingMore: append,
      }));

      try {
        const res = await fetch(`/api/collection?page=${page}&perPage=50`);
        const data = await res.json();

        if (!res.ok) throw new Error(data.error || 'Failed to load collection');

        setCollection((prev) => ({
          releases: append ? [...prev.releases, ...data.releases] : data.releases,
          currentIndex: append ? prev.currentIndex : 0,
          totalItems: data.totalItems,
          currentPage: data.page,
          totalPages: data.totalPages,
          loading: false,
          loadingMore: false,
        }));
      } catch (e) {
        setCollection((prev) => ({ ...prev, loading: false, loadingMore: false }));
        setErrorMsg(e instanceof Error ? e.message : 'Failed to load collection');
      }
    },
    [authChecked]
  );

  useEffect(() => {
    if (authChecked) loadPage(1);
  }, [authChecked, loadPage]);

  // ── Pre-load next page when close to the end ────────────────────────────────

  useEffect(() => {
    const { currentIndex, releases, currentPage, totalPages, loadingMore } = collection;
    const remaining = releases.length - currentIndex;
    if (remaining <= 10 && currentPage < totalPages && !loadingMore) {
      loadPage(currentPage + 1, true);
    }
  }, [collection, loadPage]);

  // ── Reset selection state when the displayed album actually changes ──────────
  // Watch instance_id (not currentIndex) because when an album is removed from the
  // array the index stays the same — only the release itself changes.

  const currentInstanceId = collection.releases[collection.currentIndex]?.instance_id;

  useEffect(() => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    setPendingFolderId(null);
    setNewFolderName('');
    setUseNewFolder(false);
    setActionState('idle');
    setErrorMsg('');
  }, [currentInstanceId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Core save logic ──────────────────────────────────────────────────────────

  const currentRelease = collection.releases[collection.currentIndex] ?? null;

  // Keep a ref so callbacks always see the latest release without re-registering
  const currentReleaseRef = useRef(currentRelease);
  useEffect(() => { currentReleaseRef.current = currentRelease; });

  const advanceToNext = useCallback(() => {
    setCollection((prev) => ({
      ...prev,
      totalItems: prev.totalItems - 1,
      currentIndex: prev.currentIndex,
      releases: prev.releases.filter((_, i) => i !== prev.currentIndex),
    }));
  }, []);

  const doSave = useCallback(async (body: object, newName?: string) => {
    setActionState('saving');
    setErrorMsg('');
    try {
      const res = await fetch('/api/move', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Move failed');

      if (newName) {
        setFolders((prev) => {
          const exists = prev.some((f) => f.name === newName);
          if (exists) return prev;
          return [
            ...prev,
            { id: data.folderId, name: newName, count: 1, resource_url: '' },
          ].sort((a, b) => a.name.localeCompare(b.name));
        });
      }

      setActionState('saved');
      setTimeout(advanceToNext, 400);
    } catch (e) {
      setActionState('error');
      setPendingFolderId(null);
      setErrorMsg(e instanceof Error ? e.message : 'Something went wrong');
    }
  }, [advanceToNext]);

  // ── Folder click → auto-save after 1.5 s ────────────────────────────────────

  const handleFolderClick = useCallback((folderId: number) => {
    // Clicking the already-pending folder cancels the timer
    if (pendingFolderId === folderId) {
      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
      setPendingFolderId(null);
      return;
    }

    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    setPendingFolderId(folderId);
    setUseNewFolder(false);
    setErrorMsg('');

    autoSaveTimer.current = setTimeout(() => {
      const release = currentReleaseRef.current;
      if (!release) return;
      doSave({
        releaseId: release.basic_information.id,
        instanceId: release.instance_id,
        currentFolderId: release.folder_id,
        targetFolderId: folderId,
      });
    }, 500);
  }, [pendingFolderId, doSave]);

  // ── "File it" button — only used for new folder name ────────────────────────

  const handleSubmit = useCallback(async () => {
    const release = currentReleaseRef.current;
    if (!release || !useNewFolder || !newFolderName.trim()) {
      setErrorMsg('Please enter a folder name.');
      return;
    }
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    const name = newFolderName.trim();
    await doSave(
      {
        releaseId: release.basic_information.id,
        instanceId: release.instance_id,
        currentFolderId: release.folder_id,
        newFolderName: name,
      },
      name
    );
  }, [useNewFolder, newFolderName, doSave]);

  const handleSkip = useCallback(() => {
    if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
    setPendingFolderId(null);
    setCollection((prev) => ({
      ...prev,
      currentIndex: Math.min(prev.currentIndex + 1, prev.releases.length - 1),
    }));
  }, []);

  // ── Keyboard shortcuts ───────────────────────────────────────────────────────

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      if (e.key === 'Enter') handleSubmit();
      if (e.key === 'ArrowRight' || e.key === 's') handleSkip();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [handleSubmit, handleSkip]);

  // Memoised filtered folder list (exclude Uncategorized)
  const assignableFolders = useMemo(
    () => folders.filter((f) => f.id !== 1),
    [folders]
  );

  // ── Render: loading ──────────────────────────────────────────────────────────

  if (!authChecked || collection.loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <Spinner size="lg" />
        <p className="text-gray-400">Loading your collection…</p>
      </div>
    );
  }

  // ── Render: all done ─────────────────────────────────────────────────────────

  if (collection.releases.length === 0 || collection.currentIndex >= collection.releases.length) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 px-4 text-center">
        <div className="text-6xl">🎉</div>
        <h1 className="text-3xl font-bold">You're all caught up!</h1>
        <p className="text-gray-400 max-w-sm">
          {collection.totalItems === 0
            ? 'There are no releases in your Uncategorized folder. Every album already has a home.'
            : `All ${collection.totalItems} albums have been filed.`}
        </p>
        <div className="flex gap-3">
          <button
            onClick={() => loadPage(1)}
            className="bg-discogs-yellow text-black font-semibold px-6 py-3 rounded-xl hover:bg-yellow-300 transition-colors"
          >
            Refresh
          </button>
          <a
            href="/api/auth/logout"
            className="bg-discogs-gray text-gray-300 font-semibold px-6 py-3 rounded-xl hover:bg-discogs-light transition-colors"
          >
            Log out
          </a>
        </div>
      </div>
    );
  }

  const release = currentRelease;
  const info = release.basic_information;
  const remaining = collection.totalItems - collection.currentIndex;

  // ── Render: main UI ──────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-discogs-light">
        <div className="flex items-center gap-3">
          <div className="w-7 h-7 rounded-full bg-discogs-yellow flex items-center justify-center">
            <svg className="w-4 h-4 text-black" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 3v10.55A4 4 0 1014 17V7h4V3h-6z" />
            </svg>
          </div>
          <span className="font-semibold text-sm text-gray-300">Discogs Organizer</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-400">
            {username && <span className="text-discogs-yellow mr-1">@{username}</span>}
            · <strong className="text-white">{remaining}</strong>{' '}
            {remaining === 1 ? 'album' : 'albums'} left
          </span>
          <a
            href="/api/auth/logout"
            className="text-xs text-gray-600 hover:text-gray-400 transition-colors"
          >
            Log out
          </a>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 flex flex-col lg:flex-row gap-0">
        {/* Left: album info
            Mobile  → compact horizontal row (art beside text)
            Desktop → centered vertical column               */}
        <div className="lg:w-1/2 flex flex-col lg:items-center lg:justify-center p-4 lg:p-8">
          <div className="flex flex-row lg:flex-col items-center gap-4 lg:gap-6 w-full lg:w-auto">

            {/* Cover art — small square on mobile, large on desktop */}
            <AlbumCover
              key={release.instance_id}
              src={info.cover_image || info.thumb}
              alt={`${info.title} cover`}
              className="w-24 h-24 sm:w-32 sm:h-32 lg:w-72 lg:h-72 flex-shrink-0"
            />

            {/* Text info — left-aligned on mobile, centred on desktop */}
            <div className="flex-1 min-w-0 text-left lg:text-center lg:max-w-xs">
              <h2 className="text-base sm:text-lg lg:text-2xl font-bold leading-tight line-clamp-2">
                {info.title}
              </h2>
              <p className="text-discogs-yellow font-medium mt-0.5 text-sm lg:text-base truncate lg:whitespace-normal">
                {formatArtists(info.artists)}
              </p>
              <p className="text-gray-400 text-xs lg:text-sm mt-1">
                {info.year > 0 && <span>{info.year} · </span>}
                {info.labels?.[0]?.name && <span>{info.labels[0].name} · </span>}
                {formatFormats(info.formats)}
              </p>
              {release.date_added && (
                <p className="text-gray-600 text-xs mt-0.5">
                  Added {new Date(release.date_added).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </p>
              )}
              {info.genres?.length > 0 && (
                <div className="hidden lg:flex flex-wrap gap-1 justify-center mt-3">
                  {[...info.genres, ...(info.styles ?? [])].slice(0, 4).map((tag) => (
                    <span
                      key={tag}
                      className="text-xs bg-discogs-light text-gray-400 px-2 py-0.5 rounded-full"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Divider */}
        <div className="hidden lg:block w-px bg-discogs-light" />
        <div className="lg:hidden h-px bg-discogs-light mx-4" />

        {/* Right: folder selection */}
        <div className="lg:w-1/2 flex flex-col p-4 lg:p-8 gap-4 lg:gap-6 overflow-y-auto max-h-screen">
          <div>
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-widest mb-4">
              Move to folder
            </h3>

            {foldersLoading ? (
              <div className="flex items-center gap-2 text-gray-500">
                <Spinner size="sm" />
                <span className="text-sm">Loading folders…</span>
              </div>
            ) : (
              <div className="space-y-2">
                {/* Existing folders — click once to start 1.5 s auto-save.
                    Click again on the pending one to cancel. */}
                {assignableFolders.map((folder) => {
                  const isPending = pendingFolderId === folder.id;
                  return (
                    <button
                      key={folder.id}
                      onClick={() => handleFolderClick(folder.id)}
                      disabled={actionState === 'saving'}
                      className={`relative w-full overflow-hidden flex items-center justify-between px-4 py-3 rounded-xl border transition-colors duration-100 text-left disabled:opacity-40 ${
                        isPending
                          ? 'border-discogs-yellow bg-discogs-yellow/10 text-white'
                          : 'border-discogs-light bg-discogs-gray hover:border-gray-500 text-gray-300'
                      }`}
                    >
                      {/* Progress fill — restarts on each click via key */}
                      {isPending && (
                        <span
                          key={`progress-${folder.id}-${pendingFolderId}`}
                          className="animate-progress-fill absolute bottom-0 left-0 h-0.5 bg-discogs-yellow"
                        />
                      )}
                      <span className="font-medium">{folder.name}</span>
                      <span className="text-xs text-gray-500 tabular-nums">
                        {isPending ? 'tap to cancel' : folder.count}
                      </span>
                    </button>
                  );
                })}

                {/* New folder row */}
                <div
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all duration-100 ${
                    useNewFolder
                      ? 'border-discogs-yellow bg-discogs-yellow/10'
                      : 'border-discogs-light bg-discogs-gray'
                  }`}
                >
                  <button
                    onClick={() => {
                      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
                      setPendingFolderId(null);
                      setUseNewFolder(true);
                    }}
                    className={`flex-shrink-0 w-5 h-5 rounded-full border-2 transition-colors ${
                      useNewFolder
                        ? 'border-discogs-yellow bg-discogs-yellow'
                        : 'border-gray-500'
                    }`}
                  />
                  <input
                    type="text"
                    placeholder="New folder name…"
                    value={newFolderName}
                    onChange={(e) => {
                      setNewFolderName(e.target.value);
                      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
                      setPendingFolderId(null);
                      setUseNewFolder(true);
                    }}
                    onFocus={() => {
                      if (autoSaveTimer.current) clearTimeout(autoSaveTimer.current);
                      setPendingFolderId(null);
                      setUseNewFolder(true);
                    }}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleSubmit(); }}
                    className="flex-1 bg-transparent text-white placeholder-gray-600 outline-none text-sm"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Error message */}
          {errorMsg && (
            <div className="bg-red-900/40 border border-red-700 rounded-xl px-4 py-3 text-red-300 text-sm">
              {errorMsg}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex gap-3 mt-auto pt-4">
            <button
              onClick={handleSkip}
              disabled={actionState === 'saving'}
              className="flex-1 border border-discogs-light text-gray-400 font-semibold py-3 rounded-xl hover:bg-discogs-gray hover:text-white transition-colors disabled:opacity-40"
            >
              Skip →
            </button>

            {/* "File it" only appears when the new-folder input is active */}
            {useNewFolder && (
              <button
                onClick={handleSubmit}
                disabled={actionState === 'saving' || newFolderName.trim() === ''}
                className={`flex-[2] font-bold py-3 rounded-xl transition-all duration-150 flex items-center justify-center gap-2 ${
                  actionState === 'saving'
                    ? 'bg-discogs-yellow/60 text-black/60 cursor-not-allowed'
                    : 'bg-discogs-yellow text-black hover:bg-yellow-300 disabled:opacity-40 disabled:cursor-not-allowed'
                }`}
              >
                {actionState === 'saving' && <Spinner size="sm" />}
                {actionState === 'saving' ? 'Saving…' : 'File it →'}
              </button>
            )}
          </div>

          {/* Keyboard hint */}
          <p className="text-center text-xs text-gray-700">
            Click a folder to file it · <kbd className="bg-discogs-light px-1.5 py-0.5 rounded text-gray-500">S</kbd> to skip
          </p>

          {/* Loading more indicator */}
          {collection.loadingMore && (
            <div className="flex items-center justify-center gap-2 text-gray-600 text-xs">
              <Spinner size="sm" />
              Loading more…
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
