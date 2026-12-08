import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';

export default function RegisterPage() {
  const navigate = useNavigate();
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
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [registeredData, setRegisteredData] = useState(null);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const payload = {
        ...form,
        bio: form.bio.trim() ? form.bio.trim() : null,
      };
      const res = await apiClient.post('/auth/register', payload);
      setRegisteredData(res.data);
    } catch (err) {
      const detail = err.response?.data?.detail;
      if (Array.isArray(detail)) {
        setError(detail[0]?.msg || 'Please check your input fields.');
      } else {
        setError(detail || 'Registration failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDevVerify = async () => {
    if (!registeredData?.dev_verification_token) return;
    setVerifying(true);
    try {
      await apiClient.post('/auth/verify-email', {
        token: registeredData.dev_verification_token,
      });
      setVerified(true);
    } catch (err) {
      setError(err.response?.data?.detail || 'Verification failed.');
    } finally {
      setVerifying(false);
    }
  };

  if (registeredData) {
    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <Card className="space-y-5">
          <div className="flex items-center gap-2.5 text-sage-olive">
            <CheckCircle2 className="h-6 w-6" />
            <h1 className="font-display text-2xl font-semibold text-deep-jamun">
              Welcome to Raahi
            </h1>
          </div>

          <p className="text-sm text-coffee-brown leading-relaxed">
            Your account for <strong className="text-deep-jamun">{registeredData.email}</strong> has
            been created. Please verify your email before joining or creating communities.
          </p>

          {registeredData.dev_verification_token && !verified && (
            <div className="rounded-lg border border-muted-haldi bg-muted-haldi/20 p-4 space-y-3">
              <p className="text-xs font-medium text-deep-jamun">
                Development Mode: Click below to verify your email immediately.
              </p>
              <Button
                variant="sage"
                onClick={handleDevVerify}
                disabled={verifying}
                className="w-full"
              >
                {verifying ? 'Verifying...' : 'Verify Email Now'}
              </Button>
            </div>
          )}

          {verified && (
            <div className="rounded-lg border border-sage-olive/40 bg-sage-olive/15 p-3 text-xs font-medium text-deep-jamun">
              Email verified! You can now sign in with full access.
            </div>
          )}

          <Button
            variant="primary"
            className="w-full"
            onClick={() => navigate('/login')}
          >
            Continue to Log in
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <Card className="space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-3xl font-semibold text-deep-jamun">
            Join Raahi
          </h1>
          <p className="text-sm text-coffee-brown">
            One account lets you discover local circles and start your own communities.
          </p>
        </div>

        {error && (
          <div className="rounded-lg border border-terracotta bg-terracotta/10 p-3 text-sm text-terracotta-dark">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            id="full_name"
            name="full_name"
            label="Full Name"
            placeholder="e.g. Aarav Kulkarni"
            value={form.full_name}
            onChange={handleChange}
            required
          />

          <Input
            id="email"
            name="email"
            type="email"
            label="Email Address"
            placeholder="you@example.com"
            value={form.email}
            onChange={handleChange}
            required
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="password"
              name="password"
              type="password"
              label="Password"
              placeholder="Min 8 chars, letters & numbers"
              value={form.password}
              onChange={handleChange}
              required
            />
            <Input
              id="confirm_password"
              name="confirm_password"
              type="password"
              label="Confirm Password"
              placeholder="Re-enter password"
              value={form.confirm_password}
              onChange={handleChange}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gender"
              className="block text-sm font-medium text-deep-jamun"
            >
              Gender
            </label>
            <select
              id="gender"
              name="gender"
              value={form.gender}
              onChange={handleChange}
              className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/25"
            >
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="non_binary">Non-binary</option>
            </select>
            <p className="text-xs text-coffee-brown">
              Private by default. Used only to verify eligibility for gender-specific communities.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="city"
              name="city"
              label="Current City"
              placeholder="e.g. Pune"
              value={form.city}
              onChange={handleChange}
              required
            />
            <Input
              id="preferred_language"
              name="preferred_language"
              label="Preferred Language"
              placeholder="e.g. Marathi, Hindi, English"
              value={form.preferred_language}
              onChange={handleChange}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="bio"
              className="block text-sm font-medium text-deep-jamun"
            >
              Short Bio <span className="text-dusty-stone font-normal">(optional)</span>
            </label>
            <textarea
              id="bio"
              name="bio"
              rows={3}
              placeholder="Tell others what brought you to the city or what communities you enjoy..."
              value={form.bio}
              onChange={handleChange}
              className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun placeholder:text-dusty-stone focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/25"
            />
          </div>

          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Create Account'}
          </Button>
        </form>

        <p className="text-center text-sm text-coffee-brown">
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-terracotta hover:underline">
            Log in
          </Link>
        </p>
      </Card>
    </div>
  );
}