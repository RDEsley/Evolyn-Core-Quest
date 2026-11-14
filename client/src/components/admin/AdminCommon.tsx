import { AlertCircle, RefreshCw, Search, X } from 'lucide-react';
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

/** Busca no que já está carregado na aba (nome, texto, código…). Sem acentos e sem diferenciar maiúsculas. */
export function AdminFilterSearch({ value, onChange, placeholder, label }: { value: string; onChange: (value: string) => void; placeholder: string; label: string }) {
  return (
    <label className="admin-search">
      <Search size={17} aria-hidden />
      <span className="sr-only">{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} autoComplete="off" type="search" />
      {value ? (
        <button type="button" className="admin-search__clear" aria-label="Limpar busca" onClick={() => onChange('')}>
          <X size={15} aria-hidden />
        </button>
      ) : null}
    </label>
  );
}

function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** true quando algum dos textos contém a busca. */
export function adminMatches(query: string, ...fields: Array<string | number | null | undefined>): boolean {
  const needle = fold(query.trim());
  if (!needle) return true;
  return fields.some((field) => field != null && fold(String(field)).includes(needle));
}