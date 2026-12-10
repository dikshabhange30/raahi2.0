import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogIn, KeyRound } from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';

function extractError(err, fallback) {
  const detail = err.response?.data?.detail;
  if (Array.isArray(detail)) return detail[0]?.msg || fallback;
  return detail || fallback;
}

export default function LoginPage() {
  const navigate = useNavigate();
  const { setSessionTokens } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showResetOption, setShowResetOption] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) return;

    setLoading(true);
    setError('');
    try {
      const res = await apiClient.post('/auth/login', {
        email: trimmedEmail,
        password,
      });
      await setSessionTokens(res.data.access_token, res.data.refresh_token);
      navigate('/app');
    } catch (err) {
      const status = err.response?.status;
      const msg = extractError(
        err,
        'Could not sign in. Please try again.'
      );
      setError(msg);

      // Show Reset Password option below Sign In only on wrong password (401)
      if (status === 401) {
        setShowResetOption(true);
      } else {
        setShowResetOption(false);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="space-y-6">
        <div className="space-y-1.5 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
            Welcome Back
          </p>
          <h1 className="font-display text-3xl font-semibold text-deep-jamun">
            Sign in to Raahi
          </h1>
          <p className="text-sm text-coffee-brown">
            Enter your email and password to continue.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-terracotta bg-terracotta/10 p-3.5 text-xs leading-relaxed text-terracotta-dark">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <Input
            label="Email Address"
            type="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setShowResetOption(false);
            }}
          />

          <Input
            label="Password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          <Button
            type="submit"
            variant="primary"
            className="w-full py-2.5"
            disabled={loading}
          >
            <LogIn className="h-4 w-4" />
            {loading ? 'Signing in...' : 'Sign In'}
          </Button>

          {showResetOption && (
            <div className="pt-1 text-center">
              <Link
                to="/reset-password"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-terracotta hover:underline"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Forgot password? Reset using Email OTP
              </Link>
            </div>
          )}
        </form>

        <p className="text-center text-xs text-coffee-brown border-t border-sandstone pt-4">
          New to Raahi?{' '}
          <Link
            to="/register"
            className="font-semibold text-terracotta hover:underline"
          >
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}