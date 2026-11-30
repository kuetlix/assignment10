// Fills the database with sample data: `npm run seed`
// Safe to run again and again: both collections are emptied first.
import mongoose from 'mongoose';
import { Author } from './models/Author.js';
import { Book } from './models/Book.js';

const MONGODB_URI =
  process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/readinglist';

const authors = [
  { name: 'Ursula K. Le Guin', born: 1929 },
  { name: 'Frank Herbert', born: 1920 },
  { name: 'Carl Sagan', born: 1934 },
  { name: 'Yuval Noah Harari', born: 1976 },
  { name: 'J.R.R. Tolkien', born: 1892 },
];

// `author` holds the author's name here; it is swapped for the
// author's ObjectId before the books are inserted.
const books = [
  {
    title: 'A Wizard of Earthsea',
    author: 'Ursula K. Le Guin',
    year: 1968,
    genre: 'fantasy',
    read: true,
    rating: 5,
    tags: ['magic', 'classic', 'coming-of-age'],
  },
  {
    title: 'The Left Hand of Darkness',
    author: 'Ursula K. Le Guin',
    year: 1969,
    genre: 'fiction',
    read: false,
    tags: ['sci-fi', 'classic'],
  },
  {
    title: 'Dune',
    author: 'Frank Herbert',
    year: 1965,
    genre: 'fiction',
    read: true,
    rating: 4,
    tags: ['sci-fi', 'desert', 'politics'],
  },
  {
    title: 'Dune Messiah',
    author: 'Frank Herbert',
    year: 1969,
    genre: 'fiction',
    read: false,
  },
  {
    title: 'Cosmos',
    author: 'Carl Sagan',
    year: 1980,
    genre: 'science',
    read: true,
    rating: 5,
    tags: ['space', 'astronomy'],
  },
  {
    title: 'Pale Blue Dot',
    author: 'Carl Sagan',
    year: 1994,
    genre: 'science',
    read: false,
  },
  {
    title: 'Sapiens',
    author: 'Yuval Noah Harari',
    year: 2011,
    genre: 'history',
    read: true,
    rating: 3,
    tags: ['humanity', 'evolution'],
  },
  {
    title: 'The Hobbit',
    author: 'J.R.R. Tolkien',
    year: 1937,
    genre: 'fantasy',
    read: true,
    tags: ['adventure', 'dragons'],
  },
  {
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
  await Book.init();

  // Books first, so no book is ever left pointing at a deleted author
  await Book.deleteMany({});
  await Author.deleteMany({});

  const createdAuthors = await Author.insertMany(authors);
  const idByName = new Map(createdAuthors.map((a) => [a.name, a._id]));

  const createdBooks = await Book.insertMany(
    books.map((book) => ({ ...book, author: idByName.get(book.author) })),
  );

  console.log(
    `Seeded ${createdAuthors.length} authors and ${createdBooks.length} books`,
  );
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
