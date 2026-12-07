import mongoose from 'mongoose';
import { toJSONOptions } from './toJSON.js';

const CURRENT_YEAR = new Date().getFullYear();

export const GENRES = [
  'fiction',
  'non-fiction',
  'science',
  'history',
  'fantasy',
  'other',
];

const MAX_TAGS = 5;

const bookSchema = new mongoose.Schema(
  {
    owner: {
      // The user this book belongs to. Always set by the server from the
      // token (req.user), never taken from a request body.
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'owner is required'],
    },
    title: {
      type: String,
      required: [true, 'title is required'],
      trim: true,
      minLength: [1, 'title must be 1 to 100 characters'],
      maxLength: [100, 'title must be 1 to 100 characters'],
    },
    author: {
      // Reference: only the author's ObjectId is stored in the book.
      // populate('author') replaces it with the author document.
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Author',
      required: [true, 'author is required'],
    },
    year: {
      type: Number,
      required: [true, 'year is required'],
      min: [1000, 'year must be between 1000 and ' + CURRENT_YEAR],
      max: [CURRENT_YEAR, 'year must be between 1000 and ' + CURRENT_YEAR],
      validate: {
        validator: Number.isInteger,
        message: 'year must be a whole number',
      },
    },
    genre: {
      type: String,
      enum: {
        values: GENRES,
        message: 'genre must be one of: ' + GENRES.join(', '),
      },
      default: 'other',
    },
    read: {
      type: Boolean,
      default: false,
    },
    rating: {
      type: Number,
      default: null,
      min: [1, 'rating must be between 1 and 5'],
      max: [5, 'rating must be between 1 and 5'],
      validate: [
        {
          validator: (value) => value === null || Number.isInteger(value),
          message: 'rating must be a whole number',
        },
        {
          // `this` is the whole document, so the rule also works when only
          // `read` or only `rating` was changed (find -> change -> save()).
          validator: function (value) {
            return value === null || this.read === true;
          },
          message: 'rating is only allowed when read is true',
        },
      ],
    },
    tags: {
      // Embedded: the tags are stored inside the book document itself.
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
          minLength: [1, 'each tag must be 1 to 20 characters'],
          maxLength: [20, 'each tag must be 1 to 20 characters'],
        },
      ],
      validate: {
        validator: (tags) => tags.length <= MAX_TAGS,
        message: 'a book can have at most ' + MAX_TAGS + ' tags',
      },
    },
  },
  {
    timestamps: true, // adds createdAt and updatedAt
    strict: true, // unknown fields in a body are ignored
  },
);

// The same user may not have two books with the same title and author,
// but two different users may each have that book: the owner is part of
// the unique index. The collation with strength 2 compares strings without
// case, so "Dune" and "dune" by the same author count as duplicates.
// A duplicate is rejected by MongoDB with error code 11000.
bookSchema.index(
  { owner: 1, title: 1, author: 1 },
  { unique: true, collation: { locale: 'en', strength: 2 } },
);

bookSchema.set('toJSON', toJSONOptions);

export const Book = mongoose.model('Book', bookSchema);
