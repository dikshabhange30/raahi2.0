import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, KeyRound, RotateCw, ArrowLeft, Clock } from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';

function formatCountdown(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function extractError(err, fallback) {
  const detail = err.response?.data?.detail;
  if (Array.isArray(detail)) return detail[0]?.msg || fallback;
  return detail || fallback;
}

export default function ResetPasswordPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState('email'); // 'email' | 'otp'
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [devOtp, setDevOtp] = useState('');

  const [expiresIn, setExpiresIn] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    if (step !== 'otp') return;
    const timer = setInterval(() => {
      setExpiresIn((prev) => (prev > 0 ? prev - 1 : 0));
      setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step]);

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) return;

    setLoading(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiClient.post('/auth/forgot-password/otp', {
        email: trimmedEmail,
      });
      setEmail(res.data.email);
      setExpiresIn(res.data.expires_in_seconds || 600);
      setResendCooldown(res.data.resend_cooldown_seconds || 30);
      setDevOtp(res.data.dev_otp || '');
      setOtpCode('');
      setStep('otp');
      setFeedback({ type: 'success', text: res.data.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractError(err, 'Could not send reset OTP. Please try again.'),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (expiresIn <= 0) {
      setFeedback({
        type: 'error',
        text: 'This OTP has expired. Please click Resend OTP.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'Passwords do not match.' });
      return;
    }

    setLoading(true);
    setFeedback({ type: '', text: '' });
    try {
      await apiClient.post('/auth/reset-password/otp', {
        email: email.trim(),
        otp_code: otpCode.trim(),
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setFeedback({
        type: 'success',
        text: 'Password reset! Redirecting to sign in...',
      });
      setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractError(err, 'Could not reset password. Please try again.'),
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <Card className="space-y-6">
        <div className="space-y-1.5 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
            Account Recovery
          </p>
          <h1 className="font-display text-3xl font-semibold text-deep-jamun">
            Reset Password
          </h1>
          <p className="text-sm text-coffee-brown">
            {step === 'email'
              ? 'Enter your registered email to receive a 6-digit reset OTP.'
              : 'Enter the 6-digit OTP and choose a new password.'}
          </p>
        </div>

        {feedback.text && (
          <div
            className={`rounded-xl border p-3.5 text-xs leading-relaxed ${
              feedback.type === 'error'
                ? 'border-terracotta bg-terracotta/10 text-terracotta-dark'
                : 'border-sage-olive/50 bg-sage-olive/15 text-deep-jamun'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {devOtp && step === 'otp' && (
          <div className="rounded-xl border border-muted-haldi bg-muted-haldi/25 p-3 text-xs text-deep-jamun text-center">
            Dev Mode OTP:{' '}
            <strong className="font-mono tracking-widest text-sm">
              {devOtp}
            </strong>
          </div>
        )}

        {step === 'email' ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <Input
              label="Email Address"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button
              type="submit"
              variant="primary"
              className="w-full py-2.5"
              disabled={loading}
            >
              <Mail className="h-4 w-4" />
              {loading ? 'Sending OTP...' : 'Send Reset OTP'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="flex items-center justify-between gap-2 rounded-lg border border-sandstone bg-old-paper/70 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="text-coffee-brown">OTP sent to</p>
                <p className="font-semibold text-deep-jamun truncate">
                  {email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('email');
                  setOtpCode('');
                  setFeedback({ type: '', text: '' });
                }}
                className="shrink-0 inline-flex items-center gap-1 font-semibold text-terracotta hover:underline cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Change email
              </button>
            </div>

            <Input
              label="6-Digit OTP"
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              placeholder="Enter 6-digit code"
              value={otpCode}
              onChange={(e) =>
                setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
              }
            />

            <div className="flex items-center justify-between text-xs">
              <span
                className={`inline-flex items-center gap-1.5 font-medium ${
                  expiresIn > 0 ? 'text-coffee-brown' : 'text-terracotta-dark'
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                {expiresIn > 0
                  ? `Valid for ${formatCountdown(expiresIn)}`
                  : 'OTP expired'}
              </span>

              <button
                type="button"
                disabled={resendCooldown > 0 || loading}
                onClick={() => handleSendOtp()}
                className={`inline-flex items-center gap-1 font-semibold ${
                  resendCooldown > 0 || loading
                    ? 'text-dusty-stone cursor-not-allowed'
                    : 'text-terracotta hover:underline cursor-pointer'
                }`}
              >
                <RotateCw className="h-3.5 w-3.5" />
                {resendCooldown > 0
                  ? `Resend in ${resendCooldown}s`
                  : 'Resend OTP'}
              </button>
            </div>

            <Input
              label="New Password"
              type="password"
              required
              minLength={8}
              placeholder="Min 8 chars, include letter & number"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />

            <Input
              label="Confirm New Password"
              type="password"
              required
              minLength={8}
              placeholder="Re-enter new password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />

            <Button
              type="submit"
              variant="primary"
              className="w-full py-2.5"
              disabled={loading || otpCode.length !== 6 || expiresIn <= 0}
            >
              <KeyRound className="h-4 w-4" />
              {loading ? 'Resetting...' : 'Reset Password'}
            </Button>
          </form>
        )}

        <p className="text-center text-xs text-coffee-brown border-t border-sandstone pt-4">
          Remembered your password?{' '}
          <Link
            to="/login"
            className="font-semibold text-terracotta hover:underline"
          >
            Back to Sign In
          </Link>
        </p>
      </Card>
    </div>
  );
}