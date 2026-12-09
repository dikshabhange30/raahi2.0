import { useMemo, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';

export default function SmartTagSelector({
  label,
  helperText,
  presets = [],
  selected = [],
  onChange,
  min = 1,
  max = 10,
  placeholder = 'Search or type your own...',
}) {
  const [query, setQuery] = useState('');

  const selectedLower = useMemo(
    () => new Set(selected.map((item) => item.toLowerCase())),
    [selected]
  );

  const trimmedQuery = query.trim();
  const normalizedQuery = trimmedQuery.toLowerCase();

  // Filter & surface matching preset options first as the user types
  const filteredPresets = useMemo(() => {
    if (!normalizedQuery) return presets;
    const startsWith = [];
    const contains = [];
    for (const item of presets) {
      const lower = item.toLowerCase();
      if (lower.startsWith(normalizedQuery)) {
        startsWith.push(item);
      } else if (lower.includes(normalizedQuery)) {
        contains.push(item);
      }
    }
    return [...startsWith, ...contains];
  }, [presets, normalizedQuery]);

  // Check if typed text exactly matches an existing preset
  const exactPresetMatch = useMemo(
    () => presets.find((p) => p.toLowerCase() === normalizedQuery) || null,
    [presets, normalizedQuery]
  );

  const isAtMax = selected.length >= max;

  const toggleItem = (value) => {
    const lower = value.toLowerCase();
    if (selectedLower.has(lower)) {
      onChange(selected.filter((item) => item.toLowerCase() !== lower));
      return;
    }
    if (isAtMax) return;
    onChange([...selected, value]);
  };

  const handleAddTyped = (e) => {
    if (e) e.preventDefault();
    if (!trimmedQuery || isAtMax) return;

    // If user typed something that matches a preset, select the preset cleanly
    const valueToAdd = exactPresetMatch || trimmedQuery;
    if (!selectedLower.has(valueToAdd.toLowerCase())) {
      onChange([...selected, valueToAdd]);
    }
    setQuery('');
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddTyped();
    }
  };

  const canAddCustom =
    trimmedQuery.length >= 2 &&
    !exactPresetMatch &&
    !selectedLower.has(normalizedQuery) &&
    !isAtMax;

  return (
    <div className="space-y-2.5">
      {/* Header & Min/Max Counter */}
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-deep-jamun">{label}</p>
          {helperText && (
            <p className="text-xs text-coffee-brown">{helperText}</p>
          )}
        </div>
        <span
          className={`text-xs font-semibold shrink-0 ${
            selected.length < min
              ? 'text-terracotta-dark'
              : 'text-sage-olive'
          }`}
        >
          {selected.length} / {max} selected (min {min})
        </span>
      </div>

      {/* Selected Tags Bar */}
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5 rounded-lg border border-sandstone bg-old-paper/60 p-2.5">
          {selected.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-full bg-terracotta px-3 py-1 text-xs font-medium text-surface"
            >
              <span>{item}</span>
              <button
                type="button"
                onClick={() => toggleItem(item)}
                aria-label={`Remove ${item}`}
                className="hover:opacity-80 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search / Type Custom Input */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-dusty-stone" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className="w-full rounded-lg border border-sandstone bg-surface pl-8 pr-3 py-2 text-xs sm:text-sm text-deep-jamun placeholder:text-dusty-stone focus:border-terracotta focus:outline-none"
          />
        </div>

        {canAddCustom && (
          <button
            type="button"
            onClick={handleAddTyped}
            className="inline-flex items-center gap-1 rounded-lg bg-deep-jamun px-3 py-2 text-xs font-semibold text-old-paper hover:bg-deep-jamun/90 transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-muted-haldi" />
            Add &ldquo;{trimmedQuery}&rdquo;
          </button>
        )}
      </div>

      {/* Matching Starter Options */}
      <div className="flex flex-wrap gap-2 pt-0.5">
        {filteredPresets.map((option) => {
          const isSelected = selectedLower.has(option.toLowerCase());
          const disabled = !isSelected && isAtMax;

          return (
            <button
              key={option}
              type="button"
              disabled={disabled}
              onClick={() => {
                toggleItem(option);
                if (normalizedQuery) setQuery('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                isSelected
                  ? 'border-terracotta bg-terracotta/15 text-terracotta-dark cursor-pointer'
                  : disabled
                  ? 'border-sandstone/60 bg-old-paper/40 text-dusty-stone cursor-not-allowed'
                  : 'border-sandstone bg-surface text-deep-jamun hover:border-terracotta cursor-pointer'
              }`}
            >
              {isSelected && <Check className="h-3 w-3 text-terracotta" />}
              <span>{option}</span>
            </button>
          );
        })}

        {filteredPresets.length === 0 && trimmedQuery && (
          <p className="text-xs text-coffee-brown">
            No preset matched &ldquo;{trimmedQuery}&rdquo; — click{' '}
            <strong>Add &ldquo;{trimmedQuery}&rdquo;</strong> above to include it.
          </p>
        )}
      </div>
    </div>
  );
}