import express from 'express';
import { Book, GENRES } from '../models/Book.js';
import { handleDbError, isValidId, sendInvalidId } from '../errors.js';

export const booksRouter = express.Router();

const SORT_FIELDS = ['title', 'year', 'rating', 'createdAt'];
const ORDERS = ['asc', 'desc'];
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 10;

// Same rules as the unique index: compare strings without case
const CASE_INSENSITIVE = { locale: 'en', strength: 2 };

// Escapes characters that have a meaning in a regular expression,
// so a search for "c++" or "(" is taken literally.
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Turns the query string of GET /api/books into a Mongo filter and sort.
// Returns { errors } when a value is invalid or a parameter is repeated.
function parseListQuery(query) {
  const errors = [];

  // Express turns ?genre=a&genre=b into an array: that is not allowed
  for (const [key, value] of Object.entries(query)) {
    if (typeof value !== 'string') {
      errors.push(`${key} must be given only once`);
    }
  }
  if (errors.length > 0) return { errors };

  const {
    genre,
    read,
    author,
    tag,
    q,
    sort = 'createdAt',
    order = 'asc',
    limit = String(DEFAULT_LIMIT),
    page = '1',
  } = query;
  const filter = {};

  if (genre !== undefined) {
    if (GENRES.includes(genre)) filter.genre = genre;
    else errors.push('genre must be one of: ' + GENRES.join(', '));
  }

  if (read !== undefined) {
    if (read === 'true' || read === 'false') filter.read = read === 'true';
    else errors.push('read must be true or false');
  }

  if (author !== undefined) {
    if (isValidId(author)) filter.author = author;
    else errors.push('author must be a valid author id');
  }

  if (tag !== undefined) {
    // Tags are stored trimmed and in lower case
    const cleanTag = tag.trim().toLowerCase();
    if (cleanTag.length > 0) filter.tags = cleanTag;
    else errors.push('tag must not be empty');
  }

  if (q !== undefined && q.trim() !== '') {
    filter.title = { $regex: escapeRegex(q.trim()), $options: 'i' };
  }

  if (!SORT_FIELDS.includes(sort)) {
    errors.push('sort must be one of: ' + SORT_FIELDS.join(', '));
  }
  if (!ORDERS.includes(order)) {
    errors.push('order must be asc or desc');
  }

  // Only plain whole numbers like "10" are accepted (not "1.5", "-2" or "abc")
  const limitNumber = /^\d+$/.test(limit) ? Number(limit) : NaN;
  if (!(limitNumber >= 1 && limitNumber <= MAX_LIMIT)) {
    errors.push(`limit must be a whole number from 1 to ${MAX_LIMIT}`);
  }
  const pageNumber = /^\d+$/.test(page) ? Number(page) : NaN;
  if (!(pageNumber >= 1)) {
    errors.push('page must be a whole number from 1');
  }

  if (errors.length > 0) return { errors };

  const direction = order === 'desc' ? -1 : 1;
  // _id breaks ties, so books with the same value keep a stable order
  const sortSpec = { [sort]: direction, _id: direction };

  return {
    filter,
    sortSpec,
    limit: limitNumber,
    skip: (pageNumber - 1) * limitNumber,
  };
}

// List books with filters, search, sort and paging.
// The body is the requested page; the X-Total-Count header holds how many
// books match the same filter in total (before paging).
booksRouter.get('/', async (req, res, next) => {
  const parsed = parseListQuery(req.query);
  if (parsed.errors) {
    return res
      .status(400)
      .json({ error: 'Invalid query parameters', details: parsed.errors });
  }

  try {
    // Both queries are sent at the same time instead of one after the other
    const [books, total] = await Promise.all([
      Book.find(parsed.filter)
        .sort(parsed.sortSpec)
        .collation(CASE_INSENSITIVE)
        .skip(parsed.skip)
        .limit(parsed.limit)
        .populate('author', 'name'),
      Book.countDocuments(parsed.filter).collation(CASE_INSENSITIVE),
    ]);

    res.set('X-Total-Count', String(total));
    res.json(books);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// One book, with its author populated
booksRouter.get('/:id', async (req, res, next) => {
  if (!isValidId(req.params.id)) return sendInvalidId(res);
  try {
    const book = await Book.findById(req.params.id).populate('author', 'name');
    if (!book) return res.status(404).json({ error: 'Book not found' });
    res.json(book);
  } catch (error) {
    handleDbError(error, res, next);
  }
});
