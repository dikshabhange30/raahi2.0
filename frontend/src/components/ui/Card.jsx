export default function Card({ children, className = '', padding = 'p-6' }) {
  return (
    <div
      className={`rounded-xl border border-sandstone bg-surface shadow-2xs ${padding} ${className}`}
    >
      {children}
    </div>
  );
}