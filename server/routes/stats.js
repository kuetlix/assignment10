import express from 'express';
import { Book } from '../models/Book.js';
import { handleDbError } from '../errors.js';

export const statsRouter = express.Router();

// Statistics, computed by MongoDB on every request (never stored).
// The aggregation pipeline does the counting inside the database, so the
// server does not have to load every book into JavaScript.
statsRouter.get('/', async (req, res, next) => {
  try {
    const [totals, genres] = await Promise.all([
      // One group for the whole collection
      Book.aggregate([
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
