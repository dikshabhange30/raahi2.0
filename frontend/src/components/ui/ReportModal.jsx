import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import apiClient from '../../api/client';
import Card from './Card';
import Button from './Button';

const CATEGORIES = [
  { value: 'harassment', label: 'Harassment or Bullying' },
  { value: 'abuse_of_authority', label: 'Abuse of Community Admin Authority' },
  { value: 'scams', label: 'Scam, Fraud, or Fake Housing/Job Listing' },
  { value: 'spam', label: 'Spam or Unsolicited Promotion' },
  { value: 'threats', label: 'Threats or Unsafe Behavior' },
  { value: 'privacy_violation', label: 'Privacy Violation / Doxxing' },
  { value: 'impersonation', label: 'Impersonation' },
  { value: 'other', label: 'Other Guideline Violation' },
];

export default function ReportModal({
  targetType,
  targetId,
  targetLabel,
  communityId = null,
  onClose,
  onSubmitted,
}) {
  const [category, setCategory] = useState(
    targetType === 'community_owner' ? 'abuse_of_authority' : 'harassment'
  );
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await apiClient.post('/reports', {
        target_type: targetType,
        target_id: targetId,
        community_id: communityId,
        category,
        description: description.trim(),
      });
      onSubmitted?.(res.data);
      onClose();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(
        Array.isArray(detail)
          ? detail[0]?.msg
          : detail || 'Could not submit report.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-deep-jamun/50 p-4">
      <Card className="w-full max-w-md space-y-4 border-terracotta/50 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-sandstone pb-3">
          <div className="flex items-center gap-2">
            <Flag className="h-5 w-5 text-terracotta" />
            <div>
              <h3 className="font-display text-lg font-semibold text-deep-jamun">
                Submit Safety Report
              </h3>
              <p className="text-xs text-coffee-brown truncate max-w-[260px]">
                Reporting: {targetLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-coffee-brown hover:text-deep-jamun cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="rounded-lg bg-old-paper/80 border border-sandstone p-2.5 text-xs text-coffee-brown">
          Reports against community owners or serious safety threats go
          directly to Raahi&apos;s independent safety team—never to the accused
          admin.
        </p>

        {error && (
          <div className="rounded-lg border border-terracotta bg-terracotta/10 p-2.5 text-xs text-terracotta-dark">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-deep-jamun">
              Violation Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-sandstone bg-surface px-3 py-2 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
            >
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-deep-jamun">
              Details &amp; Context (min 10 characters)
            </label>
            <textarea
              rows={3}
              required
              minLength={10}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe clearly what happened so our safety team can investigate..."
              className="w-full rounded-lg border border-sandstone bg-surface px-3 py-2 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Report'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}