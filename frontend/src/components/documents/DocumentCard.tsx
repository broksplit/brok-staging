import { Download, Eye, FileSpreadsheet, FileText, Image as ImageIcon, Shapes } from 'lucide-react';
import type { ProjectDocument } from '../../types';

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function iconFor(doc: ProjectDocument) {
  const m = doc.mime_type;
  if (m.startsWith('image/')) return <ImageIcon className="w-10 h-10 text-brok" />;
  if (m === 'application/pdf' || doc.filename.toLowerCase().endsWith('.pdf')) {
    return <FileText className="w-10 h-10 text-red-400/90" />;
  }
  if (m.includes('spreadsheet') || doc.filename.match(/\.xlsx?$/i)) {
    return <FileSpreadsheet className="w-10 h-10 text-emerald-400/90" />;
  }
  if (m.includes('word') || doc.filename.match(/\.docx?$/i)) {
    return <FileText className="w-10 h-10 text-blue-400/90" />;
  }
  if (m.includes('dxf') || m.includes('dwg') || doc.file_category === 'cad') {
    return <Shapes className="w-10 h-10 text-amber-400/90" />;
  }
  return <FileText className="w-10 h-10 text-brok-muted" />;
}

type Props = {
  doc: ProjectDocument;
  onPreview: () => void;
  onDownload: () => void;
};

export default function DocumentCard({ doc, onPreview, onDownload }: Props) {
  const label = doc.display_name || doc.filename;
  return (
    <div
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onPreview()}
      onClick={() => onPreview()}
      className="glass-card glass-card-interactive p-4 cursor-pointer flex flex-col gap-3 min-h-[180px]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="shrink-0">{iconFor(doc)}</div>
        <div className="flex gap-1 shrink-0">
          {doc.preview_available && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPreview();
              }}
              className="p-2 rounded-lg border border-white/15 text-brok-muted hover:text-brok hover:bg-white/5"
              title="Anteprima"
            >
              <Eye className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onDownload();
            }}
            className="p-2 rounded-lg border border-white/15 text-brok-muted hover:text-brok hover:bg-white/5"
            title="Scarica"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-brok-inverse line-clamp-2 break-all" title={label}>
          {label}
        </p>
        <p className="text-xs text-brok-muted mt-1">{formatBytes(doc.file_size)}</p>
        <p className="text-xs text-brok-muted truncate">{doc.uploaded_by.full_name}</p>
      </div>
    </div>
  );
}
