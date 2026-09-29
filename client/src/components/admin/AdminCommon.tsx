import { AlertCircle, RefreshCw } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';

export function AdminSectionError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="admin-inline-state" role="alert">
      <AlertCircle size={18} aria-hidden />
      <div>
        <p>{message || 'Não foi possível carregar esta seção.'}</p>
        <GameButton variant="secondary" className="admin-inline-state__retry" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden /> Tentar novamente
        </GameButton>
      </div>
    </div>
  );
}

export function AdminListSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="admin-skeleton-list" role="status" aria-label="Carregando lista" aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <div className="admin-skeleton-row" key={index} />
      ))}
    </div>
  );
}
