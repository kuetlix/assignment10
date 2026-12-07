import { isValidId } from '../errors.js';

// Used on every route with an :id parameter, before the handler.
// A malformed id (not 24 hex characters) is a 400 and the handler never runs;
// a well-formed id that matches nothing is still the handler's 404.
export function validateId(req, res, next) {
  if (!isValidId(req.params.id)) {
    return res.status(400).json({ error: 'Invalid id' });
  }
  next();
}
