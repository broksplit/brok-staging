import { Link } from 'react-router-dom';
import { Zap, FolderOpen, Search, Users } from 'lucide-react';

export default function QuickActionsRow() {
  return (
    <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1">
      <Link
        to="/express/new"
        className="glass-btn-primary shrink-0 gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-full"
      >
        <Zap className="w-4 h-4" />
        Split Veloce
      </Link>
      <Link
        to="/projects/new"
        className="glass-btn shrink-0 gap-1.5 px-4 py-2.5 text-sm font-medium rounded-full"
      >
        <FolderOpen className="w-4 h-4 opacity-75" />
        Nuovo progetto
      </Link>
      <Link
        to="/search"
        className="glass-btn shrink-0 gap-1.5 px-4 py-2.5 text-sm font-medium rounded-full"
      >
        <Search className="w-4 h-4 opacity-75" />
        Cerca professionisti
      </Link>
      <Link
        to="/invitations"
        className="glass-btn shrink-0 gap-1.5 px-4 py-2.5 text-sm font-medium rounded-full"
      >
        <Users className="w-4 h-4 opacity-75" />
        Inviti
      </Link>
    </div>
  );
}
