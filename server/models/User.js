import mongoose from 'mongoose';
import { toJSONOptions } from './toJSON.js';

export const ROLES = ['user', 'admin'];

// A plausible email: something@something.something, no spaces.
// Deliberately simple: the only real proof of an address is a mail to it.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: [true, 'email is required'],
      trim: true,
      // Stored in lower case, so "Ada@X.com" and "ada@x.com" are one account
      lowercase: true,
      maxLength: [254, 'email must be at most 254 characters'],
      match: [EMAIL_PATTERN, 'email must be a valid email address'],
      // Unique index: a second account with the same email is rejected
      // by MongoDB with error code 11000 (answered as 409).
      unique: true,
    },
    passwordHash: {
      // Only the bcrypt hash is stored; there is no password field at all.
      type: String,
      required: true,
      // Left out of every query unless asked for with .select('+passwordHash')
      // (only the login route does that).
      select: false,
    },
    role: {
      type: String,
      enum: { values: ROLES, message: 'role must be user or admin' },
      default: 'user',
    },
  },
  {
    timestamps: true, // adds createdAt and updatedAt
    strict: true,
  },
);

userSchema.set('toJSON', toJSONOptions);

export const User = mongoose.model('User', userSchema);
