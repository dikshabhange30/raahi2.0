export default function Input({
  label,
  id,
  error,
  helperText,
  className = '',
  ...props
}) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={id}
          className="block text-sm font-medium text-deep-jamun"
        >
          {label}
        </label>
      )}
      <input
        id={id}
        className="w-full rounded-lg border border-sandstone bg-surface px-3.5 py-2.5 text-sm text-deep-jamun placeholder:text-dusty-stone focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/25 transition-colors"
        {...props}
      />
      {helperText && !error && (
        <p className="text-xs text-coffee-brown">{helperText}</p>
      )}
      {error && <p className="text-xs font-medium text-terracotta-dark">{error}</p>}
    </div>
  );
}