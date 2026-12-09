import io
import uuid
from pathlib import Path
from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

UPLOAD_ROOT = Path(__file__).resolve().parents[2] / "uploads"
AVATAR_SUBDIR = "avatars"
MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB raw upload limit
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}
AVATAR_SIZE = (400, 400)


def ensure_upload_dirs() -> Path:
    avatar_dir = UPLOAD_ROOT / AVATAR_SUBDIR
    avatar_dir.mkdir(parents=True, exist_ok=True)
    return avatar_dir


def delete_local_avatar(avatar_url: str | None) -> None:
    """Safely removes a previously uploaded local avatar file from disk."""
    if not avatar_url or not avatar_url.startswith(f"/uploads/{AVATAR_SUBDIR}/"):
        return

    filename = Path(avatar_url).name
    target_path = (UPLOAD_ROOT / AVATAR_SUBDIR / filename).resolve()
    allowed_dir = (UPLOAD_ROOT / AVATAR_SUBDIR).resolve()

    if target_path.parent == allowed_dir and target_path.exists():
        target_path.unlink(missing_ok=True)


async def save_profile_avatar(
    user_id: uuid.UUID,
    upload: UploadFile,
    old_avatar_url: str | None = None,
) -> str:
    if upload.content_type not in ALLOWED_CONTENT_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only JPEG, PNG, and WebP images are supported.",
        )

    raw_bytes = await upload.read()
    if not raw_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )

    if len(raw_bytes) > MAX_AVATAR_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image must be smaller than 5 MB.",
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            # Auto-rotate portrait phone photos and strip EXIF metadata on re-encode
            img = ImageOps.exif_transpose(img)

            # Flatten transparency onto Raahi's soft surface color before JPEG save
            if img.mode in ("RGBA", "LA", "P"):
                rgba = img.convert("RGBA")
                background = Image.new("RGB", rgba.size, (250, 246, 239))
                background.paste(rgba, mask=rgba.split()[-1])
                rgb_img = background
            else:
                rgb_img = img.convert("RGB")

            cropped = ImageOps.fit(
                rgb_img, AVATAR_SIZE, method=Image.Resampling.LANCZOS
            )

            avatar_dir = ensure_upload_dirs()
            filename = f"{user_id}_{uuid.uuid4().hex[:12]}.jpg"
            output_path = avatar_dir / filename
            cropped.save(output_path, format="JPEG", quality=88, optimize=True)
    except UnidentifiedImageError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The uploaded file is not a valid image.",
        )
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not process the uploaded image. Please try another photo.",
        )

    # Remove old avatar file only after the new one is saved cleanly
    delete_local_avatar(old_avatar_url)

    return f"/uploads/{AVATAR_SUBDIR}/{filename}"