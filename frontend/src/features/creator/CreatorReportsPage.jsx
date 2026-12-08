import { useEffect, useState, useCallback } from 'react';
import { Flag, Trash2, CheckCircle2, ArrowUpRight } from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';

export default function CreatorReportsPage() {
  const [owned, setOwned] = useState([]);
  const [selectedCommId, setSelectedCommId] = useState('');
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    apiClient.get('/communities/my/owned').then((res) => {
      setOwned(res.data);
      if (res.data.length > 0) {
        setSelectedCommId(res.data[0].id);
      } else {
        setLoading(false);
      }
    });
  }, []);

  const loadReports = useCallback(async () => {
    if (!selectedCommId) return;
    setLoading(true);
    try {
      const res = await apiClient.get(
        `/communities/${selectedCommId}/reports`
      );
      setReports(res.data);
    } finally {
      setLoading(false);
    }
  }, [selectedCommId]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const handleDecision = async (reportId, decision) => {
    const notes = window.prompt('Enter moderation notes (min 3 characters):');
    if (!notes || notes.trim().length < 3) return;

    await apiClient.patch(
      `/communities/${selectedCommId}/reports/${reportId}`,
      { decision, notes: notes.trim() }
    );
    setFeedback(`Report updated (${decision.replace('_', ' ')}).`);
    await loadReports();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
            Community Safety
          </p>
          <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
            Community Moderation Queue
          </h1>
        </div>

        {owned.length > 0 && (
          <select
            value={selectedCommId}
            onChange={(e) => setSelectedCommId(e.target.value)}
            className="rounded-lg border border-sandstone bg-surface px-3.5 py-2 text-sm text-deep-jamun focus:border-terracotta focus:outline-none"
          >
            {owned.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {feedback && (
        <div className="rounded-xl border border-sage-olive/50 bg-sage-olive/15 p-3.5 text-sm text-deep-jamun">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="h-44 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
      ) : owned.length === 0 ? (
        <Card className="py-10 text-center text-sm text-coffee-brown">
          You do not own any communities yet.
        </Card>
      ) : reports.length === 0 ? (
        <Card className="py-12 text-center space-y-2">
          <Flag className="h-7 w-7 text-sage-olive mx-auto" />
          <h2 className="font-display text-xl font-semibold text-deep-jamun">
            No open community reports
          </h2>
          <p className="text-sm text-coffee-brown">
            Routine post and comment flags from members will appear here.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {reports.map((rep) => (
            <Card key={rep.id} className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Badge tone="terracotta" className="capitalize">
                    {rep.target_type}
                  </Badge>
                  <Badge tone="haldi" className="capitalize">
                    {rep.category.replace('_', ' ')}
                  </Badge>
                </div>
                <Badge tone="sandstone" className="capitalize">
                  {rep.status.replace('_', ' ')}
                </Badge>
              </div>

              <p className="text-sm text-deep-jamun">{rep.description}</p>

              {rep.status === 'pending' && (
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    variant="primary"
                    className="py-1.5 px-3 text-xs"
                    onClick={() => handleDecision(rep.id, 'remove_content')}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove Content
                  </Button>
                  <Button
                    variant="outline"
                    className="py-1.5 px-3 text-xs"
                    onClick={() => handleDecision(rep.id, 'dismiss')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Dismiss
                  </Button>
                  <Button
                    variant="secondary"
                    className="py-1.5 px-3 text-xs"
                    onClick={() => handleDecision(rep.id, 'escalate')}
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                    Escalate to Raahi Safety
                  </Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}