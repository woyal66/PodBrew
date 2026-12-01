import { describe, it, expect, beforeEach } from 'vitest';
import { createAuthCode, consumeAuthCode, forgetUsedAuthCodes } from './authCodes';

describe('one-time sign-in codes', () => {
  beforeEach(() => {
    process.env.SESSION_SECRET = 'test-secret';
    forgetUsedAuthCodes();
  });

  it('accepts a code on a different server copy than the one that made it', () => {
    const code = createAuthCode('user-1');
    forgetUsedAuthCodes(); // a fresh server copy has no memory of the code
    expect(consumeAuthCode(code)).toBe('user-1');
  });

  it('rejects a code used twice on the same server copy', () => {
    const code = createAuthCode('user-1');
    expect(consumeAuthCode(code)).toBe('user-1');
    expect(consumeAuthCode(code)).toBeNull();
  });

  it('rejects an expired code', () => {
    const now = Date.now();
    const code = createAuthCode('user-1', now);
    expect(consumeAuthCode(code, now + 3 * 60_000)).toBeNull();
  });

  it('rejects a tampered code or one signed with another secret', () => {
    const code = createAuthCode('user-1');
    const [payload, sig] = code.split('.');
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), sub: 'admin' })).toString('base64url');
    expect(consumeAuthCode(`${forged}.${sig}`)).toBeNull();
    process.env.SESSION_SECRET = 'other-secret';
    expect(consumeAuthCode(code)).toBeNull();
    expect(consumeAuthCode('garbage')).toBeNull();
  });

  it('rejects a long-lived sign-in token passed as a code', () => {
    const payload = Buffer.from(JSON.stringify({ sub: 'user-1', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
    const crypto = require('crypto');
    const sig = crypto.createHmac('sha256', 'test-secret').update(payload).digest('base64url');
    expect(consumeAuthCode(`${payload}.${sig}`)).toBeNull();
  });
});
