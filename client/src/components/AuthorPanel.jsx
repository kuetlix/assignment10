import { useState } from 'react';
import ErrorDetails from './ErrorDetails.jsx';

const EMPTY_FORM = { name: '', born: '' };

// born is optional: an empty box sends nothing (on create) or null (on edit)
function toAuthorBody(values, emptyBorn) {
  return {
    name: values.name,
    ...(values.born === '' ? emptyBorn : { born: Number(values.born) }),
  };
}

// A small form to add an author, and the list of authors.
// Every logged-in user may add authors. Only an administrator (canManage)
// sees the Edit and Delete buttons: this mirrors the server's rule, which
// answers 403 to anybody else. The parent does the requests; this component
// only shows what the server said.
function AuthorPanel({ authors, canManage, onAdd, onUpdate, onDelete }) {
  const [values, setValues] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editValues, setEditValues] = useState(EMPTY_FORM);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState(null);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((previous) => ({ ...previous, [name]: value }));
  };

  const handleEditChange = (event) => {
    const { name, value } = event.target;
    setEditValues((previous) => ({ ...previous, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onAdd(toAuthorBody(values, {}));
      setValues(EMPTY_FORM);
    } catch (err) {
      setError(err); // e.g. 409 "An author with this name already exists"
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (author) => {
    setError(null);
    setEditingId(author.id);
    setEditValues({ name: author.name, born: author.born ?? '' });
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();
    setBusyId(editingId);
    setError(null);
    try {
      await onUpdate(editingId, toAuthorBody(editValues, { born: null }));
      setEditingId(null);
    } catch (err) {
      setError(err); // e.g. 403 for a non-admin, 409 for a duplicate name
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (author) => {
    if (!window.confirm(`Delete ${author.name}?`)) {
      return;
    }
    setBusyId(author.id);
    setError(null);
    try {
      await onDelete(author.id);
    } catch (err) {
      setError(err); // e.g. 409 "This author still has books; delete them first"
    } finally {
      setBusyId(null);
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

      <ErrorDetails error={error} />

      <ul className="author-list">
        {authors.map((author) =>
          editingId === author.id ? (
            <li key={author.id}>
              <form className="author-edit" onSubmit={handleEditSubmit}>
                <input
                  name="name"
                  aria-label="Name"
                  value={editValues.name}
                  onChange={handleEditChange}
                  required
                />
                <input
                  type="number"
                  name="born"
                  aria-label="Born"
                  value={editValues.born}
                  onChange={handleEditChange}
                />
                <button type="submit" className="btn btn-small btn-primary" disabled={busyId === author.id}>
                  {busyId === author.id ? 'Saving…' : 'Save'}
                </button>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => setEditingId(null)}>
                  Cancel
                </button>
              </form>
            </li>
          ) : (
            <li key={author.id}>
              <span>
                {author.name}
                {author.born ? <small> ({author.born})</small> : null}
              </span>
              {canManage && (
                <span className="author-actions">
                  <button type="button" className="btn btn-small btn-ghost" onClick={() => startEditing(author)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className="btn btn-small btn-danger"
                    onClick={() => handleDelete(author)}
                    disabled={busyId === author.id}
                  >
                    {busyId === author.id ? 'Deleting…' : 'Delete'}
                  </button>
                </span>
              )}
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

export default AuthorPanel;
