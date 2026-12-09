import { getMediaUrl } from '../../utils/media';

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'R';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const SIZE_CLASSES = {
  sm: 'h-9 w-9 text-xs',
  md: 'h-12 w-12 text-sm',
  lg: 'h-20 w-20 text-xl',
};

export default function Avatar({ src, name = '', size = 'md', className = '' }) {
  const imageUrl = getMediaUrl(src);
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;

  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={name || 'Profile photo'}
        className={`${sizeClass} rounded-full object-cover border border-sandstone shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name || 'Profile avatar'}
      className={`${sizeClass} rounded-full bg-deep-jamun text-muted-haldi font-display font-semibold flex items-center justify-center border border-sandstone shrink-0 ${className}`}
    >
      {getInitials(name)}
    </div>
  );
}