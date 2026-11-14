import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Ticket } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import {
  createAdminRewardCode,
  getAdminRewardCodes,
  setAdminRewardCodeActive,
  type AdminRewardCode,
} from '@/lib/api/admin';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { AdminFilterSearch, AdminListSkeleton, AdminSectionError, adminMatches } from './AdminCommon';

const EMPTY = { code: '', leaves: '', golden: '', xp: '', frozen: '', max_uses: '', expires_at: '', note: '' };
type Draft = typeof EMPTY;

function rewardLabel(code: AdminRewardCode): string {
  const parts = [
    code.leaves ? `${code.leaves} Folhas` : '',
    code.golden ? `${code.golden} douradas` : '',
    code.xp ? `${code.xp} XP` : '',
    code.frozen ? `${code.frozen} ${code.frozen === 1 ? 'Folga' : 'Folgas'}` : '',
  ].filter(Boolean);
  return parts.join(' · ') || '—';
}

const toNumber = (value: string) => (value.trim() === '' ? undefined : Number(value));

/** Códigos de recompensa para todos: criar, listar e pausar. */
export function AdminCodesTab() {
  const [codes, setCodes] = useState<AdminRewardCode[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      setCodes((await getAdminRewardCodes()).codes);
    } catch (err) {
      setError(getErrorMessage(err, 'Não foi possível carregar os códigos.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const field = (key: keyof Draft) => ({
    value: draft[key],
    onChange: (event: { target: { value: string } }) => setDraft((current) => ({ ...current, [key]: event.target.value })),
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const { code } = await createAdminRewardCode({
        code: draft.code,
        leaves: toNumber(draft.leaves),
        golden: toNumber(draft.golden),
        xp: toNumber(draft.xp),
        frozen: toNumber(draft.frozen),
        max_uses: toNumber(draft.max_uses) ?? null,
        expires_at: draft.expires_at ? new Date(`${draft.expires_at}T23:59:59-03:00`).toISOString() : null,
        note: draft.note,
      });
      setCodes((current) => [code, ...(current ?? [])]);
      setDraft(EMPTY);
      showGameToast(`Código ${code.code} criado.`, { variant: 'success' });
    } catch (err) {
      showGameToast(getErrorMessage(err, 'Não foi possível criar o código.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (code: AdminRewardCode) => {
    setBusyCode(code.code);
    try {
      const { code: updated } = await setAdminRewardCodeActive(code.code, !code.active);
      setCodes((current) => current?.map((item) => (item.code === updated.code ? updated : item)) ?? null);
    } catch (err) {
      showGameToast(getErrorMessage(err, 'Não foi possível atualizar.'), { variant: 'error' });
    } finally {
      setBusyCode(null);
    }
  };

  return (
    <section className="admin-tab-content" aria-label="Códigos de recompensa">
      <form className="admin-codes-form glass-card" onSubmit={(event) => void submit(event)}>
        <h2>Novo código</h2>
        <p className="admin-caption">Qualquer pessoa pode usar em Configurações › Códigos. Cada conta usa uma vez.</p>
        <label>
          <span>Código</span>
          <input {...field('code')} required maxLength={32} placeholder="natal2026" autoCapitalize="off" spellCheck={false} />
        </label>
        <div className="admin-codes-form__grid">
          <label><span>Folhas</span><input {...field('leaves')} inputMode="numeric" placeholder="0" /></label>
          <label><span>Douradas</span><input {...field('golden')} inputMode="numeric" placeholder="0" /></label>
          <label><span>XP</span><input {...field('xp')} inputMode="numeric" placeholder="0" /></label>
          <label><span>Folgas</span><input {...field('frozen')} inputMode="numeric" placeholder="0" /></label>
          <label><span>Limite de usos</span><input {...field('max_uses')} inputMode="numeric" placeholder="sem limite" /></label>
          <label><span>Válido até</span><input {...field('expires_at')} type="date" /></label>
        </div>
        <label>
          <span>Nota interna</span>
          <input {...field('note')} maxLength={120} placeholder="Campanha, parceiro…" />
        </label>
        <GameButton type="submit" disabled={saving || !draft.code.trim()}>
          {saving ? 'Criando…' : 'Criar código'}
        </GameButton>
      </form>

      {error && !codes ? <AdminSectionError message={error} onRetry={() => void load()} /> : null}
      {!codes && !error ? <AdminListSkeleton rows={3} /> : null}
      {codes && codes.length === 0 ? (
        <p className="admin-empty-state"><Ticket size={20} aria-hidden />Nenhum código criado ainda.</p>
      ) : null}

      {codes && codes.length > 0 ? (
        <AdminFilterSearch value={query} onChange={setQuery} placeholder="Buscar código ou nota" label="Buscar códigos" />
      ) : null}
      <div className="admin-card-list">
        {codes?.filter((code) => adminMatches(query, code.code, code.note, rewardLabel(code))).map((code) => (
          <article key={code.code} className={`admin-code-card${code.active ? '' : ' is-paused'}`}>
            <div className="admin-inbox-card__top">
              <strong>{code.code}</strong>
              <button type="button" className="admin-code-card__toggle" disabled={busyCode === code.code} onClick={() => void toggle(code)}>
                {code.active ? 'Pausar' : 'Reativar'}
              </button>
            </div>
            <p className="admin-inbox-card__text">{rewardLabel(code)}</p>
            <p className="admin-caption">
              {code.uses}
              {code.max_uses ? ` de ${code.max_uses}` : ''} usos
              {code.expires_at ? ` · até ${new Date(code.expires_at).toLocaleDateString('pt-BR')}` : ''}
              {code.active ? '' : ' · pausado'}
              {code.note ? ` · ${code.note}` : ''}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
