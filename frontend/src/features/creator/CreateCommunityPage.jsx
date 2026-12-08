import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';

export default function CreateCommunityPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const userGender = user?.profile?.gender || 'male';

  const [form, setForm] = useState({
    name: '',
    description: '',
    city: user?.profile?.city || '',
    primary_language: user?.profile?.preferred_language || '',
    category: 'Newcomers & City Life',
    gender_eligibility: 'unisex',
    visibility: 'public',
    approval_required: false,
    rules_text: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        ...form,
        approval_required:
          form.visibility === 'private' ? true : form.approval_required,
        rules_text: form.rules_text.trim() ? form.rules_text.trim() : null,
      };
      const res = await apiClient.post('/communities', payload);
      navigate(`/creator/communities/${res.data.id}`);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        Array.isArray(detail)
          ? detail[0]?.msg
          : detail || 'Failed to create community.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
          New Circle
        </p>
        <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
          Create a Community
        </h1>
        <p className="text-sm text-coffee-brown mt-1">
          Uses 1 of your 4 free creator slots. Does not reduce your 6 joining slots.
        </p>
      </div>

      <Card>
        {error && (
          <div className="mb-5 rounded-lg border border-terracotta bg-terracotta/10 p-3.5 text-sm text-terracotta-dark">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <Input
            id="comm-name"
            name="name"
            label="Community Name"
            placeholder="e.g. Pune Tech Interns & PG Network"
            value={form.name}
            onChange={handleChange}
            required
          />

          <div className="space-y-1.5">
            <label
              htmlFor="comm-desc"
              className="block text-sm font-medium text-deep-jamun"
            >
              Description
            </label>
            <textarea
              id="comm-desc"
              name="description"
              rows={3}
              placeholder="Describe who this community is for and what members help each other with..."
              value={form.description}
              onChange={handleChange}
              required
              minLength={10}
              className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun placeholder:text-dusty-stone focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/25"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="comm-city"
              name="city"
              label="City"
              placeholder="e.g. Pune"
              value={form.city}
              onChange={handleChange}
              required
            />
            <Input
              id="comm-lang"
              name="primary_language"
              label="Primary Language"
              placeholder="e.g. Marathi, Hindi, English"
              value={form.primary_language}
              onChange={handleChange}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="comm-category"
              name="category"
              label="Category"
              placeholder="e.g. Students, Housing, Books, Sports"
              value={form.category}
              onChange={handleChange}
              required
            />

            <div className="space-y-1.5">
              <label
                htmlFor="comm-gender"
                className="block text-sm font-medium text-deep-jamun"
              >
                Gender Eligibility
              </label>
              <select
                id="comm-gender"
                name="gender_eligibility"
                value={form.gender_eligibility}
                onChange={handleChange}
                className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
              >
                <option value="unisex">Unisex (Open to all)</option>
                {userGender === 'male' && (
                  <option value="male_only">Male Only</option>
                )}
                {userGender === 'female' && (
                  <option value="female_only">Female Only</option>
                )}
                {userGender === 'non_binary' && (
                  <option value="non_binary_only">Non-binary Only</option>
                )}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="comm-visibility"
                className="block text-sm font-medium text-deep-jamun"
              >
                Visibility
              </label>
              <select
                id="comm-visibility"
                name="visibility"
                value={form.visibility}
                onChange={handleChange}
                className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
              >
                <option value="public">Public (Immediate join)</option>
                <option value="private">Private (Approval required)</option>
              </select>
            </div>

            {form.visibility === 'public' && (
              <div className="flex items-center pt-6">
                <label className="flex items-center gap-2.5 text-sm text-deep-jamun cursor-pointer">
                  <input
                    type="checkbox"
                    name="approval_required"
                    checked={form.approval_required}
                    onChange={handleChange}
                    className="h-4 w-4 rounded border-sandstone accent-terracotta"
                  />
                  <span>Require admin approval before joining</span>
                </label>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="comm-rules"
              className="block text-sm font-medium text-deep-jamun"
            >
              Community Rules <span className="text-dusty-stone font-normal">(optional)</span>
            </label>
            <textarea
              id="comm-rules"
              name="rules_text"
              rows={3}
              placeholder="1. Be respectful and welcoming to newcomers.&#10;2. No spam or unverified broker listings."
              value={form.rules_text}
              onChange={handleChange}
              className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun placeholder:text-dusty-stone focus:border-terracotta focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Creating Community...' : 'Launch Community'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => navigate('/creator')}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}