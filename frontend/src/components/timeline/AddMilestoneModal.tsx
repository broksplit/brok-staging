import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { TimelineEntry } from '../../types';

type M = Extract<TimelineEntry, { entry_type: 'milestone' }>;

type Props = {
  open: boolean;
  onClose: () => void;
  initial?: M | null;
  onSubmit: (data: { title: string; description?: string; due_date?: string | null }) => Promise<void>;
};

export default function AddMilestoneModal({ open, onClose, initial, onSubmit }: Props) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setErr('');
    if (initial) {
      setTitle(initial.title);
      setDescription(initial.description || '');
      setDueDate(initial.due_date ? initial.due_date.slice(0, 10) : '');
    } else {
      setTitle('');
      setDescription('');
      setDueDate('');
    }
  }, [open, initial]);

  if (!open) return null;

  const submit = async () => {
    const t = title.trim();
    if (!t) return;
    setSaving(true);
    setErr('');
    try {
      await onSubmit({
        title: t,
        description: description.trim() || undefined,
        due_date: dueDate ? dueDate : null,
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Errore');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center glass-scrim p-4">
      <div className="brok-panel shadow-2xl max-w-md w-full">
        <div className="p-4 border-b border-white/10 flex justify-between items-center">
          <h3 className="font-semibold text-brok-inverse">
            {initial ? 'Modifica milestone' : 'Nuova milestone'}
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-brok-muted hover:text-brok-inverse">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 space-y-4">
          {err && (
            <div className="p-2 rounded text-sm text-red-400 bg-red-500/15 border border-red-500/30">{err}</div>
          )}
          <label className="block">
            <span className="text-sm text-brok-muted">Titolo *</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 glass-field w-full py-2 px-3 rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-sm text-brok-muted">Descrizione (opzionale)</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className="mt-1 glass-field w-full py-2 px-3 rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-sm text-brok-muted">Data prevista</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 glass-field w-full py-2 px-3 rounded-lg"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-white/20 text-brok-muted"
            >
              Annulla
            </button>
            <button
              type="button"
              disabled={!title.trim() || saving}
              onClick={submit}
              className="px-4 py-2 rounded-lg bg-brok text-white font-medium disabled:opacity-50"
            >
              {saving ? 'Salvataggio…' : initial ? 'Salva' : 'Aggiungi milestone'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
