import { useEffect, useRef, useState } from 'react';
import {
  Lock,
  ShieldAlert,
  CheckCircle2,
  Sparkles,
  Camera,
  Trash2,
} from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Avatar from '../../components/ui/Avatar';
import SmartTagSelector from '../../components/ui/SmartTagSelector';

const GENDER_LABELS = {
  male: 'Male',
  female: 'Female',
  non_binary: 'Non-binary',
};

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const profile = user?.profile;
  const fileInputRef = useRef(null);

  // Avatar upload state
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarMessage, setAvatarMessage] = useState('');
  const [avatarError, setAvatarError] = useState('');

  const [form, setForm] = useState({
    full_name: profile?.full_name || '',
    city: profile?.city || '',
    preferred_language: profile?.preferred_language || '',
    bio: profile?.bio || '',
    is_gender_public: profile?.is_gender_public || false,
  });
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');

  // Interests, Languages & Preferred Cities state
  const [presets, setPresets] = useState(null);
  const [interests, setInterests] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [preferredCities, setPreferredCities] = useState([]);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsMessage, setPrefsMessage] = useState('');
  const [prefsError, setPrefsError] = useState('');

  // Gender correction request state
  const [requestedGender, setRequestedGender] = useState('non_binary');
  const [reason, setReason] = useState('');
  const [corrections, setCorrections] = useState([]);
  const [corrMessage, setCorrMessage] = useState('');
  const [corrError, setCorrError] = useState('');
  const [submittingCorr, setSubmittingCorr] = useState(false);

  useEffect(() => {
    apiClient
      .get('/users/profile-presets')
      .then((res) => setPresets(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (profile) {
      setForm({
        full_name: profile.full_name,
        city: profile.city,
        preferred_language: profile.preferred_language,
        bio: profile.bio || '',
        is_gender_public: profile.is_gender_public,
      });

      setInterests(profile.interests?.length ? profile.interests : []);
      setLanguages(
        profile.languages?.length
          ? profile.languages
          : profile.preferred_language
          ? [profile.preferred_language]
          : []
      );
      setPreferredCities(
        profile.preferred_cities?.length
          ? profile.preferred_cities
          : profile.city
          ? [profile.city]
          : []
      );

      const fallback = ['male', 'female', 'non_binary'].find(
        (g) => g !== profile.gender
      );
      if (fallback) setRequestedGender(fallback);
    }
  }, [profile]);

  const loadCorrections = async () => {
    try {
      const res = await apiClient.get('/users/me/gender-correction');
      setCorrections(res.data);
    } catch {
      // Ignore on initial load
    }
  };

  useEffect(() => {
    loadCorrections();
  }, []);

  const handleAvatarSelected = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAvatarMessage('');
    setAvatarError('');

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setAvatarError('Please choose a JPG, PNG, or WebP image.');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Image must be smaller than 5 MB.');
      e.target.value = '';
      return;
    }

    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      await apiClient.post('/users/me/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      await refreshUser();
      setAvatarMessage('Profile photo updated.');
    } catch (err) {
      setAvatarError(
        err.response?.data?.detail || 'Could not upload profile photo.'
      );
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    if (!window.confirm('Remove your profile photo?')) return;
    setUploadingAvatar(true);
    setAvatarMessage('');
    setAvatarError('');
    try {
      await apiClient.delete('/users/me/avatar');
      await refreshUser();
      setAvatarMessage('Profile photo removed.');
    } catch (err) {
      setAvatarError(
        err.response?.data?.detail || 'Could not remove profile photo.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveMessage('');
    setSaveError('');
    try {
      await apiClient.patch('/users/me', form);
      await refreshUser();
      setSaveMessage('Profile updated successfully.');
    } catch (err) {
      setSaveError(err.response?.data?.detail || 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    setPrefsMessage('');
    setPrefsError('');
    try {
      await apiClient.put('/users/me/preferences', {
        interests,
        languages,
        preferred_cities: preferredCities,
      });
      await refreshUser();
      setPrefsMessage(
        'Interests, languages, and preferred cities saved! Your Home recommendations are now updated.'
      );
    } catch (err) {
      const detail = err.response?.data?.detail;
      setPrefsError(
        Array.isArray(detail)
          ? detail[0]?.msg
          : detail || 'Failed to save preferences.'
      );
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRequestCorrection = async (e) => {
    e.preventDefault();
    setSubmittingCorr(true);
    setCorrMessage('');
    setCorrError('');
    try {
      await apiClient.post('/users/me/gender-correction', {
        requested_gender: requestedGender,
        reason,
      });
      setReason('');
      setCorrMessage('Gender correction request submitted for platform review.');
      await loadCorrections();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setCorrError(
        Array.isArray(detail) ? detail[0]?.msg : detail || 'Request failed.'
      );
    } finally {
      setSubmittingCorr(false);
    }
  };

  const minInterests = presets?.min_interests ?? 3;
  const maxInterests = presets?.max_interests ?? 10;
  const minLanguages = presets?.min_languages ?? 1;
  const maxLanguages = presets?.max_languages ?? 10;
  const minCities = presets?.min_cities ?? 1;
  const maxCities = presets?.max_cities ?? 6;

  const prefsValid =
    interests.length >= minInterests &&
    interests.length <= maxInterests &&
    languages.length >= minLanguages &&
    languages.length <= maxLanguages &&
    preferredCities.length >= minCities &&
    preferredCities.length <= maxCities;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
          Member Identity
        </p>
        <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
          Your Profile
        </h1>
      </div>

      {/* Profile Photo Card */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <Avatar
              src={profile?.avatar_url}
              name={profile?.full_name}
              size="lg"
            />
            <div className="space-y-1">
              <h2 className="font-display text-xl font-semibold text-deep-jamun">
                Profile Photo
              </h2>
              <p className="text-xs text-coffee-brown max-w-md">
                Upload a JPG, PNG, or WebP photo (up to 5 MB). Your photo is
                automatically centered and cropped to a clean square.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAvatarSelected}
              className="hidden"
            />
            <Button
              type="button"
              variant="primary"
              className="text-xs py-2 px-4"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera className="h-4 w-4" />
              {uploadingAvatar
                ? 'Uploading...'
                : profile?.avatar_url
                ? 'Change Photo'
                : 'Upload Photo'}
            </Button>

            {profile?.avatar_url && (
              <Button
                type="button"
                variant="outline"
                className="text-xs py-2 px-3.5"
                disabled={uploadingAvatar}
                onClick={handleRemoveAvatar}
              >
                <Trash2 className="h-3.5 w-3.5 text-terracotta" />
                Remove
              </Button>
            )}
          </div>
        </div>

        {avatarMessage && (
          <div className="flex items-center gap-2 rounded-lg border border-sage-olive/50 bg-sage-olive/15 p-3 text-xs font-medium text-deep-jamun">
            <CheckCircle2 className="h-4 w-4 text-sage-olive shrink-0" />
            {avatarMessage}
          </div>
        )}
        {avatarError && (
          <div className="rounded-lg border border-terracotta bg-terracotta/10 p-3 text-xs text-terracotta-dark">
            {avatarError}
          </div>
        )}
      </Card>

      {/* Main Editable Profile Form */}
      <Card className="space-y-5">
        <div className="flex items-center justify-between border-b border-sandstone pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              Personal &amp; City Details
            </h2>
            <p className="text-xs text-coffee-brown">
              Update your name, bio, or primary city anytime.
            </p>
          </div>
          <Badge tone={user?.is_email_verified ? 'sage' : 'haldi'}>
            {user?.is_email_verified ? 'Verified Email' : 'Unverified Email'}
          </Badge>
        </div>

        {saveMessage && (
          <div className="flex items-center gap-2 rounded-lg border border-sage-olive/50 bg-sage-olive/15 p-3 text-xs font-medium text-deep-jamun">
            <CheckCircle2 className="h-4 w-4 text-sage-olive" />
            {saveMessage}
          </div>
        )}
        {saveError && (
          <div className="rounded-lg border border-terracotta bg-terracotta/10 p-3 text-xs text-terracotta-dark">
            {saveError}
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="profile-name"
              label="Full Name"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              required
            />
            <Input
              id="profile-email"
              label="Email (Read-only)"
              value={user?.email || ''}
              disabled
              className="opacity-75"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="profile-city"
              label="Primary City"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              required
            />
            <Input
              id="profile-lang"
              label="Primary Language"
              value={form.preferred_language}
              onChange={(e) =>
                setForm({ ...form, preferred_language: e.target.value })
              }
              required
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-bio"
              className="block text-sm font-medium text-deep-jamun"
            >
              Bio
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/25"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm text-deep-jamun cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_gender_public}
              onChange={(e) =>
                setForm({ ...form, is_gender_public: e.target.checked })
              }
              className="h-4 w-4 rounded border-sandstone accent-terracotta"
            />
            <span>Show my gender on my public member profile (off by default)</span>
          </label>

          <div className="pt-2">
            <Button type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving changes...' : 'Save Profile'}
            </Button>
          </div>
        </form>
      </Card>

      {/* Interests, Languages & Preferred Cities */}
      <Card className="space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-sandstone pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-terracotta" />
              <h2 className="font-display text-xl font-semibold text-deep-jamun">
                Interests, Languages &amp; Preferred Cities
              </h2>
            </div>
            <p className="text-xs text-coffee-brown">
              Used to personalize community recommendations on your Home dashboard.
              Select from the list or type your own.
            </p>
          </div>
          <Badge tone={profile?.onboarding_completed ? 'sage' : 'haldi'}>
            {profile?.onboarding_completed ? 'Completed' : 'Incomplete'}
          </Badge>
        </div>

        {prefsMessage && (
          <div className="flex items-center gap-2 rounded-lg border border-sage-olive/50 bg-sage-olive/15 p-3 text-xs font-medium text-deep-jamun">
            <CheckCircle2 className="h-4 w-4 text-sage-olive shrink-0" />
            {prefsMessage}
          </div>
        )}
        {prefsError && (
          <div className="rounded-lg border border-terracotta bg-terracotta/10 p-3 text-xs text-terracotta-dark">
            {prefsError}
          </div>
        )}

        {!presets ? (
          <p className="text-xs text-coffee-brown animate-pulse">
            Loading preference options...
          </p>
        ) : (
          <form onSubmit={handleSavePreferences} className="space-y-6">
            <SmartTagSelector
              label="Interests"
              helperText="Choose 3 to 10 interests that describe what you enjoy."
              presets={presets.interests}
              selected={interests}
              onChange={setInterests}
              min={minInterests}
              max={maxInterests}
              placeholder="Search interests or type your own..."
            />

            <div className="border-t border-sandstone pt-5">
              <SmartTagSelector
                label="Languages"
                helperText="Select multiple Indian languages you speak, or add another."
                presets={presets.languages}
                selected={languages}
                onChange={setLanguages}
                min={minLanguages}
                max={maxLanguages}
                placeholder="Search languages or type your own..."
              />
            </div>

            <div className="border-t border-sandstone pt-5">
              <SmartTagSelector
                label="Preferred Cities"
                helperText="Select cities you care about, or type your own."
                presets={presets.cities}
                selected={preferredCities}
                onChange={setPreferredCities}
                min={minCities}
                max={maxCities}
                placeholder="Search cities or type your own..."
              />
            </div>

            <div className="pt-1">
              <Button
                type="submit"
                variant="primary"
                disabled={savingPrefs || !prefsValid}
              >
                {savingPrefs ? 'Saving preferences...' : 'Save Preferences'}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {/* Protected Gender & Correction Workflow */}
      <Card className="space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-sandstone pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-terracotta" />
              <h2 className="font-display text-xl font-semibold text-deep-jamun">
                Gender &amp; Community Eligibility
              </h2>
            </div>
            <p className="text-xs text-coffee-brown">
              To protect gender-specific communities from abuse, gender cannot be edited
              directly. If you selected the wrong option by mistake, submit a review request below.
            </p>
          </div>
          <Badge tone="sandstone">
            Current: {GENDER_LABELS[profile?.gender] || profile?.gender}
          </Badge>
        </div>

        {corrMessage && (
          <div className="rounded-lg border border-sage-olive/50 bg-sage-olive/15 p-3 text-xs text-deep-jamun">
            {corrMessage}
          </div>
        )}
        {corrError && (
          <div className="flex items-center gap-2 rounded-lg border border-terracotta bg-terracotta/10 p-3 text-xs text-terracotta-dark">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {corrError}
          </div>
        )}

        <form onSubmit={handleRequestCorrection} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor="req-gender"
                className="block text-sm font-medium text-deep-jamun"
              >
                Requested Gender
              </label>
              <select
                id="req-gender"
                value={requestedGender}
                onChange={(e) => setRequestedGender(e.target.value)}
                className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
              >
                {Object.entries(GENDER_LABELS)
                  .filter(([key]) => key !== profile?.gender)
                  .map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="corr-reason"
              className="block text-sm font-medium text-deep-jamun"
            >
              Reason for Correction (minimum 10 characters)
            </label>
            <textarea
              id="corr-reason"
              rows={2}
              placeholder="Explain briefly why this correction is needed..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              minLength={10}
              className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun placeholder:text-dusty-stone focus:border-terracotta focus:outline-none"
            />
          </div>

          <Button type="submit" variant="secondary" disabled={submittingCorr}>
            {submittingCorr ? 'Submitting...' : 'Submit Correction Request'}
          </Button>
        </form>

        {corrections.length > 0 && (
          <div className="border-t border-sandstone pt-4 space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-coffee-brown">
              Your Request History
            </p>
            <div className="space-y-2">
              {corrections.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-sandstone bg-old-paper/60 px-3.5 py-2.5 text-xs"
                >
                  <span>
                    {GENDER_LABELS[item.current_gender]} →{' '}
                    <strong>{GENDER_LABELS[item.requested_gender]}</strong>
                  </span>
                  <Badge
                    tone={
                      item.status === 'approved'
                        ? 'sage'
                        : item.status === 'rejected'
                        ? 'terracotta'
                        : 'haldi'
                    }
                  >
                    {item.status}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}