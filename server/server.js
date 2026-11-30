import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';
import { authorsRouter } from './routes/authors.js';
import { booksRouter } from './routes/books.js';
import { getAllBooks } from './booksStore.js';

const PORT = process.env.PORT || 3000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

const app = express();

app.use(
  cors({
    origin: CLIENT_ORIGIN,
    // Browsers hide most response headers from JavaScript unless listed here
    exposedHeaders: ['X-Total-Count', 'Location'],
  }),
);
app.use(express.json());

app.use('/api/authors', authorsRouter);
app.use('/api/books', booksRouter);

// Statistics, computed from the current books on every request (never stored)
app.get('/api/stats', async (req, res) => {
  const books = await getAllBooks();

  const readCount = books.filter((book) => book.read).length;

  const ratings = books.filter((book) => book.rating !== null).map((book) => book.rating);
  const averageRating =
    ratings.length === 0
      ? null
      : Math.round((ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length) * 10) / 10;

  // Only genres that have at least one book appear in the result
  const byGenre = books.reduce(
    (counts, book) => ({ ...counts, [book.genre]: (counts[book.genre] ?? 0) + 1 }),
    {}
  );

  res.status(200).json({
    total: books.length,
    read: readCount,
    unread: books.length - readCount,
    averageRating,
    byGenre,
  });
});

// Test route: throws inside an async handler on purpose (documented in README).
// Express 5 passes the rejected promise to the error-handling middleware below.
app.get('/api/crash', async (req, res) => {
  await getAllBooks();
  throw new Error('Deliberate crash to test the error handler');
});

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
    // title + author of a book) before any request arrives
    await Author.init();
    await Book.init();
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
