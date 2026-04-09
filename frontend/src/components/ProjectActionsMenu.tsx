import { useEffect, useRef } from 'react';
import {
  Pencil,
  Users,
  Link2,
  Copy,
  Mail,
  Eye,
  FileText,
  Ban,
  Trash2,
} from 'lucide-react';
import type { Project } from '../types';

interface ProjectActionsMenuProps {
  project: Project;
  isOpen: boolean;
  onClose: () => void;
  anchorRef: React.RefObject<HTMLElement | null>;
  onEdit: () => void;
  onManageTeam: () => void;
  onGenerateLink: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onCopyLink: () => void;
  onSendToClient: () => void;
  onViewLink: () => void;
  onCancel: () => void;
  onDownloadSummary: () => void;
  onViewDetail: () => void;
}

export default function ProjectActionsMenu({
  project,
  isOpen,
  onClose,
  anchorRef,
  onEdit,
  onManageTeam,
  onGenerateLink,
  onDuplicate,
  onDelete,
  onCopyLink,
  onSendToClient,
  onViewLink,
  onCancel,
  onDownloadSummary,
  onViewDetail,
}: ProjectActionsMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        anchorRef.current &&
        !anchorRef.current.contains(e.target as Node)
      ) {
        onClose();
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose, anchorRef]);

  if (!isOpen) return null;

  const totalPct = project.team_members.reduce((acc, m) => acc + m.percentage, 0);
  const canGenerateLink = Math.abs(totalPct - 100) < 0.01;
  const link = project.payment_link;

  const item = (icon: React.ReactNode, label: string, onClick: () => void, disabled?: boolean) => (
    <button
      type="button"
      onClick={() => {
        if (!disabled) {
          onClick();
          onClose();
        }
      }}
      disabled={disabled}
      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-brok-inverse hover:bg-white/10 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      {icon}
      {label}
    </button>
  );

  const dangerItem = (icon: React.ReactNode, label: string, onClick: () => void) => (
    <button
      type="button"
      onClick={() => {
        onClick();
        onClose();
      }}
      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-red-400 hover:bg-red-500/10"
    >
      {icon}
      {label}
    </button>
  );

  const warningItem = (icon: React.ReactNode, label: string, onClick: () => void) => (
    <button
      type="button"
      onClick={() => {
        onClick();
        onClose();
      }}
      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-amber-400 hover:bg-amber-500/10"
    >
      {icon}
      {label}
    </button>
  );

  const divider = () => (
    <div className="h-px bg-white/10 my-1.5" role="separator" />
  );

  const iconClass = "w-4 h-4 shrink-0";

  const draftActions = () => (
    <>
      {item(<Pencil className={iconClass} />, 'Modifica progetto', onEdit)}
      {item(<Users className={iconClass} />, 'Gestisci team', onManageTeam)}
      {item(<Link2 className={iconClass} />, 'Genera link', onGenerateLink, !canGenerateLink)}
      {item(<Copy className={iconClass} />, 'Duplica', onDuplicate)}
      {divider()}
      {dangerItem(<Trash2 className={iconClass} />, 'Elimina', onDelete)}
    </>
  );

  const activeActions = () => (
    <>
      {item(<Copy className={iconClass} />, 'Copia link', onCopyLink, !link)}
      {item(<Mail className={iconClass} />, 'Invia al cliente', onSendToClient, !link)}
      {item(<Eye className={iconClass} />, 'Visualizza link', onViewLink, !link)}
      {item(<Pencil className={iconClass} />, 'Modifica dettagli', onEdit)}
      {item(<Copy className={iconClass} />, 'Duplica', onDuplicate)}
      {divider()}
      {warningItem(<Ban className={iconClass} />, 'Annulla progetto', onCancel)}
    </>
  );

  const paidActions = () => (
    <>
      {item(<FileText className={iconClass} />, 'Scarica riepilogo', onDownloadSummary)}
      {item(<Copy className={iconClass} />, 'Duplica progetto', onDuplicate)}
      {item(<Eye className={iconClass} />, 'Dettaglio', onViewDetail)}
    </>
  );

  const cancelledActions = () => (
    <>
      {item(<Copy className={iconClass} />, 'Duplica progetto', onDuplicate)}
      {divider()}
      {dangerItem(<Trash2 className={iconClass} />, 'Elimina', onDelete)}
    </>
  );

  const failedActions = () => (
    <>
      {item(<Pencil className={iconClass} />, 'Modifica progetto', onEdit)}
      {item(<Copy className={iconClass} />, 'Duplica', onDuplicate)}
      {divider()}
      {dangerItem(<Trash2 className={iconClass} />, 'Elimina', onDelete)}
    </>
  );

  const renderActions = () => {
    switch (project.status) {
      case 'draft': return draftActions();
      case 'active': return activeActions();
      case 'paid': return paidActions();
      case 'cancelled': return cancelledActions();
      case 'failed': return failedActions();
      default: return null;
    }
  };

  return (
    <div
      ref={menuRef}
      className="absolute top-full right-0 mt-1 z-50 min-w-[200px] brok-popover py-1"
    >
      {renderActions()}
    </div>
  );
}
