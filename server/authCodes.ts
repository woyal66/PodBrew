import crypto from "crypto";

/**
 * One-time codes handed to the browser (or app) after Google sign-in, exchanged
 * for a session at POST /api/auth/exchange-code.
 *
 * Codes are signed with SESSION_SECRET rather than kept in memory, so any server
 * copy can accept a code another copy made (Replit autoscale runs several copies
 * and restarts idle ones). They expire after two minutes; each copy also refuses
 * a code it has already accepted.
 */

const AUTH_CODE_TTL_MS = 2 * 60_000;
const usedCodes = new Map<string, number>(); // code id -> expiry (ms)

function secret(): string {
  return process.env.SESSION_SECRET || "podbrew-session-secret";
}

function sign(payloadB64: string): string {
  return crypto.createHmac("sha256", secret()).update(payloadB64).digest("base64url");
}

export function createAuthCode(userId: string, now: number = Date.now()): string {
  const payload = { typ: "auth_code", sub: userId, exp: now + AUTH_CODE_TTL_MS, jti: crypto.randomBytes(16).toString("hex") };
  const payloadB64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${payloadB64}.${sign(payloadB64)}`;
}

/** Returns the user ID for a valid, unexpired, unused code; otherwise null. */
export function consumeAuthCode(code: string, now: number = Date.now()): string | null {
  try {
    const [payloadB64, sig] = String(code).split(".");
    if (!payloadB64 || !sig) return null;
    const expected = Buffer.from(sign(payloadB64));
    const given = Buffer.from(sig);
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString());
    if (payload.typ !== "auth_code" || typeof payload.sub !== "string" || typeof payload.jti !== "string") return null;
    if (typeof payload.exp !== "number" || now > payload.exp) return null;

    usedCodes.forEach((expiry, id) => { if (now > expiry) usedCodes.delete(id); });
    if (usedCodes.has(payload.jti)) return null;
    usedCodes.set(payload.jti, payload.exp);
    return payload.sub;
  } catch {
    return null;
  }
}

/** Test helper: behave like a freshly started server copy. */
export function forgetUsedAuthCodes(): void {
  usedCodes.clear();
}
