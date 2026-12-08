import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import apiClient from '../../api/client';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import PostCard from '../../components/ui/PostCard';

export default function SavedPostsPage() {
  const [savedPosts, setSavedPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadSaved = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/users/me/saved-posts');
      setSavedPosts(res.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSaved();
  }, [loadSaved]);

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-terracotta">
          Personal Library
        </p>
        <h1 className="font-display text-3xl font-semibold text-deep-jamun mt-1">
          Saved Posts &amp; Local Guides
        </h1>
      </div>

      {loading ? (
        <div className="h-44 rounded-xl border border-sandstone bg-surface/60 animate-pulse" />
      ) : savedPosts.length === 0 ? (
        <Card className="py-12 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-muted-haldi/30 text-terracotta">
            <Bookmark className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-deep-jamun">
              No saved posts yet
            </h2>
            <p className="text-sm text-coffee-brown max-w-md mx-auto">
              Bookmark helpful PG recommendations, city guides, and Q&amp;A threads
              inside your communities so you can find them quickly later.
            </p>
          </div>
          <Link to="/app/discover" className="inline-block">
            <Button variant="primary">Explore Communities</Button>
          </Link>
        </Card>
      ) : (
        <div className="space-y-5">
          {savedPosts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUserRole="member"
              showCommunityName
              onPostUpdated={loadSaved}
              onPostRemoved={(id) =>
                setSavedPosts((prev) => prev.filter((p) => p.id !== id))
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}