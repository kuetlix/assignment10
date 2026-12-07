import bcrypt from 'bcrypt';

// Work factor: every +1 doubles the time a hash takes.
// 12 is slow enough to hurt an attacker who guesses passwords offline,
// and still fast enough (a few hundred ms) for one login.
export const BCRYPT_COST = 12;

export const MIN_PASSWORD_LENGTH = 8;

// bcrypt only uses the first 72 BYTES of its input and silently ignores the
// rest. The limit is in bytes, not characters: "ş" or "€" take 2 or 3 bytes
// in UTF-8, so a 30-character Turkish password may already be 45 bytes.
export const MAX_PASSWORD_BYTES = 72;

// Returns an error message, or null when the password is acceptable.
export function passwordProblem(password) {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    return `password must be at most ${MAX_PASSWORD_BYTES} bytes`;
  }
  return null;
}

// Always awaited: bcrypt.hash returns a promise, and without `await` the
// promise object itself (not the hash) would be stored.
export function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}
