const PERSIST_TOKEN_KEY = "podbrew_auth_token";

/**
 * Sign out: end the server session and forget the saved sign-in token.
 * The token must go too, or the app restores the session on the next load.
 */
export async function signOut(): Promise<void> {
  try {
    localStorage.removeItem(PERSIST_TOKEN_KEY);
  } catch {}
  try {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
  } catch (error) {
    console.warn("[Auth] Sign-out request failed:", error);
  }
}
