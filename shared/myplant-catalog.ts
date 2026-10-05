import type { CosmeticDefinition, CosmeticRarity } from "./types/index.js";

export const PLANT_SPECIES_KEYS = [
  "sprout_01",
  "oak_01",
  "cherry_01",
  "glacial_pine_01",
  "jacaranda_01",
  "aurora_01",
  "midnight_01",
] as const;
export type GardenSpeciesKey = (typeof PLANT_SPECIES_KEYS)[number];
export type GardenCategory = "species" | "tree" | "ground" | "leaves" | "theme";
export const GARDEN_RARITY_WEIGHTS: Record<CosmeticRarity, number> = {
  comum: 5500,
  raro: 2700,
  epico: 1200,
  lendario: 450,
  mitico: 140,
  secreto: 10,
};
export const GARDEN_CATEGORY_WEIGHTS: Record<GardenCategory, number> = {
  species: 2500,
  tree: 1500,
  ground: 2500,
  leaves: 2000,
  theme: 1500,
};
export const GARDEN_RARITY_LABELS: Record<CosmeticRarity, string> = {
  comum: "Comum",
  raro: "Rara",
  epico: "Épica",
  lendario: "Lendária",
  mitico: "Mítica",
  secreto: "Secreta",
};
export const GARDEN_PRICES: Record<CosmeticRarity, number> = {
  comum: 300,
  raro: 600,
  epico: 1200,
  lendario: 2400,
  mitico: 4800,
  secreto: 9600,
};
export const GARDEN_REWARD_FACTORS: Record<CosmeticRarity, number> = {
  comum: 1,
  raro: 1.15,
  epico: 1.3,
  lendario: 1.5,
  mitico: 1.7,
  secreto: 2,
};

export interface GardenCatalogItem {
  id: string;
  category: GardenCategory;
  name: string;
  description: string;
  rarity: CosmeticRarity;
  price: number;
  leaves_per_day?: number;
  /** Static original previews and procedural materials; never a wallet authority. */
  colors: string[];
  unlocked?: boolean;
  reserved?: boolean;
  chance?: number;
}

export const GARDEN_SPECIES: GardenCatalogItem[] = [
  {
    id: "sprout_01",
    category: "species",
    name: "Broto Evolyn",
    description: "O começo de toda jornada.",
    rarity: "comum",
    price: 0,
    leaves_per_day: 100,
    colors: ["#286e4d", "#3d9561", "#69b979", "#a2d98d"],
  },
  {
    id: "oak_01",
    category: "species",
    name: "Carvalho",
    description: "Uma copa robusta que cresce com sua constância.",
    rarity: "raro",
    price: 1800,
    leaves_per_day: 140,
    colors: ["#195539", "#287847", "#4c9c57", "#88c778"],
  },
  {
    id: "cherry_01",
    category: "species",
    name: "Cerejeira",
    description: "Flores delicadas e uma copa em camadas.",
    rarity: "epico",
    price: 4500,
    leaves_per_day: 200,
    colors: ["#a83e71", "#d45f95", "#ed96bd", "#ffd0de"],
  },
  {
    id: "glacial_pine_01",
    category: "species",
    name: "Pinheiro Glacial",
    description: "Agulhas azuladas e camadas que apontam para o céu.",
    rarity: "lendario",
    price: 10000,
    leaves_per_day: 260,
    colors: ["#236472", "#388e98", "#73bec6", "#c0e8ea"],
  },
  {
    id: "jacaranda_01",
    category: "species",
    name: "Jacarandá",
    description: "Um jardim de flores violetas sobre galhos abertos.",
    rarity: "mitico",
    price: 22000,
    leaves_per_day: 330,
    colors: ["#4d358a", "#7750b4", "#ab83db", "#d9c3f2"],
  },
  {
    id: "aurora_01",
    category: "species",
    name: "Árvore Aurora",
    description: "Uma copa rara com tons de aurora.",
    rarity: "secreto",
    price: 45000,
    leaves_per_day: 400,
    colors: ["#246c7a", "#44aea2", "#95d69e", "#e6ccf6"],
  },
  {
    id: "midnight_01",
    category: "species",
    name: "Árvore Meia-noite",
    description: "Galhos sinuosos e magia de Halloween, o ano inteiro.",
    rarity: "epico",
    price: 4500,
    leaves_per_day: 200,
    colors: ["#55356c", "#85529a", "#c078b7", "#f3b672"],
  },
];

const cosmeticRows: Array<
  [GardenCategory, string, string, CosmeticRarity, string[]]
> = [
  [
    "tree",
    "silver",
    "Casca Prateada",
    "raro",
    ["#536470", "#8199a4", "#c8d9de"],
  ],
  ["tree", "ruby", "Rubi", "epico", ["#692e42", "#a24758", "#db7b7d"]],
  [
    "tree",
    "obsidian",
    "Obsidiana",
    "lendario",
    ["#343047", "#574664", "#9681ab"],
  ],
  [
    "leaves",
    "red",
    "Rubra",
    "comum",
    ["#7b2947", "#b24360", "#db7280", "#f3a99a"],
  ],
  [
    "leaves",
    "ocean",
    "Oceânica",
    "raro",
    ["#255c8c", "#368bbb", "#6bbdda", "#aae6e8"],
  ],
  [
    "leaves",
    "crystal",
    "Cristal",
    "epico",
    ["#56469b", "#8a77cb", "#c1b5f0", "#eee7ff"],
  ],
  [
    "leaves",
    "solar",
    "Solar",
    "lendario",
    ["#9c6228", "#d79335", "#f1bd57", "#ffdfa0"],
  ],
  [
    "leaves",
    "nebula",
    "Nebulosa",
    "mitico",
    ["#594178", "#99629b", "#ce90c0", "#f3bada"],
  ],
  [
    "leaves",
    "aurora",
    "Aurora",
    "secreto",
    ["#307e8b", "#6fb9a6", "#bad88e", "#eabef5"],
  ],
  ["ground", "moss", "Musgo", "comum", ["#356946", "#568458", "#83a970"]],
  ["ground", "sand", "Areia", "raro", ["#c29960", "#dbb87a", "#ead39c"]],
  ["ground", "snow", "Neve", "epico", ["#a0c8d5", "#c1e0e5", "#e8f4ef"]],
  [
    "ground",
    "crystals",
    "Cristais",
    "lendario",
    ["#756ba2", "#a199c4", "#ccc4e5"],
  ],
  ["ground", "eclipse", "Eclipse", "mitico", ["#514264", "#796284", "#ad87a0"]],
  [
    "ground",
    "stars",
    "Constelações",
    "secreto",
    ["#34536d", "#587591", "#94abc2"],
  ],
  ["theme", "summer", "Verão", "comum", ["#aedac9", "#efdaa2", "#ffe5af"]],
  ["theme", "spring", "Primavera", "raro", ["#b2dac7", "#dfb3cf", "#f6e4bb"]],
  ["theme", "winter", "Inverno", "epico", ["#aac9e2", "#d3e5f0", "#f2f5ed"]],
  [
    "theme",
    "halloween",
    "Halloween",
    "epico",
    ["#625181", "#df9760", "#ffd692"],
  ],
  ["theme", "moonlight", "Luar", "lendario", ["#7ca6c8", "#bdd8dc", "#e6ebcd"]],
  ["theme", "aurora", "Aurora", "mitico", ["#79bea7", "#bcabd8", "#d8f1c8"]],
  [
    "theme",
    "stellar",
    "Vazio Estelar",
    "secreto",
    ["#586888", "#a088b4", "#d5c8ea"],
  ],
];
export const GARDEN_COSMETICS: GardenCatalogItem[] = cosmeticRows.map(
  ([category, key, name, rarity, colors]) => ({
    id: `myplant_${category}_${key}`,
    category,
    name,
    rarity,
    colors,
    price: GARDEN_PRICES[rarity],
    description: `${name}: personalize seu jardim sem alterar sua produção.`,
  }),
);
export const GARDEN_CATALOG = [...GARDEN_SPECIES, ...GARDEN_COSMETICS];
export const GARDEN_ITEM_BY_ID = Object.fromEntries(
  GARDEN_CATALOG.map((item) => [item.id, item]),
);
export const GARDEN_COSMETIC_DEFINITIONS: CosmeticDefinition[] =
  GARDEN_COSMETICS.map((item) => ({
    id: item.id,
    kind: "plant_skin",
    myplant_slot: item.category as "tree" | "ground" | "leaves" | "theme",
    nome: item.name,
    descricao: item.description,
    icon: "golden-leaf",
    raridade: item.rarity,
    unlock: { tipo: "codigo" },
  }));

export interface GardenBonusReward {
  type: "plant_species" | "plant_cosmetic" | "leaves";
  item_id?: string;
  label: string;
  rarity?: CosmeticRarity;
  amount: number;
  plant_id?: string;
  compensated?: boolean;
  reason?: string;
}
export interface GardenCatalogSnapshot {
  enabled: boolean;
  items: GardenCatalogItem[];
  bonus_chances: Record<string, number>;
  odds_note: string;
}

/** Conditional probabilities: choose eligible rarity, eligible category, then item. */
export function gardenItemChances(
  items: GardenCatalogItem[],
): Map<string, number> {
  const result = new Map<string, number>();
  const rarities = Object.keys(GARDEN_RARITY_WEIGHTS) as CosmeticRarity[];
  const eligible = rarities.filter((r) =>
    items.some((item) => item.rarity === r),
  );
  const rarityTotal = eligible.reduce(
    (sum, r) => sum + GARDEN_RARITY_WEIGHTS[r],
    0,
  );
  for (const rarity of eligible) {
    const categories = (
      Object.keys(GARDEN_CATEGORY_WEIGHTS) as GardenCategory[]
    ).filter((c) =>
      items.some((item) => item.rarity === rarity && item.category === c),
    );
    const categoryTotal = categories.reduce(
      (sum, c) => sum + GARDEN_CATEGORY_WEIGHTS[c],
      0,
    );
    for (const category of categories) {
      const group = items.filter(
        (item) => item.rarity === rarity && item.category === category,
      );
      for (const item of group)
        result.set(
          item.id,
          ((GARDEN_RARITY_WEIGHTS[rarity] / rarityTotal) *
            GARDEN_CATEGORY_WEIGHTS[category]) /
            categoryTotal /
            group.length,
        );
    }
  }
  return result;
}
