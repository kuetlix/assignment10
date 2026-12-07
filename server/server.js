import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { Author } from './models/Author.js';
import { Book, GENRES } from './models/Book.js';
import { User } from './models/User.js';
import { handleDbError, isValidId, sendUnauthorized } from './errors.js';
import { requestLogger } from './middleware/logger.js';
import { validateId } from './middleware/validateId.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { hashPassword, passwordProblem, verifyPassword } from './passwords.js';

// ---------------------------------------------------------------------------
// Configuration (from server/.env, loaded with `node --env-file=.env`)
// ---------------------------------------------------------------------------

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

// The secret that signs every token. There is deliberately no default:
// a guessable secret would let anyone create their own valid tokens.
const MIN_SECRET_LENGTH = 32;
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < MIN_SECRET_LENGTH) {
  console.error(
    `JWT_SECRET is missing or shorter than ${MIN_SECRET_LENGTH} characters.\n` +
      'Generate one with:\n' +
      `  node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"\n` +
      'and put it in server/.env (see server/.env.example).',
  );
  process.exit(1);
}

// How long a token stays valid, in the format of jsonwebtoken's expiresIn
// ("1h", "15m", "30s", ...). One hour unless the environment says otherwise.
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '1h';

const app = express();

// 1. Logger first, so every request is timed, even one that a later
//    middleware answers (a CORS preflight, malformed JSON, a 401).
app.use(requestLogger);

// 2. CORS, so the preflight (OPTIONS) is answered before anything else
//    could reject it.
app.use(
  cors({
    origin: CLIENT_ORIGIN,
    // Browsers hide most response headers from JavaScript unless listed here
    exposedHeaders: ['X-Total-Count', 'Location'],
  }),
);
// 3. Body parser
app.use(express.json());

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const SORT_FIELDS = ['title', 'year', 'rating', 'createdAt'];
const ORDERS = ['asc', 'desc'];
const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 10;

// Same rules as the unique index: compare strings without case
const CASE_INSENSITIVE = { locale: 'en', strength: 2 };

// Fields a client may set. Anything else (id, _id, createdAt, ...) is ignored.
const BOOK_FIELDS = ['title', 'author', 'year', 'genre', 'read', 'rating', 'tags'];
const AUTHOR_FIELDS = ['name', 'born'];

// What PUT uses for an optional field that was left out of the body
const PUT_DEFAULTS = { genre: 'other', read: false, rating: null, tags: [] };

// Copies only the allowed fields that are present in the body
function pickFields(body, allowed) {
  const fields = {};
  for (const key of allowed) {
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

// ---------------------------------------------------------------------------
// Authentication (public routes: registered before any requireAuth)
// ---------------------------------------------------------------------------

// Checks that email and password exist and are strings.
// Returns an error message, or null when both are fine.
function credentialsProblem(body) {
  const { email, password } = body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return 'email and password are required and must be strings';
  }
  return null;
}

// Create an account. Only email and password are read from the body:
// a "role" (or anything else) is ignored, so registration always makes
// a normal user. Administrators come only from `npm run seed-admin`.
app.post('/api/auth/register', async (req, res, next) => {
  const problem = credentialsProblem(req.body);
  if (problem) return res.status(400).json({ error: problem });

  const { email, password } = req.body;
  const weakPassword = passwordProblem(password);
  if (weakPassword) return res.status(400).json({ error: weakPassword });

  try {
    const passwordHash = await hashPassword(password);
    // No "find, then insert": two requests at the same moment could both
    // find nothing. The unique index decides, and a duplicate becomes 409.
    const user = await User.create({ email, passwordHash });
    res.status(201).location('/api/me').json(user);
  } catch (error) {
    handleDbError(error, res, next);
  }
});


// Signs a token for a user. The payload holds only what the server needs to
// decide: who (sub) and the role. No email, no hash: a JWT is only signed,
// not encrypted, so anyone holding it can read the payload.
function issueToken(user) {
  return jwt.sign({ role: user.role }, JWT_SECRET, {
    subject: String(user._id),
    algorithm: 'HS256',
    expiresIn: JWT_EXPIRES_IN,
  });
}

// The same answer for an unknown email and a wrong password
const LOGIN_FAILED = 'Invalid email or password';

// Check the credentials and issue a token.
app.post('/api/auth/login', async (req, res, next) => {
  const problem = credentialsProblem(req.body);
  if (problem) return res.status(400).json({ error: problem });

  const { password } = req.body;
  // Emails are stored trimmed and in lower case, so compare the same way
  const email = req.body.email.trim().toLowerCase();

  try {
    // The hash is excluded by default; this is the one query that asks for it
    const user = await User.findOne({ email }).select('+passwordHash');

    // bcrypt runs in both cases (see verifyPassword), so the timing is similar
    const valid = await verifyPassword(password, user?.passwordHash);
    if (!valid) return sendUnauthorized(res, LOGIN_FAILED);

    res.json({ token: issueToken(user), user });
  } catch (error) {
    next(error);
  }
});


// ---------------------------------------------------------------------------
// Everything below needs a valid token.
// requireAuth is applied to whole path prefixes, not to single routes, so a
// route added later under one of these prefixes is protected automatically.
// The public auth routes above are registered before these lines.
// ---------------------------------------------------------------------------

app.use('/api/me', requireAuth);
app.use('/api/books', requireAuth);
app.use('/api/stats', requireAuth);
app.use('/api/authors', requireAuth);

// The user the token belongs to (loaded by requireAuth)
app.get('/api/me', (req, res) => {
  res.json(req.user);
});

// ---------------------------------------------------------------------------
// Books
// ---------------------------------------------------------------------------

// Every query for one book includes the owner. A book of another user is
// therefore simply "not found": the client gets the same 404 as for an id
// that does not exist and cannot even learn that the book exists.
function ownBook(req) {
  return { _id: req.params.id, owner: req.user._id };
}

// List books with filters, search, sort and paging.
// The body is the requested page; the X-Total-Count header holds how many
// books match the same filter in total (before paging).
app.get('/api/books', async (req, res, next) => {
  const parsed = parseListQuery(req.query);
  if (parsed.errors) {
    return res
      .status(400)
      .json({ error: 'Invalid query parameters', details: parsed.errors });
  }

  try {
    // Both queries are sent at the same time instead of one after the other
    const [books, total] = await Promise.all([
      Book.find({ ...parsed.filter, owner: req.user._id })
        .sort(parsed.sortSpec)
        .collation(CASE_INSENSITIVE)
        .skip(parsed.skip)
        .limit(parsed.limit)
        .populate('author', 'name'),
      Book.countDocuments({ ...parsed.filter, owner: req.user._id }).collation(
        CASE_INSENSITIVE,
      ),
    ]);

    res.set('X-Total-Count', String(total));
    res.json(books);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// One book, with its author populated
app.get('/api/books/:id', validateId, async (req, res, next) => {
  try {
    const book = await Book.findOne(ownBook(req)).populate('author', 'name');
    if (!book) return res.status(404).json({ error: 'Book not found' });
    res.json(book);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// Create a book from a complete body.
// A duplicate title + author is rejected by the unique index (409).
app.post('/api/books', async (req, res, next) => {
  const fields = pickFields(req.body, BOOK_FIELDS);
  try {
    const authorProblem = await findAuthorProblem(fields.author);
    if (authorProblem) return res.status(400).json({ error: authorProblem });

    // The owner comes from the token. An "owner" in the body is not in
    // BOOK_FIELDS, so it was already dropped by pickFields.
    const book = new Book({ ...fields, owner: req.user._id });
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
app.put('/api/books/:id', validateId, async (req, res, next) => {
  const fields = pickFields(req.body, BOOK_FIELDS);
  try {
    const book = await Book.findOne(ownBook(req));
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
app.patch('/api/books/:id', validateId, async (req, res, next) => {
  const fields = pickFields(req.body, BOOK_FIELDS);
  try {
    const book = await Book.findOne(ownBook(req));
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
app.delete('/api/books/:id', validateId, async (req, res, next) => {
  try {
    const deleted = await Book.findOneAndDelete(ownBook(req));
    if (!deleted) return res.status(404).json({ error: 'Book not found' });
    res.status(204).end();
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// ---------------------------------------------------------------------------
// Statistics
// ---------------------------------------------------------------------------

// Statistics of the caller's own books, computed by MongoDB on every request.
// aggregate() does not cast like find() does, so the owner is matched with
// req.user._id, which is already an ObjectId.
// The aggregation pipeline does the counting inside the database, so the
// server does not have to load every book into JavaScript.
app.get('/api/stats', async (req, res, next) => {
  try {
    const [totals, genres] = await Promise.all([
      // One group for all of the caller's books
      Book.aggregate([
        { $match: { owner: req.user._id } },
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            read: { $sum: { $cond: ['$read', 1, 0] } },
            // $avg skips null values, so unrated books do not count
            averageRating: { $avg: '$rating' },
          },
        },
      ]),
      // One group per genre: only genres that have books appear
      Book.aggregate([
        { $match: { owner: req.user._id } },
        { $group: { _id: '$genre', count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

    // With no books at all, the first pipeline returns an empty array
    const { total = 0, read = 0, averageRating = null } = totals[0] ?? {};

    res.json({
      total,
      read,
      unread: total - read,
      // null when no book is rated, otherwise one decimal place
      averageRating:
        averageRating === null ? null : Math.round(averageRating * 10) / 10,
      byGenre: Object.fromEntries(genres.map((g) => [g._id, g.count])),
    });
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// ---------------------------------------------------------------------------
// Authors
// ---------------------------------------------------------------------------

// All authors, sorted by name
app.get('/api/authors', async (req, res, next) => {
  try {
    const authors = await Author.find().sort({ name: 1 });
    res.json(authors);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// One author
app.get('/api/authors/:id', validateId, async (req, res, next) => {
  try {
    const author = await Author.findById(req.params.id);
    if (!author) return res.status(404).json({ error: 'Author not found' });
    res.json(author);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// Create an author. A duplicate name is rejected by the unique index (409).
app.post('/api/authors', async (req, res, next) => {
  try {
    const author = await Author.create(pickFields(req.body, AUTHOR_FIELDS));
    res.status(201).location(`/api/authors/${author.id}`).json(author);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// Admin only. Change only the fields that were sent: find -> change -> save()
app.patch('/api/authors/:id', requireRole('admin'), validateId, async (req, res, next) => {
  try {
    const author = await Author.findById(req.params.id);
    if (!author) return res.status(404).json({ error: 'Author not found' });

    author.set(pickFields(req.body, AUTHOR_FIELDS));
    await author.save();
    res.json(author);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// Admin only. Delete an author who has no books.
// MongoDB does not protect references, so the check is done here.
app.delete('/api/authors/:id', requireRole('admin'), validateId, async (req, res, next) => {
  try {
    const author = await Author.findById(req.params.id);
    if (!author) return res.status(404).json({ error: 'Author not found' });

    // Books of ANY user count here: an author is shared by everybody
    const hasBooks = await Book.exists({ author: author._id });
    if (hasBooks) {
      return res
        .status(409)
        .json({ error: 'This author still has books; delete them first' });
    }

    await author.deleteOne();
    res.status(204).end();
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// ---------------------------------------------------------------------------
// Fallbacks
// ---------------------------------------------------------------------------

// Any /api request that matched no route above
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error-handling middleware: four parameters, registered after all routes
app.use((err, req, res, next) => {
  // express.json() could not parse the request body
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: `Malformed JSON in request body: ${err.message}` });
  }

  console.error('Unhandled error:', err);

  if (res.headersSent) {
    return next(err);
  }

  // No stack trace is sent to the client
  res.status(500).json({ error: 'Something went wrong' });
});

// Connects to MongoDB first and only then starts listening,
// so no request can arrive before the database is ready.
async function start() {
  try {
    // Fail fast (after 5 s) instead of the default 30 s when MongoDB is down
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    console.log('Connected to MongoDB');

    // Builds the indexes (the unique author name and the unique
    // owner + title + author of a book) before any request arrives.
    // syncIndexes also drops the old title + author index of assignment 10,
    // which would otherwise stop two users from owning the same book.
    await Author.init();
    await Book.syncIndexes();
    await User.init(); // the unique email index
  } catch (error) {
    console.error('Could not connect to MongoDB:', error.message);
    console.error('Is the database running? Try `docker compose up -d`.');
    process.exit(1);
  }

  app.listen(PORT, (error) => {
    if (error) {
      console.error('Could not start server:', error.message);
      process.exit(1);
    }
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

start();
