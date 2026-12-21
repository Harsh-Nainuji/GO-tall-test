import {
  OAUTH_REDIRECT_URI,
  OAUTH_SCHEME,
  parseOAuthCallbackUrl,
} from '../lib/oauth-helpers';

describe('OAuth helpers (Google & Apple)', () => {
  it('uses the tallgrame deep-link scheme (not legacy gotall)', () => {
    expect(OAUTH_SCHEME).toBe('tallgrame');
    expect(OAUTH_REDIRECT_URI).toBe('tallgrame://auth/callback');
  });

  it('parses PKCE authorization code from query string', () => {
    const parsed = parseOAuthCallbackUrl('tallgrame://auth/callback?code=abc123&state=xyz');
    expect(parsed.code).toBe('abc123');
    expect(parsed.error).toBeUndefined();
  });

  it('parses implicit access/refresh tokens from hash fragment', () => {
    const parsed = parseOAuthCallbackUrl(
      'tallgrame://auth/callback#access_token=tok_a&refresh_token=tok_r'
    );
    expect(parsed.accessToken).toBe('tok_a');
    expect(parsed.refreshToken).toBe('tok_r');
  });

  it('parses OAuth error description safely', () => {
    const parsed = parseOAuthCallbackUrl(
      'tallgrame://auth/callback?error=access_denied&error_description=User+cancelled'
    );
    expect(parsed.error).toBe('access_denied');
    expect(parsed.errorDescription).toBe('User cancelled');
  });
});
