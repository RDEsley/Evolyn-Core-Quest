import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { FlaskConical } from 'lucide-react';
import { AppSurface } from '@/components/ui/AppSurface';
import { useAuth } from '@/hooks/useAuth';
import { useApp } from '@/hooks/useApp';
import { JackpotOverlay } from '@/features/home/HarvestCard';
import { adminTestGrant, adminTestResetAccount, adminTestResetDay } from '@/lib/api/admin-test';
import type { HarvestResult } from '@/lib/api/rewards';
import { getErrorMessage } from '@/lib/api-errors';
import { requestGiftOpen } from '@/lib/daily-gift-ui';
import { openMissionGift } from '@/lib/mission-gift-ui';
import { showGameToast } from '@/lib/game-toast';
import { queueFrozenHomeCelebration, queueStreakUpCelebration } from '@/lib/home-celebrations';
import { emitLeafFlight } from '@/lib/leaf-flight';
import { emitProgressionFeedback } from '@/lib/progression-feedback';
import { emitXpEarned } from '@/lib/xp-orbs';
import { playHarvestReveal, playUnlock } from '@/lib/sounds';
import { openStore } from '@/lib/api/store';
import { xpLevelFromTotal } from '@shared/types/xp-level';
import '@/styles/admin-test.css';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="admin-test__section">
      <h3>{title}</h3>
      <div className="admin-test__grid">{children}</div>
    </section>
  );
}

/**
 * Botão flutuante só para admin: abre um painel para disparar animações e fluxos
 * (presentes, sequência, nível, colheita, compras) e para reiniciar o dia ou zerar a conta.
 */
export function AdminTestFab() {
  const { user, applyUser } = useAuth();
  const { refresh } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [jackpot, setJackpot] = useState<HarvestResult | null>(null);
  const [confirmReset, setConfirmReset] = useState('');

  if (!user || user.role !== 'admin') return null;

  const goHomeThen = (action: () => void) => {
    setOpen(false);
    navigate('/');
    window.setTimeout(action, 350);
  };

  const run = async (key: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await action();
    } catch (error) {
      showGameToast(getErrorMessage(error, 'O teste falhou.'), { variant: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const level = xpLevelFromTotal(user.gamificacao?.nivel_xp ?? 0);
  const streak = user.gamificacao?.semanas_atual ?? 0;
  const btn = (key: string, label: string, onClick: () => void, tone?: 'danger') => (
    <button type="button" className={`admin-test__btn${tone ? ` is-${tone}` : ''}`} disabled={busy !== null} onClick={onClick} key={key}>
      {busy === key ? '…' : label}
    </button>
  );
  const gift = (key: string, label: string, reward: Parameters<typeof requestGiftOpen>[1]) =>
    btn(key, label, () => {
      setOpen(false);
      window.setTimeout(() => requestGiftOpen('preview', reward), 250);
    });

  return (
    <>
      <button type="button" className="admin-test-fab" aria-label="Abrir painel de testes do admin" onClick={() => setOpen(true)}>
        <FlaskConical size={22} aria-hidden />
      </button>
      <AppSurface open={open} onClose={() => setOpen(false)} labelledBy="admin-test-title" className="ev admin-test" coverBottomNav showCloseButton>
        <div className="admin-test__body">
          <header>
            <h2 id="admin-test-title" className="ev-title-lg">Painel de testes</h2>
            <p>Só você (admin) vê isto. Prévias não creditam nada; os botões de dados mexem só na sua conta.</p>
          </header>

          <Section title="Presentes (prévia)">
            {gift('g-leaves', 'Folhas', { type: 'leaves', leaves: 87 })}
            {gift('g-comum', 'Borda comum', { type: 'border', cosmetic_id: 'borda_folha', rarity: 'comum' })}
            {gift('g-epico', 'Borda épica', { type: 'border', cosmetic_id: 'borda_aurora', rarity: 'epico' })}
            {gift('g-lend', 'Borda lendária', { type: 'border', cosmetic_id: 'borda_galaxia', rarity: 'lendario' })}
            {gift('g-sec', 'Borda secreta', { type: 'border', cosmetic_id: 'borda_especial', rarity: 'secreto' })}
            {gift('g-dup', 'Borda repetida', { type: 'leaves', leaves: 600, rarity: 'epico', fallback: true })}
            {gift('g-pet', 'Pet secreto', { type: 'pet', cosmetic_id: 'pet_violinista', rarity: 'secreto' })}
          </Section>

          <Section title="Presentes de missão (prévia)">
            {btn('m-comum', 'Comum (1)', () => {
              setOpen(false);
              openMissionGift({ tier: 'comum', title: 'Dia ativo', preview: [{ type: 'leaves', leaves: 64 }] });
            })}
            {btn('m-epico', 'Épico (3)', () => {
              setOpen(false);
              openMissionGift({
                tier: 'epico',
                title: 'Treino do dia',
                preview: [
                  { type: 'leaves', leaves: 52 },
                  { type: 'border', cosmetic_id: 'borda_orvalho', rarity: 'raro' },
                  { type: 'leaves', leaves: 90 },
                ],
              });
            })}
            {btn('m-lend', 'Lendário (4)', () => {
              setOpen(false);
              openMissionGift({
                tier: 'lendario',
                title: 'Dia fechado',
                preview: [
                  { type: 'leaves', leaves: 110 },
                  { type: 'border', cosmetic_id: 'borda_aurora', rarity: 'epico' },
                  { type: 'border', cosmetic_id: 'borda_solar', rarity: 'lendario' },
                  { type: 'pet', cosmetic_id: 'pet_violinista', rarity: 'secreto' },
                ],
              });
            })}
            {btn('m-leaves', 'Só Folhas (4)', () => {
              setOpen(false);
              openMissionGift({
                tier: 'lendario',
                title: 'Dia fechado',
                preview: [30, 45, 80, 120].map((leaves) => ({ type: 'leaves' as const, leaves })),
              });
            })}
          </Section>

          <Section title="Celebrações">
            {btn('streak', 'Sequência +1', () =>
              goHomeThen(() =>
                queueStreakUpCelebration(
                  { streak_anterior: streak, streak_atual: streak + 1 },
                  user.id,
                  `admin-test:streak:${Date.now()}`,
                ),
              ),
            )}
            {btn('frozen', 'Folga usada', () =>
              goHomeThen(() =>
                queueFrozenHomeCelebration({
                  userId: user.id,
                  preserved_streak: Math.max(1, streak),
                  frozen_days: ['2026-11-02'],
                  celebrationId: `admin-test:frozen:${Date.now()}`,
                }),
              ),
            )}
            {btn('level', 'Subir de nível', () => {
              setOpen(false);
              window.setTimeout(() => emitProgressionFeedback({ level_up: { level_anterior: level, level_novo: level + 1 } }), 250);
            })}
            {btn('jackpot-l', 'Jackpot 200 Folhas', () => {
              setOpen(false);
              playHarvestReveal('leaves', true);
              setJackpot({ kind: 'leaves', leaves: 200, golden: 0, jackpot: true, user });
            })}
            {btn('jackpot-g', 'Jackpot 20 douradas', () => {
              setOpen(false);
              playHarvestReveal('golden', true);
              setJackpot({ kind: 'golden', leaves: 0, golden: 20, jackpot: true, user });
            })}
            {btn('xp', 'XP voando', () => {
              setOpen(false);
              window.setTimeout(() => emitXpEarned(120), 200);
            })}
            {btn('leaves', 'Folhas voando', () => {
              setOpen(false);
              window.setTimeout(() => emitLeafFlight(150, 'leaf'), 200);
            })}
            {btn('golden', 'Douradas voando', () => {
              setOpen(false);
              window.setTimeout(() => emitLeafFlight(12, 'golden'), 200);
            })}
            {btn('unlock', 'Som de compra', () => playUnlock())}
            {btn('store', 'Abrir loja', () => {
              setOpen(false);
              openStore('pets');
            })}
          </Section>

          <Section title="Dados da sua conta">
            {btn('grant-l', '+5.000 Folhas', () =>
              void run('grant-l', async () => {
                const result = await adminTestGrant({ leaves: 5000 });
                if (result.user) applyUser(result.user);
                emitLeafFlight(5000, 'leaf');
              }),
            )}
            {btn('grant-g', '+100 douradas', () =>
              void run('grant-g', async () => {
                const result = await adminTestGrant({ golden: 100 });
                if (result.user) applyUser(result.user);
                emitLeafFlight(100, 'golden');
              }),
            )}
            {btn('grant-x', '+5.000 XP', () =>
              void run('grant-x', async () => {
                const result = await adminTestGrant({ xp: 5000 });
                if (result.user) applyUser(result.user);
                emitXpEarned(5000);
                await refresh();
              }),
            )}
            {btn('day', 'Reiniciar o dia', () =>
              void run('day', async () => {
                const result = await adminTestResetDay();
                applyUser(result.user);
                await refresh();
                showGameToast('Dia reiniciado: colheita, presentes e rotina de hoje liberados.', { variant: 'success' });
                setOpen(false);
                navigate('/', { replace: true });
                window.location.reload();
              }),
            )}
            {btn('tutorial', 'Ver tutorial inicial', () => {
              setOpen(false);
              navigate('/', { state: { showTutorial: true } });
            })}
          </Section>

          <section className="admin-test__section admin-test__danger">
            <h3>Zerar a conta</h3>
            <p>Apaga rotina, treinos, alimentação, missões, XP, Folhas e itens. Volta para o começo, com o tutorial. Amigos e cargo de admin ficam.</p>
            <label>
              Digite ZERAR para confirmar
              <input value={confirmReset} onChange={(event) => setConfirmReset(event.target.value)} autoComplete="off" />
            </label>
            {btn(
              'reset',
              'Zerar minha conta',
              () =>
                void run('reset', async () => {
                  if (confirmReset.trim().toUpperCase() !== 'ZERAR') {
                    showGameToast('Digite ZERAR para confirmar.', { variant: 'warn' });
                    return;
                  }
                  const result = await adminTestResetAccount();
                  applyUser(result.user);
                  try {
                    localStorage.removeItem('evolyn:pet');
                    localStorage.removeItem('evolyn:pet-nudge-dismissed');
                  } catch {
                    /* sem armazenamento local: segue */
                  }
                  window.location.assign('/');
                }),
              'danger',
            )}
          </section>
        </div>
      </AppSurface>
      {jackpot ? <JackpotOverlay result={jackpot} onClose={() => setJackpot(null)} /> : null}
    </>
  );
}
