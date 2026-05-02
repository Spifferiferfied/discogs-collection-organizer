# Discogs Organizer

A focused Next.js app for quickly filing your Discogs collection into folders.
It loads all your **Uncategorized** releases (the ones with no folder) and lets you
assign each one to an existing folder — or create a new folder on the fly — one
album at a time.

---

## Setup

### 1. Register a Discogs Application

1. Go to [https://www.discogs.com/settings/developers](https://www.discogs.com/settings/developers)
2. Click **Create an Application**
3. Fill in:
   - **Application Name**: anything you like (e.g. "My Collection Organizer")
   - **Application Description**: optional
   - **Callback URL**: `http://localhost:3000/api/auth/callback`
     _(Change this to your production URL when deploying)_
4. Save — you'll get a **Consumer Key** and **Consumer Secret**

### 2. Configure Environment Variables

```bash
cp .env.example .env.local
```

Edit `.env.local`:

```env
DISCOGS_CONSUMER_KEY=your_consumer_key
DISCOGS_CONSUMER_SECRET=your_consumer_secret
NEXT_PUBLIC_APP_URL=http://localhost:3000
SESSION_SECRET=some_long_random_string_at_least_32_characters
```

Generate a session secret with:
```bash
openssl rand -hex 32
```

### 3. Install and Run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), click **Connect to Discogs**,
authorize the app, and start organizing.

---

## How It Works

- **Auth**: Standard OAuth 1.0a — your Discogs credentials never touch this app.
  Only collection access is requested.
- **Uncategorized folder**: Discogs puts every new addition into a built-in
  "Uncategorized" folder (folder ID 1). This app pulls from there.
- **Moving releases**: Uses the Discogs
  `POST /users/{user}/collection/folders/{folder}/releases/{release}/instances/{instance}`
  endpoint to change the folder, which is the official Discogs API method.
- **New folders**: Created via `POST /users/{user}/collection/folders` and
  immediately available in the selector for future albums.
- **Pagination**: Loads 50 releases at a time and pre-fetches the next page as
  you get close to the end, so there's never a wait mid-session.

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Enter` | File the current album into the selected folder |
| `S` or `→` | Skip to the next album |

---

## Deploying to Production

1. Deploy to Vercel (or any Node host): `vercel deploy`
2. Set all environment variables in your host's dashboard
3. Update `NEXT_PUBLIC_APP_URL` to your production URL
4. Update the **Callback URL** in your Discogs app settings to match

---

## Tech Stack

- [Next.js 14](https://nextjs.org/) (App Router)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [iron-session](https://github.com/vvo/iron-session) — encrypted cookie sessions
- Custom OAuth 1.0a implementation (no external OAuth library needed)
