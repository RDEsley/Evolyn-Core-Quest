import { EmailVerificationNotice } from '@/components/auth/EmailVerification';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CalendarCheck,
  Copy,
  Download,
  Dumbbell,
  Flame,
  MessageSquareWarning,
  MoreHorizontal,
  Pencil,
  Settings,
  Share2,
  ShieldCheck,
  Timer,
  Trophy,
  Users,
} from 'lucide-react';
import { NotificationsBell } from '@/components/notifications/NotificationsBell';
import { SupportModal } from '@/components/profile/SupportModal';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { ProfileEditModal } from '@/components/profile/ProfileEditModal';
import { PersonalRecordsPanel } from '@/components/profile/PersonalRecordsPanel';
import { EvolutionSparkline } from '@/components/profile/EvolutionSparkline';
import { AchievementCard } from '@/components/gamification/AchievementCard';
import { AnimatedTitleText } from '@/components/ui/AnimatedTitleText';
import { Card } from '@/components/ui/Card';
import { Broto } from '@/components/ui/Broto';
import { Button } from '@/components/ui/Button';
import { openStore } from '@/lib/api/store';
import { PET_BY_ID, resolvePetId } from '@shared/pets';
import '@/styles/ev-store.css';
import { PageLoader } from '@/components/ui/PageLoader';
import { useImageReady } from '@/hooks/useImageReady';
import { FriendsPanel } from '@/features/profile/FriendsPanel';
import { useApp } from '@/hooks/useApp';
import { useAuth } from '@/hooks/useAuth';
import { usePageTab } from '@/hooks/usePageTab';
import { usePwaInstall } from '@/hooks/usePwaInstall';
import { getAdminReportsPendingCount, updateMe } from '@/lib/api';
import { getMySocial } from '@/lib/api/social';
import { sortAchievements } from '@/lib/achievements';
import { resolveEquippedTitle } from '@/lib/cosmetic-title';
import { showGameToast } from '@/lib/game-toast';
import { resolveIdentityBorder } from '@/lib/identity-border';
import { shareContent } from '@/lib/platform/share';
import { profileShareUrl } from '@/lib/share-links';
import { playTabSwitch } from '@/lib/sounds';
import { formatTrainingDuration } from '@/lib/utils';
import { MAX_ACCOUNT_LEVEL, resolveCosmeticos, xpProgressFromTotal } from '@/types';
import '@/styles/ev-profile.css';

const PROFILE_TABS = ['resumo', 'amigos', 'conquistas'] as const;
type Tab = (typeof PROFILE_TABS)[number];
const TAB_ALIASES = { evolucao: 'resumo', corpo: 'resumo', seguidores: 'amigos', seguindo: 'amigos' } as const;
const TAB_LABELS: Record<Tab, string> = { resumo: 'Resumo', amigos: 'Amigos', conquistas: 'Conquistas' };

export function ProfilePage() {
  const { user: appUser, stats, refresh, loading: appLoading } = useApp();
  const { user, applyUser } = useAuth();
  const reduceMotion = Boolean(useReducedMotion());
  const { install: installPwa, installed: pwaInstalled } = usePwaInstall();
  const profile = user ?? appUser;
  // A foto entra junto com a página (sem aparecer depois, já com o perfil na tela).
  const avatarReady = useImageReady(profile?.avatar_url);
  const [tab, setTab] = usePageTab<Tab>(PROFILE_TABS, 'resumo', TAB_ALIASES);
  const [showEdit, setShowEdit] = useState(false);
  const [showSupport, setShowSupport] = useState(false);
  const [showMoreActions, setShowMoreActions] = useState(false);
  const [friendsCount, setFriendsCount] = useState<number | null>(null);
  const [pendingReports, setPendingReports] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getMySocial()
      .then((data) => { if (!cancelled) setFriendsCount(data.amigos); })
      .catch(() => { /* contador é opcional */ });
    return () => { cancelled = true; };
  }, [tab]);

  useEffect(() => {
    if (user?.role !== 'admin') return undefined;
    let cancelled = false;
    getAdminReportsPendingCount()
      .then((data) => { if (!cancelled) setPendingReports(data.count); })
      .catch(() => { /* badge é só um indicativo */ });
    return () => { cancelled = true; };
  }, [user?.role]);

  if (!profile || appLoading || !avatarReady) return <PageLoader />;

  const progress = xpProgressFromTotal(profile.gamificacao.nivel_xp);
  const weeks = profile.gamificacao.semanas_atual ?? 0;
  const bestWeeks = Math.max(weeks, profile.gamificacao.semanas_maior ?? 0);
  const cosmeticos = resolveCosmeticos(profile.cosmeticos, profile.gamificacao.nivel_xp);
  const identityBorder = resolveIdentityBorder(cosmeticos);
  const resolvedTitle = resolveEquippedTitle(cosmeticos.titulo_equipado);
  const unseenCosmeticCount = profile.preferencias?.unseen_cosmetic_ids?.length ?? 0;
  const achievements = stats ? sortAchievements(stats.conquistas) : [];
  const unlocked = achievements.filter((a) => a.desbloqueada).length;
  const levelPct = progress.isMaxLevel ? 100 : Math.round((progress.xpInLevel / Math.max(1, progress.xpToNext)) * 100);

  const shareProfile = async () => {
    const url = profileShareUrl(profile.id);
    const weeksText = weeks > 0 ? ` e ${weeks} ${weeks === 1 ? 'semana seguida' : 'semanas seguidas'}` : '';
    const text = `Bora evoluir junto? Tô no nível ${progress.level}${weeksText} no Evolyn.${profile.tag ? ` Me adiciona: #${profile.tag}` : ''}`;
    const result = await shareContent({ title: `${profile.nome} no Evolyn`, text, url });
    if (result === 'copied') showGameToast('Link do perfil copiado!', { variant: 'success' });
  };

  const copyTag = async () => {
    if (!profile.tag) return;
    try {
      await navigator.clipboard.writeText(`#${profile.tag}`);
      showGameToast('Tag copiada!', { variant: 'success' });
    } catch {
      showGameToast(`Sua tag é #${profile.tag}`, { variant: 'info' });
    }
  };

  const handleInstallApp = async () => {
    setShowMoreActions(false);
    const result = await installPwa();
    const messages: Record<string, [string, 'success' | 'info']> = {
      accepted: ['Instalação do Evolyn iniciada.', 'success'],
      dismissed: ['Instalação cancelada. Você pode tentar de novo quando quiser.', 'info'],
      'already-installed': ['O Evolyn já está instalado neste dispositivo.', 'success'],
      'ios-instructions': ['No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.', 'info'],
    };
    const [text, variant] = messages[result] ?? ['Abra o menu do navegador e escolha Instalar aplicativo.', 'info'];
    showGameToast(text, { variant });
  };

  const openProfileEdit = () => {
    setShowEdit(true);
    if ((profile.preferencias?.unseen_cosmetic_ids ?? []).length === 0) return;
    void updateMe({ preferencias: { unseen_cosmetic_ids: [] } })
      .then((next) => applyUser(next))
      .catch(() => { /* badge some na próxima sincronização */ });
  };

  return (
    <div className="ev profile1">
      <header className="profile1__head">
        <h1 className="ev-title-xl">Perfil</h1>
        <div className="profile1__tools" aria-label="Ações do perfil">
          <button type="button" className="profile1__tool" aria-label="Compartilhar perfil" onClick={() => void shareProfile()}>
            <Share2 size={19} aria-hidden />
          </button>
          <Link to="/configuracoes" className="profile1__tool" aria-label="Configurações">
            <Settings size={19} aria-hidden />
          </Link>
          <NotificationsBell className="profile1__tool" />
          <button
            type="button"
            className="profile1__tool"
            aria-label="Mais ações"
            aria-expanded={showMoreActions}
            onClick={() => setShowMoreActions((open) => !open)}
          >
            <MoreHorizontal size={19} aria-hidden />
          </button>
          {showMoreActions && (
            <div className="profile1__menu ev-card ev-card--raised" role="menu">
              <button type="button" role="menuitem" onClick={() => void handleInstallApp()}>
                <Download size={18} aria-hidden /> {pwaInstalled ? 'Aplicativo instalado' : 'Instalar aplicativo'}
              </button>
              <button type="button" role="menuitem" onClick={() => { setShowMoreActions(false); setShowSupport(true); }}>
                <MessageSquareWarning size={18} aria-hidden /> Ajuda e sugestões
              </button>
              {user?.role === 'admin' && (
                <Link to="/admin" role="menuitem" onClick={() => setShowMoreActions(false)}>
                  <ShieldCheck size={18} aria-hidden /> Administração
                  {pendingReports > 0 && <span className="ev-chip ev-chip--solid" data-tone="perigo">{pendingReports > 99 ? '99+' : pendingReports}</span>}
                </Link>
              )}
            </div>
          )}
        </div>
      </header>

      <SupportModal open={showSupport} onClose={() => setShowSupport(false)} />
      <ProfileEditModal open={showEdit} profile={profile} onClose={() => setShowEdit(false)} onChanged={refresh} />

      <Card as="section" variant="solid" tone="lilas" art="aurora" className="profile1__hero" aria-label="Seu perfil">
        <div className="profile1__identity">
          <button
            type="button"
            className="profile1__avatar"
            aria-label="Editar perfil (foto, nome, moldura, título)"
            onClick={openProfileEdit}
          >
            <UserAvatar
              nome={profile.nome}
              avatarUrl={profile.avatar_url}
              moldura={identityBorder.moldura}
              borderLoja={identityBorder.borderLoja}
              size="lg"
            />
            <span className="profile1__avatar-edit" aria-hidden><Pencil size={12} strokeWidth={2.6} /></span>
            {unseenCosmeticCount > 0 ? (
              <span className="profile1__unseen" aria-label={`${unseenCosmeticCount} cosmético${unseenCosmeticCount === 1 ? '' : 's'} novo${unseenCosmeticCount === 1 ? '' : 's'}`}>
                {unseenCosmeticCount > 9 ? '9+' : unseenCosmeticCount}
              </span>
            ) : null}
          </button>
          <div className="profile1__who">
            <p className="profile1__name">{profile.nome}</p>
            <AnimatedTitleText title={resolvedTitle} className="profile1__title" />
            {profile.tag ? (
              <button type="button" className="profile1__tag" onClick={() => void copyTag()} aria-label={`Copiar sua tag #${profile.tag}`}>
                #{profile.tag} <Copy size={12} aria-hidden />
              </button>
            ) : null}
          </div>
        </div>
        {profile.descricao ? <p className="profile1__bio">{profile.descricao}</p> : null}

        <div className="profile1__level">
          <div className="profile1__level-row">
            <strong>Nível {progress.level}</strong>
            <span>{progress.isMaxLevel ? `Nível máximo (${MAX_ACCOUNT_LEVEL})` : `${progress.xpInLevel} / ${progress.xpToNext} XP`}</span>
          </div>
          <div className="profile1__bar" role="progressbar" aria-label="Progresso do nível" aria-valuemin={0} aria-valuemax={100} aria-valuenow={levelPct}>
            <motion.span
              initial={reduceMotion ? false : { width: 0 }}
              animate={{ width: `${levelPct}%` }}
              transition={{ duration: reduceMotion ? 0 : 0.9, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>

        <nav className="profile1__counts" aria-label="Resumo rápido">
          <button type="button" onClick={() => setTab('resumo')}>
            <strong><Flame size={15} aria-hidden /> {weeks}</strong>
            <span>{weeks === 1 ? 'semana' : 'semanas'}</span>
          </button>
          <button type="button" onClick={() => setTab('amigos')}>
            <strong><Users size={15} aria-hidden /> {friendsCount ?? '—'}</strong>
            <span>{friendsCount === 1 ? 'amigo' : 'amigos'}</span>
          </button>
          <button type="button" onClick={() => setTab('conquistas')}>
            <strong><Trophy size={15} aria-hidden /> {stats ? unlocked : '—'}</strong>
            <span>{stats && unlocked === 1 ? 'conquista' : 'conquistas'}</span>
          </button>
        </nav>
      </Card>

      {profile.email ? <EmailVerificationNotice email={profile.email} userId={profile.id} /> : null}

      <div className="ev-seg profile1__tabs" role="tablist" aria-label="Seções do perfil" data-tone="lilas">
        {PROFILE_TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className="ev-seg__item"
            onClick={() => {
              if (tab === id) return;
              playTabSwitch();
              setTab(id);
            }}
          >
            {TAB_LABELS[id]}
          </button>
        ))}
      </div>

      {tab === 'resumo' && (
        <div className="profile1__panel" role="tabpanel" aria-label="Resumo">
          <Card tone="lilas" className="pet-card">
            <Broto size={76} companion />
            <div className="pet-card__text">
              <span className="ev-eyebrow">Seu assistente</span>
              <strong className="ev-title-sm">{PET_BY_ID[resolvePetId(profile.cosmeticos?.pet_equipado)].nome}</strong>
              <p>Ele aparece nos avisos, carregamentos e convites.</p>
            </div>
            <Button size="sm" tone="lilas" onClick={() => openStore('pets')}>
              Trocar
            </Button>
          </Card>
          <div className="profile1__tiles">
            <Card tone="treino" variant="tinted" className="profile1__tile">
              <Flame size={18} aria-hidden />
              <strong>{weeks}</strong>
              <span>semanas seguidas</span>
              <small>Recorde: {bestWeeks}</small>
            </Card>
            <Card tone="rotina" variant="tinted" className="profile1__tile">
              <CalendarCheck size={18} aria-hidden />
              <strong>{stats?.dias_ativos_30 ?? '—'}</strong>
              <span>dias ativos</span>
              <small>Últimos 30 dias</small>
            </Card>
            <Card tone="alimentacao" variant="tinted" className="profile1__tile">
              <Dumbbell size={18} aria-hidden />
              <strong>{stats?.total_exercicios ?? '—'}</strong>
              <span>exercícios</span>
              <small>Desde o início</small>
            </Card>
            <Card tone="lilas" variant="tinted" className="profile1__tile">
              <Timer size={18} aria-hidden />
              <strong>{stats ? formatTrainingDuration(stats.total_segundos ?? stats.total_minutos * 60) : '—'}</strong>
              <span>de treino</span>
              <small>Tempo total</small>
            </Card>
          </div>
          <EvolutionSparkline />
          <PersonalRecordsPanel />
        </div>
      )}

      {tab === 'amigos' && (
        <div className="profile1__panel" role="tabpanel" aria-label="Amigos">
          <FriendsPanel myTag={profile.tag} myId={profile.id} />
        </div>
      )}

      {tab === 'conquistas' && (
        <div className="profile1__panel" role="tabpanel" aria-label="Conquistas">
          {!stats ? (
            <Card className="profile1__empty">Não foi possível carregar suas conquistas agora.</Card>
          ) : (
            <>
              <Card variant="tinted" tone="dourada" art="sparkles" className="profile1__ach-head">
                <Trophy size={26} aria-hidden />
                <div>
                  <strong>{unlocked} de {achievements.length}</strong>
                  <span>conquistas desbloqueadas</span>
                </div>
              </Card>
              <div className="profile1__achievements">
                {achievements.map((achievement, index) => (
                  <AchievementCard key={achievement.id} achievement={achievement} index={index} />
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
