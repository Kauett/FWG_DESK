"""
Secure image upload validation and EXIF/GPS metadata stripping utilities.
"""
import io
import uuid
from pathlib import Path

from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework import serializers

ALLOWED_IMAGE_EXTENSIONS = {'.jpg', '.jpeg', '.png', '.webp'}
ALLOWED_IMAGE_FORMATS = {'JPEG', 'PNG', 'WEBP'}
FORMAT_TO_EXT = {
    'JPEG': '.jpg',
    'PNG': '.png',
    'WEBP': '.webp',
}
MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB


def validate_and_strip_image_metadata(uploaded_file, max_size_bytes: int = MAX_IMAGE_SIZE_BYTES) -> ContentFile:
    """Validate uploaded image type/size and re-encode without EXIF/GPS metadata.

    Protects LGPD privacy by removing camera GPS coordinates, device metadata,
    and other embedded EXIF/XMP/IPTC tags before storing the file.
    """
    if uploaded_file is None:
        return None

    file_size = getattr(uploaded_file, 'size', None)
    if file_size is not None and file_size > max_size_bytes:
        max_mb = max_size_bytes // (1024 * 1024)
        raise serializers.ValidationError(
            f'A imagem excede o limite máximo permitido de {max_mb} MB.'
        )

    original_name = getattr(uploaded_file, 'name', '') or ''
    ext = Path(original_name).suffix.lower()
    if ext and ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise serializers.ValidationError(
            'Formato de imagem não permitido. Utilize JPG, JPEG, PNG ou WEBP.'
        )

    try:
        if hasattr(uploaded_file, 'seek'):
            uploaded_file.seek(0)
        with Image.open(uploaded_file) as verified_img:
            img_format = (verified_img.format or '').upper()
            verified_img.verify()
    except (UnidentifiedImageError, OSError, ValueError) as exc:
        raise serializers.ValidationError(
            'Arquivo inválido ou corrompido. Envie uma imagem válida (JPG, PNG ou WEBP).'
        ) from exc

    if img_format not in ALLOWED_IMAGE_FORMATS:
        raise serializers.ValidationError(
            'Tipo de imagem não suportado. Utilize JPG, PNG ou WEBP.'
        )

    if hasattr(uploaded_file, 'seek'):
        uploaded_file.seek(0)

    with Image.open(uploaded_file) as source_img:
        transposed = ImageOps.exif_transpose(source_img)

        if img_format == 'JPEG':
            if transposed.mode not in ('RGB', 'L'):
                transposed = transposed.convert('RGB')
        elif transposed.mode == 'P':
            transposed = transposed.convert('RGBA')

        # Paste pixel data into a brand-new image to guarantee zero EXIF/GPS/IPTC metadata
        clean_img = Image.new(transposed.mode, transposed.size)
        clean_img.paste(transposed)

        buffer = io.BytesIO()
        save_kwargs = {'format': img_format}
        if img_format == 'JPEG':
            save_kwargs.update({'quality': 85, 'optimize': True})
        elif img_format == 'WEBP':
            save_kwargs.update({'quality': 85, 'method': 4})
        elif img_format == 'PNG':
            save_kwargs.update({'optimize': True})

        clean_img.save(buffer, **save_kwargs)

    safe_ext = FORMAT_TO_EXT[img_format]
    safe_name = f'{uuid.uuid4().hex}{safe_ext}'
    return ContentFile(buffer.getvalue(), name=safe_name)


def build_protected_media_url(request, file_field) -> str | None:
    """Return the authenticated /api/v1/media/<path> URL for a FileField/ImageField."""
    if not file_field or not getattr(file_field, 'name', ''):
        return None
    relative_url = f'/api/v1/media/{file_field.name.lstrip("/")}'
    if request is not None:
        return request.build_absolute_uri(relative_url)
    return relative_url
