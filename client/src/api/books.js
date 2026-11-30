// Book and statistics requests. Components import these functions
// and never build URLs or call fetch themselves.
import { request, requestWithHeaders, toQueryString } from './request.js';

export const GENRES = ['fiction', 'non-fiction', 'science', 'history', 'fantasy', 'other'];

// filters: { q, genre, read, author, tag, sort, order, page, limit }.
// Returns { books, total }: total is the number of matching books before
// paging, read from the X-Total-Count header.
export async function getBooks(filters = {}, signal) {
  const { data, headers } = await requestWithHeaders(
    `/api/books${toQueryString(filters)}`,
    { signal },
  );
  return { books: data, total: Number(headers.get('X-Total-Count') ?? data.length) };
}

export function getBook(id, signal) {
  return request(`/api/books/${encodeURIComponent(id)}`, { signal });
}

export function addBook(book) {
  return request('/api/books', { method: 'POST', body: book });
}

export function replaceBook(id, book) {
  return request(`/api/books/${encodeURIComponent(id)}`, { method: 'PUT', body: book });
}

export function updateBook(id, changes) {
  return request(`/api/books/${encodeURIComponent(id)}`, { method: 'PATCH', body: changes });
}

export function deleteBook(id) {
  return request(`/api/books/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function getStats(signal) {
  return request('/api/stats', { signal });
}
