import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import DocumentCard from './DocumentCard';
import DocumentUploadModal from './DocumentUploadModal';
import DocumentPreviewModal from './DocumentPreviewModal';
import {
  downloadProjectDocument,
  listProjectDocuments,
} from '../../services/api';
import type { ProjectDocument, ProjectDocumentCategory } from '../../types';

const FILTER_ALL = 'all' as const;

type Filter = typeof FILTER_ALL | ProjectDocumentCategory;

const FILTER_CHIPS: { id: Filter; label: string }[] = [
  { id: FILTER_ALL, label: 'Tutti' },
  { id: 'contratto', label: 'Contratti' },
  { id: 'brief', label: 'Brief' },
  { id: 'consegna', label: 'Consegne' },
  { id: 'fattura', label: 'Fatture' },
  { id: 'immagine', label: 'Immagini' },
  { id: 'cad', label: 'CAD' },
  { id: 'altro', label: 'Altro' },
];

type Props = {
  projectId: string;
  isLead: boolean;
  currentUserId: string | null;
};

export default function ProjectDocumentsTab({ projectId, isLead, currentUserId }: Props) {
  const [items, setItems] = useState<ProjectDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<Filter>(FILTER_ALL);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<ProjectDocument | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    setErr('');
    listProjectDocuments(projectId)
      .then(setItems)
      .catch((e) => setErr(e instanceof Error ? e.message : 'Errore'))
      .finally(() => setLoading(false));
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (filter === FILTER_ALL) return items;
    return items.filter((d) => d.file_category === filter);
  }, [items, filter]);

  const canUpload = isLead || (currentUserId != null);

  const canDeleteDoc = (doc: ProjectDocument) =>
    isLead || (currentUserId != null && doc.uploaded_by.id === currentUserId);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-lg font-semibold text-brok-inverse">Documenti del progetto</h2>
        {canUpload && (
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brok text-white font-medium hover:bg-brok-hover w-fit"
          >
            <Plus className="w-4 h-4" />
            Carica documento
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <span className="text-sm text-brok-muted">Filtra:</span>
        {FILTER_CHIPS.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFilter(c.id)}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition ${
              filter === c.id
                ? 'bg-brok/25 border-brok text-brok-inverse'
                : 'border-white/15 text-brok-muted hover:border-white/30'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {err && (
        <div className="p-3 rounded-lg bg-red-500/15 text-red-400 text-sm border border-red-500/30">{err}</div>
      )}

      {loading && (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-2 border-brok border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {!loading && filtered.length === 0 && (
        <p className="text-brok-muted text-center py-12">Nessun documento in questa vista.</p>
      )}

      {!loading && filtered.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((doc) => (
            <DocumentCard
              key={doc.id}
              doc={doc}
              onPreview={() => setPreviewDoc(doc)}
              onDownload={() => downloadProjectDocument(projectId, doc.id, doc.filename)}
            />
          ))}
        </div>
      )}

      {uploadOpen && (
        <DocumentUploadModal
          projectId={projectId}
          isLead={isLead}
          onClose={() => setUploadOpen(false)}
          onUploaded={() => load()}
        />
      )}

      {previewDoc && (
        <DocumentPreviewModal
          projectId={projectId}
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onDeleted={load}
          canDelete={canDeleteDoc(previewDoc)}
        />
      )}
    </div>
  );
}
