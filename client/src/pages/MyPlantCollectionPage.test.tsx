import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
  act,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GARDEN_CATALOG } from "@shared/myplant-catalog";
import { DEFAULT_MYPLANT_APPEARANCE } from "@shared/myplant";
import { MyPlantCollectionPage } from "./MyPlantCollectionPage";

const mocks = vi.hoisted(() => ({
  user: { id: "account-a" },
  applyUser: vi.fn(),
  collection: vi.fn(),
  catalog: vi.fn(),
  home: vi.fn(),
  activate: vi.fn(),
  purchase: vi.fn(),
  journey: vi.fn(),
  claim: vi.fn(),
  gift: vi.fn(),
  settings: vi.fn(),
  persist: vi.fn(),
}));
vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({ user: mocks.user, applyUser: mocks.applyUser }),
}));
vi.mock("@/lib/api/plant", () => ({
  getMyPlantCollection: mocks.collection,
  getMyPlantCatalog: mocks.catalog,
  getMyPlantHome: mocks.home,
  activateMyPlantSpecies: mocks.activate,
  purchaseMyPlantItem: mocks.purchase,
  getMyPlantJourney: mocks.journey,
  claimMyPlantGrowthReward: mocks.claim,
  claimMyPlantGift: mocks.gift,
  updateMyPlantSettings: mocks.settings,
}));
vi.mock("@/lib/sounds", () => ({
  playEquip: vi.fn(),
  playTabSwitch: vi.fn(),
  playClick: vi.fn(),
}));
vi.mock("@/features/myplant/myplant-snapshot-cache", () => ({
  persistMyPlantSnapshot: mocks.persist,
  getMyPlantSnapshotCacheKey: (id: string) => id,
}));
vi.mock("@/components/ui/PageLoader", () => ({
  PageLoader: () => <p role="status">Carregando coleção</p>,
}));
vi.mock("@/features/myplant/MyPlantGiftOpening", () => ({
  MyPlantGiftOpening: ({
    gift,
    onOpen,
    receipt,
  }: {
    gift: unknown;
    onOpen: () => void;
    receipt: unknown;
  }) =>
    gift ? (
      <div>
        <button onClick={onOpen}>Abrir agora</button>
        {receipt ? <p>Presente confirmado</p> : null}
      </div>
    ) : null,
}));

const home = { plant_id: "starter", active_revision: 4, can_switch: true };
const plants = [
  {
    id: "starter",
    species: "sprout_01",
    name: "Broto Evolyn",
    growth_day: 30,
    equipped: true,
    leaves_per_day: 100,
    active_seconds: 86400,
  },
  {
    id: "oak",
    species: "oak_01",
    name: "Carvalho",
    growth_day: 9,
    equipped: false,
    leaves_per_day: 140,
    active_seconds: 3600,
  },
];
const gift = {
  id: "stored-gift",
  kind: "evolution",
  reward_day: 10,
  source: "growth",
};
function renderPage() {
  return render(
    <MemoryRouter>
      <MyPlantCollectionPage />
    </MemoryRouter>,
  );
}
async function card(name: string) {
  return (await screen.findByRole("heading", { name, level: 2 })).closest(
    "article",
  )!;
}
async function openPurchase() {
  fireEvent.click(
    within(await card("Cerejeira")).getByRole("button", {
      name: "4.500 Folhas",
    }),
  );
}

describe("MyPlant collection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user = { id: "account-a" };
    mocks.collection.mockResolvedValue({
      plants,
      skins: [],
      appearance: DEFAULT_MYPLANT_APPEARANCE,
      snapshot: home,
    });
    mocks.catalog.mockResolvedValue({
      enabled: true,
      items: GARDEN_CATALOG.map((item) => ({
        ...item,
        unlocked: ["sprout_01", "oak_01"].includes(item.id),
      })),
      bonus_chances: {},
      odds_note: "Chances condicionais",
    });
    mocks.activate.mockResolvedValue({
      snapshot: { ...home, active_revision: 5, plant_id: "oak" },
    });
    mocks.purchase.mockResolvedValue({ user: { id: "account-a" } });
    mocks.journey.mockResolvedValue({
      plant_id: "oak",
      growth_day: 9,
      rewards: [{ day: 1, leaves: 9, golden_leaves: 0, status: "claimable" }],
      pending_gifts: [gift],
    });
    mocks.claim.mockResolvedValue({ user: { id: "account-a" } });
    mocks.gift.mockResolvedValue({
      user: { id: "account-a" },
      rewards: [
        {
          type: "plant_cosmetic",
          item_id: "myplant_leaves_red",
          amount: 1,
          label: "Rubra",
        },
      ],
    });
  });
  it("uses static previews and avoids a redundant home materialization", async () => {
    const { container } = renderPage();
    await card("Carvalho");
    expect(container.querySelector("canvas")).toBeNull();
    expect(container.querySelectorAll("svg.garden-item-preview")).toHaveLength(
      7,
    );
    expect(mocks.home).not.toHaveBeenCalled();
    expect(
      screen.getByText("9/30 cuidados · 0 dias ativos"),
    ).toBeInTheDocument();
  });
  it("confirms purchases and reuses the idempotency key after a network failure", async () => {
    mocks.purchase.mockRejectedValueOnce(new Error("Conexão interrompida"));
    renderPage();
    await openPurchase();
    expect(mocks.purchase).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar compra" }));
    await screen.findByText("Conexão interrompida");
    fireEvent.click(screen.getByRole("button", { name: "Confirmar compra" }));
    await waitFor(() => expect(mocks.purchase).toHaveBeenCalledTimes(2));
    expect(mocks.purchase.mock.calls[0]).toEqual(mocks.purchase.mock.calls[1]);
    expect(mocks.purchase.mock.calls[0]).toEqual([
      "cherry_01",
      true,
      expect.any(String),
    ]);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
  it("serializes rapid activation and includes the current revision", async () => {
    renderPage();
    const button = within(await card("Carvalho")).getByRole("button", {
      name: "Ativar",
    });
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(mocks.activate).toHaveBeenCalledTimes(1));
    expect(mocks.activate).toHaveBeenCalledWith("oak", 4, expect.any(String));
  });
  it("blocks purchases and switching during rollout, while owned journeys remain readable", async () => {
    mocks.catalog.mockResolvedValue({
      enabled: false,
      items: GARDEN_CATALOG.map((item) => ({
        ...item,
        unlocked: ["sprout_01", "oak_01"].includes(item.id),
      })),
      bonus_chances: {},
    });
    renderPage();
    expect(
      within(await card("Carvalho")).getByRole("button", { name: "Ativar" }),
    ).toBeDisabled();
    expect(
      within(await card("Cerejeira")).getByRole("button", {
        name: "4.500 Folhas",
      }),
    ).toBeDisabled();
    fireEvent.click(
      within(await card("Carvalho")).getByRole("button", {
        name: "Ver jornada",
      }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Jornada desta árvore" }),
    ).toBeInTheDocument();
    expect(mocks.journey).toHaveBeenCalledWith("oak");
  });
  it("honors incomplete care and permits reward claims from an inactive owned tree", async () => {
    mocks.collection.mockResolvedValue({
      plants,
      skins: [],
      appearance: DEFAULT_MYPLANT_APPEARANCE,
      snapshot: { ...home, can_switch: false },
    });
    renderPage();
    const oak = within(await card("Carvalho"));
    expect(oak.getByRole("button", { name: "Ativar" })).toBeDisabled();
    fireEvent.click(oak.getByRole("button", { name: "Ver jornada" }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Dia 1\. recompensa pronta/ }),
    );
    await waitFor(() =>
      expect(mocks.claim).toHaveBeenCalledWith(1, expect.any(String), "oak"),
    );
    expect(mocks.activate).not.toHaveBeenCalled();
  });
  it("opens stored gifts through the authoritative receipt flow", async () => {
    renderPage();
    fireEvent.click(
      within(await card("Carvalho")).getByRole("button", {
        name: "Ver jornada",
      }),
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Abrir presente do dia 10" }),
    );
    expect(mocks.gift).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Abrir agora" }));
    expect(await screen.findByText("Presente confirmado")).toBeInTheDocument();
    expect(mocks.gift).toHaveBeenCalledWith("stored-gift", expect.any(String));
  });
  it("restores scrolling after dismissing the purchase modal", async () => {
    document.body.style.overflow = "auto";
    renderPage();
    await openPurchase();
    expect(document.body.style.overflow).toBe("hidden");
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(document.body.style.overflow).toBe("auto"));
  });
  it("discards a purchase response after changing accounts", async () => {
    let resolve!: (value: { user: { id: string } }) => void;
    mocks.purchase.mockReturnValue(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const view = renderPage();
    await openPurchase();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar compra" }));
    mocks.user = { id: "account-b" };
    view.rerender(
      <MemoryRouter>
        <MyPlantCollectionPage />
      </MemoryRouter>,
    );
    await act(async () => {
      resolve({ user: { id: "account-a" } });
    });
    expect(mocks.applyUser).not.toHaveBeenCalled();
  });
});
