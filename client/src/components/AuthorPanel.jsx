import { useState } from 'react';

const EMPTY_FORM = { name: '', born: '' };

// A small form to add an author, and the list of authors with a delete button.
// The parent does the requests; this component only shows what the server said.
function AuthorPanel({ authors, onAdd, onDelete }) {
  const [values, setValues] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState(null);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((previous) => ({ ...previous, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onAdd({
        name: values.name,
        // born is optional: an empty box sends nothing
        ...(values.born === '' ? {} : { born: Number(values.born) }),
      });
      setValues(EMPTY_FORM);
    } catch (err) {
      setError(err); // e.g. 409 "An author with this name already exists"
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (author) => {
    if (!window.confirm(`Delete ${author.name}?`)) {
      return;
    }
    setDeletingId(author.id);
    setError(null);
    try {
      await onDelete(author.id);
    } catch (err) {
      setError(err); // e.g. 409 "This author still has books; delete them first"
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="panel author-panel">
      <h2>Authors</h2>

      <form className="author-form" onSubmit={handleSubmit}>
        <label className="field field-grow">
          <span>Name</span>
          <input name="name" value={values.name} onChange={handleChange} required />
        </label>
        <label className="field">
          <span>Born</span>
          <input type="number" name="born" value={values.born} onChange={handleChange} />
        </label>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Adding…' : 'Add author'}
        </button>
      </form>

      {error && (
        <div className="form-error" role="alert">
          <p>{error.message}</p>
          {error.details?.length > 0 && (
            <ul>
              {error.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ul className="author-list">
        {authors.map((author) => (
          <li key={author.id}>
            <span>
              {author.name}
              {author.born ? <small> ({author.born})</small> : null}
            </span>
            <button
              type="button"
              className="btn btn-small btn-danger"
              onClick={() => handleDelete(author)}
              disabled={deletingId === author.id}
            >
              {deletingId === author.id ? 'Deleting…' : 'Delete'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default AuthorPanel;
