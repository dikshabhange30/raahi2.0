import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function PlatformStaffRoute({ children }) {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-old-paper flex items-center justify-center">
        <p className="font-display text-lg text-coffee-brown animate-pulse">
          Verifying authorization...
        </p>
      </div>
    );
  }

  const hasPlatformRole =
    isAuthenticated &&
    Array.isArray(user?.platform_roles) &&
    user.platform_roles.length > 0;

  if (!hasPlatformRole) {
    return <Navigate to="/" replace />;
  }

  return children;
}