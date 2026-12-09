import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Mail, CheckCircle2, RotateCw, ArrowLeft, Clock } from 'lucide-react';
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

export default function RegisterPage() {
  const navigate = useNavigate();
  const { setSessionTokens } = useAuth();

  const [step, setStep] = useState('details'); // 'details' | 'otp'
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm_password: '',
    gender: 'male',
    city: '',
    preferred_language: '',
    bio: '',
  });

  const [otpCode, setOtpCode] = useState('');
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

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setFeedback({ type: '', text: '' });

    if (form.password !== form.confirm_password) {
      setFeedback({
        type: 'error',
        text: 'Passwords do not match.',
      });
      return;
    }

    if (form.password.length < 8) {
      setFeedback({
        type: 'error',
        text: 'Password must be at least 8 characters long.',
      });
      return;
    }

    setLoading(true);
    try {
      const res = await apiClient.post('/auth/otp/send', {
        email: form.email.trim(),
        purpose: 'register',
      });
      setForm((prev) => ({ ...prev, email: res.data.email }));
      setExpiresIn(res.data.expires_in_seconds || 600);
      setResendCooldown(res.data.resend_cooldown_seconds || 30);
      setDevOtp(res.data.dev_otp || '');
      setOtpCode('');
      setStep('otp');
      setFeedback({ type: 'success', text: res.data.message });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractError(err, 'Could not send verification OTP.'),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndRegister = async (e) => {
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
      const res = await apiClient.post('/auth/otp/register/verify', {
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
        confirm_password: form.confirm_password,
        gender: form.gender,
        city: form.city.trim(),
        preferred_language: form.preferred_language.trim(),
        bio: form.bio.trim() || null,
        otp_code: otpCode.trim(),
      });
      await setSessionTokens(res.data.access_token, res.data.refresh_token);
      navigate('/app');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: extractError(err, 'Registration failed. Please check your OTP.'),
      });
    } finally {
      setLoading(false);
    }
  };

  const handleChangeEmail = () => {
    setStep('details');
    setOtpCode('');
    setDevOtp('');
    setExpiresIn(0);
    setResendCooldown(0);
    setFeedback({ type: '', text: '' });
  };

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <Card className="space-y-6">
        <div className="space-y-1.5 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
            Join Raahi
          </p>
          <h1 className="font-display text-3xl font-semibold text-deep-jamun">
            {step === 'details' ? 'Create your account' : 'Verify your email'}
          </h1>
          <p className="text-sm text-coffee-brown">
            {step === 'details'
              ? 'One verified account lets you join circles and build communities.'
              : 'Enter the 6-digit OTP sent to your email to finish creating your account.'}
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

        {step === 'details' ? (
          <form onSubmit={handleRequestOtp} className="space-y-4">
            <Input
              label="Full Name"
              required
              minLength={2}
              placeholder="e.g. Aarav Kulkarni"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />

            <Input
              label="Email Address"
              type="email"
              required
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Password"
                type="password"
                required
                minLength={8}
                placeholder="Min 8 chars, A-z & 0-9"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <Input
                label="Confirm Password"
                type="password"
                required
                minLength={8}
                placeholder="Re-enter password"
                value={form.confirm_password}
                onChange={(e) =>
                  setForm({ ...form, confirm_password: e.target.value })
                }
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-deep-jamun">
                  Gender
                </label>
                <select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="non_binary">Non-binary</option>
                </select>
                <p className="text-[11px] text-coffee-brown">
                  Private by default; used only for community eligibility.
                </p>
              </div>

              <Input
                label="Current City"
                required
                placeholder="e.g. Pune"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
              />
            </div>

            <Input
              label="Preferred Language"
              required
              placeholder="e.g. Marathi, Hindi, English"
              value={form.preferred_language}
              onChange={(e) =>
                setForm({ ...form, preferred_language: e.target.value })
              }
            />

            <Button
              type="submit"
              variant="primary"
              className="w-full py-2.5"
              disabled={loading}
            >
              <Mail className="h-4 w-4" />
              {loading ? 'Sending OTP...' : 'Continue & Send Email OTP'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyAndRegister} className="space-y-4">
            {/* Active email pill with Change Email button */}
            <div className="flex items-center justify-between gap-2 rounded-lg border border-sandstone bg-old-paper/70 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <p className="text-coffee-brown">Verification code sent to</p>
                <p className="font-semibold text-deep-jamun truncate">
                  {form.email}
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
                onClick={() => handleRequestOtp()}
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
              <CheckCircle2 className="h-4 w-4" />
              {loading ? 'Creating Account...' : 'Verify OTP & Create Account'}
            </Button>
          </form>
        )}

        <p className="text-center text-xs text-coffee-brown border-t border-sandstone pt-4">
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-semibold text-terracotta hover:underline"
          >
            Sign in with OTP
          </Link>
        </p>
      </Card>
    </div>
  );
}