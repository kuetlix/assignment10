// Shared request helper used by books.js, authors.js and auth.js.
// It is the only place in the client that calls fetch.

const API_URL = import.meta.env.VITE_API_URL;

if (!API_URL) {
  console.error('VITE_API_URL is not set. Copy client/.env.example to client/.env.');
}

// The token of the current session, kept here so every request can send it.
// AuthContext sets it (also before the first request after a page reload).
let authToken = null;

export function setAuthToken(token) {
  authToken = token;
}

// Called when the API answers 401 to a request that carried a token:
// the token has expired or is no longer accepted. AuthContext registers a
// handler that logs out and sends the user to the login page.
let unauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

// An error answered by the server: keeps the status code and,
// for a 400 validation failure, the list of field messages.
export class ApiError extends Error {
  constructor(message, status, details = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

// Sends a request and returns { data, headers }.
// Use this when a response header is needed (e.g. X-Total-Count).
export async function requestWithHeaders(path, { method = 'GET', body, signal } = {}) {
  const options = { method, signal, headers: {} };

  // Only requests that carry a body say what that body is.
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  // Remember whether this request carried a token: a 401 to a login attempt
  // (no token) is a wrong password, not an expired session.
  const sentToken = authToken !== null;
  if (sentToken) {
    options.headers.Authorization = `Bearer ${authToken}`;
  }

  const response = await fetch(`${API_URL}${path}`, options);

  if (response.status === 401 && sentToken && unauthorizedHandler) {
    unauthorizedHandler();
  }

  // 204 No Content has no body to read.
  const data = response.status === 204 ? null : await response.json().catch(() => null);

  // Turn the server's { error, details } into an ApiError.
  if (!response.ok) {
    throw new ApiError(
      data?.error ?? `Request failed with status ${response.status}`,
      response.status,
      Array.isArray(data?.details) ? data.details : [],
    );
  }

  return { data, headers: response.headers };
}

// Sends a request and returns only the body.
export async function request(path, options) {
  const { data } = await requestWithHeaders(path, options);
  return data;
}

// Builds "?a=1&b=2" from an object, leaving out empty values.
export function toQueryString(params = {}) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, value);
    }
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}
