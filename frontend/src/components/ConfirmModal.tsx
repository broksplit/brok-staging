import { X } from 'lucide-react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'default';
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  loading?: boolean;
}

export default function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Annulla',
  variant = 'default',
  onConfirm,
  onCancel,
  loading = false,
}: ConfirmModalProps) {
  if (!open) return null;

  const variantStyles = {
    danger: 'bg-red-500/90 hover:bg-red-500 text-white',
    warning: 'bg-amber-500/90 hover:bg-amber-500 text-white',
    default: 'bg-brok hover:bg-brok-hover text-white',
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 glass-scrim"
        onClick={onCancel}
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      />
      <div
        className="relative w-full max-w-md brok-panel shadow-2xl shadow-black/50 rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
      >
        <div className="flex items-start justify-between p-6">
          <h2 id="confirm-title" className="text-lg font-semibold text-brok-inverse">
            {title}
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-xl text-brok-muted hover:bg-white/[0.08] hover:text-brok-inverse"
            aria-label="Chiudi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-6 pb-6 text-sm text-brok-muted leading-relaxed">{message}</div>
        <div className="flex justify-end gap-3 px-6 pb-6">
          <button
            type="button"
            onClick={onCancel}
            className="glass-btn px-4 py-2.5 rounded-xl"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => onConfirm()}
            disabled={loading}
            className={`px-4 py-2.5 rounded-xl font-medium disabled:opacity-50 disabled:cursor-not-allowed shadow-lg ${variantStyles[variant]}`}
          >
            {loading ? 'Attendere...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
