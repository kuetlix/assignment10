import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { isValidId, sendUnauthorized } from '../errors.js';

// Reads "Authorization: Bearer <token>", verifies the token, loads the user
// and puts it on req.user.
//
// Everything that is the client's fault is a 401 with the same generic
// message (no header, wrong scheme, malformed, tampered or expired token,
// a user that no longer exists). Anything else, for example the database
// being down while the user is loaded, is passed on with next(err) and
// ends as a 500 in the error handler: it is not the client's fault.
export async function requireAuth(req, res, next) {
  const header = req.get('Authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return sendUnauthorized(res);
  }

  let payload;
  try {
    // The algorithm is pinned: a token that claims another algorithm
    // (for example "none") is rejected instead of being trusted.
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (error) {
    // TokenExpiredError and NotBeforeError are subclasses of JsonWebTokenError
    if (error instanceof jwt.JsonWebTokenError) {
      return sendUnauthorized(res);
    }
    return next(error);
  }

  if (!isValidId(payload.sub)) {
    return sendUnauthorized(res);
  }

  try {
    // A deleted account must not keep working with an old token
    const user = await User.findById(payload.sub);
    if (!user) return sendUnauthorized(res);
    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

// requireRole('admin') returns a middleware that lets the request through
// only when the logged-in user has one of the given roles.
// It must run after requireAuth (it reads req.user). The user is known,
// but not allowed: that is a 403, not a 401.
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res
        .status(403)
        .json({ error: 'You do not have permission to do this' });
    }
    next();
  };
}
