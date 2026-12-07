// Account and session requests. Components never call fetch themselves:
// they use AuthContext, which uses these functions.
import { request } from './request.js';

// Returns the new user (the server never sends the password hash)
export function register(email, password) {
  return request('/api/auth/register', { method: 'POST', body: { email, password } });
}

// Returns { token, user }
export function login(email, password) {
  return request('/api/auth/login', { method: 'POST', body: { email, password } });
}

// The user the current token belongs to
export function getMe(signal) {
  return request('/api/me', { signal });
}
