import mongoose from 'mongoose';

// True only for an ObjectId or a 24-character hex string.
// mongoose.isValidObjectId is looser: it accepts anything Mongoose could
// cast to an ObjectId (e.g. a 12-byte Buffer). An id from a URL is always
// a string, so the strict check says exactly what we mean.
export function isValidId(id) {
  return mongoose.isObjectIdOrHexString(id);
}

// Answers 400 for an id that is not a valid ObjectId.
// A valid id that matches nothing is a 404 and is handled in the route.
export function sendInvalidId(res, what = 'id') {
  return res.status(400).json({ error: `Invalid ${what}` });
}

// Messages for the unique indexes, keyed by the first indexed field
const DUPLICATE_MESSAGES = {
  name: 'An author with this name already exists',
  title: 'A book with this title by this author already exists',
};

// Readable names for the types a field can fail to be cast to
const TYPE_NAMES = {
  Number: 'a number',
  Boolean: 'true or false',
  String: 'text',
  ObjectId: 'a valid id',
};

// One readable message for one failing field
function fieldMessage(fieldError) {
  if (fieldError instanceof mongoose.Error.CastError) {
    const type = TYPE_NAMES[fieldError.kind] ?? 'a valid value';
    return `${fieldError.path} must be ${type}`;
  }
  return fieldError.message;
}

// The one place where database errors become HTTP answers.
// Every route calls it from its catch block:
//   ValidationError       -> 400 with one message per failing field
//   CastError             -> 400 (a value of the wrong type)
//   duplicate key (11000) -> 409 (comes from a unique index)
// Anything else is a real server error and goes to the error middleware.
export function handleDbError(error, res, next) {
  if (error instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: Object.values(error.errors).map(fieldMessage),
    });
  }

  if (error instanceof mongoose.Error.CastError) {
    return res.status(400).json({ error: fieldMessage(error) });
  }

  if (error.code === 11000) {
    const field = Object.keys(error.keyPattern ?? {})[0];
    return res.status(409).json({
      error: DUPLICATE_MESSAGES[field] ?? 'Duplicate value',
    });
  }

  return next(error);
}
