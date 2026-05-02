import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Discogs Organizer',
  description: 'Quickly assign your Discogs collection to folders',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-discogs-dark text-white antialiased">{children}</body>
    </html>
  );
}
