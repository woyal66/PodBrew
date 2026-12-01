// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { nativeGoogleSignIn } from './native-auth';

function setup(opts: { config?: Response; initialize?: () => Promise<void> } = {}) {
  const SocialLogin = {
    initialize: vi.fn(opts.initialize ?? (async () => {})),
    login: vi.fn(async () => ({ result: { idToken: 'id-token' } })),
  };
  (window as any).Capacitor = { isNativePlatform: () => true, Plugins: { SocialLogin } };
  const fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/auth/google/config') {
      return opts.config ?? new Response(JSON.stringify({ webClientId: 'web-123.apps.googleusercontent.com' }), { status: 200 });
    }
    return new Response(JSON.stringify({ success: true, token: 't' }), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { SocialLogin, fetchMock };
}

describe('nativeGoogleSignIn', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => { vi.unstubAllGlobals(); delete (window as any).Capacitor; });

  it('initializes Google sign-in with the web client ID from the server', async () => {
    const { SocialLogin, fetchMock } = setup();
    const result = await nativeGoogleSignIn();
    expect(SocialLogin.initialize).toHaveBeenCalledWith({ google: { webClientId: 'web-123.apps.googleusercontent.com' } });
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/google/native-signin', expect.anything());
    expect(result.success).toBe(true);
  });

  it('reports a setup failure instead of hiding it', async () => {
    const { SocialLogin } = setup({ initialize: async () => { throw new Error('Invalid client ID'); } });
    const result = await nativeGoogleSignIn();
    expect(result).toEqual({ success: false, error: 'Google sign-in setup failed: Invalid client ID' });
    expect(SocialLogin.login).not.toHaveBeenCalled();
  });

  it('reports when the server has no Google client ID configured', async () => {
    const { SocialLogin } = setup({ config: new Response(JSON.stringify({ error: 'Google sign-in not configured' }), { status: 503 }) });
    const result = await nativeGoogleSignIn();
    expect(result).toEqual({ success: false, error: 'Google sign-in is not set up on the server' });
    expect(SocialLogin.initialize).not.toHaveBeenCalled();
  });
});
