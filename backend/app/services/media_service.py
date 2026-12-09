import io
import os
import re
import uuid
from pathlib import Path
from urllib.parse import urlparse
import cloudinary
import cloudinary.uploader
from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.config import settings

UPLOAD_ROOT = Path(__file__).resolve().parents[2] / "uploads"
AVATAR_SUBDIR = "avatars"
COVER_SUBDIR = "covers"

MAX_AVATAR_BYTES = 5 * 1024 * 1024   # 5 MB
MAX_COVER_BYTES = 8 * 1024 * 1024    # 8 MB
ALLOWED_CONTENT_TYPES = {"image/jpeg", "image/png", "image/webp"}

AVATAR_SIZE = (400, 400)
COVER_SIZE = (1200, 400)


def is_cloudinary_enabled() -> bool:
    if os.getenv("PYTEST_CURRENT_TEST"):
        return False
    return bool(
        settings.CLOUDINARY_CLOUD_NAME.strip()
        and settings.CLOUDINARY_API_KEY.strip()
        and settings.CLOUDINARY_API_SECRET.strip()
    )


def _configure_cloudinary() -> None:
    cloudinary.config(
        cloud_name=settings.CLOUDINARY_CLOUD_NAME.strip(),
        api_key=settings.CLOUDINARY_API_KEY.strip(),
        api_secret=settings.CLOUDINARY_API_SECRET.strip(),
        secure=True,
    )


def ensure_upload_dirs() -> tuple[Path, Path]:
    avatar_dir = UPLOAD_ROOT / AVATAR_SUBDIR
    cover_dir = UPLOAD_ROOT / COVER_SUBDIR
    avatar_dir.mkdir(parents=True, exist_ok=True)
    cover_dir.mkdir(parents=True, exist_ok=True)
    return avatar_dir, cover_dir


def _extract_cloudinary_public_id(url: str) -> str | None:
    parsed = urlparse(url)
    if "res.cloudinary.com" not in parsed.netloc:
        return None
    marker = "/upload/"
    if marker not in parsed.path:
        return None
    after_upload = parsed.path.split(marker, 1)[1]
    # Strip optional version segment like v1712345678/
    after_upload = re.sub(r"^v\d+/", "", after_upload)
    # Strip file extension
    return re.sub(r"\.[a-zA-Z0-9]+$", "", after_upload)


def _delete_media_file(file_url: str | None, subdir: str) -> None:
    if not file_url:
        return

    # 1. Delete from Cloudinary if it is a Cloudinary URL
    if file_url.startswith("https://") and is_cloudinary_enabled():
        public_id = _extract_cloudinary_public_id(file_url)
        if public_id:
            try:
                _configure_cloudinary()
                cloudinary.uploader.destroy(public_id, resource_type="image")
            except Exception:
                pass
        return

    # 2. Delete from local disk if it is a local /uploads/ file
    if not file_url.startswith(f"/uploads/{subdir}/"):
        return

    filename = Path(file_url).name
    target_path = (UPLOAD_ROOT / subdir / filename).resolve()
    allowed_dir = (UPLOAD_ROOT / subdir).resolve()

    if target_path.parent == allowed_dir and target_path.exists():
        target_path.unlink(missing_ok=True)


def delete_local_avatar(avatar_url: str | None) -> None:
    _delete_media_file(avatar_url, AVATAR_SUBDIR)


def delete_local_cover(cover_url: str | None) -> None:
    _delete_media_file(cover_url, COVER_SUBDIR)


async def _process_and_save_image(
    upload: UploadFile,
    subdir: str,
    prefix: str,
    target_size: tuple[int, int],
    max_bytes: int,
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

    if len(raw_bytes) > max_bytes:
        mb = max_bytes // (1024 * 1024)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Image must be smaller than {mb} MB.",
        )

    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img)

            if img.mode in ("RGBA", "LA", "P"):
                rgba = img.convert("RGBA")
                background = Image.new("RGB", rgba.size, (250, 246, 239))
                background.paste(rgba, mask=rgba.split()[-1])
                rgb_img = background
            else:
                rgb_img = img.convert("RGB")

            cropped = ImageOps.fit(
                rgb_img, target_size, method=Image.Resampling.LANCZOS
            )

            out_buf = io.BytesIO()
            cropped.save(out_buf, format="JPEG", quality=88, optimize=True)
            jpeg_bytes = out_buf.getvalue()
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

    file_stem = f"{prefix}_{uuid.uuid4().hex[:12]}"

    # Upload to Cloudinary when configured (Production)
    if is_cloudinary_enabled():
        try:
            _configure_cloudinary()
            result = cloudinary.uploader.upload(
                io.BytesIO(jpeg_bytes),
                folder=f"raahi/{subdir}",
                public_id=file_stem,
                resource_type="image",
                format="jpg",
                overwrite=True,
            )
            return result["secure_url"]
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Cloud media upload failed. Please try again in a moment.",
            )

    # Local disk fallback (Development & Pytest)
    ensure_upload_dirs()
    filename = f"{file_stem}.jpg"
    output_path = UPLOAD_ROOT / subdir / filename
    output_path.write_bytes(jpeg_bytes)
    return f"/uploads/{subdir}/{filename}"


async def save_profile_avatar(
    user_id: uuid.UUID,
    upload: UploadFile,
    old_avatar_url: str | None = None,
) -> str:
    new_url = await _process_and_save_image(
        upload=upload,
        subdir=AVATAR_SUBDIR,
        prefix=str(user_id),
        target_size=AVATAR_SIZE,
        max_bytes=MAX_AVATAR_BYTES,
    )
    delete_local_avatar(old_avatar_url)
    return new_url


async def save_community_cover(
    community_id: uuid.UUID,
    upload: UploadFile,
    old_cover_url: str | None = None,
) -> str:
    new_url = await _process_and_save_image(
        upload=upload,
        subdir=COVER_SUBDIR,
        prefix=str(community_id),
        target_size=COVER_SIZE,
        max_bytes=MAX_COVER_BYTES,
    )
    delete_local_cover(old_cover_url)
    return new_url