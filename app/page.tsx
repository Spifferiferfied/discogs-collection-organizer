import Link from 'next/link';

interface PageProps {
  searchParams: Promise<{ error?: string }>;
}

export default async function HomePage({ searchParams }: PageProps) {
  const { error } = await searchParams;

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="max-w-md w-full text-center space-y-8">
        {/* Logo / title */}
        <div>
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-discogs-yellow mb-6">
            <svg
              className="w-10 h-10 text-black"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
              />
            </svg>
          </div>
          <h1 className="text-4xl font-bold tracking-tight">Discogs Organizer</h1>
          <p className="mt-3 text-lg text-gray-400">
            Quickly file your unorganized records into folders, one at a time.
          </p>
        </div>

        {/* Error message */}
        {error && (
          <div className="bg-red-900/40 border border-red-700 rounded-xl px-4 py-3 text-red-300 text-sm">
            <strong>Error:</strong> {decodeURIComponent(error)}
          </div>
        )}

        {/* What it does */}
        <div className="bg-discogs-gray rounded-2xl p-6 text-left space-y-3">
          <h2 className="font-semibold text-gray-200 text-sm uppercase tracking-widest">
            How it works
          </h2>
          <ul className="space-y-2 text-gray-400 text-sm">
            <li className="flex gap-2">
              <span className="text-discogs-yellow font-bold">1.</span>
              Connect your Discogs account via OAuth
            </li>
            <li className="flex gap-2">
              <span className="text-discogs-yellow font-bold">2.</span>
              Your unorganized releases are loaded from your{' '}
              <em>Uncategorized</em> folder
            </li>
            <li className="flex gap-2">
              <span className="text-discogs-yellow font-bold">3.</span>
              Pick a folder for each album — or create a new one
            </li>
            <li className="flex gap-2">
              <span className="text-discogs-yellow font-bold">4.</span>
              The change saves instantly. Move on to the next.
            </li>
          </ul>
        </div>

        {/* CTA */}
        <Link
          href="/api/auth/request-token"
          className="block w-full bg-discogs-yellow text-black font-bold text-lg py-4 px-8 rounded-xl hover:bg-yellow-300 transition-colors duration-150"
        >
          Connect to Discogs
        </Link>

        <p className="text-xs text-gray-600">
          This app only requests access to your collection. It never reads messages,
          payment info, or any other account data.
        </p>
      </div>
    </main>
  );
}
