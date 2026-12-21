export const OAUTH_SCHEME = 'tallgrame';
export const OAUTH_REDIRECT_URI = `${OAUTH_SCHEME}://auth/callback`;

export interface ParsedOAuthCallback {
  accessToken?: string;
  refreshToken?: string;
  code?: string;
  error?: string;
  errorDescription?: string;
}

/**
 * Extracts Supabase OAuth tokens or PKCE authorization code from a callback URL
 * (supports both hash-fragment `#access_token=...` and query `?code=...`).
 */
export function parseOAuthCallbackUrl(url: string): ParsedOAuthCallback {
  const result: ParsedOAuthCallback = {};
  if (!url || typeof url !== 'string') return result;

  const parseSegment = (segment: string) => {
    if (!segment) return;
    const params = segment.split('&');
    for (const pair of params) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      const rawKey = eq === -1 ? pair : pair.slice(0, eq);
      const rawVal = eq === -1 ? '' : pair.slice(eq + 1);
      const key = decodeURIComponent(rawKey);
      const val = decodeURIComponent(rawVal.replace(/\+/g, ' '));
      if (key === 'access_token') result.accessToken = val;
      if (key === 'refresh_token') result.refreshToken = val;
      if (key === 'code') result.code = val;
      if (key === 'error') result.error = val;
      if (key === 'error_description') result.errorDescription = val;
    }
  };

  const hashIdx = url.indexOf('#');
  const queryIdx = url.indexOf('?');

  if (queryIdx !== -1) {
    const queryEnd = hashIdx !== -1 && hashIdx > queryIdx ? hashIdx : url.length;
    parseSegment(url.slice(queryIdx + 1, queryEnd));
  }
  if (hashIdx !== -1) {
    parseSegment(url.slice(hashIdx + 1));
  }

  return result;
}
