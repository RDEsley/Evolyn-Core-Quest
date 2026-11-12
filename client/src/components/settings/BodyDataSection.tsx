import { useEffect, useState, type FormEvent } from 'react';
import { Activity, Save } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { updateMe } from '@/lib/api';
import { showGameToast } from '@/lib/game-toast';
import {
  digitsOnly,
  formatAlturaMask,
  imcFaixa,
  sanitizeDecimalInput,
  validateBodyMetrics,
} from '@/lib/utils';
import { calcImc, NIVEL_LABELS, type NivelUsuario } from '@/types';

/** Idade, peso, altura e experiência. Antes ficava na aba Corpo do Perfil. */
export function BodyDataSection() {
  const { user } = useAuth();
  const { refresh } = useApp();
  const [idade, setIdade] = useState('');
  const [peso, setPeso] = useState('');
  const [altura, setAltura] = useState('');
  const [nivel, setNivel] = useState<NivelUsuario>('iniciante');
  const [hydratedFor, setHydratedFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user || hydratedFor === user.id) return;
    setIdade(user.idade != null ? String(user.idade) : '');
    setPeso(user.peso_kg != null ? String(user.peso_kg) : '');
    setAltura(user.altura_cm != null ? String(user.altura_cm) : '');
    setNivel(user.nivel ?? 'iniciante');
    setHydratedFor(user.id);
  }, [user, hydratedFor]);

  const validation = validateBodyMetrics(idade, peso, altura);
  const imc = validation.peso_kg && validation.altura_cm ? calcImc(validation.peso_kg, validation.altura_cm) : null;

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (validation.error) {
      showGameToast(validation.error, { variant: 'error' });
      return;
    }
    setSaving(true);
    try {
      await updateMe({
        idade: validation.idade ?? undefined,
        peso_kg: validation.peso_kg ?? undefined,
        altura_cm: validation.altura_cm ?? undefined,
        imc: imc ?? undefined,
        nivel,
      });
      await refresh();
      showGameToast('Dados atualizados!', { variant: 'success' });
    } catch (err) {
      showGameToast(err instanceof Error ? err.message : 'Não foi possível salvar seus dados.', { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="body1" onSubmit={(event) => void save(event)}>
      <p className="settings-section__copy">Usados para ajustar treino e alimentação. Só você vê.</p>
      <div className="body1__grid">
        <label className="body1__field">
          <span>Idade</span>
          <input type="text" inputMode="numeric" value={idade} maxLength={3} placeholder="30"
            onChange={(e) => setIdade(digitsOnly(e.target.value).slice(0, 3))} />
          <small>anos</small>
        </label>
        <label className="body1__field">
          <span>Peso</span>
          <input type="text" inputMode="decimal" value={peso} maxLength={5} placeholder="72.5"
            onChange={(e) => setPeso(sanitizeDecimalInput(e.target.value))} />
          <small>kg</small>
        </label>
        <label className="body1__field">
          <span>Altura</span>
          <input type="text" inputMode="numeric" value={formatAlturaMask(altura)} maxLength={4} placeholder="1.75"
            onChange={(e) => setAltura(digitsOnly(e.target.value).slice(0, 3))} />
          <small>m</small>
        </label>
      </div>
      {imc != null ? (
        <p className="body1__imc">
          <Activity size={15} aria-hidden /> IMC <strong>{imc}</strong> · {imcFaixa(imc).label}
        </p>
      ) : null}
      <label className="body1__field body1__field--select">
        <span>Experiência com treino</span>
        <select value={nivel} onChange={(e) => setNivel(e.target.value as NivelUsuario)}>
          {(['iniciante', 'intermediario', 'avancado'] as NivelUsuario[]).map((n) => (
            <option key={n} value={n}>{NIVEL_LABELS[n]}</option>
          ))}
        </select>
      </label>
      <Button type="submit" tone="brand" block disabled={saving}>
        <Save size={18} aria-hidden /> {saving ? 'Salvando...' : 'Salvar dados'}
      </Button>
    </form>
  );
}
