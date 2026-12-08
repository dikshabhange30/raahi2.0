import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Languages,
  Users,
  Lock,
  Globe,
  ShieldAlert,
  Settings,
  CheckCircle2,
  Clock,
  ArrowUpRight,
} from 'lucide-react';
import Card from './Card';
import Badge from './Badge';
import Button from './Button';

const GENDER_BADGES = {
  unisex: null,
  male_only: 'Male Only',
  female_only: 'Female Only',
  non_binary_only: 'Non-binary Only',
};

export default function CommunityCard({
  community,
  onJoin,
  onLeave,
  busy = false,
}) {
  const [showNoteBox, setShowNoteBox] = useState(false);
  const [joinNote, setJoinNote] = useState('');

  const isOwner = community.current_user_role === 'owner';
  const isActiveMember = community.current_user_membership_status === 'active';
  const isPending = community.current_user_membership_status === 'pending';
  const genderLabel = GENDER_BADGES[community.gender_eligibility];
  const canPreviewPublic =
    community.visibility === 'public' && community.is_current_user_eligible;

  const handleJoinClick = async () => {
    if (community.visibility === 'private' || community.approval_required) {
      if (!showNoteBox) {
        setShowNoteBox(true);
        return;
      }
    }
    await onJoin?.(community.id, joinNote);
    setShowNoteBox(false);
    setJoinNote('');
  };

  return (
    <Card className="flex flex-col justify-between space-y-4">
      <div className="space-y-3">
        {/* Top Metadata Badges */}
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="terracotta">
            <MapPin className="h-3 w-3" />
            {community.city}
          </Badge>
          <Badge tone="sage">
            <Languages className="h-3 w-3" />
            {community.primary_language}
          </Badge>
          <Badge tone="sandstone">{community.category}</Badge>
          {genderLabel && <Badge tone="haldi">{genderLabel}</Badge>}
        </div>

        {/* Title & Visibility */}
        <div className="flex items-start justify-between gap-2">
          <Link
            to={`/app/communities/${community.id}`}
            className="font-display text-xl font-semibold text-deep-jamun hover:text-terracotta transition-colors leading-snug"
          >
            {community.name}
          </Link>
          <span
            title={
              community.visibility === 'private'
                ? 'Private community (approval required)'
                : 'Public community'
            }
            className="mt-1 shrink-0 text-coffee-brown"
          >
            {community.visibility === 'private' ? (
              <Lock className="h-4 w-4 text-terracotta" />
            ) : (
              <Globe className="h-4 w-4 text-sage-olive" />
            )}
          </span>
        </div>

        {/* Description */}
        <p className="text-sm text-coffee-brown leading-relaxed line-clamp-3">
          {community.description}
        </p>
      </div>

      <div className="space-y-3 pt-2 border-t border-sandstone">
        {/* Footer Stats */}
        <div className="flex items-center justify-between text-xs text-coffee-brown">
          <span className="flex items-center gap-1.5 font-medium text-deep-jamun">
            <Users className="h-3.5 w-3.5 text-terracotta" />
            {community.active_member_count}{' '}
            {community.active_member_count === 1 ? 'member' : 'members'}
          </span>
          <span className="truncate max-w-[160px]">
            Led by {community.owner_name}
          </span>
        </div>

        {/* Optional Join Note Box for Private Communities */}
        {showNoteBox && (
          <div className="space-y-2 rounded-lg border border-sandstone bg-old-paper/70 p-3">
            <label className="block text-xs font-medium text-deep-jamun">
              Short introduction for the community admin (optional)
            </label>
            <textarea
              rows={2}
              value={joinNote}
              onChange={(e) => setJoinNote(e.target.value)}
              placeholder="e.g. Just moved to Pune for my internship and would love to connect..."
              className="w-full rounded-md border border-sandstone bg-surface px-2.5 py-1.5 text-xs text-deep-jamun focus:border-terracotta focus:outline-none"
            />
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                className="py-1.5 px-3 text-xs"
                onClick={handleJoinClick}
                disabled={busy}
              >
                {busy ? 'Sending...' : 'Send Request'}
              </Button>
              <Button
                variant="ghost"
                className="py-1.5 px-3 text-xs"
                onClick={() => setShowNoteBox(false)}
                disabled={busy}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* Action Controls */}
        {!showNoteBox && (
          <div className="flex items-center justify-between gap-2">
            {isOwner ? (
              <div className="flex w-full items-center gap-2">
                <Link to={`/app/communities/${community.id}`} className="flex-1">
                  <Button variant="primary" className="w-full py-2 text-xs">
                    Open Circle
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
                <Link to={`/creator/communities/${community.id}`}>
                  <Button
                    variant="outline"
                    className="py-2 px-2.5 text-xs"
                    title="Manage settings"
                  >
                    <Settings className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </div>
            ) : isActiveMember ? (
              <div className="flex w-full items-center justify-between gap-2">
                <Link to={`/app/communities/${community.id}`} className="flex-1">
                  <Button variant="primary" className="w-full py-2 text-xs">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Open Circle
                  </Button>
                </Link>
                {onLeave && (
                  <Button
                    variant="outline"
                    className="py-2 px-3 text-xs"
                    onClick={() => onLeave(community.id)}
                    disabled={busy}
                  >
                    Leave
                  </Button>
                )}
              </div>
            ) : isPending ? (
              <>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-terracotta-dark">
                  <Clock className="h-4 w-4" />
                  Approval Pending
                </span>
                {onLeave && (
                  <Button
                    variant="ghost"
                    className="py-1.5 px-3 text-xs"
                    onClick={() => onLeave(community.id)}
                    disabled={busy}
                  >
                    Cancel Request
                  </Button>
                )}
              </>
            ) : !community.is_current_user_eligible ? (
              <div className="flex items-center gap-1.5 text-xs text-dusty-stone">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>Restricted to {genderLabel}</span>
              </div>
            ) : (
              <div className="flex w-full items-center gap-2">
                {onJoin && (
                  <Button
                    variant="primary"
                    className="flex-1 py-2 text-xs"
                    onClick={handleJoinClick}
                    disabled={busy}
                  >
                    {community.visibility === 'private' ||
                    community.approval_required
                      ? 'Request to Join'
                      : 'Join Circle'}
                  </Button>
                )}
                {canPreviewPublic && (
                  <Link to={`/app/communities/${community.id}`}>
                    <Button variant="outline" className="py-2 px-3 text-xs">
                      View
                    </Button>
                  </Link>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}