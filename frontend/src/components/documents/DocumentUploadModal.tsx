import { useCallback, useState } from 'react';
import { X } from 'lucide-react';
import { uploadProjectDocumentWithProgress } from '../../services/api';
import type { ProjectDocument, ProjectDocumentCategory } from '../../types';

const CATEGORIES: { id: ProjectDocumentCategory; label: string }[] = [
  { id: 'contratto', label: 'Contratto' },
  { id: 'brief', label: 'Brief' },
  { id: 'consegna', label: 'Consegna' },
  { id: 'fattura', label: 'Fattura' },
  { id: 'immagine', label: 'Immagine' },
  { id: 'cad', label: 'CAD' },
  { id: 'altro', label: 'Altro' },
];

type Props = {
  projectId: string;
  isLead: boolean;
  onClose: () => void;
  onUploaded: (doc: ProjectDocument) => void;
};

export default function DocumentUploadModal({ projectId, isLead, onClose, onUploaded }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [category, setCategory] = useState<ProjectDocumentCategory>('altro');
  const [visibleTo, setVisibleTo] = useState<'team' | 'chief_only'>('team');
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');

  const pick = useCallback((f: File | null) => {
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) {
      setErr('File troppo grande (max 50MB)');
      return;
    }
    setFile(f);
    setErr('');
  }, []);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files[0];
    pick(f);
  };

  const submit = async () => {
    if (!file) return;
    if (!isLead && visibleTo === 'chief_only') {
      setErr('Solo il capofila può limitare la visibilità');
      return;
    }
    setUploading(true);
    setErr('');
    setProgress(0);
    try {
      const doc = await uploadProjectDocumentWithProgress(
        projectId,
        file,
        {
          display_name: displayName || undefined,
          file_category: category,
          visible_to: visibleTo,
        },
        setProgress
      );
      onUploaded(doc);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload fallito');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center glass-scrim p-4">
      <div className="brok-panel shadow-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="p-4 border-b border-white/10 flex justify-between items-center">
          <h3 className="font-semibold text-brok-inverse">Carica documento</h3>
          <button type="button" onClick={onClose} className="p-1 text-brok-muted hover:text-brok-inverse">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 space-y-4">
          {err && (
            <div className="p-3 rounded-lg bg-red-500/20 text-red-400 text-sm border border-red-500/30">{err}</div>
          )}

          <div
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && document.getElementById('doc-file-input')?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={onDrop}
            onClick={() => document.getElementById('doc-file-input')?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition ${
              drag ? 'border-brok bg-brok/10' : 'border-white/20 hover:border-white/40'
            }`}
          >
            <p className="text-brok-muted text-sm">
              📎 Trascina qui il file oppure clicca per selezionare
            </p>
            <p className="text-xs text-brok-muted mt-2">Max 50MB · PDF, immagini, Word, Excel, DXF/DWG, ZIP…</p>
            <input
              id="doc-file-input"
              type="file"
              className="hidden"
              onChange={(e) => pick(e.target.files?.[0] ?? null)}
            />
            {file && <p className="mt-3 text-sm text-brok-inverse font-medium truncate">{file.name}</p>}
          </div>

          {uploading && (
            <div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-brok transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-xs text-brok-muted mt-1 text-center">{progress}%</p>
            </div>
          )}

          <div>
            <label className="block text-sm text-brok-muted mb-1">Nome leggibile (opzionale)</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="glass-field w-full py-2"
            />
          </div>

          <div>
            <p className="text-sm text-brok-muted mb-2">Categoria</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border transition ${
                    category === c.id
                      ? 'bg-brok/30 border-brok text-brok-inverse'
                      : 'border-white/15 text-brok-muted hover:border-white/30'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {isLead && (
            <div>
              <p className="text-sm text-brok-muted mb-2">Visibilità</p>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="vis"
                  checked={visibleTo === 'team'}
                  onChange={() => setVisibleTo('team')}
                  className="accent-brok"
                />
                <span className="text-brok-inverse text-sm">Tutto il team</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer mt-2">
                <input
                  type="radio"
                  name="vis"
                  checked={visibleTo === 'chief_only'}
                  onChange={() => setVisibleTo('chief_only')}
                  className="accent-brok"
                />
                <span className="text-brok-inverse text-sm">Solo capofila</span>
              </label>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-white/20 text-brok-muted hover:text-brok-inverse"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={!file || uploading}
              onClick={submit}
              className="px-4 py-2 rounded-lg bg-brok text-white font-medium disabled:opacity-50"
            >
              {uploading ? 'Caricamento…' : 'Carica'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
