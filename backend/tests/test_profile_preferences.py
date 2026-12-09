def _create_verified_user(client, email: str):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": f"User {email.split('@')[0]}",
            "email": email,
            "password": "Password123",
            "confirm_password": "Password123",
            "gender": "male",
            "city": "Pune",
            "preferred_language": "Marathi",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["dev_verification_token"]
    client.post("/api/v1/auth/verify-email", json={"token": token})

    login = client.post(
        "/api/v1/auth/login",
        json={"email": email, "password": "Password123"},
    )
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_profile_presets_and_preference_validation(client):
    presets = client.get("/api/v1/users/profile-presets").json()
    assert len(presets["interests"]) == 15
    assert len(presets["languages"]) == 10
    assert len(presets["cities"]) == 10

    user_h = _create_verified_user(client, "prefs@example.com")

    # Fewer than 3 interests rejected -> 422
    too_few = client.put(
        "/api/v1/users/me/preferences",
        headers=user_h,
        json={
            "interests": ["Music", "Dance"],
            "languages": ["Hindi", "English"],
            "preferred_cities": ["Pune"],
        },
    )
    assert too_few.status_code == 422

    # Valid preferences with custom items + case/alias matching
    ok = client.put(
        "/api/v1/users/me/preferences",
        headers=user_h,
        json={
            "interests": ["music", "cafe hopping", "Pottery"],
            "languages": ["hindi", "Marathi", "English", "Konkani"],
            "preferred_cities": ["bangalore", "Pune", "Nashik"],
        },
    )
    assert ok.status_code == 200
    profile = ok.json()["profile"]
    assert profile["onboarding_completed"] is True
    assert profile["interests"] == ["Music", "Cafe Hopping", "Pottery"]
    assert profile["languages"] == ["Hindi", "Marathi", "English", "Konkani"]
    assert profile["preferred_cities"] == ["Bengaluru", "Pune", "Nashik"]


def test_recommended_communities_ranks_matching_interests_first(client):
    creator_h = _create_verified_user(client, "creator_rec@example.com")
    joiner_h = _create_verified_user(client, "joiner_rec@example.com")

    # Create two communities: one matches Music + Pune, one is unrelated
    client.post(
        "/api/v1/communities",
        headers=creator_h,
        json={
            "name": "Chennai Chess Club",
            "description": "Weekly classical chess matches.",
            "city": "Chennai",
            "primary_language": "Tamil",
            "category": "Board Games",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    )
    client.post(
        "/api/v1/communities",
        headers=creator_h,
        json={
            "name": "Pune Indie Music & Cafe Circle",
            "description": "Weekend acoustic jam sessions and cafe hopping.",
            "city": "Pune",
            "primary_language": "Marathi",
            "category": "Music",
            "gender_eligibility": "unisex",
            "visibility": "public",
        },
    )

    client.put(
        "/api/v1/users/me/preferences",
        headers=joiner_h,
        json={
            "interests": ["Music", "Cafe Hopping", "Concerts"],
            "languages": ["Marathi", "Hindi", "English", "Gujarati"],
            "preferred_cities": ["Pune", "Mumbai"],
        },
    )

    recs = client.get(
        "/api/v1/users/me/recommended-communities", headers=joiner_h
    )
    assert recs.status_code == 200
    items = recs.json()
    assert len(items) >= 2
    assert items[0]["name"] == "Pune Indie Music & Cafe Circle"
    assert items[0]["match_score"] > items[1]["match_score"]
    assert any("Music" in r for r in items[0]["match_reasons"])