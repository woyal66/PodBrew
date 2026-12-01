// @vitest-environment happy-dom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { signOut } from './signOut';

describe('signOut', () => {
  afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); });

  it('ends the server session and removes the saved sign-in token so it is not restored', async () => {
    localStorage.setItem('podbrew_auth_token', 'tok');
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await signOut();
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', expect.objectContaining({ method: 'POST', credentials: 'include' }));
    expect(localStorage.getItem('podbrew_auth_token')).toBeNull();
  });

  it('still removes the token when the server cannot be reached', async () => {
    localStorage.setItem('podbrew_auth_token', 'tok');
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    await signOut();
    expect(localStorage.getItem('podbrew_auth_token')).toBeNull();
  });
});
