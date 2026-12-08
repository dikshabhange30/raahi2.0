import { useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';

export default function ResetPasswordPage() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [step, setStep] = useState('request'); // 'request' | 'confirm'

  const handleRequestToken = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const res = await apiClient.post('/auth/forgot-password', { email });
      setMessage(res.data.message);
      if (res.data.dev_reset_token) {
        setToken(res.data.dev_reset_token);
      }
      setStep('confirm');
    } catch (err) {
      setError(err.response?.data?.detail || 'Could not process request.');
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    try {
      const res = await apiClient.post('/auth/reset-password', {
        token,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setMessage(res.data.message);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(Array.isArray(detail) ? detail[0]?.msg : detail || 'Reset failed.');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Card className="space-y-5">
        <h1 className="font-display text-2xl font-semibold text-deep-jamun">
          Reset Password
        </h1>

        {message && (
          <div className="rounded-lg border border-sage-olive/50 bg-sage-olive/15 p-3 text-xs text-deep-jamun">
            {message}
          </div>
        )}
        {error && (
          <div className="rounded-lg border border-terracotta bg-terracotta/10 p-3 text-xs text-terracotta-dark">
            {error}
          </div>
        )}

        {step === 'request' ? (
          <form onSubmit={handleRequestToken} className="space-y-4">
            <Input
              id="reset-email"
              type="email"
              label="Account Email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Button type="submit" variant="primary" className="w-full">
              Send Reset Token
            </Button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <Input
              id="reset-token"
              label="Reset Token"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              required
            />
            <Input
              id="new-password"
              type="password"
              label="New Password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <Input
              id="confirm-new-password"
              type="password"
              label="Confirm New Password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
            />
            <Button type="submit" variant="primary" className="w-full">
              Update Password
            </Button>
          </form>
        )}

        <p className="text-center text-xs text-coffee-brown">
          <Link to="/login" className="text-terracotta hover:underline">
            Back to Log in
          </Link>
        </p>
      </Card>
    </div>
  );
}