import { describe, expect, it } from 'vitest';
import { parseAuthParams } from '../../services/authParams';

describe('parseAuthParams', () => {
  it('reads code from custom scheme query', () => {
    const p = parseAuthParams('goalnotebook://auth/callback?code=abc123&state=x');
    expect(p.code).toBe('abc123');
  });

  it('reads tokens from hash', () => {
    const p = parseAuthParams(
      'goalnotebook://auth/callback#access_token=tok&refresh_token=ref&token_type=bearer',
    );
    expect(p.access_token).toBe('tok');
    expect(p.refresh_token).toBe('ref');
  });

  it('reads https callback query', () => {
    const p = parseAuthParams(
      'https://goal-notebook-auth.vercel.app/auth/callback?code=fromhttps',
    );
    expect(p.code).toBe('fromhttps');
  });
});
