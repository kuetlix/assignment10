// Fills the database with sample data: `npm run seed`
// Safe to run again and again: books, authors and users are emptied first.
// Every seeded account gets the password from SEED_PASSWORD (server/.env),
// so no password is written in the source code.
import mongoose from 'mongoose';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';
import { User } from './models/User.js';
import { hashPassword, passwordProblem } from './passwords.js';

const SEED_PASSWORD = process.env.SEED_PASSWORD;
if (!SEED_PASSWORD || passwordProblem(SEED_PASSWORD)) {
  console.error(
    'SEED_PASSWORD is missing or not a valid password (8 characters to 72 bytes).\n' +
      'Set it in server/.env (see server/.env.example).',
  );
  process.exit(1);
}

const users = [
  { email: 'alice@example.com', role: 'user' },
  { email: 'bob@example.com', role: 'user' },
  { email: 'admin@example.com', role: 'admin' },
];

const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

const authors = [
  { name: 'Ursula K. Le Guin', born: 1929 },
  { name: 'Frank Herbert', born: 1920 },
  { name: 'Carl Sagan', born: 1934 },
  { name: 'Yuval Noah Harari', born: 1976 },
  { name: 'J.R.R. Tolkien', born: 1892 },
];

// `author` holds the author's name and `owner` the owner's email here;
// both are swapped for ObjectIds before the books are inserted.
const books = [
  // Alice's books
  {
    owner: 'alice@example.com',
    title: 'A Wizard of Earthsea',
    author: 'Ursula K. Le Guin',
    year: 1968,
    genre: 'fantasy',
    read: true,
    rating: 5,
    tags: ['magic', 'classic', 'coming-of-age'],
  },
  {
    owner: 'alice@example.com',
    title: 'The Left Hand of Darkness',
    author: 'Ursula K. Le Guin',
    year: 1969,
    genre: 'fiction',
    read: false,
    tags: ['sci-fi', 'classic'],
  },
  {
    owner: 'alice@example.com',
    title: 'Dune',
    author: 'Frank Herbert',
    year: 1965,
    genre: 'fiction',
    read: true,
    rating: 4,
    tags: ['sci-fi', 'desert', 'politics'],
  },
  {
    owner: 'alice@example.com',
    title: 'Dune Messiah',
    author: 'Frank Herbert',
    year: 1969,
    genre: 'fiction',
    read: false,
  },
  {
    owner: 'alice@example.com',
    title: 'Cosmos',
    author: 'Carl Sagan',
    year: 1980,
    genre: 'science',
    read: true,
    rating: 5,
    tags: ['space', 'astronomy'],
  },
  // Bob's books
  {
    owner: 'bob@example.com',
    title: 'Pale Blue Dot',
    author: 'Carl Sagan',
    year: 1994,
    genre: 'science',
    read: false,
  },
  {
    owner: 'bob@example.com',
    title: 'Sapiens',
    author: 'Yuval Noah Harari',
    year: 2011,
    genre: 'history',
    read: true,
    rating: 3,
    tags: ['humanity', 'evolution'],
  },
  {
    owner: 'bob@example.com',
    title: 'The Hobbit',
    author: 'J.R.R. Tolkien',
    year: 1937,
    genre: 'fantasy',
    read: true,
    tags: ['adventure', 'dragons'],
  },
  {
    owner: 'bob@example.com',
    title: 'The Fellowship of the Ring',
    author: 'J.R.R. Tolkien',
    year: 1954,
    genre: 'fantasy',
    read: false,
    tags: ['adventure', 'epic'],
  },
];

async function seed() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  await Author.init();
  await Book.syncIndexes();
  await User.init();

  // Books first, so no book is ever left pointing at a deleted author or user
  await Book.deleteMany({});
  await Author.deleteMany({});
  await User.deleteMany({});

  // One hash is enough: all seeded accounts share SEED_PASSWORD.
  // (bcrypt still adds its own random salt inside the hash.)
  const passwordHash = await hashPassword(SEED_PASSWORD);
  const createdUsers = await User.insertMany(
    users.map((user) => ({ ...user, passwordHash })),
  );
  const userIdByEmail = new Map(createdUsers.map((u) => [u.email, u._id]));

  const createdAuthors = await Author.insertMany(authors);
  const authorIdByName = new Map(createdAuthors.map((a) => [a.name, a._id]));

  const createdBooks = await Book.insertMany(
    books.map((book) => ({
      ...book,
      author: authorIdByName.get(book.author),
      owner: userIdByEmail.get(book.owner),
    })),
  );

  console.log(
    `Seeded ${createdUsers.length} users, ${createdAuthors.length} authors ` +
      `and ${createdBooks.length} books`,
  );
  console.log(`Accounts: ${users.map((u) => `${u.email} (${u.role})`).join(', ')}`);
  console.log('Their password is the SEED_PASSWORD from server/.env');
}

try {
  await seed();
} catch (error) {
  console.error('Seeding failed:', error.message);
  process.exitCode = 1;
} finally {
  // Always close the connection so the script can finish
  await mongoose.disconnect();
}
