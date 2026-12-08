export default function Button({
  children,
  variant = 'primary',
  type = 'button',
  className = '',
  disabled = false,
  ...props
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-medium transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-terracotta/50 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer';

  const variants = {
    primary: 'bg-terracotta text-surface hover:bg-terracotta-dark shadow-xs',
    secondary: 'bg-deep-jamun text-old-paper hover:bg-deep-jamun/90',
    outline:
      'border border-sandstone bg-surface text-deep-jamun hover:bg-old-paper',
    sage: 'bg-sage-olive text-surface hover:bg-sage-olive/90',
    ghost: 'text-coffee-brown hover:bg-sandstone/30 hover:text-deep-jamun',
  };

  return (
    <button
      type={type}
      disabled={disabled}
      className={`${base} ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}