import { useState } from 'react';
import { Backpack, ChevronRight, Snowflake, Sprout, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { FROZEN_STREAK_ITEM_ID, FROZEN_STREAK_LABEL, formatFrozenStreakDescription } from '@/types';
import { GameSwitch } from '@/components/ui/GameSwitch';
import { useAuth } from '@/hooks/useAuth';
import { updateMe } from '@/lib/api/users';
import './myplant-inventory.css';

export function MyPlantInventoryPage() {
  const navigate = useNavigate();
  const { user, applyUser } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const frozenCount = user?.inventario?.itens.reduce(
    (total, entry) => total + (entry.item_id === FROZEN_STREAK_ITEM_ID || entry.item_id === 'energy_drink' ? Math.max(0, entry.quantidade) : 0),
    0,
  ) ?? 0;
  const autoUse = user?.preferencias?.frozen_streak_auto_usar ?? true;

  const saveAutoUse = async (checked: boolean) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateMe({ preferencias: { frozen_streak_auto_usar: checked } });
      applyUser(updated);
    } catch {
      setError('Não foi possível salvar o uso automático. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="myplant-inventory">
      <div className="myplant-inventory__inner">
        <header className="myplant-inventory__header">
          <div><span>MyPlant</span><h1>Inventário</h1></div>
          <button type="button" className="myplant-inventory__close" aria-label="Fechar inventário" onClick={() => navigate('/myplant')}><X size={22} aria-hidden /></button>
        </header>
        <p className="myplant-inventory__intro">Os itens que você possui ficam guardados aqui.</p>

        <section className="myplant-inventory__section" aria-labelledby="myplant-inventory-consumables">
          <div className="myplant-inventory__section-heading"><Snowflake size={19} aria-hidden /><h2 id="myplant-inventory-consumables">Consumíveis</h2></div>
          {frozenCount > 0 ? (
            <article className="myplant-inventory__item">
              <div className="myplant-inventory__item-icon"><Snowflake size={26} strokeWidth={1.8} aria-hidden /></div>
              <div className="myplant-inventory__item-copy"><h3>{FROZEN_STREAK_LABEL}</h3><p>{formatFrozenStreakDescription()}</p></div>
              <strong className="myplant-inventory__quantity" aria-label={`${frozenCount} disponíveis`}>×{frozenCount}</strong>
              <div className="myplant-inventory__item-setting">
                <div><strong>Uso automático</strong><span>{autoUse ? 'Ativo quando você precisar' : 'Desativado'}</span></div>
                <GameSwitch checked={autoUse} onCheckedChange={(checked) => void saveAutoUse(checked)} ariaLabel="Uso automático do Frozen Streak" disabled={saving} />
              </div>
            </article>
          ) : (
            <div className="myplant-inventory__empty"><Backpack size={25} aria-hidden /><p>Você ainda não tem consumíveis guardados.</p></div>
          )}
        </section>

        <section className="myplant-inventory__section" aria-labelledby="myplant-inventory-accessories">
          <div className="myplant-inventory__section-heading"><Sprout size={19} aria-hidden /><h2 id="myplant-inventory-accessories">Acessórios da MyPlant</h2></div>
          <div className="myplant-inventory__empty"><Sprout size={25} aria-hidden /><p>Seus acessórios da MyPlant vão aparecer aqui.</p></div>
        </section>

        <button type="button" className="myplant-inventory__collection" onClick={() => navigate('/myplant/collection')}>
          <span><strong>Visuais da árvore</strong><small>Veja seus temas e aparências na Coleção.</small></span><ChevronRight size={20} aria-hidden />
        </button>
        {error ? <p className="myplant-inventory__error" role="alert">{error}</p> : null}
      </div>
    </main>
  );
}
