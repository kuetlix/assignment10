import express from 'express';
import { Book, GENRES } from '../models/Book.js';
import { Author } from '../models/Author.js';
import { handleDbError, isValidId, sendInvalidId } from '../errors.js';

export const booksRouter = express.Router();

const SORT_FIELDS = ['title', 'year', 'rating', 'createdAt'];
const ORDERS = ['asc', 'desc'];
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 10;

// Same rules as the unique index: compare strings without case
const CASE_INSENSITIVE = { locale: 'en', strength: 2 };

// Fields a client may set. Anything else (id, _id, createdAt, ...) is ignored.
const BOOK_FIELDS = ['title', 'author', 'year', 'genre', 'read', 'rating', 'tags'];

// What PUT uses for an optional field that was left out of the body
const PUT_DEFAULTS = { genre: 'other', read: false, rating: null, tags: [] };

// Copies only the allowed fields that are present in the body
function pickBookFields(body) {
  const fields = {};
  for (const key of BOOK_FIELDS) {
    if (body && Object.hasOwn(body, key)) {
      fields[key] = body[key];
    }
  }
  return fields;
}

// MongoDB does not check that a reference points to a real document,
// so the route checks it. Returns an error message, or null when fine.
// A missing author is left to the schema's `required` rule.
async function findAuthorProblem(author) {
  if (author === undefined || author === null) return null;
  if (!isValidId(author)) return 'author must be a valid author id';
  const exists = await Author.exists({ _id: author });
  return exists ? null : 'author does not exist';
}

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

// Create a book from a complete body.
// A duplicate title + author is rejected by the unique index (409).
booksRouter.post('/', async (req, res, next) => {
  const fields = pickBookFields(req.body);
  try {
    const authorProblem = await findAuthorProblem(fields.author);
    if (authorProblem) return res.status(400).json({ error: authorProblem });

    const book = new Book(fields);
    await book.save();
    await book.populate('author', 'name');
    res.status(201).location(`/api/books/${book.id}`).json(book);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// Replace a book with a complete body: find -> change -> save().
// Optional fields that were left out go back to their defaults, and a
// missing required field (title, author, year) fails validation.
booksRouter.put('/:id', async (req, res, next) => {
  if (!isValidId(req.params.id)) return sendInvalidId(res);
  const fields = pickBookFields(req.body);
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ error: 'Book not found' });

    const authorProblem = await findAuthorProblem(fields.author);
    if (authorProblem) return res.status(400).json({ error: authorProblem });

    book.set({
      title: fields.title,
      author: fields.author,
      year: fields.year,
      ...PUT_DEFAULTS,
      ...fields,
    });
    await book.save(); // runs every validator on the whole book
    await book.populate('author', 'name');
    res.json(book);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// Change only the fields that were sent: find -> change -> save().
// save() validates the whole book, so the rating rule also works when
// only `read` or only `rating` is sent.
booksRouter.patch('/:id', async (req, res, next) => {
  if (!isValidId(req.params.id)) return sendInvalidId(res);
  const fields = pickBookFields(req.body);
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ error: 'Book not found' });

    const authorProblem = await findAuthorProblem(fields.author);
    if (authorProblem) return res.status(400).json({ error: authorProblem });

    book.set(fields);
    await book.save();
    await book.populate('author', 'name');
    res.json(book);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// Delete a book: 204 with no body, or 404 if it does not exist
booksRouter.delete('/:id', async (req, res, next) => {
  if (!isValidId(req.params.id)) return sendInvalidId(res);
  try {
    const deleted = await Book.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Book not found' });
    res.status(204).end();
  } catch (error) {
    handleDbError(error, res, next);
  }
});
