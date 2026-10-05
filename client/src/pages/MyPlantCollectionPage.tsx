import {
  MyPlantGiftOpening,
  type MyPlantGiftReceipt,
} from "@/features/myplant/MyPlantGiftOpening";
import { Modal } from "@/components/ui/Modal";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, Gift, Sprout, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type {
  PlantCollectionSnapshot,
  PlantHomeSnapshot,
  PlantSkinSlot,
  PlantPendingGift,
} from "@shared/myplant";
import {
  GARDEN_ITEM_BY_ID,
  GARDEN_RARITY_LABELS,
  type GardenCatalogItem,
  type GardenCatalogSnapshot,
  type GardenCategory,
} from "@shared/myplant-catalog";
import {
  activateMyPlantSpecies,
  claimMyPlantGift,
  claimMyPlantGrowthReward,
  getMyPlantCatalog,
  getMyPlantCollection,
  getMyPlantHome,
  getMyPlantJourney,
  purchaseMyPlantItem,
  updateMyPlantSettings,
} from "@/lib/api/plant";
import { GardenItemPreview } from "@/features/myplant/GardenItemPreview";
import { GrowthTrack } from "@/features/myplant/GrowthTrack";
import { PageLoader } from "@/components/ui/PageLoader";
import { useAuth } from "@/hooks/useAuth";
import {
  persistMyPlantSnapshot,
  getMyPlantSnapshotCacheKey,
} from "@/features/myplant/myplant-snapshot-cache";
import { playEquip, playTabSwitch } from "@/lib/sounds";
import "@/features/myplant/myplant.css";
import "@/features/myplant/garden-collection.css";

const LABELS: Record<GardenCategory, string> = {
  species: "Árvores",
  tree: "Cascas",
  ground: "Terrenos",
  leaves: "Cores",
  theme: "Temas",
};
const BONUS_SOURCE_LABELS: Record<string, string> = {
  daily: 'Presente diário', nutrition: 'Alimentação', level: 'Baú de nível',
  mega: 'Mega Plant', growth: 'MyPlant · dias 10 e 20', care: 'Cuidado diário',
};
type Journey = Awaited<ReturnType<typeof getMyPlantJourney>>;

export function MyPlantCollectionPage() {
  const navigate = useNavigate();
  const { user, applyUser } = useAuth();
  const [data, setData] = useState<{
    accountId: string | undefined;
    collection: PlantCollectionSnapshot;
    catalog: GardenCatalogSnapshot;
    home: PlantHomeSnapshot;
  } | null>(null);
  const [category, setCategory] = useState<GardenCategory>("species");
  const [rarity, setRarity] = useState("all");
  const [message, setMessage] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<GardenCatalogItem | null>(null);
  const [journey, setJourney] = useState<Journey | null>(null);
  const [giftSelection, setGiftSelection] = useState<PlantPendingGift | null>(
    null,
  );
  const [giftReceipt, setGiftReceipt] = useState<MyPlantGiftReceipt | null>(
    null,
  );
  const [claimingDay, setClaimingDay] = useState<number | null>(null);
  const operationKeys = useRef(new Map<string, string>());
  const request = useRef(0);
  const actionLock = useRef(false);
  const accountRef = useRef(user?.id);
  useLayoutEffect(() => { accountRef.current = user?.id; }, [user?.id]);
  const mounted = useRef(false);
  const accountIsCurrent = () =>
    mounted.current && accountRef.current === user?.id;
  const refresh = useCallback(async () => {
    const version = ++request.current;
    const [collection, catalog] = await Promise.all([
      getMyPlantCollection(),
      getMyPlantCatalog(),
    ]);
    const home = collection.snapshot ?? (await getMyPlantHome());
    if (version === request.current && accountRef.current === user?.id)
      setData({ accountId: user?.id, collection, catalog, home });
  }, [user?.id]);
  useEffect(() => {
    mounted.current = true;
    setData(null);
    setLoadError(false);
    setMessage("");
    setConfirm(null);
    setJourney(null);
    setGiftSelection(null);
    setGiftReceipt(null);
    setBusy(null);
    actionLock.current = false;
    operationKeys.current.clear();
    const accountId = user?.id;
    void refresh().catch(() => {
      if (mounted.current && accountRef.current === accountId)
        setLoadError(true);
    });
    const versionRef = request;
    return () => {
      mounted.current = false;
      versionRef.current++;
    };
  }, [refresh, user?.id]);
  const action = async (
    key: string,
    run: (idempotencyKey: string) => Promise<void>,
  ) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(key);
    setMessage("");
    const idempotencyKey =
      operationKeys.current.get(key) ?? crypto.randomUUID();
    operationKeys.current.set(key, idempotencyKey);
    try {
      await run(idempotencyKey);
      if (!accountIsCurrent()) return;
      operationKeys.current.delete(key);
      await refresh();
    } catch (error) {
      if (accountIsCurrent())
        setMessage(
          error instanceof Error
            ? error.message
            : "Não foi possível confirmar. Tente novamente.",
        );
    } finally {
      if (accountIsCurrent()) {
        actionLock.current = false;
        setBusy(null);
      }
    }
  };
  const equip = (item: GardenCatalogItem) =>
    action(`equip:${item.id}`, async () => {
      const slot = item.category as PlantSkinSlot;
      const key =
        slot === "tree"
          ? "tree_skin_id"
          : slot === "ground"
            ? "ground_skin_id"
            : slot === "theme"
              ? "theme_id"
              : "leaf_skin_id";
      await updateMyPlantSettings({ [key]: item.id });
      if (!accountIsCurrent()) return;
      playEquip();
      setMessage("Visual equipado.");
    });
  const activate = (id: string) =>
    action(`activate:${id}:${data?.home.active_revision}`, async (key) => {
      const result = await activateMyPlantSpecies(
        id,
        data?.home.active_revision ?? 0,
        key,
      );
      if (!accountIsCurrent()) return;
      persistMyPlantSnapshot(
        getMyPlantSnapshotCacheKey(user?.id),
        result.snapshot,
      );
      playEquip();
      setMessage("Árvore ativa. O crescimento das outras fica salvo.");
    });
  const inspect = (id: string) =>
    action(`journey:${id}`, async () => {
      const next = await getMyPlantJourney(id);
      if (accountIsCurrent()) setJourney(next);
    });
  const claimDay = (day: number) => {
    if (!journey) return;
    setClaimingDay(day);
    void action(`claim:${journey.plant_id}:${day}`, async (key) => {
      const result = await claimMyPlantGrowthReward(day, key, journey.plant_id);
      if (!accountIsCurrent()) return;
      applyUser(result.user);
      const next = await getMyPlantJourney(journey.plant_id);
      if (accountIsCurrent()) {
        setJourney(next);
        setMessage("Recompensa confirmada.");
      }
    }).finally(() => {
      if (accountIsCurrent()) setClaimingDay(null);
    });
  };
  const openGift = (id: string) => {
    const gift = journey?.pending_gifts.find((gift) => gift.id === id);
    if (gift) {
      setGiftReceipt(null);
      setGiftSelection(gift);
    }
  };
  const claimGift = () => {
    if (!giftSelection) return;
    void action(`gift:${giftSelection.id}`, async (key) => {
      const result = await claimMyPlantGift(giftSelection.id, key);
      if (!accountIsCurrent()) return;
      applyUser(result.user);
      setGiftReceipt({
        kind: giftSelection.kind,
        rewards: result.rewards ?? [],
      });
      setMessage(
        (result.rewards ?? [])
          .map(
            (reward) =>
              `${reward.amount} ${"label" in reward && reward.label ? reward.label : reward.type === "leaves" ? "Folhas" : "Folhas douradas"}`,
          )
          .join(" · "),
      );
      if (journey) {
        const next = await getMyPlantJourney(journey.plant_id);
        if (accountIsCurrent()) setJourney(next);
      }
    });
  };
  if (!data || data.accountId !== user?.id)
    return loadError ? (
      <main className="myplant-subpage">
        <p>Não foi possível carregar a coleção.</p>
        <button onClick={() => void refresh().catch(() => setLoadError(true))}>
          Tentar novamente
        </button>
      </main>
    ) : (
      <PageLoader />
    );
  const active = data.collection.plants.find((plant) => plant.equipped);
  const natural: GardenCatalogItem = {
    id: "default",
    category: "theme",
    name: "Jardim natural",
    description: "O jardim original.",
    rarity: "comum",
    price: 0,
    colors: ["#568965", "#8cbd87", "#e8dcab"],
    unlocked: true,
  };
  const legacy: GardenCatalogItem[] = data.collection.skins
    .filter((skin) => !GARDEN_ITEM_BY_ID[skin.id])
    .map((skin) => ({
      id: skin.id,
      category: skin.slot,
      name: skin.name,
      description: skin.description,
      rarity: skin.rarity,
      price: 0,
      colors:
        skin.slot === "leaves"
          ? ["#b76830", "#dfa347", "#ffd583"]
          : ["#286e4d", "#519260", "#9fd78c"],
      unlocked: skin.unlocked,
    }));
  const items = [...data.catalog.items, ...legacy, natural].filter(
    (item) =>
      item.category === category &&
      (rarity === "all" || item.rarity === rarity),
  );
  const equippedId =
    category === "tree"
      ? data.collection.appearance.tree_skin_id
      : category === "ground"
        ? data.collection.appearance.ground_skin_id
        : category === "theme"
          ? (data.collection.appearance.theme_id ?? "default")
          : data.collection.appearance.leaf_skin_id;
  return (
    <main className="myplant-subpage garden-collection">
      <header className="myplant-subpage__top">
        <div>
          <span>MyPlant · seu jardim</span>
          <h1>Coleção</h1>
          <p>Cada árvore tem sua própria jornada.</p>
        </div>
        <button
          className="myplant-subpage__close"
          onClick={() => navigate("/myplant")}
          aria-label="Voltar ao jardim"
        >
          <X />
        </button>
      </header>
      <section className="garden-collection__summary">
        <Sprout />
        <div>
          <strong>{active?.name ?? "Meu jardim"}</strong>
          <span>
            {active?.growth_day ?? 0}/30 dias de cuidado ·{" "}
            {active?.leaves_per_day ?? 100} Folhas/dia
          </span>
        </div>
        <b>{data.collection.plants.length}/7</b>
      </section>
      <p className="garden-collection__rule">
        A idade avança somente enquanto a árvore está ativa. Após começar a
        rega, complete 80% para trocar. O restante da água fica na árvore
        cuidada hoje.
      </p>
      {!data.catalog.enabled ? (
        <p role="status">
          Novas árvores e visuais em breve. Seus itens atuais continuam
          disponíveis.
        </p>
      ) : null}
      <nav
        className="garden-collection__tabs"
        aria-label="Categoria da coleção"
      >
        {(Object.keys(LABELS) as GardenCategory[]).map((key) => (
          <button
            key={key}
            aria-pressed={category === key}
            onClick={() => {
              playTabSwitch();
              setCategory(key);
            }}
          >
            {LABELS[key]}
          </button>
        ))}
      </nav>
      <label className="garden-collection__filter">
        Raridade{" "}
        <select
          value={rarity}
          onChange={(event) => setRarity(event.target.value)}
        >
          <option value="all">Todas</option>
          {Object.entries(GARDEN_RARITY_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <div className="garden-collection__grid">
        {items.map((item) => {
          const plant = data.collection.plants.find(
            (p) => p.species === item.id,
          );
          const equipped =
            item.category === "species"
              ? plant?.equipped
              : item.id === equippedId;
          return (
            <article
              key={item.id}
              className={`garden-card garden-card--${item.rarity}${equipped ? " is-equipped" : ""}`}
            >
              <span className="garden-card__rarity">
                {GARDEN_RARITY_LABELS[item.rarity]}
              </span>
              <GardenItemPreview item={item} />
              <h2>{item.name}</h2>
              <p>{item.description}</p>
              {item.category === "species" ? (
                <div className="garden-card__stats">
                  <strong>{item.leaves_per_day} Folhas/dia</strong>
                  <span>
                    {plant
                      ? `${plant.growth_day}/30 cuidados · ${Math.floor((plant.active_seconds ?? 0) / 86400)} dias ativos`
                      : "30 dias de cuidado · progresso individual"}
                  </span>
                </div>
              ) : (
                <small>Visual · produção preservada</small>
              )}
              <div className="garden-card__actions">
                {equipped ? (
                  <span>
                    <Check size={16} />{" "}
                    {item.category === "species" ? "Ativa" : "Equipado"}
                  </span>
                ) : item.unlocked ? (
                  <button
                    disabled={
                      !!busy ||
                      (item.category === "species" &&
                        (!data.catalog.enabled ||
                          data.home.can_switch === false))
                    }
                    onClick={() => {
                      if (plant) void activate(plant.id);
                      else void equip(item);
                    }}
                  >
                    {plant ? "Ativar" : "Equipar"}
                  </button>
                ) : item.price > 0 ? (
                  <button
                    disabled={!!busy || !data.catalog.enabled}
                    onClick={() => setConfirm(item)}
                  >
                    {item.price.toLocaleString("pt-BR")} Folhas
                  </button>
                ) : (
                  <span>Bloqueado · nível 5</span>
                )}
                {plant ? (
                  <button
                    className="garden-card__secondary"
                    disabled={!!busy}
                    onClick={() => void inspect(plant.id)}
                  >
                    Ver jornada
                  </button>
                ) : null}
                {item.reserved ? <small>Em um presente pendente</small> : null}
              </div>
            </article>
          );
        })}
      </div>
      {data.catalog.enabled ? (
        <details className="garden-collection__odds">
          <summary>Chances dos bônus de coleção</summary>
          <p>{data.catalog.odds_note}</p>
          {Object.entries(data.catalog.bonus_chances).map(([source, chance]) => <p key={source}>{BONUS_SOURCE_LABELS[source] ?? source}: {(chance * 100).toLocaleString('pt-BR')}%.</p>)}
          <p>Dia 30: uma espécie ainda não possuída ou reservada; nenhuma elegível, 1.000 Folhas.</p>
          {data.catalog.items
            .filter((item) => item.chance)
            .map((item) => (
              <div key={item.id}>
                {item.name}:{" "}
                {((item.chance ?? 0) * 100).toLocaleString("pt-BR", {
                  maximumFractionDigits: 3,
                })}
                %
              </div>
            ))}
        </details>
      ) : null}
      {message ? (
        <p className="garden-collection__message" role="status">
          {message}
        </p>
      ) : null}
      <Modal
        open={!!confirm}
        onClose={() => setConfirm(null)}
        disableDismiss={!!busy}
        labelledBy="garden-purchase-title"
      >
        {confirm ? (
          <div className="garden-collection__purchase">
            <GardenItemPreview item={confirm} />
            <h2 id="garden-purchase-title">Adquirir {confirm.name}?</h2>
            <p>
              {confirm.price.toLocaleString("pt-BR")} Folhas.{" "}
              {confirm.category === "species"
                ? "Chega guardada, com a jornada no dia 0."
                : "Você poderá equipar este visual."}
            </p>
            <button
              disabled={!!busy}
              onClick={() =>
                void action(`buy:${confirm.id}`, async (key) => {
                  const result = await purchaseMyPlantItem(
                    confirm.id,
                    confirm.category === "species",
                    key,
                  );
                  if (!accountIsCurrent()) return;
                  applyUser(result.user);
                  setConfirm(null);
                  setMessage("Item adicionado à coleção.");
                })
              }
            >
              {busy ? "Confirmando…" : "Confirmar compra"}
            </button>
            <button disabled={!!busy} onClick={() => setConfirm(null)}>
              Cancelar
            </button>
          </div>
        ) : null}
      </Modal>
      <Modal
        open={!!journey}
        onClose={() => setJourney(null)}
        labelledBy="garden-journey-title"
        variant="wide"
      >
        {journey ? (
          <section className="garden-collection__journey">
            <header>
              <h2 id="garden-journey-title">Jornada desta árvore</h2>
              <button
                aria-label="Fechar jornada"
                onClick={() => setJourney(null)}
              >
                <X />
              </button>
            </header>
            <p>{journey.display_name ?? data.collection.plants.find(plant => plant.id === journey.plant_id)?.name}</p>
            <GrowthTrack
              growthDay={journey.growth_day}
              plantAgeLabel="Progresso salvo"
              rewards={journey.rewards}
              claimingDay={claimingDay}
              onClaim={claimDay}
              onOpenGift={(day) => {
                const gift = journey.pending_gifts.find(
                  (g) => g.reward_day === day,
                );
                if (gift) openGift(gift.id);
              }}
            />
            {journey.pending_gifts.map((gift) => (
              <button
                key={gift.id}
                disabled={!!busy}
                onClick={() => openGift(gift.id)}
              >
                <Gift size={18} /> Abrir presente
                {gift.reward_day ? ` do dia ${gift.reward_day}` : ""}
              </button>
            ))}
          </section>
        ) : null}
      </Modal>
      <MyPlantGiftOpening
        gift={
          giftSelection
            ? { id: giftSelection.id, kind: giftSelection.kind, preview: false }
            : null
        }
        receipt={giftReceipt}
        claiming={!!busy && busy.startsWith("gift:")}
        error={giftReceipt ? null : message || null}
        onOpen={claimGift}
        onContinue={() => {
          setGiftSelection(null);
          setGiftReceipt(null);
        }}
        onClose={() => {
          setGiftSelection(null);
          setGiftReceipt(null);
        }}
      />
    </main>
  );
}
