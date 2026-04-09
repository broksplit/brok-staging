import { useEffect, useState } from 'react';
import { ArrowLeft, Download, Trash2 } from 'lucide-react';
import { Document, Page, pdfjs } from 'react-pdf';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import ReactMarkdown from 'react-markdown';
import DxfViewer from './DxfViewer';
import {
  deleteProjectDocument,
  downloadProjectDocument,
  fetchDocumentPreview,
} from '../../services/api';
import type { ProjectDocument } from '../../types';

import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

type Props = {
  projectId: string;
  doc: ProjectDocument | null;
  onClose: () => void;
  onDeleted: () => void;
  canDelete: boolean;
};

export default function DocumentPreviewModal({ projectId, doc, onClose, onDeleted, canDelete }: Props) {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [pdfPages, setPdfPages] = useState(0);
  const [pdfPage, setPdfPage] = useState(1);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [previewKind, setPreviewKind] = useState<
    'idle' | 'pdf' | 'image' | 'svg' | 'docx' | 'xlsx' | 'text' | 'md' | 'dxf' | 'dwg' | 'none'
  >('idle');
  const [htmlOffice, setHtmlOffice] = useState('');
  const [textContent, setTextContent] = useState('');
  const [dxfText, setDxfText] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!doc) return;
    let revoked: string[] = [];
    setLoading(true);
    setErr('');
    setPreviewKind('idle');
    setHtmlOffice('');
    setTextContent('');
    setDxfText('');
    setPdfPage(1);
    setPdfPages(0);

    const mime = doc.mime_type;
    const isDwg =
      mime === 'application/acad' ||
      mime === 'image/vnd.dwg' ||
      doc.filename.toLowerCase().endsWith('.dwg');

    if (!doc.preview_available || isDwg) {
      setPreviewKind(isDwg ? 'dwg' : 'none');
      setLoading(false);
      return;
    }

    (async () => {
      try {
        const res = await fetchDocumentPreview(projectId, doc.id);
        if (res.kind === 'json' && res.data.format === 'dxf') {
          setDxfText(res.data.text);
          setPreviewKind('dxf');
          setLoading(false);
          return;
        }
        if (res.kind !== 'blob') return;
        const { blob, mime: ct } = res;
        const url = URL.createObjectURL(blob);
        revoked.push(url);
        setBlobUrl(url);

        if (ct === 'application/pdf' || mime === 'application/pdf') {
          setPreviewKind('pdf');
        } else if (ct.startsWith('image/svg') || mime.includes('svg')) {
          setPreviewKind('svg');
        } else if (ct.startsWith('image/')) {
          setPreviewKind('image');
        } else if (
          ct.includes('wordprocessingml') ||
          mime.includes('wordprocessingml') ||
          doc.filename.toLowerCase().endsWith('.docx')
        ) {
          const ab = await blob.arrayBuffer();
          const result = await mammoth.convertToHtml({ arrayBuffer: ab });
          setHtmlOffice(result.value);
          setPreviewKind('docx');
        } else if (
          ct.includes('spreadsheetml') ||
          mime.includes('spreadsheetml') ||
          doc.filename.toLowerCase().endsWith('.xlsx')
        ) {
          const ab = await blob.arrayBuffer();
          const wb = XLSX.read(ab, { type: 'array' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          const html = XLSX.utils.sheet_to_html(ws);
          setHtmlOffice(html);
          setPreviewKind('xlsx');
        } else if (mime === 'text/markdown' || doc.filename.toLowerCase().endsWith('.md')) {
          setTextContent(await blob.text());
          setPreviewKind('md');
        } else if (
          mime === 'text/plain' ||
          mime === 'text/csv' ||
          doc.filename.toLowerCase().endsWith('.txt') ||
          doc.filename.toLowerCase().endsWith('.csv')
        ) {
          setTextContent(await blob.text());
          setPreviewKind('text');
        } else {
          setPreviewKind('none');
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Errore anteprima');
        setPreviewKind('none');
      } finally {
        setLoading(false);
      }
    })();

    return () => {
      revoked.forEach((u) => URL.revokeObjectURL(u));
      setBlobUrl(null);
    };
  }, [doc, projectId]);

  const handleDownload = () => {
    if (!doc) return;
    downloadProjectDocument(projectId, doc.id, doc.filename).catch(() => {});
  };

  const handleDelete = async () => {
    if (!doc || !canDelete) return;
    if (!window.confirm('Eliminare questo documento?')) return;
    setDeleting(true);
    try {
      await deleteProjectDocument(projectId, doc.id);
      onDeleted();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Errore');
    } finally {
      setDeleting(false);
    }
  };

  if (!doc) return null;

  const title = doc.display_name || doc.filename;

  return (
    <div className="fixed inset-0 z-[60] flex flex-col glass-scrim">
      <header className="flex items-center justify-between gap-4 px-4 py-3 border-b border-white/[0.08] brok-chrome shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-2 text-brok-muted hover:text-brok-inverse text-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          Chiudi
        </button>
        <div className="flex-1 min-w-0 text-center">
          <p className="text-brok-inverse font-medium truncate">{title}</p>
          <p className="text-xs text-brok-muted">
            {formatBytes(doc.file_size)} · {doc.uploaded_by.full_name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/20 text-sm text-brok hover:bg-white/5"
          >
            <Download className="w-4 h-4" />
            Scarica
          </button>
          {canDelete && (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-500/40 text-sm text-red-400 hover:bg-red-500/10 disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
              Elimina
            </button>
          )}
        </div>
      </header>

      <div className="flex-1 overflow-auto p-4">
        {err && (
          <div className="max-w-3xl mx-auto p-4 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30">
            {err}
          </div>
        )}
        {loading && (
          <div className="flex justify-center py-20">
            <div className="w-10 h-10 border-2 border-brok border-t-transparent rounded-full animate-spin" />
          </div>
        )}

        {!loading && previewKind === 'dwg' && (
          <div className="flex flex-col items-center justify-center min-h-[40vh] gap-4 text-center max-w-md mx-auto">
            <span className="text-6xl" aria-hidden>
              📐
            </span>
            <p className="text-brok-muted">Anteprima non disponibile per file DWG</p>
            <p className="text-sm text-brok-muted/70">
              Apri con AutoCAD, LibreCAD o DraftSight
            </p>
            <button
              type="button"
              onClick={handleDownload}
              className="px-4 py-2 rounded-lg bg-brok text-white font-medium"
            >
              Scarica il file
            </button>
          </div>
        )}

        {!loading && previewKind === 'none' && (
          <p className="text-center text-brok-muted py-12">Anteprima non disponibile per questo file.</p>
        )}

        {!loading && previewKind === 'pdf' && blobUrl && (
          <div className="max-w-4xl mx-auto">
            <Document
              file={blobUrl}
              onLoadSuccess={({ numPages }) => setPdfPages(numPages)}
              loading={<div className="text-brok-muted text-center py-8">Caricamento PDF…</div>}
            >
              <div className="flex items-center justify-center gap-4 mb-4">
                <button
                  type="button"
                  disabled={pdfPage <= 1}
                  onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                  className="px-2 py-1 rounded border border-white/20 text-sm disabled:opacity-40"
                >
                  ←
                </button>
                <span className="text-sm text-brok-muted">
                  {pdfPage} / {pdfPages || '…'}
                </span>
                <button
                  type="button"
                  disabled={pdfPage >= pdfPages}
                  onClick={() => setPdfPage((p) => Math.min(pdfPages, p + 1))}
                  className="px-2 py-1 rounded border border-white/20 text-sm disabled:opacity-40"
                >
                  →
                </button>
              </div>
              <div className="flex justify-center">
                <Page pageNumber={pdfPage} width={Math.min(900, typeof window !== 'undefined' ? window.innerWidth - 48 : 800)} />
              </div>
            </Document>
          </div>
        )}

        {!loading && previewKind === 'image' && blobUrl && (
          <img
            src={blobUrl}
            alt={doc.filename}
            className="max-w-full max-h-[80vh] object-contain mx-auto block"
          />
        )}

        {!loading && previewKind === 'svg' && blobUrl && (
          <img src={blobUrl} alt={doc.filename} className="max-w-full max-h-[80vh] object-contain mx-auto block" />
        )}

        {!loading && previewKind === 'docx' && (
          <div
            className="prose prose-invert max-w-3xl mx-auto p-6 glass-card"
            dangerouslySetInnerHTML={{ __html: htmlOffice }}
          />
        )}

        {!loading && previewKind === 'xlsx' && (
          <div
            className="max-w-full overflow-auto prose prose-invert max-w-none p-6 glass-card"
            dangerouslySetInnerHTML={{ __html: htmlOffice }}
          />
        )}

        {!loading && previewKind === 'text' && (
          <pre className="text-sm text-brok-inverse/90 whitespace-pre-wrap p-6 glass-card max-w-4xl mx-auto">
            {textContent}
          </pre>
        )}

        {!loading && previewKind === 'md' && (
          <div className="prose prose-invert max-w-3xl mx-auto p-6">
            <ReactMarkdown>{textContent}</ReactMarkdown>
          </div>
        )}

        {!loading && previewKind === 'dxf' && dxfText && (
          <div className="max-w-5xl mx-auto">
            <DxfViewer dxfText={dxfText} />
          </div>
        )}
      </div>
    </div>
  );
}
