import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Flag, Flame, Gavel, Medal, Timer, Trophy, UserPlus, X } from 'lucide-react';
import { AchievementBadge } from '@/components/gamification/AchievementBadge';
import { ModerationModal } from '@/components/admin/ModerationModal';
import { ReportUserModal } from '@/components/social/ReportUserModal';
import { PET_BY_ID, PET_RARITY_LABEL, resolvePetId } from '@shared/pets';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { AnimatedTitleText } from '@/components/ui/AnimatedTitleText';
import { Broto } from '@/components/ui/Broto';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { PageLoader } from '@/components/ui/PageLoader';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { getPublicProfile } from '@/lib/api';
import { cheerFriend, followUser, unfollowUser } from '@/lib/api/social';
import { resolveEquippedTitle } from '@/lib/cosmetic-title';
import { resolveIdentityBorder } from '@/lib/identity-border';
import { playSuccess } from '@/lib/sounds';
import { formatTrainingDuration } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import type { MolduraId, PublicProfile } from '@/types';
import '@/styles/ev-profile.css';

function molduraCountOf(profile: PublicProfile, moldura: MolduraId | null): number | null {
  if (!moldura || moldura === 'especial') return null;
  if (moldura === 'ouro') return profile.podio.first;
  if (moldura === 'prata') return profile.podio.second;
  return profile.podio.third;
}

export function PublicProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const { user: me } = useAuth();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [followBusy, setFollowBusy] = useState(false);
  const [cheerState, setCheerState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [showModeration, setShowModeration] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const isStaff = me?.role === 'admin' || me?.role === 'moderador';

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      setProfile(await getPublicProfile(userId));
    } catch (err) {
      showGameToast(getErrorMessage(err, 'Não foi possível carregar este perfil.'), { variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    if (me && userId === me.id) {
      navigate('/perfil', { replace: true });
      return;
    }
    setLoading(true);
    void load();
  }, [userId, me, navigate, load]);

  const toggleFollow = async () => {
    if (!userId || !profile || followBusy) return;
    setFollowBusy(true);
    try {
      if (profile.relacao.seguindo) {
        await unfollowUser(userId);
      } else {
        await followUser(userId);
        if (profile.relacao.segue_voce) {
          playSuccess();
          showGameToast(`Você e ${profile.nome} agora são amigos!`, { variant: 'success' });
        } else {
          showGameToast('Pedido enviado.', { variant: 'success' });
        }
      }
      await load();
    } catch (err) {
      showGameToast(getErrorMessage(err, 'Não foi possível atualizar.'), { variant: 'error' });
    } finally {
      setFollowBusy(false);
    }
  };

  const cheer = async () => {
    if (!userId || cheerState !== 'idle') return;
    setCheerState('busy');
    try {
      await cheerFriend(userId);
      playSuccess();
      setCheerState('sent');
      showGameToast('Incentivo enviado 👏', { variant: 'success' });
    } catch (err) {
      const message = getErrorMessage(err, 'Não foi possível enviar agora.');
      setCheerState(message.includes('já incentivou') ? 'sent' : 'idle');
      showGameToast(message, { variant: 'info' });
    }
  };

  if (loading) return <PageLoader />;

  if (!profile) {
    return (
      <div className="ev profile1">
        <Card className="profile1__empty">
          <Broto mood="worried" size={80} />
          <p>Perfil não encontrado.</p>
          <Button variant="soft" onClick={() => navigate(-1)}>Voltar</Button>
        </Card>
      </div>
    );
  }

  const identityBorder = resolveIdentityBorder(profile);
  const resolvedTitle = resolveEquippedTitle(profile.titulo_equipado);
  const { relacao } = profile;
  const weeks = profile.semanas_atual ?? 0;
  const followLabel = relacao.amigo
    ? 'Amigos'
    : relacao.seguindo
      ? 'Pendente'
      : relacao.segue_voce
        ? 'Aceitar pedido'
        : 'Adicionar';

  const pet = profile.pet_equipado ? PET_BY_ID[resolvePetId(profile.pet_equipado)] : null;

  return (
    <div className="ev profile1">
      <header className="profile1__head">
        <button type="button" className="profile1__tool" aria-label="Voltar" onClick={() => navigate(-1)}>
          <ArrowLeft size={19} aria-hidden />
        </button>
        <div className="profile1__tools">
          {isStaff && userId ? (
            <button type="button" className="profile1__tool" aria-label={`Moderar ${profile.nome}`} onClick={() => setShowModeration(true)}>
              <Gavel size={18} aria-hidden />
            </button>
          ) : null}
          {userId ? (
            <button type="button" className="profile1__tool" aria-label={`Denunciar ${profile.nome}`} onClick={() => setShowReport(true)}>
              <Flag size={17} aria-hidden />
            </button>
          ) : null}
        </div>
      </header>

      <Card as="section" variant="solid" tone="lilas" art="aurora" className="profile1__hero" aria-label={`Perfil de ${profile.nome}`}>
        <div className="profile1__identity">
          <span className="profile1__avatar">
            <UserAvatar
              nome={profile.nome}
              avatarUrl={profile.avatar_url}
              moldura={identityBorder.moldura}
              borderLoja={identityBorder.borderLoja}
              molduraCount={molduraCountOf(profile, identityBorder.moldura)}
              size="lg"
            />
          </span>
          <div className="profile1__who">
            <p className="profile1__name">{profile.nome}</p>
            <AnimatedTitleText title={resolvedTitle} className="profile1__title" />
            {profile.tag ? <span className="profile1__tag">#{profile.tag}</span> : null}
          </div>
        </div>
        {pet ? (
          <div className="profile1__pet" data-rarity={pet.raridade}>
            <Broto pet={pet.id} size={72} title={`Pet de ${profile.nome}: ${pet.nome}`} interactive />
            <span>
              <small>Pet</small>
              <strong>{pet.nome}</strong>
              <em>{PET_RARITY_LABEL[pet.raridade]}</em>
            </span>
          </div>
        ) : null}
        {profile.descricao ? <p className="profile1__bio">{profile.descricao}</p> : null}
        {relacao.segue_voce && !relacao.amigo ? <p className="profile1__bio">Quer ser seu amigo no Evolyn.</p> : null}

        <div className="profile1__actions">
          <button
            type="button"
            className={`profile1__action${relacao.amigo || relacao.seguindo ? ' is-soft' : ''}`}
            disabled={followBusy}
            onClick={() => void toggleFollow()}
            aria-label={relacao.seguindo && !relacao.amigo ? `Cancelar pedido para ${profile.nome}` : relacao.amigo ? `Desfazer amizade com ${profile.nome}` : undefined}
          >
            {relacao.amigo ? <Check size={16} aria-hidden /> : relacao.seguindo ? <X size={16} aria-hidden /> : <UserPlus size={16} aria-hidden />}
            {followLabel}
          </button>
          {relacao.amigo ? (
            <button
              type="button"
              className="profile1__action"
              disabled={cheerState !== 'idle'}
              onClick={() => void cheer()}
            >
              👏 {cheerState === 'sent' ? 'Incentivado hoje' : 'Incentivar'}
            </button>
          ) : null}
        </div>

        <div className="profile1__counts" aria-label="Resumo">
          <span>
            <strong><Flame size={15} aria-hidden /> {weeks}</strong>
            <span>{weeks === 1 ? 'semana' : 'semanas'}</span>
          </span>
          <span>
            <strong>Nv. {profile.level}</strong>
            <span>nível</span>
          </span>
          <span>
            <strong><Timer size={15} aria-hidden /> {formatTrainingDuration(profile.tempo_jogo_minutos * 60)}</strong>
            <span>de treino</span>
          </span>
        </div>
      </Card>

      <Card className="profile1__panel" aria-label="Conquistas">
        <div className="records1__head">
          <h3 className="ev-title-sm"><Trophy size={18} aria-hidden /> Conquistas</h3>
          <span className="ev-chip" data-tone="dourada">{profile.conquistas.desbloqueadas}/{profile.conquistas.total}</span>
        </div>
        {profile.conquistas.destaque.length === 0 ? (
          <p className="records1__sub">Nenhuma conquista ainda.</p>
        ) : (
          <ul className="public1__achievements">
            {profile.conquistas.destaque.map((c) => (
              <li key={c.id} title={c.titulo}>
                <AchievementBadge icon={c.icon} unlocked size={18} />
                <span>{c.titulo}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="records1" aria-label="Melhores recordes">
        <div className="records1__head">
          <h3 className="ev-title-sm"><Medal size={18} aria-hidden /> Top 3 recordes</h3>
        </div>
        {profile.records_top.length === 0 ? (
          <p className="records1__sub">Sem recordes registrados ainda.</p>
        ) : (
          <ul className="records1__list">
            {profile.records_top.map((r, index) => (
              <li key={`${r.slug}:${r.unidade}`} className="records1__row">
                <Medal className={`records1__medal records1__medal--${index}`} size={18} aria-hidden />
                <span className="records1__name"><span>{r.nome}</span></span>
                <strong className="records1__value">
                  {r.melhor_valor}
                  {r.unidade === 'segundos' ? 's' : ' reps'}
                </strong>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {isStaff && userId ? (
        <ModerationModal
          open={showModeration}
          userId={userId}
          userName={profile.nome}
          banimento={null}
          onClose={() => setShowModeration(false)}
          onChanged={() => undefined}
        />
      ) : null}

      {userId ? (
        <ReportUserModal open={showReport} userId={userId} userName={profile.nome} onClose={() => setShowReport(false)} />
      ) : null}
    </div>
  );
}
