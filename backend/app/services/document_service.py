"""Salvataggio file documenti su disco e validazione tipo reale."""

import io
import zipfile
from pathlib import Path
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status

# backend/uploads/documents/{project_id}/
_BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent
UPLOAD_DIR = _BACKEND_ROOT / "uploads" / "documents"

MAX_FILE_BYTES = 50 * 1024 * 1024

ALLOWED_MIME_TYPES = frozenset(
    {
        "application/pdf",
        "image/jpeg",
        "image/png",
        "image/gif",
        "image/webp",
        "image/svg+xml",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/msword",
        "application/vnd.ms-excel",
        "text/plain",
        "text/csv",
        "text/markdown",
        "image/vnd.dxf",
        "application/dxf",
        "application/acad",
        "image/vnd.dwg",
        "application/zip",
        "application/x-zip-compressed",
    }
)

# MIME che non hanno anteprima in-app (solo download)
NO_PREVIEW_MIMES = frozenset(
    {
        "application/acad",
        "image/vnd.dwg",
        "application/zip",
        "application/x-zip-compressed",
        "application/msword",
        "application/vnd.ms-excel",
    }
)


def get_upload_path(project_id: str) -> Path:
    path = UPLOAD_DIR / str(project_id)
    path.mkdir(parents=True, exist_ok=True)
    return path


def _peek_ooxml_kind(data: bytes) -> str | None:
    """Distingue docx/xlsx da zip generico."""
    if len(data) < 4 or data[:4] != b"PK\x03\x04":
        return None
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            names = set(zf.namelist())
    except zipfile.BadZipFile:
        return None
    if "word/document.xml" in names:
        return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    if "xl/workbook.xml" in names:
        return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    return None


def _is_dwg(data: bytes) -> bool:
    """DWG binario: prefisso ASCII tipo AC1018, AC1032, ..."""
    if len(data) < 6:
        return False
    return data[:4] == b"AC10" or (data[:2] == b"AC" and data[2:4].isdigit())


def _dxf_text_hint(data: bytes) -> bool:
    head = data[:4096]
    try:
        s = head.decode("utf-8", errors="ignore").upper()
    except Exception:
        return False
    return "SECTION" in s and ("ENTITIES" in s or "HEADER" in s or "TABLES" in s)


def sniff_mime_type(data: bytes, original_filename: str) -> str | None:
    """Determina il MIME dai magic bytes (e nome file come ultimo fallback)."""
    try:
        import filetype

        kind = filetype.guess(data)
        if kind and kind.mime in ALLOWED_MIME_TYPES:
            return kind.mime
        if kind and kind.mime == "application/zip":
            inner = _peek_ooxml_kind(data)
            if inner:
                return inner
    except Exception:
        pass

    ooxml = _peek_ooxml_kind(data)
    if ooxml:
        return ooxml

    if len(data) >= 4 and data[:4] == b"%PDF":
        return "application/pdf"

    if _is_dwg(data):
        return "image/vnd.dwg"

    if _dxf_text_hint(data):
        return "application/dxf"

    ext = Path(original_filename).suffix.lower()
    ext_map = {
        ".pdf": "application/pdf",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".gif": "image/gif",
        ".webp": "image/webp",
        ".svg": "image/svg+xml",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".doc": "application/msword",
        ".xls": "application/vnd.ms-excel",
        ".txt": "text/plain",
        ".csv": "text/csv",
        ".md": "text/markdown",
        ".dxf": "application/dxf",
        ".dwg": "image/vnd.dwg",
        ".zip": "application/zip",
    }
    return ext_map.get(ext)


def preview_available_for_mime(mime: str) -> bool:
    return mime not in NO_PREVIEW_MIMES


async def read_upload_limited(file: UploadFile) -> tuple[bytes, str]:
    """Legge l'upload con limite 50MB e restituisce (bytes, mime sniffato)."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_FILE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="File troppo grande (max 50MB)",
            )
        chunks.append(chunk)
    content = b"".join(chunks)
    if not content:
        raise HTTPException(status_code=400, detail="File vuoto")

    sniffed = sniff_mime_type(content, file.filename or "")
    if not sniffed or sniffed not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Tipo di file non consentito o non riconosciuto",
        )
    return content, sniffed


def save_file_bytes(project_id: str, original_filename: str, content: bytes) -> tuple[str, int]:
    ext = Path(original_filename).suffix.lower() or ""
    if ext not in {
        ".pdf",
        ".jpg",
        ".jpeg",
        ".png",
        ".gif",
        ".webp",
        ".svg",
        ".docx",
        ".xlsx",
        ".doc",
        ".xls",
        ".txt",
        ".csv",
        ".md",
        ".dxf",
        ".dwg",
        ".zip",
    }:
        ext = ""
    stored_name = f"{uuid4()}{ext}"
    dest = get_upload_path(project_id) / stored_name
    dest.write_bytes(content)
    return stored_name, len(content)


def delete_file(project_id: str, stored_filename: str) -> None:
    path = get_upload_path(project_id) / stored_filename
    if path.exists():
        path.unlink()


def file_disk_path(project_id: str, stored_filename: str) -> Path:
    return get_upload_path(project_id) / stored_filename
