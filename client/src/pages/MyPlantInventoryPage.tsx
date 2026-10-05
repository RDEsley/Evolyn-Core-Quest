import {
  MyPlantGiftOpening,
  type MyPlantGiftReceipt,
} from "@/features/myplant/MyPlantGiftOpening";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Backpack,
  ChevronRight,
  PackageOpen,
  Snowflake,
  Sprout,
  X,
  type LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import type {
  PlantSkinCollectionItem,
  PlantCollectionSnapshot,
  PlantPendingGift,
} from "@shared/myplant";
import { getMyPlantCollection, claimMyPlantGift } from "@/lib/api/plant";
import {
  FROZEN_STREAK_ITEM_ID,
  FROZEN_STREAK_LABEL,
  formatFrozenStreakDescription,
} from "@/types";
import { GameSwitch } from "@/components/ui/GameSwitch";
import { useAuth } from "@/hooks/useAuth";
import { updateMe } from "@/lib/api/users";
import { playClick } from "@/lib/sounds";
import "./myplant-inventory.css";

const FROZEN_STREAK_LEGACY_ID = "energy_drink";
const ITEM_METADATA = {
  [FROZEN_STREAK_ITEM_ID]: {
    label: FROZEN_STREAK_LABEL,
    description: formatFrozenStreakDescription(),
    Icon: Snowflake,
  },
} as const;
const PLANT_SLOT_LABELS: Record<PlantSkinCollectionItem["slot"], string> = {
  tree: "Árvore",
  ground: "Terreno",
  leaves: "Folhas",
  theme: "Temas",
};

interface InventoryRow {
  id: string;
  label: string;
  quantity: number;
  description?: string;
  Icon: LucideIcon;
  frozenStreak: boolean;
}

function labelFromItemId(rawId: string): string {
  const words = rawId
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  return words.length > 0
    ? words
        .map((word) => `${word[0]!.toLocaleUpperCase("pt-BR")}${word.slice(1)}`)
        .join(" ")
    : "Item sem identificação";
}

function buildInventoryRows(
  entries: Array<{ item_id: string; quantidade: number }>,
): InventoryRow[] {
  const counts = new Map<string, number>();
  for (const entry of entries) {
    const rawId = String(entry.item_id ?? "").trim();
    const id =
      rawId === FROZEN_STREAK_LEGACY_ID ? FROZEN_STREAK_ITEM_ID : rawId;
    const quantity = Math.max(0, Math.trunc(Number(entry.quantidade) || 0));
    if (!counts.has(id)) counts.set(id, 0);
    counts.set(id, (counts.get(id) ?? 0) + quantity);
  }
  return [...counts]
    .filter(([, quantity]) => quantity > 0)
    .map(([id, quantity]) => {
      const metadata = ITEM_METADATA[id as keyof typeof ITEM_METADATA];
      return {
        id: id || "item-without-id",
        label: metadata?.label ?? labelFromItemId(id),
        quantity,
        ...(metadata ? { description: metadata.description } : {}),
        Icon: metadata?.Icon ?? PackageOpen,
        frozenStreak: id === FROZEN_STREAK_ITEM_ID,
      };
    })
    .sort(
      (left, right) =>
        Number(right.frozenStreak) - Number(left.frozenStreak) ||
        left.label.localeCompare(right.label, "pt-BR"),
    );
}

export function MyPlantInventoryPage() {
  const navigate = useNavigate();
  const { user, applyUser } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [skins, setSkins] = useState<PlantSkinCollectionItem[] | null>(null);
  const [pendingGifts, setPendingGifts] = useState<
    NonNullable<PlantCollectionSnapshot["pending_gifts"]>
  >([]);
  const [selectedGift, setSelectedGift] = useState<PlantPendingGift | null>(
    null,
  );
  const [giftReceipt, setGiftReceipt] = useState<MyPlantGiftReceipt | null>(
    null,
  );
  const [claimingGift, setClaimingGift] = useState(false);
  const [giftError, setGiftError] = useState<string | null>(null);
  const [giftKey, setGiftKey] = useState<string | null>(null);
  const [skinsUnavailable, setSkinsUnavailable] = useState(false);
  const accountRef = useRef(user?.id);
  useLayoutEffect(() => { accountRef.current = user?.id; }, [user?.id]);
  const mounted = useRef(false);
  const giftLock = useRef(false);
  const inventoryRows = buildInventoryRows(user?.inventario?.itens ?? []);
  const autoUse = user?.preferencias?.frozen_streak_auto_usar ?? true;
  const unlockedSkins = (skins ?? []).filter((skin) => skin.unlocked);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    setSkins(null);
    setPendingGifts([]);
    setSelectedGift(null);
    setGiftReceipt(null);
    setGiftError(null);
    setSkinsUnavailable(false);
    setClaimingGift(false);
    giftLock.current = false;
    void getMyPlantCollection()
      .then((collection) => {
        if (active) {
          setSkins(collection.skins);
          setPendingGifts(collection.pending_gifts ?? []);
        }
      })
      .catch(() => {
        if (active) setSkinsUnavailable(true);
      });
    return () => {
      active = false;
      mounted.current = false;
    };
  }, [user?.id]);

  const openSelectedGift = async () => {
    if (!selectedGift || giftLock.current || !giftKey) return;
    giftLock.current = true;
    const isCurrent = () => mounted.current && accountRef.current === user?.id;
    setClaimingGift(true);
    setGiftError(null);
    try {
      const result = await claimMyPlantGift(selectedGift.id, giftKey);
      if (!isCurrent()) return;
      applyUser(result.user);
      setGiftReceipt({
        kind: selectedGift.kind,
        rewards: result.rewards ?? [],
      });
      setPendingGifts((current) =>
        current.filter((gift) => gift.id !== selectedGift.id),
      );
      // The receipt is authoritative even if refreshing the collection fails.
      void getMyPlantCollection()
        .then((collection) => {
          if (isCurrent()) {
            setSkins(collection.skins);
            setPendingGifts(collection.pending_gifts ?? []);
          }
        })
        .catch(() => {
          if (isCurrent()) setSkinsUnavailable(true);
        });
    } catch (error) {
      if (isCurrent())
        setGiftError(
          error instanceof Error
            ? error.message
            : "Não foi possível confirmar. Tente novamente.",
        );
    } finally {
      if (isCurrent()) {
        giftLock.current = false;
        setClaimingGift(false);
      }
    }
  };

  const saveAutoUse = async (checked: boolean) => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateMe({
        preferencias: { frozen_streak_auto_usar: checked },
      });
      applyUser(updated);
    } catch {
      setError("Não foi possível salvar o uso automático. Tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="myplant-inventory">
      <div className="myplant-inventory__inner">
        <header className="myplant-inventory__header">
          <div>
            <span>MyPlant</span>
            <h1>Inventário</h1>
          </div>
          <button
            type="button"
            className="myplant-inventory__close"
            aria-label="Fechar inventário"
            onClick={() => {
              playClick();
              navigate("/myplant");
            }}
          >
            <X size={22} aria-hidden />
          </button>
        </header>
        <p className="myplant-inventory__intro">
          Itens que você possui e visuais liberados para o seu jardim.
        </p>

        <section
          className="myplant-inventory__section"
          aria-labelledby="myplant-inventory-consumables"
        >
          <div className="myplant-inventory__section-heading">
            <Backpack size={19} aria-hidden />
            <h2 id="myplant-inventory-consumables">Consumíveis</h2>
          </div>
          {inventoryRows.length > 0 ? (
            <div className="myplant-inventory__items">
              {inventoryRows.map((item) => {
                const Icon = item.Icon;
                return (
                  <article
                    className="myplant-inventory__item"
                    key={item.id || "item-without-id"}
                  >
                    <div
                      className={`myplant-inventory__item-icon${item.frozenStreak ? " myplant-inventory__item-icon--frozen" : ""}`}
                    >
                      <Icon size={24} strokeWidth={1.8} aria-hidden />
                    </div>
                    <div className="myplant-inventory__item-copy">
                      <h3>{item.label}</h3>
                      {item.description ? <p>{item.description}</p> : null}
                    </div>
                    <strong
                      className="myplant-inventory__quantity"
                      aria-label={`${item.quantity} disponíveis`}
                    >
                      ×{item.quantity}
                    </strong>
                    {item.frozenStreak ? (
                      <div className="myplant-inventory__item-setting">
                        <div>
                          <strong>Uso automático</strong>
                          <span>
                            {autoUse
                              ? "Ativo quando você precisar"
                              : "Desativado"}
                          </span>
                        </div>
                        <GameSwitch
                          checked={autoUse}
                          onCheckedChange={(checked) =>
                            void saveAutoUse(checked)
                          }
                          ariaLabel="Uso automático do Frozen Streak"
                          disabled={saving}
                        />
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="myplant-inventory__empty">
              <Backpack size={24} aria-hidden />
              <p>Você ainda não tem consumíveis guardados.</p>
            </div>
          )}
        </section>

        {pendingGifts.length ? (
          <section
            className="myplant-inventory__section"
            aria-labelledby="garden-inventory-gifts"
          >
            <h2 id="garden-inventory-gifts">Presentes guardados</h2>
            <p>
              Inclui presentes de árvores inativas e os que não cabem no chão.
            </p>
            {pendingGifts.map((gift) => (
              <button
                key={gift.id}
                type="button"
                disabled={claimingGift}
                className="myplant-inventory__collection"
                onClick={() => {
                  setSelectedGift(gift);
                  setGiftReceipt(null);
                  setGiftError(null);
                  setGiftKey(crypto.randomUUID());
                }}
              >
                <span>
                  <strong>
                    {gift.kind === "mega" ? "Mega Plant" : "Presente"}
                    {gift.reward_day ? ` · Dia ${gift.reward_day}` : ""}
                  </strong>
                  <small>{gift.plant_name}</small>
                </span>
                <PackageOpen size={22} />
              </button>
            ))}
          </section>
        ) : null}
        <section
          className="myplant-inventory__section"
          aria-labelledby="myplant-inventory-accessories"
        >
          <div className="myplant-inventory__section-heading">
            <Sprout size={19} aria-hidden />
            <h2 id="myplant-inventory-accessories">Acessórios da MyPlant</h2>
          </div>
          {skins === null && !skinsUnavailable ? (
            <p className="myplant-inventory__loading" role="status">
              Carregando seus visuais…
            </p>
          ) : skinsUnavailable ? (
            <div className="myplant-inventory__empty">
              <Sprout size={24} aria-hidden />
              <p>
                Não foi possível carregar os visuais agora. Você pode conferir a
                Coleção.
              </p>
            </div>
          ) : unlockedSkins.length > 0 ? (
            <div className="myplant-inventory__accessories">
              {unlockedSkins.map((skin) => (
                <article className="myplant-inventory__accessory" key={skin.id}>
                  <Sprout size={18} aria-hidden />
                  <span>
                    <strong>{skin.name}</strong>
                    <small>{PLANT_SLOT_LABELS[skin.slot]}</small>
                  </span>
                  <em>{skin.equipped ? "Equipado" : "Liberado"}</em>
                </article>
              ))}
            </div>
          ) : (
            <div className="myplant-inventory__empty">
              <Sprout size={24} aria-hidden />
              <p>Nenhum visual da MyPlant foi liberado ainda.</p>
            </div>
          )}
        </section>

        <button
          type="button"
          className="myplant-inventory__collection"
          onClick={() => {
            playClick();
            navigate("/myplant/collection");
          }}
        >
          <span>
            <strong>Visuais da árvore</strong>
            <small>Equipe e combine aparências na Coleção.</small>
          </span>
          <ChevronRight size={20} aria-hidden />
        </button>
        {error ? (
          <p className="myplant-inventory__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <MyPlantGiftOpening
        gift={
          selectedGift
            ? { id: selectedGift.id, kind: selectedGift.kind, preview: false }
            : null
        }
        receipt={giftReceipt}
        claiming={claimingGift}
        error={giftError}
        onOpen={() => void openSelectedGift()}
        onContinue={() => setSelectedGift(null)}
        onClose={() => setSelectedGift(null)}
      />
    </main>
  );
}
