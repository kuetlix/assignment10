import { useEffect, useState } from 'react';
import {
  addBook,
  deleteBook,
  getBook,
  getBooks,
  getStats,
  replaceBook,
  updateBook,
} from '../api/books.js';
import { addAuthor, deleteAuthor, getAuthors, updateAuthor } from '../api/authors.js';
import { useAuth } from '../AuthContext.jsx';
import AuthorPanel from '../components/AuthorPanel.jsx';
import ErrorDetails from '../components/ErrorDetails.jsx';
import Pager from '../components/Pager.jsx';
import BookEditor from '../components/BookEditor.jsx';
import FilterStrip from '../components/FilterStrip.jsx';
import ShelfStats from '../components/ShelfStats.jsx';
import ShelfTable from '../components/ShelfTable.jsx';

// Small pages so the page controls are easy to try with the seed data
const PAGE_SIZE = 5;

const START_FILTERS = {
  q: '',
  genre: '',
  read: '',
  author: '',
  sort: '',
  order: 'asc',
  page: 1,
  limit: PAGE_SIZE,
};

function BooksPage() {
  const { user, logout } = useAuth();
  const isAdmin = user.role === 'admin';
  const [filters, setFilters] = useState(START_FILTERS);
  const [books, setBooks] = useState([]);
  const [total, setTotal] = useState(0);
  const [listStatus, setListStatus] = useState('loading');
  const [listError, setListError] = useState('');
  const [listVersion, setListVersion] = useState(0);
  const [editingBook, setEditingBook] = useState(null);
  const [notice, setNotice] = useState(null);
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState('');
  const [statsVersion, setStatsVersion] = useState(0);
  const [authors, setAuthors] = useState([]);
  const [authorsError, setAuthorsError] = useState('');
  const [authorsVersion, setAuthorsVersion] = useState(0);

  // Ask the server for a new list whenever a filter changes.
  useEffect(() => {
    const controller = new AbortController();

    // A short pause so typing in the search box does not send one request per key.
    const timer = setTimeout(async () => {
      setListStatus('loading');
      try {
        const data = await getBooks(filters, controller.signal);

        // The page is past the end (e.g. its last book was deleted elsewhere):
        // go to the last page that still has books instead of showing nothing.
        const lastPage = Math.max(1, Math.ceil(data.total / filters.limit));
        if (filters.page > lastPage) {
          setFilters((previous) => ({ ...previous, page: lastPage }));
          return;
        }

        setBooks(data.books);
        setTotal(data.total);
        setListStatus('ready');
      } catch (err) {
        // The request was cancelled because newer filters arrived: ignore it.
        if (err.name === 'AbortError') {
          return;
        }
        setListError(err.message);
        setListStatus('error');
      }
    }, 250);

    // Cleanup runs before the next request: the old response can never win.
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters, listVersion]);

  // Statistics come from the server and are fetched again after every change.
  useEffect(() => {
    const controller = new AbortController();

    getStats(controller.signal)
      .then((data) => {
        setStats(data);
        setStatsError('');
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setStatsError(err.message);
        }
      });

    return () => controller.abort();
  }, [statsVersion]);

  // Authors for the select boxes; loaded again after an author is added or deleted.
  useEffect(() => {
    const controller = new AbortController();

    getAuthors(controller.signal)
      .then((data) => {
        setAuthors(data);
        setAuthorsError('');
      })
      .catch((err) => {
        if (err.name !== 'AbortError') {
          setAuthorsError(err.message);
        }
      });

    return () => controller.abort();
  }, [authorsVersion]);

  // A new filter or sort starts again at page 1
  const changeFilter = (name, value) => {
    setFilters((previous) => ({ ...previous, [name]: value, page: 1 }));
  };

  const changePage = (page) => {
    setFilters((previous) => ({ ...previous, page }));
  };

  const reloadList = () => setListVersion((version) => version + 1);

  // After the server confirms a change: refresh the list (filters may now
  // exclude or reorder the book) and the statistics.
  const afterChange = () => {
    reloadList();
    setStatsVersion((version) => version + 1);
  };

  // Fetch the latest copy of the book from the server before editing it.
  const startEditing = async (id) => {
    setNotice(null);
    try {
      setEditingBook(await getBook(id));
    } catch (err) {
      setNotice(err);
    }
  };

  // Called by the form. The screen only changes after the server confirms.
  const saveBook = async (payload) => {
    if (editingBook) {
      const saved = await replaceBook(editingBook.id, payload);
      setBooks((previous) => previous.map((book) => (book.id === saved.id ? saved : book)));
      setEditingBook(null);
    } else {
      // The new book's place depends on sort and paging, so the list is
      // simply requested again by afterChange() below.
      await addBook(payload);
    }
    afterChange();
  };

  // Toggle read / set rating (PATCH sends only the changed fields).
  const patchBook = async (id, changes) => {
    setNotice(null);
    try {
      const saved = await updateBook(id, changes);
      setBooks((previous) => previous.map((book) => (book.id === saved.id ? saved : book)));
      afterChange();
    } catch (err) {
      setNotice(err);
    }
  };

  // Author changes: the list is reloaded only after the server confirms.
  // Errors (409 duplicate, 409 author still has books) go back to the panel.
  const saveAuthor = async (author) => {
    await addAuthor(author);
    setAuthorsVersion((version) => version + 1);
  };

  // Admin only on the server. The buttons are hidden for other users, but if
  // the request is sent anyway the server's 403 message is shown.
  const changeAuthor = async (id, changes) => {
    await updateAuthor(id, changes);
    setAuthorsVersion((version) => version + 1);
    reloadList(); // book rows show the author's name
  };

  const removeAuthor = async (id) => {
    await deleteAuthor(id);
    setAuthorsVersion((version) => version + 1);
    // Do not keep filtering by an author that no longer exists
    setFilters((previous) => (previous.author === id ? { ...previous, author: '' } : previous));
  };

  const removeBook = async (id) => {
    setNotice(null);
    // Deleting the only book on a page after the first: go back one page
    const wasLastOnPage = books.length === 1 && filters.page > 1;
    try {
      await deleteBook(id);
      setBooks((previous) => previous.filter((book) => book.id !== id));
      if (editingBook?.id === id) {
        setEditingBook(null);
      }
      if (wasLastOnPage) {
        changePage(filters.page - 1); // the new page is loaded by the effect
      }
      afterChange();
    } catch (err) {
      setNotice(err);
    }
  };

  return (
    <main className="page">
      <header className="masthead masthead-row">
        <div>
          <h1>Bark &amp; Bloom</h1>
          <p>A small reading list, powered by our own REST API.</p>
        </div>
        <div className="session-box">
          <span>
            Signed in as <strong>{user.email}</strong>{' '}
            <span className={`role-badge role-${user.role}`}>{user.role}</span>
          </span>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => logout()}>
            Log out
          </button>
        </div>
      </header>

      <div className="top-row">
        <BookEditor
          key={editingBook ? `edit-${editingBook.id}` : 'new'}
          book={editingBook}
          authors={authors}
          onSave={saveBook}
          onCancel={() => setEditingBook(null)}
        />
        <ShelfStats stats={stats} error={statsError} />
      </div>

      <AuthorPanel
        authors={authors}
        canManage={isAdmin}
        onAdd={saveAuthor}
        onUpdate={changeAuthor}
        onDelete={removeAuthor}
      />

      {authorsError && (
        <p className="notice" role="alert">
          Could not load authors: {authorsError}
        </p>
      )}

      {notice && (
        <div className="notice">
          <ErrorDetails error={notice} />
          <button type="button" className="notice-close" onClick={() => setNotice(null)}>
            ×
          </button>
        </div>
      )}

      <FilterStrip
        filters={filters}
        authors={authors}
        onChange={changeFilter}
        onReset={() => setFilters(START_FILTERS)}
      />

      <ShelfTable
        books={books}
        total={total}
        status={listStatus}
        error={listError}
        onRetry={reloadList}
        onEdit={startEditing}
        onPatch={patchBook}
        onDelete={removeBook}
      />

      <Pager
        page={filters.page}
        pageSize={filters.limit}
        total={total}
        onChange={changePage}
      />
    </main>
  );
}

export default BooksPage;
