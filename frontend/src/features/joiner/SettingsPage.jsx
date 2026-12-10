import { useEffect, useState } from 'react';
import { ShieldBan, Unlock, Scale, Flag, KeyRound } from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import Input from '../../components/ui/Input';

export default function SettingsPage() {
  const [blocked, setBlocked] = useState([]);
  const [myReports, setMyReports] = useState([]);
  const [modActions, setModActions] = useState([]);
  const [myAppeals, setMyAppeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  const [pwForm, setPwForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });
  const [pwLoading, setPwLoading] = useState(false);
  const [pwFeedback, setPwFeedback] = useState({ type: '', text: '' });

  const loadSafetyData = async () => {
    setLoading(true);
    try {
      const [blockRes, repRes, modRes, appRes] = await Promise.all([
        apiClient.get('/users/me/blocked'),
        apiClient.get('/reports/my'),
        apiClient.get('/users/me/moderation-actions'),
        apiClient.get('/appeals/my'),
      ]);
      setBlocked(blockRes.data);
      setMyReports(repRes.data);
      setModActions(modRes.data);
      setMyAppeals(appRes.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSafetyData();
  }, []);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.new_password !== pwForm.confirm_password) {
      setPwFeedback({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    setPwLoading(true);
    setPwFeedback({ type: '', text: '' });
    try {
      const res = await apiClient.post('/auth/change-password', pwForm);
      setPwFeedback({
        type: 'success',
        text: res.data.message || 'Password updated successfully.',
      });
      setPwForm({
        current_password: '',
        new_password: '',
        confirm_password: '',
      });
    } catch (err) {
      const detail = err.response?.data?.detail;
      const msg = Array.isArray(detail) ? detail[0]?.msg : detail;
      setPwFeedback({
        type: 'error',
        text: msg || 'Could not update password.',
      });
    } finally {
      setPwLoading(false);
    }
  };

  const handleUnblock = async (blockedId) => {
    await apiClient.delete(`/users/${blockedId}/block`);
    await loadSafetyData();
  };

  const handleSubmitAppeal = async (actionId) => {
    const reason = window.prompt(
      'Explain clearly why this moderation action should be reconsidered (min 10 characters):'
    );
    if (!reason || reason.trim().length < 10) return;

    try {
      await apiClient.post('/appeals', {
        moderation_action_id: actionId,
        reason: reason.trim(),
      });
      setFeedback('Your appeal has been submitted to Raahi Platform Safety.');
      await loadSafetyData();
    } catch (err) {
      setFeedback(
        err.response?.data?.detail || 'Could not submit appeal.'
      );
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
          Privacy, Safety &amp; Appeals
        </p>
        <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
          Account &amp; Safety Settings
        </h1>
      </div>

      {feedback && (
        <div className="rounded-xl border border-sage-olive/50 bg-sage-olive/15 p-3.5 text-sm text-deep-jamun">
          {feedback}
        </div>
      )}

      {/* Account Security: Change Password */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2 border-b border-sandstone pb-3">
          <KeyRound className="h-5 w-5 text-terracotta" />
          <div>
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              Change Password
            </h2>
            <p className="text-xs text-coffee-brown">
              Update your password anytime. Other active sessions will be signed
              out automatically.
            </p>
          </div>
        </div>

        {pwFeedback.text && (
          <div
            className={`rounded-xl border p-3 text-xs ${
              pwFeedback.type === 'error'
                ? 'border-terracotta bg-terracotta/10 text-terracotta-dark'
                : 'border-sage-olive/50 bg-sage-olive/15 text-deep-jamun'
            }`}
          >
            {pwFeedback.text}
          </div>
        )}

        <form onSubmit={handleChangePassword} className="space-y-3.5 max-w-md">
          <Input
            label="Current Password"
            type="password"
            required
            value={pwForm.current_password}
            onChange={(e) =>
              setPwForm({ ...pwForm, current_password: e.target.value })
            }
          />
          <Input
            label="New Password"
            type="password"
            required
            minLength={8}
            placeholder="Min 8 chars, include letter & number"
            value={pwForm.new_password}
            onChange={(e) =>
              setPwForm({ ...pwForm, new_password: e.target.value })
            }
          />
          <Input
            label="Confirm New Password"
            type="password"
            required
            minLength={8}
            value={pwForm.confirm_password}
            onChange={(e) =>
              setPwForm({ ...pwForm, confirm_password: e.target.value })
            }
          />
          <Button type="submit" variant="primary" disabled={pwLoading}>
            {pwLoading ? 'Updating...' : 'Update Password'}
          </Button>
        </form>
      </Card>

      {/* Moderation Notices & Appeals */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2 border-b border-sandstone pb-3">
          <Scale className="h-5 w-5 text-terracotta" />
          <div>
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              Platform Safety Notices &amp; Appeals
            </h2>
            <p className="text-xs text-coffee-brown">
              Review any warnings or restrictions issued on your account and
              submit an appeal if needed.
            </p>
          </div>
        </div>

        {loading ? (
          <p className="text-xs text-coffee-brown animate-pulse">Loading...</p>
        ) : modActions.length === 0 ? (
          <p className="text-sm text-coffee-brown">
            Your account is in good standing with zero platform warnings or
            restrictions.
          </p>
        ) : (
          <div className="space-y-3">
            {modActions.map((act) => {
              const existingAppeal = myAppeals.find(
                (a) => a.moderation_action_id === act.id
              );
              return (
                <div
                  key={act.id}
                  className="rounded-lg border border-sandstone bg-old-paper/60 p-3.5 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <Badge tone="terracotta" className="capitalize">
                      {act.action_type.replace('_', ' ')}
                    </Badge>
                    <span className="text-dusty-stone">
                      {new Date(act.created_at).toLocaleDateString('en-IN')}
                    </span>
                  </div>
                  <p className="text-sm text-deep-jamun">{act.reason}</p>
                  {existingAppeal ? (
                    <Badge tone="haldi" className="capitalize">
                      Appeal Status: {existingAppeal.status}
                    </Badge>
                  ) : (
                    <Button
                      variant="outline"
                      className="py-1 px-3 text-xs"
                      onClick={() => handleSubmitAppeal(act.id)}
                    >
                      Submit Appeal
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Submitted Reports History */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2 border-b border-sandstone pb-3">
          <Flag className="h-5 w-5 text-sage-olive" />
          <h2 className="font-display text-xl font-semibold text-deep-jamun">
            My Submitted Safety Reports
          </h2>
        </div>

        {myReports.length === 0 ? (
          <p className="text-sm text-coffee-brown">
            You haven&apos;t submitted any safety reports.
          </p>
        ) : (
          <div className="space-y-2.5">
            {myReports.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-lg border border-sandstone bg-old-paper/60 px-4 py-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-deep-jamun capitalize">
                    {r.target_type.replace('_', ' ')} •{' '}
                    {r.category.replace('_', ' ')}
                  </p>
                  <p className="text-coffee-brown truncate max-w-md">
                    {r.description}
                  </p>
                </div>
                <Badge tone="haldi" className="capitalize">
                  {r.status.replace('_', ' ')}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Blocked Members */}
      <Card className="space-y-4">
        <div className="flex items-center gap-2 border-b border-sandstone pb-3">
          <ShieldBan className="h-5 w-5 text-terracotta" />
          <div>
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              Blocked Members
            </h2>
            <p className="text-xs text-coffee-brown">
              Blocked users cannot send you help requests or private messages.
            </p>
          </div>
        </div>

        {blocked.length === 0 ? (
          <p className="text-sm text-coffee-brown">
            You haven&apos;t blocked anyone.
          </p>
        ) : (
          <div className="space-y-2.5">
            {blocked.map((b) => (
              <div
                key={b.blocked_id}
                className="flex items-center justify-between rounded-lg border border-sandstone bg-old-paper/60 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-deep-jamun">{b.full_name}</p>
                  <p className="text-xs text-coffee-brown">{b.city}</p>
                </div>
                <Button
                  variant="outline"
                  className="py-1.5 px-3 text-xs"
                  onClick={() => handleUnblock(b.blocked_id)}
                >
                  <Unlock className="h-3.5 w-3.5" />
                  Unblock
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}