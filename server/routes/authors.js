import express from 'express';
import { Author } from '../models/Author.js';
import { Book } from '../models/Book.js';
import { handleDbError, isValidId, sendInvalidId } from '../errors.js';

export const authorsRouter = express.Router();

// Fields a client may set. Anything else (id, _id, createdAt, ...) is ignored.
const AUTHOR_FIELDS = ['name', 'born'];

// Copies only the allowed fields that are present in the body
function pickAuthorFields(body) {
  const fields = {};
  for (const key of AUTHOR_FIELDS) {
    if (body && Object.hasOwn(body, key)) {
      fields[key] = body[key];
    }
  }
  return fields;
}

// All authors, sorted by name
authorsRouter.get('/', async (req, res, next) => {
  try {
    const authors = await Author.find().sort({ name: 1 });
    res.json(authors);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// One author
authorsRouter.get('/:id', async (req, res, next) => {
  if (!isValidId(req.params.id)) return sendInvalidId(res);
  try {
    const author = await Author.findById(req.params.id);
    if (!author) return res.status(404).json({ error: 'Author not found' });
    res.json(author);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// Create an author. A duplicate name is rejected by the unique index (409).
authorsRouter.post('/', async (req, res, next) => {
  try {
    const author = await Author.create(pickAuthorFields(req.body));
    res.status(201).location(`/api/authors/${author.id}`).json(author);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// Change only the fields that were sent: find -> change -> save()
authorsRouter.patch('/:id', async (req, res, next) => {
  if (!isValidId(req.params.id)) return sendInvalidId(res);
  try {
    const author = await Author.findById(req.params.id);
    if (!author) return res.status(404).json({ error: 'Author not found' });

    author.set(pickAuthorFields(req.body));
    await author.save();
    res.json(author);
  } catch (error) {
    handleDbError(error, res, next);
  }
});

// Delete an author who has no books.
// MongoDB does not protect references, so the check is done here.
authorsRouter.delete('/:id', async (req, res, next) => {
  if (!isValidId(req.params.id)) return sendInvalidId(res);
  try {
    const author = await Author.findById(req.params.id);
    if (!author) return res.status(404).json({ error: 'Author not found' });

    const hasBooks = await Book.exists({ author: author._id });
    if (hasBooks) {
      return res
        .status(409)
        .json({ error: 'This author still has books; delete them first' });
    }

    await author.deleteOne();
    res.status(204).end();
  } catch (error) {
    handleDbError(error, res, next);
  }
});
