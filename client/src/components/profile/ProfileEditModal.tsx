import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Lock, Trash2, X } from 'lucide-react';
import { CosmeticScrollPicker } from '@/components/profile/CosmeticScrollPicker';
import { PhotoCropper } from '@/components/profile/PhotoCropper';
import { UserAvatar } from '@/components/profile/UserAvatar';
import { GameButton } from '@/components/ui/GameButton';
import { showGameToast } from '@/lib/game-toast';
import { getErrorMessage } from '@/lib/api-errors';
import { resolveIdentityBorder } from '@/lib/identity-border';
import { playEquip } from '@/lib/sounds';
import {
  changeName,
  equipMoldura,
  equipShopItem,
  getShop,
  removeProfilePhoto,
  updateMe,
  uploadProfilePhoto,
} from '@/lib/api';
import { LOOT_RARITY_LABEL, LOOT_RARITY_ORDER, type LootRarity } from '@shared/economy/loot-box';
import {
  CURRENCY_NAME,
  NAME_CHANGE_COST,
  NOME_MAX_LENGTH,
  NOME_MIN_LENGTH,
  type IUserDocument,
  type ShopResponse,
} from '@/types';

interface Props {
  open: boolean;
  profile: IUserDocument;
  onClose: () => void;
  /** Recarrega usuário/app depois de foto, nome, moldura, título ou descrição mudarem. */
  onChanged: () => Promise<void>;
}

const BIO_MAX = 160;

/** Rascunho da borda selecionada — só vira mudança real ao clicar em Salvar. */
type BordaDraft = { fonte: 'nenhuma' } | { fonte: 'loja'; itemId: string };

function bordaDraftEquals(a: BordaDraft, b: BordaDraft): boolean {
  if (a.fonte === 'loja' && b.fonte === 'loja') return a.itemId === b.itemId;
  return a.fonte === b.fonte;
}

function draftFrom(cosmeticos: IUserDocument['cosmeticos']): BordaDraft {
  const { borderLoja } = resolveIdentityBorder(cosmeticos);
  return borderLoja && borderLoja !== 'borda_basica' ? { fonte: 'loja', itemId: borderLoja } : { fonte: 'nenhuma' };
}

export function ProfileEditModal({ open, profile, onClose, onChanged }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.nome);
  const [bioDraft, setBioDraft] = useState(profile.descricao ?? '');
  const [catalog, setCatalog] = useState<ShopResponse | null>(null);
  const [cropFile, setCropFile] = useState<File | null>(null);
  /** undefined = sem mudança; string = nova foto (data URL); null = remover. */
  const [pendingPhoto, setPendingPhoto] = useState<string | null | undefined>(undefined);
  const [tituloDraft, setTituloDraft] = useState<string | null>(null);
  const [bordaDraft, setBordaDraft] = useState<BordaDraft>({ fonte: 'nenhuma' });

  useEffect(() => {
    if (!open) return;
    setNameDraft(profile.nome);
    setBioDraft(profile.descricao ?? '');
    setCropFile(null);
    setPendingPhoto(undefined);
    setTituloDraft(profile.cosmeticos?.titulo_equipado ?? null);

    setBordaDraft(draftFrom(profile.cosmeticos));

    let cancelled = false;

    getShop()
      .then((data) => {
        if (!cancelled) setCatalog(data);
      })
      .catch(() => {
        /* catálogo de cosméticos é opcional — o restante da edição funciona */
      });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      document.removeEventListener('keydown', onKeyDown);
    };
    // Só reinicializa o rascunho na transição fechado→aberto. `onClose` é uma
    // arrow function inline no pai (nova referência a cada render) e
    // `profile` pode mudar em segundo plano (polling/social) — incluí-los
    // aqui faria o efeito rodar de novo com o modal já aberto e apagar o que
    // o usuário está digitando (bug: descrição "não salvava" na 1ª tentativa
    // porque o rascunho voltava pro valor antigo antes do clique em Salvar).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handlePhotoFile = (file: File | undefined) => {
    if (file) setCropFile(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const displayedAvatarUrl = pendingPhoto === undefined ? profile.avatar_url : pendingPhoto;
  const nameChanged = nameDraft.trim() !== profile.nome;
  const bioChanged = bioDraft.trim() !== (profile.descricao ?? '');
  const photoChanged =
    pendingPhoto !== undefined && (pendingPhoto !== null || Boolean(profile.avatar_url));
  const nameChangeIsPaid = (profile.nome_trocas ?? 0) > 0;

  const bordaChanged = !bordaDraftEquals(bordaDraft, draftFrom(profile.cosmeticos));


  const currentTituloId = profile.cosmeticos?.titulo_equipado ?? null;
  const tituloChanged = tituloDraft !== currentTituloId;

  const anythingChanged =
    nameChanged || bioChanged || photoChanged || bordaChanged || tituloChanged;

  const handleSave = async () => {
    const nome = nameDraft.trim();
    if (nameChanged && (nome.length < NOME_MIN_LENGTH || nome.length > NOME_MAX_LENGTH)) {
      showGameToast(`Nome deve ter entre ${NOME_MIN_LENGTH} e ${NOME_MAX_LENGTH} caracteres.`, {
        variant: 'error',
      });
      return;
    }

    setSaving(true);
    try {
      if (photoChanged) {
        if (pendingPhoto) await uploadProfilePhoto(pendingPhoto);
        else await removeProfilePhoto();
      }
      if (nameChanged) {
        const result = await changeName(nome);
        if (result.custo_pago > 0) {
          showGameToast(
            `Nome alterado (-${result.custo_pago.toLocaleString('pt-BR')} ${CURRENCY_NAME}).`,
            { variant: 'success' },
          );
        }
      }
      if (bioChanged) {
        await updateMe({ descricao: bioDraft.trim() || null });
      }
      if (bordaChanged) {
        if (bordaDraft.fonte === 'loja') {
          await equipShopItem('moldura_loja', bordaDraft.itemId);
        } else {
          await equipMoldura(null);
        }
      }
      if (tituloChanged && tituloDraft) {
        await equipShopItem('titulo', tituloDraft);
      }
      if (bordaChanged || tituloChanged) playEquip();
      await onChanged();
      onClose();
    } catch (err) {
      showGameToast(getErrorMessage(err, 'Não foi possível salvar.'), { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const rarityRank = (rarity: string) => {
    const index = (LOOT_RARITY_ORDER as readonly string[]).indexOf(rarity);
    return index < 0 ? -1 : index;
  };
  const bordaOptions = (catalog?.molduras_loja ?? [])
    .filter((item) => item.id !== 'borda_basica' && (item.unlock.tipo === 'caixa' || item.desbloqueada))
    .sort((a, b) => rarityRank(a.raridade) - rarityRank(b.raridade) || a.nome.localeCompare(b.nome, 'pt-BR'));
  return createPortal(
    <div className="game-modal-overlay" role="presentation" onClick={onClose}>
      <div
        className="game-modal profile-edit-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="profile-edit-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="profile-edit-modal__head">
          <div>
            <p className="profile-edit-modal__eyebrow">Sua identidade</p>
            <h2 id="profile-edit-title">Editar perfil</h2>
            <p className="profile-edit-modal__subtitle">Ajuste sua foto, apresentação e estilo.</p>
          </div>
          <button
            type="button"
            className="profile-edit-modal__close"
            aria-label="Fechar"
            onClick={onClose}
          >
            <X size={20} />
          </button>
        </header>

        <div className="profile-edit-modal__body">
          <div className="profile-edit-photo">
            <span className="profile-edit-photo__label">Prévia ao vivo</span>
            <button
              type="button"
              className="profile-edit-photo__btn"
              disabled={saving}
              onClick={() => fileInputRef.current?.click()}
              aria-label={profile.avatar_url ? 'Trocar foto de perfil' : 'Adicionar foto de perfil'}
            >
              <UserAvatar
                nome={profile.nome}
                avatarUrl={displayedAvatarUrl}
                borderLoja={bordaDraft.fonte === 'loja' ? bordaDraft.itemId : null}
                size="lg"
              />
              <span className="profile-edit-photo__badge" aria-hidden>
                <Camera size={13} />
              </span>
            </button>
            {displayedAvatarUrl && (
              <button
                type="button"
                className="profile-edit-photo__remove"
                disabled={saving}
                onClick={() => setPendingPhoto(null)}
              >
                <Trash2 size={12} aria-hidden />
                Remover foto
              </button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handlePhotoFile(e.target.files?.[0])}
            />
          </div>

          <label className="profile-edit-field">
            <span className="profile-edit-field__label">Nome</span>
            <input
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={NOME_MAX_LENGTH}
              className="profile-edit-field__input"
            />
            <span className="profile-edit-field__hint profile-edit-field__hint--count">
              {nameDraft.length}/{NOME_MAX_LENGTH}
            </span>
            {nameChanged && nameChangeIsPaid && (
              <span className="profile-edit-field__hint">
                Trocar o nome custa {NAME_CHANGE_COST.toLocaleString('pt-BR')} {CURRENCY_NAME}.
              </span>
            )}
          </label>

          <label className="profile-edit-field">
            <span className="profile-edit-field__label">Descrição</span>
            <textarea
              value={bioDraft}
              onChange={(e) => setBioDraft(e.target.value.slice(0, BIO_MAX))}
              rows={3}
              maxLength={BIO_MAX}
              placeholder="Conte algo sobre você..."
              className="profile-edit-field__input profile-edit-field__input--area"
            />
            <span className="profile-edit-field__hint profile-edit-field__hint--count">
              {bioDraft.length}/{BIO_MAX}
            </span>
          </label>

          <CosmeticScrollPicker
            label="Título"
            hint="Títulos vêm de conquistas, códigos e eventos. Toque para escolher."
            items={catalog?.titulos}
            selectedId={tituloDraft}
            onSelect={(item) => setTituloDraft(item.id)}
            styledTitle
            simple
          />

          <div className="profile-edit-field">
            <span className="profile-edit-field__label">Bordas de Perfil</span>
            <span className="profile-edit-field__hint">
              Bordas saem nos presentes das metas do dia. Escolha e toque em Salvar.
            </span>
            <div className="profile-edit-molduras">
              <button
                type="button"
                className={`profile-moldura-option${bordaDraft.fonte === 'nenhuma' ? ' profile-moldura-option--active' : ''}`}
                aria-pressed={bordaDraft.fonte === 'nenhuma'}
                onClick={() => setBordaDraft({ fonte: 'nenhuma' })}
              >
                <span className="profile-moldura-option__preview">
                  <UserAvatar nome={profile.nome} avatarUrl={profile.avatar_url} size="sm" />
                </span>
                <span className="profile-moldura-option__name">Nenhuma</span>
              </button>

              {bordaOptions.map((item) => {
                const active = bordaDraft.fonte === 'loja' && bordaDraft.itemId === item.id;
                const rarityLabel = LOOT_RARITY_LABEL[item.raridade as LootRarity] ?? '';
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-rarity={item.raridade}
                    className={`profile-moldura-option${active ? ' profile-moldura-option--active' : ''}${item.desbloqueada ? '' : ' is-locked'}`}
                    aria-pressed={active}
                    aria-disabled={!item.desbloqueada}
                    aria-label={`${item.nome}${rarityLabel ? `, ${rarityLabel}` : ''}${item.desbloqueada ? '' : ', bloqueada'}`}
                    onClick={() =>
                      item.desbloqueada
                        ? setBordaDraft({ fonte: 'loja', itemId: item.id })
                        : showGameToast(`${item.nome}: ${item.unlock_label}.`, { variant: 'info' })
                    }
                  >
                    <span className="profile-moldura-option__preview">
                      <UserAvatar nome={profile.nome} avatarUrl={profile.avatar_url} borderLoja={item.id} size="sm" />
                      {!item.desbloqueada && (
                        <span className="profile-moldura-option__lock" aria-hidden>
                          <Lock size={12} />
                        </span>
                      )}
                    </span>
                    <span className="profile-moldura-option__name">{item.nome}</span>
                    {rarityLabel ? <span className="profile-moldura-option__rarity">{rarityLabel}</span> : null}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <footer className="profile-edit-modal__footer">
          <GameButton variant="secondary" className="w-full" onClick={onClose}>
            Cancelar
          </GameButton>
          <GameButton
            className="w-full"
            disabled={saving || !anythingChanged}
            onClick={() => void handleSave()}
          >
            {saving ? 'Salvando...' : 'Salvar'}
          </GameButton>
        </footer>
      </div>

      {cropFile && (
        <PhotoCropper
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onConfirm={(dataUrl) => {
            setPendingPhoto(dataUrl);
            setCropFile(null);
          }}
        />
      )}
    </div>,
    document.body,
  );
}
