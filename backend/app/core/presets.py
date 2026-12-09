PRESET_INTERESTS: list[str] = [
    "Music",
    "Cafe Hopping",
    "Dance",
    "Concerts",
    "Local Help",
    "Socializing",
    "Sports",
    "Fitness & Gym",
    "Travel & Treks",
    "Street Food & Dining",
    "Tech & Startups",
    "Books & Reading",
    "Art & Photography",
    "Movies & Cinema",
    "Gaming",
]

PRESET_LANGUAGES: list[str] = [
    "Hindi",
    "English",
    "Marathi",
    "Tamil",
    "Telugu",
    "Kannada",
    "Bengali",
    "Gujarati",
    "Malayalam",
    "Punjabi",
]

PRESET_CITIES: list[str] = [
    "Bengaluru",
    "Pune",
    "Mumbai",
    "Delhi",
    "Haryana",
    "Hyderabad",
    "Chennai",
    "Kolkata",
    "Ahmedabad",
    "Jaipur",
]

# Common spelling aliases so typed custom values map cleanly to starter options
CITY_ALIASES: dict[str, str] = {
    "bangalore": "Bengaluru",
    "banglore": "Bengaluru",
    "bombay": "Mumbai",
    "new delhi": "Delhi",
    "delhi ncr": "Delhi",
    "hariyana": "Haryana",
    "calcutta": "Kolkata",
    "madras": "Chennai",
}


def normalize_tag_list(
    raw_items: list[str],
    presets: list[str],
    aliases: dict[str, str] | None = None,
) -> list[str]:
    """
    Cleans user-submitted tags:
      - Trims whitespace and ignores blanks
      - Matches against preset list (and optional aliases) case-insensitively
      - Preserves custom entries in Title Case
      - Removes duplicates while keeping selection order
    """
    preset_lookup = {p.lower(): p for p in presets}
    alias_lookup = {k.lower(): v for k, v in (aliases or {}).items()}

    cleaned: list[str] = []
    seen: set[str] = set()

    for item in raw_items:
        text = " ".join(str(item).strip().split())
        if not text:
            continue
        key = text.lower()
        if key in alias_lookup:
            canonical = alias_lookup[key]
        elif key in preset_lookup:
            canonical = preset_lookup[key]
        else:
            canonical = text[:50]

        dedup_key = canonical.lower()
        if dedup_key not in seen:
            seen.add(dedup_key)
            cleaned.append(canonical)

    return cleaned