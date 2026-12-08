export default function Badge({ children, tone = 'haldi', className = '' }) {
  const tones = {
    haldi: 'bg-muted-haldi/35 text-deep-jamun border-muted-haldi/60',
    sage: 'bg-sage-olive/20 text-deep-jamun border-sage-olive/40',
    terracotta: 'bg-terracotta/15 text-terracotta-dark border-terracotta/30',
    sandstone: 'bg-sandstone/40 text-coffee-brown border-sandstone',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
