import { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import apiClient from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import Card from './Card';
import Button from './Button';
import SmartTagSelector from './SmartTagSelector';

export default function CompleteProfileModal({ onClose }) {
  const { user, refreshUser } = useAuth();
  const profile = user?.profile;

  const [presets, setPresets] = useState(null);
  const [interests, setInterests] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [preferredCities, setPreferredCities] = useState([]);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiClient.get('/users/profile-presets').then((res) => {
      setPresets(res.data);
    });
  }, []);

  // Pre-fill from existing profile city/language if user hasn't picked lists yet
  useEffect(() => {
    if (!profile) return;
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
  }, [profile]);

  const minInterests = presets?.min_interests ?? 3;
  const maxInterests = presets?.max_interests ?? 10;
  const minLanguages = presets?.min_languages ?? 1;
  const maxLanguages = presets?.max_languages ?? 10;
  const minCities = presets?.min_cities ?? 1;
  const maxCities = presets?.max_cities ?? 6;

  const isValid =
    interests.length >= minInterests &&
    interests.length <= maxInterests &&
    languages.length >= minLanguages &&
    languages.length <= maxLanguages &&
    preferredCities.length >= minCities &&
    preferredCities.length <= maxCities;

  const handleSave = async (e) => {
    e.preventDefault();
    if (!isValid) {
      setError(
        `Please select at least ${minInterests} interests, ${minLanguages} language(s), and ${minCities} preferred city.`
      );
      return;
    }

    setSaving(true);
    setError('');
    try {
      await apiClient.put('/users/me/preferences', {
        interests,
        languages,
        preferred_cities: preferredCities,
      });
      await refreshUser();
      onClose(true);
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        Array.isArray(detail)
          ? detail[0]?.msg
          : detail || 'Could not save your preferences.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-deep-jamun/55 p-4 overflow-y-auto">
      <Card className="w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-6 border-terracotta/50 shadow-2xl my-auto">
        {/* Header with X dismiss button */}
        <div className="flex items-start justify-between gap-4 border-b border-sandstone pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-terracotta">
              <Sparkles className="h-3.5 w-3.5" />
              Personalize Raahi
            </div>
            <h2 className="font-display text-2xl font-semibold text-deep-jamun">
              Complete your profile
            </h2>
            <p className="text-xs text-coffee-brown">
              Tell us what you enjoy, the languages you speak, and your preferred
              cities so we can recommend the right circles on your Home dashboard.
              You can also skip now and update this anytime in Profile.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onClose(false)}
            aria-label="Close and fill later"
            className="rounded-lg p-1.5 text-coffee-brown hover:bg-old-paper hover:text-deep-jamun cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-terracotta bg-terracotta/10 p-3 text-xs text-terracotta-dark">
            {error}
          </div>
        )}

        {!presets ? (
          <p className="text-xs text-coffee-brown animate-pulse py-6 text-center">
            Loading options...
          </p>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            <SmartTagSelector
              label="1. Your Interests"
              helperText="Pick 3 to 10 interests — or type your own."
              presets={presets.interests}
              selected={interests}
              onChange={setInterests}
              min={minInterests}
              max={maxInterests}
              placeholder="Search interests (e.g. Music, Cafe Hopping, or type yours)..."
            />

            <div className="border-t border-sandstone pt-5">
              <SmartTagSelector
                label="2. Languages You Speak"
                helperText="Select multiple Indian languages you are comfortable with, or add another."
                presets={presets.languages}
                selected={languages}
                onChange={setLanguages}
                min={minLanguages}
                max={maxLanguages}
                placeholder="Search languages (e.g. Marathi, Hindi, or type yours)..."
              />
            </div>

            <div className="border-t border-sandstone pt-5">
              <SmartTagSelector
                label="3. Preferred Cities"
                helperText="Choose cities where you live, work, or plan to relocate."
                presets={presets.cities}
                selected={preferredCities}
                onChange={setPreferredCities}
                min={minCities}
                max={maxCities}
                placeholder="Search cities (e.g. Pune, Bengaluru, or type yours)..."
              />
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 border-t border-sandstone pt-4">
              <Button
                type="button"
                variant="ghost"
                onClick={() => onClose(false)}
              >
                I&apos;ll do this later
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={saving || !isValid}
              >
                {saving ? 'Saving preferences...' : 'Save & Personalize My Feed'}
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}