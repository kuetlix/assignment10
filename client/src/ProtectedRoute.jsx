import { Navigate, useLocation } from 'react-router';
import { useAuth } from './AuthContext.jsx';

// Renders its children only when there is a session. A visitor without one
// is sent to /login, and the page they asked for travels along in the
// navigation state, so the login page can send them back afterwards.
function ProtectedRoute({ children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}

export default ProtectedRoute;
