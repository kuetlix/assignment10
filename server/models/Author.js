import mongoose from 'mongoose';
import { toJSONOptions } from './toJSON.js';

const CURRENT_YEAR = new Date().getFullYear();

const authorSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'name is required'],
      trim: true,
      minLength: [1, 'name must be 1 to 100 characters'],
      maxLength: [100, 'name must be 1 to 100 characters'],
      // Builds a unique index: no two authors may share a name.
      // A duplicate is rejected by MongoDB with error code 11000.
      unique: true,
    },
    born: {
      type: Number,
      min: [1000, 'born must be between 1000 and ' + CURRENT_YEAR],
      max: [CURRENT_YEAR, 'born must be between 1000 and ' + CURRENT_YEAR],
      validate: {
        // born is optional, so a missing value is fine
        validator: (value) => value == null || Number.isInteger(value),
        message: 'born must be a whole number',
      },
    },
  },
  {
    timestamps: true, // adds createdAt and updatedAt
    strict: true, // unknown fields in a body are ignored
  },
);

authorSchema.set('toJSON', toJSONOptions);

export const Author = mongoose.model('Author', authorSchema);
