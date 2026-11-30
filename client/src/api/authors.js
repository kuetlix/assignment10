// Author requests. Components import these functions
// and never build URLs or call fetch themselves.
import { request } from './request.js';

// All authors, sorted by name on the server
export function getAuthors(signal) {
  return request('/api/authors', { signal });
}

export function addAuthor(author) {
  return request('/api/authors', { method: 'POST', body: author });
}

export function updateAuthor(id, changes) {
  return request(`/api/authors/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes });
}

// The server answers 409 when the author still has books
export function deleteAuthor(id) {
  return request(`/api/authors/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
