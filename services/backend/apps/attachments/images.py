from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

from django.core.files.uploadedfile import SimpleUploadedFile, UploadedFile
from PIL import Image, ImageOps, UnidentifiedImageError


@dataclass(frozen=True)
class OptimizedImage:
    file: UploadedFile
    original_filename: str
    content_type: str
    width: int
    height: int


def optimize_uploaded_image(
    upload: UploadedFile,
    *,
    max_dimension: int,
    quality: int,
    method: int = 4,
) -> OptimizedImage:
    original_filename = Path(upload.name).name
    original_content_type = getattr(upload, "content_type", "application/octet-stream")
    upload.seek(0)

    try:
        with Image.open(upload) as source:
            source.load()
            image = ImageOps.exif_transpose(source)
            original_dimensions = image.size

            image.thumbnail(
                (max_dimension, max_dimension),
                Image.Resampling.LANCZOS,
            )
            output_dimensions = image.size

            has_transparency = image.mode in {"RGBA", "LA"} or (
                image.mode == "P" and "transparency" in image.info
            )
            image = image.convert("RGBA" if has_transparency else "RGB")

            output = BytesIO()
            image.save(
                output,
                format="WEBP",
                quality=quality,
                method=method,
            )
    except (Image.DecompressionBombError, UnidentifiedImageError, OSError) as exc:
        raise ValueError("Image content is invalid.") from exc

    optimized_content = output.getvalue()
    was_resized = output_dimensions != original_dimensions
    if not was_resized and len(optimized_content) >= upload.size:
        upload.seek(0)
        return OptimizedImage(
            file=upload,
            original_filename=original_filename,
            content_type=original_content_type,
            width=output_dimensions[0],
            height=output_dimensions[1],
        )

    optimized_upload = SimpleUploadedFile(
        f"{Path(original_filename).stem}.webp",
        optimized_content,
        content_type="image/webp",
    )
    return OptimizedImage(
        file=optimized_upload,
        original_filename=original_filename,
        content_type="image/webp",
        width=output_dimensions[0],
        height=output_dimensions[1],
    )


def verify_uploaded_image(upload: UploadedFile) -> tuple[int, int]:
    upload.seek(0)
    try:
        with Image.open(upload) as image:
            if image.format not in {"JPEG", "PNG", "WEBP"}:
                raise ValueError("Unsupported image format.")
            dimensions = image.size
            image.verify()
    except ValueError:
        raise
    except (Image.DecompressionBombError, UnidentifiedImageError, OSError) as exc:
        raise ValueError("Image content is invalid.") from exc
    finally:
        upload.seek(0)
    return dimensions


def read_image_dimensions(fileobj) -> tuple[int, int] | None:
    """Width and height of an already-stored image, or None if unreadable.

    Used by the worker to fill in rows the old pipeline recorded at
    re-encode time. Returns None rather than raising for an image that opens
    but will not report a size: the row is still a perfectly good file, and
    failing it over missing metadata would hide it from its owner.
    """
    try:
        fileobj.seek(0)
        with Image.open(fileobj) as image:
            return image.size
    except (Image.DecompressionBombError, UnidentifiedImageError, OSError):
        return None
