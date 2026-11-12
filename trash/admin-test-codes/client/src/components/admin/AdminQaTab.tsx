import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowUpRight, Bug, CalendarCheck, Coins, Flame, Leaf, ListChecks, RotateCcw, Snowflake, Sprout, Trophy, type LucideIcon } from 'lucide-react';
import { GameButton } from '@/components/ui/GameButton';
import { Modal } from '@/components/ui/Modal';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { executeAdminTestCode, type AdminTestCode } from '@/lib/api/admin';
import { getErrorMessage } from '@/lib/api-errors';
import { applyAdminTestCodeResult } from '@/lib/admin-test-feedback';
import { showGameToast } from '@/lib/game-toast';

const TOOLS: Array<{
  code: AdminTestCode;
  group: 'progress' | 'day' | 'myplant' | 'economy';
  label: string;
  actionLabel: string;
  description: string;
  effect: string;
  icon: LucideIcon;
}> = [
  { code: 'levelup', group: 'progress', label: 'Próximo nível', actionLabel: 'Testar Level Up', description: 'Avança a XP da própria conta admin até o próximo nível e dispara a celebração real.', effect: 'Altera XP permanentemente; pode ser repetido até o nível 250.', icon: Trophy },
  { code: 'streak', group: 'progress', label: 'Dia de streak', actionLabel: 'Adicionar 1 ao Streak', description: 'Soma um dia ao streak real da própria conta e enfileira a celebração.', effect: 'Altera o streak da conta; não há reversão automática.', icon: Flame },
  { code: 'frozen', group: 'progress', label: 'Frozen Streak', actionLabel: 'Testar Frozen Streak', description: 'Mostra a celebração real do Frozen Streak sem consumir item ou alterar o streak.', effect: 'Apenas visual; não persiste economia.', icon: Snowflake },
  { code: 'evolucao', group: 'myplant', label: 'Evolução', actionLabel: 'Ver prévia de evolução', description: 'Abre o caminho de evolução no estado de teste para revisar as recompensas.', effect: 'Prévia QA separada, sem gravar recompensa.', icon: Sprout },
  { code: 'meta', group: 'day', label: 'Meta diária', actionLabel: 'Completar meta diária', description: 'Define a Meta de Atividade de hoje como completa com 100 pontos, sem alterar XP, e libera o Presente Diário.', effect: 'Altera o estado de hoje da própria conta; não coleta o presente.', icon: CalendarCheck },
  { code: 'missao', group: 'day', label: 'Missão diária', actionLabel: 'Preparar missão concluída', description: 'Prepara uma missão diária concluída para revisar a tela e o feedback de coleta.', effect: 'Prévia QA; não credita XP permanente.', icon: ListChecks },
  { code: 'reset', group: 'day', label: 'Estado de hoje', actionLabel: 'Revisar reset de hoje', description: 'Limpa os registros diários da própria conta admin para começar o dia do zero.', effect: 'Remove atividades, rotinas derivadas, treino, active day, missão diária, nutrição e claims de hoje. Preserva XP total, moedas, inventário, streak acumulado, dias anteriores e missões semanais/mensais.', icon: RotateCcw },
  { code: 'folhas', group: 'economy', label: 'Folhas', actionLabel: 'Adicionar 100 Folhas', description: 'Credita 100 Folhas na própria carteira usando a RPC econômica real.', effect: 'Moeda permanente; ajuste manual é necessário para desfazer.', icon: Leaf },
  { code: 'dourada', group: 'economy', label: 'Folha dourada', actionLabel: 'Adicionar 1 Folha dourada', description: 'Credita uma Folha dourada na própria carteira usando a RPC real.', effect: 'Moeda premium permanente; ajuste manual é necessário para desfazer.', icon: Coins },
];

const GROUPS = [
  { id: 'progress', title: 'Progressão', description: 'Nível e streak.' },
  { id: 'day', title: 'Dia e missões', description: 'Estados de hoje e missão diária.' },
  { id: 'myplant', title: 'MyPlant', description: 'Evolução e prévia visual da árvore.' },
  { id: 'economy', title: 'Economia', description: 'Créditos reais na carteira admin.' },
] as const;

export function AdminQaTab() {
  const { user, applyUser } = useAuth();
  const { refresh } = useApp();
  const navigate = useNavigate();
  const [busyCode, setBusyCode] = useState<AdminTestCode | null>(null);
  const busyRef = useRef(false);
  const executionIds = useRef<Partial<Record<AdminTestCode, string>>>({});
  const actionRefs = useRef<Partial<Record<AdminTestCode, HTMLElement | null>>>({});
  const [results, setResults] = useState<Partial<Record<AdminTestCode, string>>>({});
  const [errors, setErrors] = useState<Partial<Record<AdminTestCode, string>>>({});
  const [confirmReset, setConfirmReset] = useState(false);

  const run = async (code: AdminTestCode) => {
    if (busyRef.current || !user || user.role !== 'admin') return;
    busyRef.current = true;
    setBusyCode(code);
    setErrors((current) => ({ ...current, [code]: undefined }));
    executionIds.current[code] ??= crypto.randomUUID();
    try {
      const result = await executeAdminTestCode(code, executionIds.current[code]!);
      delete executionIds.current[code];
      const message = applyAdminTestCodeResult(
        result,
        user.id,
        actionRefs.current[code] ?? null,
        applyUser,
        refresh,
      );
      setResults((current) => ({ ...current, [code]: message }));
      showGameToast(message, { variant: 'success' });
      if (code === 'reset') {
        setConfirmReset(false);
      }
    } catch (error) {
      const message = getErrorMessage(error, 'Não foi possível executar esta ferramenta.');
      setErrors((current) => ({ ...current, [code]: message }));
      showGameToast(message, { variant: 'error' });
    } finally {
      busyRef.current = false;
      setBusyCode(null);
    }
  };

  return (
    <section className="admin-tab-content" aria-label="Laboratório de QA">
      <div className="admin-qa-notice"><Bug size={18} aria-hidden /><p>Estas ferramentas atuam somente na conta administrativa autenticada. Reutilizam o endpoint e as proteções de QA existentes.</p></div>
      {GROUPS.map(({ id, title, description: groupDescription }) => <section className="admin-qa-group" aria-labelledby={`admin-qa-${id}`} key={id}>
        <header className="admin-qa-group__heading"><h2 id={`admin-qa-${id}`}>{title}</h2><p>{groupDescription}</p></header>
        <div className="admin-qa-grid">
        {TOOLS.filter((tool) => tool.group === id).map(({ code, label, actionLabel, description, effect, icon: Icon }) => (
          <article className={`admin-qa-card${code === 'reset' ? ' admin-qa-card--danger' : ''}`} key={code} ref={(node) => { actionRefs.current[code] = node; }}>
            <div className="admin-qa-card__icon"><Icon size={19} aria-hidden /></div>
            <div className="admin-qa-card__copy">
              <h2>{label}</h2>
              <p>{description}</p>
              <small>{effect}</small>
            </div>
            {errors[code] ? <p className="admin-form-error" role="alert">{errors[code]}</p> : null}
            {results[code] ? <p className="admin-qa-card__success" role="status">{results[code]}</p> : null}
            <GameButton
              variant={code === 'reset' ? 'danger' : 'secondary'}
              disabled={busyCode !== null}
              aria-busy={busyCode === code}
              onClick={() => code === 'reset' ? setConfirmReset(true) : void run(code)}
            >
              {busyCode === code ? 'Executando…' : actionLabel}
            </GameButton>
          </article>
        ))}
        </div>
        {id === 'myplant' ? <article className="glass-card admin-tree-lab-link">
          <div><span>MyPlant · ferramenta existente</span><h2>Prévia da árvore</h2><p>O Tree Lab já vive na página da planta. Ele altera apenas a prévia visual e não carrega o renderer 3D dentro do Admin.</p></div>
          <GameButton variant="secondary" className="!w-auto" onClick={() => navigate('/myplant')}><ArrowUpRight size={16} aria-hidden /> Abrir MyPlant</GameButton>
        </article> : null}
      </section>)}

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} role="alertdialog" labelledBy="admin-reset-confirm-title">
        <div className="flex items-center gap-2 text-rose-700"><AlertTriangle size={20} aria-hidden /><h2 id="admin-reset-confirm-title" className="text-base font-extrabold text-stone-900">Resetar os dados de hoje?</h2></div>
        <p className="mt-3 text-sm font-medium leading-relaxed text-stone-600">A ação apaga registros diários da própria conta admin e não pode restaurá-los. XP acumulado, moedas, streak histórico e dados de outros dias são preservados.</p>
        <div className="mt-4 flex gap-2"><GameButton variant="secondary" className="!w-auto flex-1" disabled={busyCode === 'reset'} onClick={() => setConfirmReset(false)}>Cancelar</GameButton><GameButton variant="danger" className="!w-auto flex-1" disabled={busyCode !== null} aria-busy={busyCode === 'reset'} onClick={() => void run('reset')}>{busyCode === 'reset' ? 'Executando…' : 'Resetar dados de hoje'}</GameButton></div>
      </Modal>
    </section>
  );
}
