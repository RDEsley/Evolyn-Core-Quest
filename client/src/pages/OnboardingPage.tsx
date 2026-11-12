import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bell, CalendarClock, Check, Dumbbell, Gift, Users, UtensilsCrossed, type LucideIcon } from 'lucide-react';
import { RegisterCelebration } from '@/components/auth/RegisterCelebration';
import { TermsModal } from '@/components/legal/TermsModal';
import { PrivacyModal } from '@/components/legal/PrivacyModal';
import { Broto } from '@/components/ui/Broto';
import { Button } from '@/components/ui/Button';
import type { EvTone } from '@/components/ui/tone';
import { BlockIcon } from '@/features/routine/BlockIcon';
import { showGameToast } from '@/lib/game-toast';
import { useAuth } from '@/hooks/useAuth';
import { useNotificationPermissionOptional } from '@/context/NotificationPermissionContext';
import { completeOnboarding } from '@/lib/api';
import { fetchJson } from '@/lib/api/client';
import { consumeJustRegistered, hasJustRegistered } from '@/lib/welcome-storage';
import { blocksFromTemplate, ROUTINE_TEMPLATES, type RoutineTemplateId } from '@shared/routine';
import '@/styles/ev-onboarding.css';

const FEATURES: { icon: LucideIcon; tone: EvTone; title: string; text: string }[] = [
  { icon: CalendarClock, tone: 'rotina', title: 'Rotina', text: 'Sua semana em blocos, com aviso na hora certa.' },
  { icon: Dumbbell, tone: 'treino', title: 'Treino', text: 'Sessões guiadas que cabem no seu dia.' },
  { icon: UtensilsCrossed, tone: 'alimentacao', title: 'Alimentação', text: 'Plano do dia e registro com um toque.' },
  { icon: Gift, tone: 'dourada', title: 'Recompensas', text: 'XP, Folhas, presentes e sequência de semanas.' },
  { icon: Users, tone: 'social', title: 'Amigos', text: 'Evoluam juntos e acompanhem a semana.' },
];

type Step = 'welcome' | 'rotina' | 'avisos';
const STEPS: Step[] = ['welcome', 'rotina', 'avisos'];

export function OnboardingPage() {
  const { user, applyUser } = useAuth();
  const navigate = useNavigate();
  const reduceMotion = Boolean(useReducedMotion());
  const notif = useNotificationPermissionOptional();
  const [termsAccepted, setTermsAccepted] = useState(Boolean(user?.terms_accepted_at));
  const [showTerms, setShowTerms] = useState(!user?.terms_accepted_at);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [step, setStep] = useState<Step>('welcome');
  const [template, setTemplate] = useState<RoutineTemplateId>('trabalho');
  const [savedTemplate, setSavedTemplate] = useState<RoutineTemplateId | null>(null);
  const [saving, setSaving] = useState(false);
  const [celebrate, setCelebrate] = useState(() => hasJustRegistered());

  useEffect(() => {
    consumeJustRegistered();
  }, []);

  const finish = async () => {
    setSaving(true);
    try {
      const updated = await completeOnboarding({
        onboarding_completed: true,
        terms_accepted: !user?.terms_accepted_at,
        preferencias: { tom_texto: 'normal', tutorial_visto: false },
      });
      applyUser(updated);
      navigate('/', { replace: true });
    } catch {
      showGameToast('Não foi possível entrar agora. Tente novamente.', { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const enter = () => {
    if (!termsAccepted) {
      setShowTerms(true);
      showGameToast('Aceite os termos para entrar no Evolyn.', { variant: 'warn' });
      return;
    }
    setStep('rotina');
  };

  /** Cria os blocos do modelo uma vez só, mesmo se a pessoa voltar e avançar de novo. */
  const confirmRoutine = async () => {
    if (template === 'em_branco' || savedTemplate) {
      setStep('avisos');
      return;
    }
    setSaving(true);
    try {
      const blocks = blocksFromTemplate(template, () => crypto.randomUUID());
      for (const block of blocks) {
        await fetchJson(`/routine/blocks/${block.id}`, { method: 'PUT', body: JSON.stringify(block) });
      }
      setSavedTemplate(template);
      showGameToast('Rotina criada! Ajuste quando quiser em Rotina.', { variant: 'success' });
    } catch {
      showGameToast('Não deu para criar a rotina agora. Você pode montar depois em Rotina.', { variant: 'warn' });
    } finally {
      setSaving(false);
      setStep('avisos');
    }
  };

  const activateNotifications = async () => {
    try {
      const permission = notif ? await notif.requestPermission() : 'unsupported';
      if (permission === 'granted') showGameToast('Avisos ativados.', { variant: 'success' });
    } catch {
      /* opcional */
    }
    await finish();
  };

  const skipNotifications = async () => {
    notif?.markOnboardingSkipped();
    await finish();
  };

  if (celebrate) {
    return <RegisterCelebration onDone={() => setCelebrate(false)} />;
  }

  const stepIndex = STEPS.indexOf(step);
  const chosen = ROUTINE_TEMPLATES.find((item) => item.id === template)!;

  return (
    <main className="ev ev-bg onb1">
      <div className="onb1__progress" aria-label={`Passo ${stepIndex + 1} de ${STEPS.length}`}>
        {STEPS.map((id, index) => (
          <span key={id} className={index <= stepIndex ? 'is-on' : ''} />
        ))}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.section
          key={step}
          className="onb1__card ev-card ev-card--raised"
          initial={reduceMotion ? false : { opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -24 }}
          transition={{ duration: reduceMotion ? 0 : 0.22 }}
          aria-labelledby={`onb-${step}-title`}
        >
          {step === 'welcome' && (
            <>
              <div className="onb1__hero">
                <Broto mood="party" size={112} />
              </div>
              <p className="ev-eyebrow">Sua evolução começa aqui</p>
              <h1 id="onb-welcome-title" className="onb1__title">Bem-vindo ao Evolyn</h1>
              <p className="onb1__lead">Monte sua rotina uma vez. O Evolyn avisa na hora certa e cada passo vira progresso.</p>
              <ul className="onb1__features">
                {FEATURES.map(({ icon: Icon, tone, title, text }) => (
                  <li key={title} data-tone={tone}>
                    <span aria-hidden><Icon size={18} /></span>
                    <div>
                      <strong>{title}</strong>
                      <small>{text}</small>
                    </div>
                  </li>
                ))}
              </ul>
              <Button size="lg" tone="brand" block disabled={saving} onClick={enter}>Continuar</Button>
              <div className="onb1__links">
                <button type="button" onClick={() => setShowTerms(true)}>Termos de uso</button>
                <span aria-hidden>·</span>
                <button type="button" onClick={() => setShowPrivacy(true)}>Privacidade</button>
              </div>
            </>
          )}

          {step === 'rotina' && (
            <>
              <p className="ev-eyebrow">Passo 2 de 3</p>
              <h1 id="onb-rotina-title" className="onb1__title">Monte sua rotina</h1>
              <p className="onb1__lead">Escolha um ponto de partida. Dá para mudar tudo depois.</p>
              <div className="onb1__templates" role="radiogroup" aria-label="Modelos de rotina">
                {ROUTINE_TEMPLATES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={template === item.id}
                    className={`onb1__template${template === item.id ? ' is-on' : ''}`}
                    onClick={() => setTemplate(item.id)}
                  >
                    <strong>{item.label}</strong>
                    <small>{item.description}</small>
                    {template === item.id ? <Check size={16} aria-hidden className="onb1__check" /> : null}
                  </button>
                ))}
              </div>
              {chosen.blocks.length > 0 ? (
                <ol className="onb1__preview" aria-label={`Blocos do modelo ${chosen.label}`}>
                  {blocksFromTemplate(chosen.id, () => '').map((block, index) => (
                    <li key={`${block.title}-${index}`} data-tone={block.tone}>
                      <time>{block.start_time}</time>
                      <span className="onb1__preview-icon" aria-hidden><BlockIcon icon={block.icon} size={14} /></span>
                      <span>{block.title}</span>
                      {block.kind === 'notice' ? <small>aviso</small> : null}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="onb1__empty">Sua Rotina começa vazia. Toque em "+ Bloco" quando quiser.</p>
              )}
              <Button size="lg" tone="rotina" block disabled={saving} onClick={() => void confirmRoutine()}>
                {saving ? 'Criando…' : template === 'em_branco' ? 'Continuar' : 'Usar este modelo'}
              </Button>
              <div className="onb1__links">
                <button type="button" onClick={() => setStep('welcome')}>Voltar</button>
              </div>
            </>
          )}

          {step === 'avisos' && (
            <>
              <div className="onb1__hero onb1__hero--bell" aria-hidden>
                <span className="onb1__bell"><Bell size={40} /></span>
                <Broto mood="wink" size={64} className="onb1__hero-broto" />
              </div>
              <p className="ev-eyebrow">Na hora certa</p>
              <h1 id="onb-avisos-title" className="onb1__title">Deixe o Evolyn te avisar</h1>
              <p className="onb1__lead">Avisos dos blocos da sua rotina, do treino e das refeições. Você escolhe quais em Rotina › Avisos.</p>
              <Button size="lg" tone="lilas" block disabled={saving} onClick={() => void activateNotifications()}>
                {saving ? 'Entrando…' : 'Ativar avisos'}
              </Button>
              <div className="onb1__links">
                <button type="button" disabled={saving} onClick={() => void skipNotifications()}>Agora não</button>
              </div>
            </>
          )}
        </motion.section>
      </AnimatePresence>

      <TermsModal
        open={showTerms}
        requireAccept={!user?.terms_accepted_at}
        onClose={() => user?.terms_accepted_at && setShowTerms(false)}
        onAccept={() => {
          setTermsAccepted(true);
          setShowTerms(false);
        }}
      />
      <PrivacyModal open={showPrivacy} onClose={() => setShowPrivacy(false)} />
    </main>
  );
}
