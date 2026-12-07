import mongoose from 'mongoose';

// True only for an ObjectId or a 24-character hex string.
// mongoose.isValidObjectId is looser: it accepts anything Mongoose could
// cast to an ObjectId (e.g. a 12-byte Buffer). An id from a URL is always
// a string, so the strict check says exactly what we mean.
export function isValidId(id) {
  return mongoose.isObjectIdOrHexString(id);
}

// Answers 401. Every authentication failure uses this, so the client
// cannot tell the reasons apart. WWW-Authenticate tells the client which
// scheme the API expects (RFC 9110: a 401 must carry this header).
export function sendUnauthorized(res, message = 'Authentication required') {
  res.set('WWW-Authenticate', 'Bearer');
  return res.status(401).json({ error: message });
}

// Messages for the unique indexes, keyed by the first indexed field
const DUPLICATE_MESSAGES = {
  name: 'An author with this name already exists',
  owner: 'You already have a book with this title by this author',
  email: 'An account with this email already exists',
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
