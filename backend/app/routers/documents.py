"""Documenti allegati ai progetti (upload, lista, download, preview, patch, delete)."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse, JSONResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.database import get_db
from app.models import Project, ProjectDocument, TeamMember, User
from app.routers.dependencies import get_current_user
from app.schemas.document import DocumentUploaderOut, ProjectDocumentOut, ProjectDocumentPatch
from app.services.document_service import (
    delete_file,
    file_disk_path,
    preview_available_for_mime,
    read_upload_limited,
    save_file_bytes,
)
from app.services.timeline_service import emit_timeline_event

router = APIRouter()

DXF_MIMES = frozenset({"image/vnd.dxf", "application/dxf"})


async def _project_access(
    db: AsyncSession,
    project_id: UUID,
    user: User,
) -> tuple[Project, Literal["chief", "member"]]:
    result = await db.execute(
        select(Project).where(Project.id == project_id),
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Progetto non trovato")
    if project.lead_id == user.id:
        return project, "chief"
    m_result = await db.execute(
        select(TeamMember).where(
            TeamMember.project_id == project_id,
            TeamMember.user_id == user.id,
            TeamMember.membership_status == "active",
        ),
    )
    member = m_result.scalar_one_or_none()
    if member:
        return project, "member"
    raise HTTPException(status_code=403, detail="Accesso negato")


def _uploader_out(u: User) -> DocumentUploaderOut:
    avatar = None
    if u.professional_profile and u.professional_profile.avatar_url:
        avatar = u.professional_profile.avatar_url
    return DocumentUploaderOut(
        id=u.id,
        full_name=u.full_name,
        avatar_url=avatar,
    )


def _doc_to_out(doc: ProjectDocument, uploader: User) -> ProjectDocumentOut:
    return ProjectDocumentOut(
        id=doc.id,
        filename=doc.filename,
        display_name=doc.display_name,
        file_size=doc.file_size,
        mime_type=doc.mime_type,
        file_category=doc.file_category,
        description=doc.description,
        uploaded_by=_uploader_out(uploader),
        visible_to=doc.visible_to,
        preview_available=preview_available_for_mime(doc.mime_type),
        created_at=doc.created_at,
    )


async def _get_document(
    db: AsyncSession,
    project_id: UUID,
    doc_id: UUID,
) -> ProjectDocument | None:
    result = await db.execute(
        select(ProjectDocument)
        .options(
            selectinload(ProjectDocument.uploader).selectinload(User.professional_profile),
        )
        .where(
            ProjectDocument.id == doc_id,
            ProjectDocument.project_id == project_id,
        ),
    )
    return result.scalar_one_or_none()


def _can_see_document(
    doc: ProjectDocument,
    role: Literal["chief", "member"],
) -> bool:
    if doc.visible_to == "team":
        return True
    return role == "chief"


@router.get("/{project_id}/documents", response_model=list[ProjectDocumentOut])
async def list_documents(
    project_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _, role = await _project_access(db, project_id, user)
    result = await db.execute(
        select(ProjectDocument)
        .options(
            selectinload(ProjectDocument.uploader).selectinload(User.professional_profile),
        )
        .where(ProjectDocument.project_id == project_id)
        .order_by(ProjectDocument.created_at.desc()),
    )
    rows = result.scalars().all()
    out: list[ProjectDocumentOut] = []
    for doc in rows:
        if not _can_see_document(doc, role):
            continue
        u = doc.uploader
        if not u:
            continue
        out.append(_doc_to_out(doc, u))
    return out


@router.post("/{project_id}/documents", response_model=ProjectDocumentOut)
async def upload_document(
    project_id: UUID,
    file: UploadFile = File(...),
    display_name: str | None = Form(None),
    description: str | None = Form(None),
    file_category: str = Form("altro"),
    visible_to: str = Form("team"),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    project, role = await _project_access(db, project_id, user)
    if visible_to not in ("team", "chief_only"):
        raise HTTPException(status_code=400, detail="visible_to non valido")
    if visible_to == "chief_only" and role != "chief":
        raise HTTPException(
            status_code=400,
            detail="Solo il capofila può caricare documenti visibili solo a lui",
        )
    valid_cat = (
        "contratto",
        "brief",
        "consegna",
        "fattura",
        "immagine",
        "cad",
        "altro",
    )
    if file_category not in valid_cat:
        raise HTTPException(status_code=400, detail="Categoria non valida")

    content, sniffed_mime = await read_upload_limited(file)
    stored_name, size = save_file_bytes(str(project_id), file.filename or "file", content)

    doc = ProjectDocument(
        project_id=project.id,
        uploaded_by=user.id,
        filename=file.filename or stored_name,
        stored_filename=stored_name,
        file_size=size,
        mime_type=sniffed_mime,
        file_category=file_category,
        display_name=display_name.strip() if display_name else None,
        description=description.strip() if description else None,
        visible_to=visible_to,
    )
    db.add(doc)
    await db.flush()
    await emit_timeline_event(
        db,
        project.id,
        "document_uploaded",
        f"{user.full_name} ha caricato «{doc.filename}»",
        actor_user_id=user.id,
        payload={
            "document_id": str(doc.id),
            "filename": doc.filename,
            "category": doc.file_category,
        },
    )
    await db.commit()
    await db.refresh(doc)
    await db.refresh(user, ["professional_profile"])
    return _doc_to_out(doc, user)


@router.get("/{project_id}/documents/{doc_id}/download")
async def download_document(
    project_id: UUID,
    doc_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _, role = await _project_access(db, project_id, user)
    doc = await _get_document(db, project_id, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Documento non trovato")
    if not _can_see_document(doc, role):
        raise HTTPException(status_code=403, detail="Accesso negato")

    path = file_disk_path(str(project_id), doc.stored_filename)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="File non trovato su disco")

    return FileResponse(
        path=str(path),
        filename=doc.filename,
        media_type=doc.mime_type,
        content_disposition_type="attachment",
    )


@router.get("/{project_id}/documents/{doc_id}/preview")
async def preview_document(
    project_id: UUID,
    doc_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _, role = await _project_access(db, project_id, user)
    doc = await _get_document(db, project_id, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Documento non trovato")
    if not _can_see_document(doc, role):
        raise HTTPException(status_code=403, detail="Accesso negato")

    if not preview_available_for_mime(doc.mime_type):
        raise HTTPException(
            status_code=400,
            detail="Anteprima non disponibile per questo tipo di file",
        )

    path = file_disk_path(str(project_id), doc.stored_filename)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="File non trovato su disco")

    if doc.mime_type in DXF_MIMES:
        raw = path.read_bytes()
        text = raw.decode("latin-1", errors="replace")
        return JSONResponse({"format": "dxf", "text": text})

    return FileResponse(
        path=str(path),
        media_type=doc.mime_type,
        filename=doc.filename,
        content_disposition_type="inline",
    )


@router.delete("/{project_id}/documents/{doc_id}")
async def delete_document(
    project_id: UUID,
    doc_id: UUID,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _, role = await _project_access(db, project_id, user)
    doc = await _get_document(db, project_id, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Documento non trovato")
    if doc.uploaded_by != user.id and role != "chief":
        raise HTTPException(status_code=403, detail="Non autorizzato a eliminare questo file")

    fn = doc.filename
    doc_uuid = str(doc.id)
    await emit_timeline_event(
        db,
        project_id,
        "document_deleted",
        f"Documento eliminato: {fn}",
        actor_user_id=user.id,
        payload={"document_id": doc_uuid},
    )
    delete_file(str(project_id), doc.stored_filename)
    await db.delete(doc)
    await db.commit()
    return {"message": "Documento eliminato"}


@router.patch("/{project_id}/documents/{doc_id}", response_model=ProjectDocumentOut)
async def patch_document(
    project_id: UUID,
    doc_id: UUID,
    body: ProjectDocumentPatch,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _, role = await _project_access(db, project_id, user)
    doc = await _get_document(db, project_id, doc_id)
    if not doc:
        raise HTTPException(status_code=404, detail="Documento non trovato")
    if doc.uploaded_by != user.id and role != "chief":
        raise HTTPException(status_code=403, detail="Non autorizzato a modificare questo file")

    if body.visible_to == "chief_only" and role != "chief":
        raise HTTPException(
            status_code=400,
            detail="Solo il capofila può impostare visibilità solo capofila",
        )

    if body.display_name is not None:
        doc.display_name = body.display_name.strip() or None
    if body.description is not None:
        doc.description = body.description.strip() or None
    if body.file_category is not None:
        doc.file_category = body.file_category
    if body.visible_to is not None:
        doc.visible_to = body.visible_to

    await db.commit()
    await db.refresh(doc)
    uploader = doc.uploader
    if not uploader:
        u_result = await db.execute(
            select(User)
            .options(selectinload(User.professional_profile))
            .where(User.id == doc.uploaded_by),
        )
        uploader = u_result.scalar_one()
    return _doc_to_out(doc, uploader)
