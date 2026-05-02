/**
 * Discogs API client with OAuth 1.0a signing.
 * Implements the full OAuth 1.0a flow: request token → authorize → access token.
 */
import crypto from 'crypto';

const DISCOGS_API = 'https://api.discogs.com';
const DISCOGS_WWW = 'https://www.discogs.com';
const USER_AGENT = 'DiscogsOrganizer/1.0 +https://github.com/local/discogs-organizer';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface DiscogsFolder {
  id: number;
  name: string;
  count: number;
  resource_url: string;
}

export interface DiscogsRelease {
  instance_id: number;
  id: number;        // This is the collection item id (not the release id)
  folder_id: number;
  date_added: string;
  rating: number;
  basic_information: {
    id: number;      // This IS the release id for API calls
    title: string;
    year: number;
    cover_image: string;
    thumb: string;
    formats: Array<{ name: string; descriptions?: string[] }>;
    labels: Array<{ name: string; catno: string }>;
    artists: Array<{ name: string }>;
    genres: string[];
    styles: string[];
    resource_url: string;
  };
}

export interface CollectionPage {
  releases: DiscogsRelease[];
  totalPages: number;
  totalItems: number;
  page: number;
}

// ─── OAuth 1.0a Helpers ───────────────────────────────────────────────────────

function percentEncode(str: string): string {
  return encodeURIComponent(str)
    .replace(/!/g, '%21')
    .replace(/'/g, '%27')
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29')
    .replace(/\*/g, '%2A');
}

interface OAuthConfig {
  consumerKey: string;
  consumerSecret: string;
  token?: string;
  tokenSecret?: string;
}

/**
 * Builds a signed OAuth 1.0a Authorization header.
 * All params in `extraOAuthParams` are included in both the signature and header.
 */
function buildOAuthHeader(
  method: string,
  url: string,
  config: OAuthConfig,
  extraOAuthParams: Record<string, string> = {}
): string {
  const urlObj = new URL(url);

  // Collect all OAuth params (these all go in the header AND signature)
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: config.consumerKey,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: Math.floor(Date.now() / 1000).toString(),
    oauth_version: '1.0',
    ...extraOAuthParams,
  };

  if (config.token) {
    oauthParams.oauth_token = config.token;
  }

  // Collect URL query params (also included in signature)
  const queryParams: Record<string, string> = {};
  urlObj.searchParams.forEach((value, key) => {
    queryParams[key] = value;
  });

  // All params for signature base string
  const allParams: Record<string, string> = { ...queryParams, ...oauthParams };

  // Sort, percent-encode, and join
  const normalizedParams = Object.keys(allParams)
    .sort()
    .map((key) => `${percentEncode(key)}=${percentEncode(allParams[key])}`)
    .join('&');

  // Base URL without query string
  const baseUrl = `${urlObj.protocol}//${urlObj.host}${urlObj.pathname}`;

  // Signature base string
  const signatureBase = [
    method.toUpperCase(),
    percentEncode(baseUrl),
    percentEncode(normalizedParams),
  ].join('&');

  // Signing key
  const signingKey = `${percentEncode(config.consumerSecret)}&${percentEncode(
    config.tokenSecret ?? ''
  )}`;

  // Compute HMAC-SHA1 signature
  const signature = crypto
    .createHmac('sha1', signingKey)
    .update(signatureBase)
    .digest('base64');

  oauthParams.oauth_signature = signature;

  // Build Authorization header value
  const headerParts = Object.keys(oauthParams)
    .map((key) => `${key}="${percentEncode(oauthParams[key])}"`)
    .join(', ');

  return `OAuth ${headerParts}`;
}

// ─── OAuth Flow ───────────────────────────────────────────────────────────────

/**
 * Step 1: Get a temporary request token from Discogs.
 */
export async function getRequestToken(
  callbackUrl: string
): Promise<{ token: string; tokenSecret: string }> {
  const url = `${DISCOGS_API}/oauth/request_token`;
  const config: OAuthConfig = {
    consumerKey: process.env.DISCOGS_CONSUMER_KEY!,
    consumerSecret: process.env.DISCOGS_CONSUMER_SECRET!,
  };

  const authHeader = buildOAuthHeader('GET', url, config, {
    oauth_callback: callbackUrl,
  });

  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: authHeader,
      'User-Agent': USER_AGENT,
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Request token failed (${response.status}): ${text}`);
  }

  const body = await response.text();
  const params = new URLSearchParams(body);
  const token = params.get('oauth_token');
  const tokenSecret = params.get('oauth_token_secret');

  if (!token || !tokenSecret) {
    throw new Error(`Invalid request token response: ${body}`);
  }

  return { token, tokenSecret };
}

/**
 * Returns the URL to redirect the user to for Discogs authorization.
 */
export function getAuthorizeUrl(requestToken: string): string {
  return `${DISCOGS_WWW}/oauth/authorize?oauth_token=${requestToken}`;
}

/**
 * Step 3: Exchange the request token + verifier for an access token.
 */
export async function getAccessToken(
  requestToken: string,
  requestTokenSecret: string,
  verifier: string
): Promise<{ token: string; tokenSecret: string }> {
  const url = `${DISCOGS_API}/oauth/access_token`;
  const config: OAuthConfig = {
    consumerKey: process.env.DISCOGS_CONSUMER_KEY!,
    consumerSecret: process.env.DISCOGS_CONSUMER_SECRET!,
    token: requestToken,
    tokenSecret: requestTokenSecret,
  };

  const authHeader = buildOAuthHeader('POST', url, config, {
    oauth_verifier: verifier,
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: authHeader,
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Access token failed (${response.status}): ${text}`);
  }

  const body = await response.text();
  const params = new URLSearchParams(body);
  const token = params.get('oauth_token');
  const tokenSecret = params.get('oauth_token_secret');

  if (!token || !tokenSecret) {
    throw new Error(`Invalid access token response: ${body}`);
  }

  return { token, tokenSecret };
}

// ─── Authenticated API Calls ──────────────────────────────────────────────────

async function apiRequest<T>(
  method: string,
  path: string,
  accessToken: string,
  accessTokenSecret: string,
  body?: unknown
): Promise<T> {
  const url = `${DISCOGS_API}${path}`;
  const config: OAuthConfig = {
    consumerKey: process.env.DISCOGS_CONSUMER_KEY!,
    consumerSecret: process.env.DISCOGS_CONSUMER_SECRET!,
    token: accessToken,
    tokenSecret: accessTokenSecret,
  };

  const authHeader = buildOAuthHeader(method, url, config);

  const response = await fetch(url, {
    method,
    headers: {
      Authorization: authHeader,
      'User-Agent': USER_AGENT,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Discogs API ${method} ${path} failed (${response.status}): ${text}`);
  }

  // Some endpoints return 201 with no body
  const text = await response.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

/**
 * Get the authenticated user's identity (username, etc.)
 */
export async function getIdentity(
  accessToken: string,
  accessTokenSecret: string
): Promise<{ username: string; id: number }> {
  return apiRequest('GET', '/oauth/identity', accessToken, accessTokenSecret);
}

/**
 * Get all folders in the user's collection.
 */
export async function getFolders(
  username: string,
  accessToken: string,
  accessTokenSecret: string
): Promise<DiscogsFolder[]> {
  const data = await apiRequest<{ folders: DiscogsFolder[] }>(
    'GET',
    `/users/${encodeURIComponent(username)}/collection/folders`,
    accessToken,
    accessTokenSecret
  );
  return data.folders;
}

/**
 * Create a new folder in the user's collection.
 */
export async function createFolder(
  username: string,
  name: string,
  accessToken: string,
  accessTokenSecret: string
): Promise<DiscogsFolder> {
  return apiRequest(
    'POST',
    `/users/${encodeURIComponent(username)}/collection/folders`,
    accessToken,
    accessTokenSecret,
    { name }
  );
}

/**
 * Get a page of releases from a specific folder.
 * folder_id=1 is the "Uncategorized" folder (releases with no user-assigned folder).
 */
export async function getCollectionPage(
  username: string,
  folderId: number,
  page: number,
  accessToken: string,
  accessTokenSecret: string,
  perPage = 50
): Promise<CollectionPage> {
  const path = `/users/${encodeURIComponent(username)}/collection/folders/${folderId}/releases?page=${page}&per_page=${perPage}&sort=artist&sort_order=asc`;
  const data = await apiRequest<{
    releases: DiscogsRelease[];
    pagination: { pages: number; items: number; page: number };
  }>('GET', path, accessToken, accessTokenSecret);

  return {
    releases: data.releases,
    totalPages: data.pagination.pages,
    totalItems: data.pagination.items,
    page: data.pagination.page,
  };
}

/**
 * Move a release instance to a different folder.
 * The `currentFolderId` is where it lives now (usually 1 for Uncategorized).
 */
export async function moveRelease(
  username: string,
  releaseId: number,
  instanceId: number,
  currentFolderId: number,
  targetFolderId: number,
  accessToken: string,
  accessTokenSecret: string
): Promise<void> {
  await apiRequest(
    'POST',
    `/users/${encodeURIComponent(username)}/collection/folders/${currentFolderId}/releases/${releaseId}/instances/${instanceId}`,
    accessToken,
    accessTokenSecret,
    { folder_id: targetFolderId }
  );
}
