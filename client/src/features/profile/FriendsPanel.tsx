import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Copy, Flame, QrCode, Search, Share2, UserPlus, X } from 'lucide-react';
import { PixQrCode } from '@/components/legal/PixQrCode';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { Broto } from '@/components/ui/Broto';
import { Button } from '@/components/ui/Button';
import { resolveIdentityBorder } from '@/lib/identity-border';
import { getErrorMessage } from '@/lib/api-errors';
import { showGameToast } from '@/lib/game-toast';
import { shareContent } from '@/lib/platform/share';
import { profileShareUrl, publicAppUrl } from '@/lib/share-links';
import { playSuccess } from '@/lib/sounds';
import {
  followUser,
  getFollowers,
  getFollowing,
  getFriends,
  removeFollower,
  searchUsers,
  unfollowUser,
  type SocialUserEntry,
} from '@/lib/api/social';

interface Lists {
  friends: SocialUserEntry[];
  requests: SocialUserEntry[];
  sent: SocialUserEntry[];
}

/** Amizade = seguir um ao outro. Pedido = alguém que segue você e você ainda não segue. */
function splitLists(friends: SocialUserEntry[], followers: SocialUserEntry[], following: SocialUserEntry[]): Lists {
  return {
    // Ranking da semana: quem teve mais dias ativos de segunda até hoje.
    friends: [...friends].sort(
      (a, b) =>
        (b.dias_semana ?? 0) - (a.dias_semana ?? 0) ||
        (b.semanas_atual ?? 0) - (a.semanas_atual ?? 0) ||
        b.level - a.level,
    ),
    requests: followers.filter((entry) => !entry.seguindo),
    sent: following.filter((entry) => !entry.segue_voce),
  };
}

export function FriendsPanel({ myTag, myId }: { myTag?: string | null; myId?: string }) {
  const navigate = useNavigate();
  const [showQr, setShowQr] = useState(false);
  const inviteUrl = myId ? profileShareUrl(myId) : publicAppUrl();
  const [lists, setLists] = useState<Lists | null>(null);
  const [error, setError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SocialUserEntry[] | null>(null);
  const [searching, setSearching] = useState(false);
  const searchEpoch = useRef(0);

  const load = useCallback(async () => {
    try {
      const [friends, followers, following] = await Promise.all([getFriends(), getFollowers(), getFollowing()]);
      setLists(splitLists(friends.items, followers.items, following.items));
      setError(false);
    } catch {
      setError(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const epoch = ++searchEpoch.current;
    const q = query.trim();
    if (q.length < 2) {
      setResults(null);
      setSearching(false);
      return undefined;
    }
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchUsers(q)
        .then((data) => { if (epoch === searchEpoch.current) setResults(data.items); })
        .catch(() => { if (epoch === searchEpoch.current) setResults([]); })
        .finally(() => { if (epoch === searchEpoch.current) setSearching(false); });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const run = async (entry: SocialUserEntry, action: () => Promise<unknown>, done?: string) => {
    if (busyId) return;
    setBusyId(entry.user_id);
    try {
      await action();
      if (done) {
        playSuccess();
        showGameToast(done, { variant: 'success' });
      }
      await load();
      if (results) {
        const data = await searchUsers(query.trim());
        setResults(data.items);
      }
    } catch (err) {
      showGameToast(getErrorMessage(err, 'Não foi possível concluir.'), { variant: 'error' });
    } finally {
      setBusyId(null);
    }
  };

  const invite = async () => {
    const result = await shareContent({
      title: 'Evolyn',
      text: `Bora evoluir comigo no Evolyn!${myTag ? ` Me adiciona: #${myTag}` : ''}`,
      url: inviteUrl,
    });
    if (result === 'copied') showGameToast('Convite copiado!', { variant: 'success' });
  };

  const copyTag = async () => {
    if (!myTag) return;
    try {
      await navigator.clipboard.writeText(`#${myTag}`);
      showGameToast('Tag copiada!', { variant: 'success' });
    } catch {
      showGameToast(`Sua tag é #${myTag}`, { variant: 'info' });
    }
  };

  const action = (entry: SocialUserEntry) => {
    if (entry.is_me) return null;
    const busy = busyId === entry.user_id;
    if (entry.amigo) {
      return <span className="ev-chip" data-tone="brand"><Check size={12} aria-hidden /> Amigos</span>;
    }
    if (entry.seguindo) {
      return (
        <button type="button" className="friends1__btn is-soft" disabled={busy}
          aria-label={`Cancelar pedido para ${entry.nome}`}
          onClick={() => void run(entry, () => unfollowUser(entry.user_id))}>
          Pendente <X size={13} aria-hidden />
        </button>
      );
    }
    return (
      <button type="button" className="friends1__btn" disabled={busy}
        onClick={() => void run(entry, () => followUser(entry.user_id), entry.segue_voce ? `Você e ${entry.nome} agora são amigos!` : 'Pedido enviado.')}>
        <UserPlus size={14} aria-hidden /> {entry.segue_voce ? 'Aceitar' : 'Adicionar'}
      </button>
    );
  };

  const row = (entry: SocialUserEntry, options: { rank?: number; request?: boolean } = {}) => {
    const border = resolveIdentityBorder({
      borda_perfil_fonte: entry.borda_perfil_fonte,
      moldura_equipada: entry.moldura_equipada,
      moldura_loja_equipada: entry.moldura_loja_equipada,
    });
    const weeks = entry.semanas_atual ?? 0;
    return (
      <li key={entry.user_id} className={`friends1__row${entry.is_me ? ' is-me' : ''}`}>
        {options.rank != null ? <span className="friends1__rank">{options.rank}</span> : null}
        <button type="button" className="friends1__who" onClick={() => navigate(entry.is_me ? '/perfil' : `/perfil/${entry.user_id}`)}>
          <UserAvatar nome={entry.nome} avatarUrl={entry.avatar_url} moldura={border.moldura} borderLoja={border.borderLoja} molduraCount={entry.moldura_count} size="sm" />
          <span className="friends1__name">
            <strong>{entry.is_me ? 'Você' : entry.nome}</strong>
            <small>
              Nível {entry.level}
              {weeks > 0 ? <> · <Flame size={11} aria-hidden /> {weeks} sem</> : null}
            </small>
          </span>
        </button>
        {options.rank != null && entry.dias_semana != null ? (
          <span className="friends1__week" aria-label={`${entry.dias_semana} ${entry.dias_semana === 1 ? 'dia ativo' : 'dias ativos'} nesta semana`}>
            <b>{entry.dias_semana}</b>/7
          </span>
        ) : null}
        {options.request ? (
          <span className="friends1__actions">
            <button type="button" className="friends1__btn" disabled={busyId === entry.user_id}
              onClick={() => void run(entry, () => followUser(entry.user_id), `Você e ${entry.nome} agora são amigos!`)}>
              <Check size={14} aria-hidden /> Aceitar
            </button>
            <button type="button" className="friends1__icon-btn" disabled={busyId === entry.user_id}
              aria-label={`Recusar pedido de ${entry.nome}`}
              onClick={() => void run(entry, () => removeFollower(entry.user_id))}>
              <X size={16} aria-hidden />
            </button>
          </span>
        ) : action(entry)}
      </li>
    );
  };

  const friendsOnly = lists?.friends.filter((entry) => !entry.is_me) ?? [];

  return (
    <div className="friends1">
      <label className="friends1__search">
        <Search size={17} aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nome ou #tag"
          aria-label="Buscar pessoas por nome ou tag"
        />
        {query ? (
          <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca"><X size={15} /></button>
        ) : null}
      </label>

      {results !== null ? (
        <section className="ev-card friends1__card" aria-label="Resultados da busca">
          <h3 className="ev-title-sm">Resultados</h3>
          {searching ? (
            <p className="friends1__hint">Buscando…</p>
          ) : results.length === 0 ? (
            <p className="friends1__hint">Ninguém encontrado. Para buscar pela tag, comece com #.</p>
          ) : (
            <ul className="friends1__list">{results.map((entry) => row(entry))}</ul>
          )}
        </section>
      ) : (
        <>
          {lists && lists.requests.length > 0 ? (
            <section className="ev-card ev-card--tinted friends1__card" data-tone="lilas" aria-label="Pedidos de amizade">
              <h3 className="ev-title-sm">Pedidos <span className="ev-chip ev-chip--solid">{lists.requests.length}</span></h3>
              <ul className="friends1__list">{lists.requests.map((entry) => row(entry, { request: true }))}</ul>
            </section>
          ) : null}

          <section className="ev-card friends1__card" aria-label="Seus amigos">
            <h3 className="ev-title-sm">Amigos</h3>
            {error && !lists ? (
              <p className="friends1__hint">Não foi possível carregar seus amigos agora.</p>
            ) : !lists ? (
              <p className="friends1__hint">Carregando…</p>
            ) : friendsOnly.length === 0 ? (
              <div className="friends1__empty">
                <Broto mood="wink" size={72} />
                <p>Busque alguém pelo nome ou pela #tag, ou mande um convite. Quando a pessoa aceitar, vocês viram amigos.</p>
              </div>
            ) : (
              <>
                <p className="friends1__hint">Ranking da semana: dias ativos de segunda até hoje.</p>
                <ol className="friends1__list">{lists.friends.map((entry, index) => row(entry, { rank: index + 1 }))}</ol>
              </>
            )}
          </section>

          {lists && lists.sent.length > 0 ? (
            <section className="ev-card friends1__card" aria-label="Pedidos enviados">
              <h3 className="ev-title-sm">Enviados</h3>
              <ul className="friends1__list">{lists.sent.map((entry) => row(entry))}</ul>
            </section>
          ) : null}
        </>
      )}

      <section className="ev-card ev-card--solid ev-art ev-art--confetti friends1__invite" data-tone="lilas">
        <div>
          <strong>Treinar junto é melhor</strong>
          <p>Mande um convite{myTag ? ' ou passe sua tag' : ''}.</p>
        </div>
        <div className="friends1__invite-actions">
          {myTag ? (
            <button type="button" className="friends1__tag" onClick={() => void copyTag()} aria-label={`Copiar sua tag #${myTag}`}>
              #{myTag} <Copy size={14} aria-hidden />
            </button>
          ) : null}
          <Button size="sm" tone="lilas" className="friends1__share" onClick={() => void invite()}>
            <Share2 size={16} aria-hidden /> Convidar
          </Button>
          <button
            type="button"
            className="friends1__tag"
            aria-expanded={showQr}
            aria-controls="friends1-qr"
            onClick={() => setShowQr((value) => !value)}
          >
            <QrCode size={15} aria-hidden /> {showQr ? 'Esconder QR' : 'Mostrar QR'}
          </button>
        </div>
        {showQr ? (
          <div id="friends1-qr" className="friends1__qr">
            <PixQrCode value={inviteUrl} label="QR Code do convite para o seu perfil" />
            <p>Peça para a pessoa apontar a câmera: abre o seu perfil no Evolyn.</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
