import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, KeyRound, RotateCw, ArrowLeft, Clock } from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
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

export default function LoginPage() {
  const navigate = useNavigate();
  const { setSessionTokens } = useAuth();

  const [step, setStep] = useState('email'); // 'email' | 'otp'
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [devOtp, setDevOtp] = useState('');

  const [expiresIn, setExpiresIn] = useState(0);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  // Live 1-second timer for 10-minute OTP expiry and 30-second resend cooldown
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
      const res = await apiClient.post('/auth/otp/send', {
        email: trimmedEmail,
        purpose: 'login',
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
        text: extractError(err, 'Could not send OTP. Please try again.'),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (expiresIn <= 0) {
      setFeedback({
        type: 'error',
        text: 'This OTP has expired. Please click Resend OTP.',
      });
      return;
    }

    setLoading(true);
    setFeedback({ type: '', text: '' });
    try {
      const res = await apiClient.post('/auth/otp/login/verify', {
        email: email.trim(),
        otp_code: otpCode.trim(),
      });
      await setSessionTokens(res.data.access_token, res.data.refresh_token);
      navigate('/app');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractError(err, 'OTP verification failed.'),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleChangeEmail = () => {
    setStep('email');
    setOtpCode('');
    setDevOtp('');
    setExpiresIn(0);
    setResendCooldown(0);
    setFeedback({ type: '', text: '' });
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
            {step === 'email'
              ? 'We will email you a 6-digit OTP valid for 10 minutes.'
              : 'Enter the 6-digit verification code sent to your inbox.'}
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
            Dev Mode OTP (SMTP disabled):{' '}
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
              {loading ? 'Sending OTP...' : 'Send 6-Digit OTP'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            {/* Active email pill with Change Email button */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-sandstone bg-old-paper/70 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="text-coffee-brown">Code sent to</p>
                <p className="font-semibold text-deep-jamun truncate">
                  {email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleChangeEmail}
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

            {/* 10-minute validity countdown */}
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

            <Button
              type="submit"
              variant="primary"
              className="w-full py-2.5"
              disabled={loading || otpCode.length !== 6 || expiresIn <= 0}
            >
              <KeyRound className="h-4 w-4" />
              {loading ? 'Verifying...' : 'Verify OTP & Sign In'}
            </Button>
          </form>
        )}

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