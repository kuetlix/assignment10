import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../AuthContext.jsx';
import ErrorDetails from '../components/ErrorDetails.jsx';

const EMPTY_FORM = { email: '', password: '' };

// One form with two modes: log in or create an account.
// The password only lives in this component's state while the user types:
// it is never stored, logged or put in a URL.
function LoginPage() {
  const { user, notice, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState('login');
  const [values, setValues] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // The page the visitor asked for before being sent here (see ProtectedRoute),
  // with its query string; '/' when they came to /login directly
  const from = location.state?.from ?? '/';

  // Already logged in (e.g. the user opened /login by hand)
  if (user) {
    return <Navigate to={from} replace />;
  }

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((previous) => ({ ...previous, [name]: value }));
  };

  const switchMode = () => {
    setMode((previous) => (previous === 'login' ? 'register' : 'login'));
    setError(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') {
        await login(values.email, values.password);
      } else {
        await register(values.email, values.password);
      }
      navigate(from, { replace: true });
    } catch (err) {
      // The server's own message: 401, 409, or 400 with details
      setError(err);
      setBusy(false);
    }
  };

  const isLogin = mode === 'login';

  return (
    <main className="page login-page">
      <header className="masthead">
        <h1>Bark &amp; Bloom</h1>
        <p>A small reading list, powered by our own REST API.</p>
      </header>

      <section className="panel login-panel">
        <h2>{isLogin ? 'Log in' : 'Create an account'}</h2>

        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}

        <form onSubmit={handleSubmit} className="login-form">
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              name="email"
              autoComplete="email"
              value={values.email}
              onChange={handleChange}
              required
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              type="password"
              name="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              value={values.password}
              onChange={handleChange}
              required
            />
          </label>
          {!isLogin && <small>At least 8 characters.</small>}

          <ErrorDetails error={error} />

          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
          </button>
        </form>

        <p className="login-switch">
          {isLogin ? 'No account yet?' : 'Already have an account?'}{' '}
          <button type="button" className="btn btn-ghost btn-small" onClick={switchMode}>
            {isLogin ? 'Create one' : 'Log in'}
          </button>
        </p>
      </section>
    </main>
  );
}

export default LoginPage;
