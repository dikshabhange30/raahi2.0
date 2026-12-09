from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.core.presets import (
    CITY_ALIASES,
    PRESET_CITIES,
    PRESET_INTERESTS,
    PRESET_LANGUAGES,
    normalize_tag_list,
)
from app.models.community import Community, CommunityBan, CommunityMember
from app.models.user import User
from app.schemas.user import (
    RecommendedCommunityOut,
    UserPreferencesUpdateRequest,
)


def update_user_preferences(
    db: Session,
    user: User,
    payload: UserPreferencesUpdateRequest,
) -> User:
    if not user.profile:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User profile not found.",
        )

    cleaned_interests = normalize_tag_list(payload.interests, PRESET_INTERESTS)
    cleaned_languages = normalize_tag_list(payload.languages, PRESET_LANGUAGES)
    cleaned_cities = normalize_tag_list(
        payload.preferred_cities, PRESET_CITIES, aliases=CITY_ALIASES
    )

    if len(cleaned_interests) < 3 or len(cleaned_interests) > 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select between 3 and 10 unique interests.",
        )
    if len(cleaned_languages) < 1 or len(cleaned_languages) > 10:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select between 1 and 10 unique languages.",
        )
    if len(cleaned_cities) < 1 or len(cleaned_cities) > 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please select between 1 and 6 unique preferred cities.",
        )

    user.profile.interests = cleaned_interests
    user.profile.languages = cleaned_languages
    user.profile.preferred_cities = cleaned_cities
    user.profile.onboarding_completed = True

    # Keep primary city & language in sync with top selections for legacy filters
    user.profile.city = cleaned_cities[0]
    user.profile.preferred_language = cleaned_languages[0]

    db.commit()
    db.refresh(user)
    return user


def _is_gender_eligible(community: Community, user_gender: str) -> bool:
    if community.gender_eligibility == "unisex":
        return True
    if community.gender_eligibility == "male_only":
        return user_gender == "male"
    if community.gender_eligibility == "female_only":
        return user_gender == "female"
    if community.gender_eligibility == "non_binary_only":
        return user_gender == "non_binary"
    return False


def _interest_matches_text(interest: str, haystack: str) -> bool:
    """Matches full phrase or meaningful words (e.g., 'Cafe Hopping' -> 'cafe')."""
    lower_interest = interest.lower()
    if lower_interest in haystack:
        return True
    tokens = [
        word
        for word in lower_interest.replace("&", " ").split()
        if len(word) >= 4
    ]
    return any(token in haystack for token in tokens)


def get_recommended_communities(
    db: Session,
    user: User,
    limit: int = 6,
) -> list[RecommendedCommunityOut]:
    profile = user.profile
    if not profile:
        return []

    user_interests = list(profile.interests or [])
    user_languages = list(profile.languages or [])
    if not user_languages and profile.preferred_language:
        user_languages = [profile.preferred_language]

    user_cities = list(profile.preferred_cities or [])
    if not user_cities and profile.city:
        user_cities = [profile.city]

    city_set = {c.lower() for c in user_cities}
    lang_set = {l.lower() for l in user_languages}

    banned_ids = {
        row[0]
        for row in db.query(CommunityBan.community_id)
        .filter(CommunityBan.user_id == user.id)
        .all()
    }
    joined_ids = {
        row[0]
        for row in db.query(CommunityMember.community_id)
        .filter(
            CommunityMember.user_id == user.id,
            CommunityMember.status == "active",
        )
        .all()
    }

    communities = (
        db.query(Community)
        .options(joinedload(Community.owner).joinedload(User.profile))
        .filter(Community.status == "active")
        .all()
    )

    scored: list[tuple[int, int, RecommendedCommunityOut]] = []

    for comm in communities:
        if comm.id in banned_ids:
            continue
        if not _is_gender_eligible(comm, profile.gender):
            continue

        score = 0
        reasons: list[str] = []
        searchable = (
            f"{comm.name} {comm.category} {comm.description}".lower()
        )

        # 1. Interest matches (+4 points per matching interest)
        matched_interests = [
            interest
            for interest in user_interests
            if _interest_matches_text(interest, searchable)
        ]
        if matched_interests:
            score += 4 * len(matched_interests)
            for label in matched_interests[:2]:
                reasons.append(f"Matches {label}")

        # 2. Preferred city match (+3 points)
        if comm.city.lower() in city_set:
            score += 3
            reasons.append(f"In {comm.city}")

        # 3. Preferred language match (+2 points)
        if comm.primary_language.lower() in lang_set:
            score += 2
            reasons.append(f"Speaks {comm.primary_language}")

        member_count = (
            db.query(func.count(CommunityMember.id))
            .filter(
                CommunityMember.community_id == comm.id,
                CommunityMember.status == "active",
            )
            .scalar()
            or 0
        ) + 1

        item = RecommendedCommunityOut(
            id=comm.id,
            name=comm.name,
            description=comm.description,
            city=comm.city,
            primary_language=comm.primary_language,
            category=comm.category,
            visibility=comm.visibility,
            gender_eligibility=comm.gender_eligibility,
            owner_name=(
                comm.owner.profile.full_name
                if comm.owner and comm.owner.profile
                else "Creator"
            ),
            active_member_count=member_count,
            is_joined=comm.id in joined_ids,
            is_owner=comm.owner_id == user.id,
            match_score=score,
            match_reasons=reasons,
        )
        scored.append((score, member_count, item))

    # Highest match score first, then largest active community
    scored.sort(key=lambda row: (row[0], row[1]), reverse=True)
    return [row[2] for row in scored[:limit]]