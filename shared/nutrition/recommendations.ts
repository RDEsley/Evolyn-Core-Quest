import type { DietStyle, MealType, NutritionGoal } from './types.js';
import { foldText } from '../utils/text-fold.js';

export interface NutritionRecommendation {
  /** Compatível com balanceSuggestions legado. */
  kind: 'protein' | 'carbs' | 'fat' | 'energy' | 'balance' | 'ok' | 'meal';
  message: string;
  reason?: string;
  foodHints: string[];
  recipeHint?: string;
  /** Legado: dica curta (foodHints unidos). */
  hint?: string;
}

export interface RecommendationInput {
  goal: NutritionGoal;
  remaining: { calories: number; protein_g: number; carbs_g: number; fat_g: number };
  diet_style?: DietStyle | null;
  vegetarian?: boolean;
  vegan?: boolean;
  lactose_free?: boolean;
  allergies?: string[];
  avoid_foods?: string[];
  meal_type?: MealType | null;
  userId?: string | null;
  dayKey?: string | null;
}

type Candidate = {
  kind: NutritionRecommendation['kind'];
  messages: string[];
  reasons: string[];
  foodHints: string[];
  recipeHints: string[];
  /** Maior = mais prioritário no ranking. */
  weight: number;
};

function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickIndex(seed: string, length: number): number {
  if (length <= 0) return 0;
  return fnv1a(seed) % length;
}

function pickOne<T>(items: T[], seed: string): T | undefined {
  if (items.length === 0) return undefined;
  return items[pickIndex(seed, items.length)];
}

function resolveDiet(input: RecommendationInput): {
  vegan: boolean;
  vegetarian: boolean;
  lactoseFree: boolean;
} {
  const style = input.diet_style;
  return {
    vegan: Boolean(input.vegan || style === 'vegan'),
    vegetarian: Boolean(input.vegetarian || style === 'vegetarian' || style === 'vegan'),
    lactoseFree: Boolean(input.lactose_free || style === 'lactose_free'),
  };
}

function allergyFolds(allergies: string[] | undefined, avoid: string[] | undefined): string[] {
  const out: string[] = [];
  for (const raw of [...(allergies ?? []), ...(avoid ?? [])]) {
    const f = foldText(raw);
    if (f) out.push(f);
  }
  return out;
}

/** Bloqueia dicas cujo nome bata com alergia/restrição conhecida. */
function isBlocked(hint: string, blocked: string[]): boolean {
  if (blocked.length === 0) return false;
  const fold = foldText(hint);
  return blocked.some((b) => {
    if (!b) return false;
    if (fold.includes(b) || b.includes(fold)) return true;
    // Presets PT
    if (b.includes('amendoim') && fold.includes('amendoim')) return true;
    if ((b.includes('castanha') || b.includes('castanhas')) && fold.includes('castanha'))
      return true;
    if (b.includes('lactose') && (fold.includes('leite') || fold.includes('iogurte') || fold.includes('queijo') || fold.includes('requeijao') || fold.includes('whey')))
      return true;
    if (b.includes('ovo') && fold.includes('ovo')) return true;
    if ((b.includes('peixe') || b.includes('frutos')) && (fold.includes('peixe') || fold.includes('atum') || fold.includes('tilapia')))
      return true;
    if ((b.includes('gluten') || b.includes('glutén')) && (fold.includes('pao') || fold.includes('macarrao') || fold.includes('granola') || fold.includes('trigo')))
      return true;
    if (b.includes('soja') && fold.includes('soja')) return true;
    return false;
  });
}

function filterHints(hints: string[], blocked: string[]): string[] {
  return hints.filter((h) => !isBlocked(h, blocked));
}

function proteinHints(diet: ReturnType<typeof resolveDiet>): string[] {
  if (diet.vegan) return ['Lentilha', 'Feijão', 'Grão-de-bico', 'Pasta de amendoim'];
  if (diet.vegetarian) {
    return diet.lactoseFree
      ? ['Ovos', 'Lentilha', 'Feijão', 'Pasta de amendoim']
      : ['Ovos', 'Iogurte grego', 'Queijo cottage', 'Feijão'];
  }
  return diet.lactoseFree
    ? ['Frango grelhado', 'Ovos', 'Atum', 'Feijão']
    : ['Frango grelhado', 'Ovos', 'Iogurte grego', 'Peito de peru'];
}

function carbHints(): string[] {
  return ['Arroz', 'Batata-doce', 'Aveia', 'Cuscuz', 'Banana', 'Tapioca'];
}

function fatHints(diet: ReturnType<typeof resolveDiet>): string[] {
  if (diet.vegan || diet.vegetarian) {
    return ['Abacate', 'Azeite', 'Pasta de amendoim', 'Castanha de caju', 'Gergelim'];
  }
  return ['Abacate', 'Azeite', 'Pasta de amendoim', 'Amendoim'];
}

function energyHints(diet: ReturnType<typeof resolveDiet>): string[] {
  const base = [
    'Arroz',
    'Banana',
    'Aveia',
    'Cuscuz',
    'Macarrão',
    'Pão',
    'Tapioca',
    'Batata',
    'Pasta de amendoim',
  ];
  if (!diet.lactoseFree && !diet.vegan) {
    base.push('Leite', 'Iogurte', 'Queijo');
  }
  if (!diet.vegan && !diet.vegetarian) base.push('Frango', 'Ovos');
  if (diet.vegetarian && !diet.vegan) base.push('Ovos');
  return base;
}

function mealHints(meal: MealType | null | undefined, goal: NutritionGoal): string[] {
  if (meal === 'breakfast') {
    return goal === 'gain'
      ? ['Aveia', 'Banana', 'Pasta de amendoim', 'Leite']
      : ['Ovos', 'Pão integral', 'Fruta', 'Iogurte'];
  }
  if (meal === 'snack' || meal === 'supper') {
    return goal === 'gain'
      ? ['Banana', 'Granola', 'Iogurte', 'Pasta de amendoim']
      : ['Maçã', 'Iogurte', 'Castanha de caju', 'Melancia'];
  }
  if (meal === 'lunch' || meal === 'dinner') {
    return goal === 'lose'
      ? ['Frango', 'Feijão', 'Brócolis', 'Arroz']
      : ['Arroz', 'Feijão', 'Frango', 'Verduras'];
  }
  return [];
}

function gainCombos(diet: ReturnType<typeof resolveDiet>): string[] {
  const combos = [
    'Banana + aveia + leite + pasta de amendoim',
    'Fruta + granola + iogurte',
    'Arroz + feijão + frango + verduras',
    'Cuscuz + ovos',
    'Macarrão + proteína',
    'Sanduíche com queijo ou ovo',
  ];
  if (diet.vegan) {
    return [
      'Banana + aveia + pasta de amendoim',
      'Arroz + feijão + verduras',
      'Cuscuz + lentilha',
      'Tapioca com pasta de amendoim',
    ];
  }
  if (diet.lactoseFree) {
    return combos.filter((c) => !foldText(c).includes('leite') && !foldText(c).includes('iogurte') && !foldText(c).includes('queijo'));
  }
  if (diet.vegetarian) {
    return combos.map((c) => c.replace('frango', 'ovos')).filter((c) => !foldText(c).includes('frango'));
  }
  return combos;
}

function buildCandidates(input: RecommendationInput): Candidate[] {
  const diet = resolveDiet(input);
  const blocked = allergyFolds(input.allergies, input.avoid_foods);
  const { remaining, goal } = input;
  const meal = input.meal_type ?? null;
  const out: Candidate[] = [];

  const nearTarget =
    remaining.calories <= 150 &&
    remaining.protein_g <= 15 &&
    Math.abs(remaining.calories) < 250;

  if (nearTarget && remaining.calories >= -150) {
    out.push({
      kind: 'ok',
      weight: 100,
      messages: [
        'Seu dia está perto da referência — ótimo ritmo.',
        'Registro equilibrado por aqui. Continue no seu passo.',
        'Dia bem encaminhado em relação ao seu plano.',
      ],
      reasons: ['Macros do dia próximos da meta'],
      foodHints: [],
      recipeHints: [],
    });
    return out;
  }

  if (remaining.protein_g >= 25) {
    out.push({
      kind: 'protein',
      weight: 80 + Math.min(40, remaining.protein_g),
      messages: [
        'Ainda dá para reforçar a proteína de forma leve.',
        'Uma opção com mais proteína pode completar bem o dia.',
        'Proteína ainda aberta — dá para encaixar sem complicar.',
      ],
      reasons: ['Espaço para mais proteína no restante do dia'],
      foodHints: filterHints(proteinHints(diet), blocked),
      recipeHints: diet.vegan
        ? ['Receita com lentilha ou grão-de-bico']
        : ['Iogurte com granola', 'Omelete simples'],
    });
  }

  if (remaining.carbs_g >= 40) {
    out.push({
      kind: 'carbs',
      weight: 60 + Math.min(30, remaining.carbs_g / 2),
      messages: [
        'Carboidratos ainda abertos — dá para completar com algo prático.',
        'Uma base de carboidrato pode deixar a refeição mais completa.',
        'Tem espaço para arroz, fruta ou aveia no restante do dia.',
      ],
      reasons: ['Ainda há espaço para carboidratos no dia'],
      foodHints: filterHints(carbHints(), blocked),
      recipeHints: ['Overnight de aveia', 'Tapioca recheada'],
    });
  }

  if (remaining.fat_g >= 20) {
    out.push({
      kind: 'fat',
      weight: 50 + Math.min(20, remaining.fat_g),
      messages: [
        'Uma porção pequena de gordura boa pode fechar o dia.',
        'Dá para acrescentar azeite, abacate ou oleaginosas com calma.',
      ],
      reasons: ['Espaço para uma porção de gorduras boas'],
      foodHints: filterHints(fatHints(diet), blocked),
      recipeHints: [],
    });
  }

  if (goal === 'gain' && remaining.calories >= 250) {
    out.push({
      kind: 'energy',
      weight: 90 + Math.min(50, remaining.calories / 20),
      messages: [
        'Para ganhar energia no dia, dá para reforçar a refeição sem exagerar no volume.',
        'Uma combinação mais densa pode ajudar a chegar na referência com praticidade.',
        'Quer aumentar a energia da refeição? Uma vitamina ou base calórica pode encaixar.',
        'Banana com aveia e pasta de amendoim costuma ser um reforço fácil.',
      ],
      reasons: ['Objetivo de ganho com calorias ainda abertas'],
      foodHints: filterHints(energyHints(diet), blocked).slice(0, 6),
      recipeHints: filterHints(gainCombos(diet), blocked),
    });
  }

  if (goal === 'lose' && remaining.protein_g >= 15) {
    out.push({
      kind: 'balance',
      weight: 70,
      messages: [
        'Proteína e legumes ajudam a manter saciedade no restante do dia.',
        'Uma refeição com proteína e verduras costuma fechar bem o ritmo.',
        'Frutas, grãos e proteína magra podem completar sem pesar.',
      ],
      reasons: ['Foco em saciedade e equilíbrio'],
      foodHints: filterHints(
        [...proteinHints(diet).slice(0, 2), 'Brócolis', 'Alface', 'Tomate', 'Feijão'],
        blocked,
      ),
      recipeHints: ['Prato com proteína + verdura'],
    });
  }

  if (goal === 'maintain') {
    out.push({
      kind: 'balance',
      weight: 55,
      messages: [
        'Variedade simples já ajuda a manter o equilíbrio do dia.',
        'Uma refeição completa — base, proteína e cor — costuma bastar.',
        'Pequenos ajustes na próxima refeição mantêm o ritmo.',
      ],
      reasons: ['Objetivo de manutenção'],
      foodHints: filterHints(
        [...proteinHints(diet).slice(0, 1), ...carbHints().slice(0, 2), 'Verduras'],
        blocked,
      ),
      recipeHints: ['Arroz, feijão e acompanhamento'],
    });
  }

  if (goal === 'track') {
    out.push({
      kind: 'ok',
      weight: 40,
      messages: [
        'Continue registrando — as sugestões acompanham o que você anotar.',
        'Sem meta fixa: use o registro só como espelho do dia.',
        'Qualquer refeição registrada já ajuda a ver o panorama.',
      ],
      reasons: ['Modo acompanhamento'],
      foodHints: [],
      recipeHints: [],
    });
  }

  if (meal) {
    const hints = filterHints(mealHints(meal, goal), blocked);
    if (hints.length > 0) {
      const mealMessages: Record<string, string[]> = {
        breakfast: [
          'Que tal um café da manhã prático com o que você já gosta?',
          'Um café simples com proteína ou fruta pode abrir bem o dia.',
        ],
        lunch: [
          'Que tal completar o almoço com uma verdura?',
          'No almoço, uma base com proteína e cor costuma funcionar.',
        ],
        dinner: [
          'No jantar, dá para repetir o equilíbrio do almoço com calma.',
          'Uma refeição leve e completa fecha bem a noite.',
        ],
        snack: [
          'Banana com granola pode ser um lanche rápido.',
          'Um lanche curto com fruta ou iogurte pode encaixar agora.',
        ],
        supper: [
          'Na ceia, algo leve como iogurte ou fruta pode bastar.',
          'Uma ceia simples ajuda a fechar o dia sem complicar.',
        ],
        other: ['Uma opção simples do catálogo já ajuda a registrar.'],
      };
      out.push({
        kind: 'meal',
        weight: 65,
        messages: mealMessages[meal] ?? mealMessages.other,
        reasons: [`Contexto de ${meal}`],
        foodHints: hints,
        recipeHints: meal === 'snack' ? ['Iogurte com granola'] : [],
      });
    }
  }

  // Bebida calórica só como opção secundária no gain (não hidratação).
  if (goal === 'gain' && remaining.calories >= 400 && !diet.lactoseFree) {
    const drinkHints = filterHints(['Leite', 'Suco de uva integral'], blocked);
    if (drinkHints.length > 0) {
      out.push({
        kind: 'energy',
        weight: 45,
        messages: [
          'Quer aumentar energia da refeição? Um copo de leite, vitamina ou bebida calórica pode encaixar.',
          'Uma bebida mais energética pode complementar — sem substituir a fruta inteira.',
        ],
        reasons: ['Opção calórica líquida auxiliar'],
        foodHints: drinkHints,
        recipeHints: ['Vitamina de banana'],
      });
    }
  }

  return out;
}

/**
 * Motor determinístico de sugestões de alimentação (sem LLM).
 * Seed estável por usuário + dia + refeição → não repete a mesma frase todo dia.
 */
export function buildNutritionRecommendations(
  input: RecommendationInput,
): NutritionRecommendation[] {
  const seedBase = `${input.userId ?? 'anon'}:${input.dayKey ?? 'day'}:${input.meal_type ?? 'any'}`;
  const candidates = buildCandidates(input);
  if (candidates.length === 0) return [];

  const ranked = [...candidates].sort((a, b) => {
    const wa = a.weight + (fnv1a(`${seedBase}:w:${a.kind}`) % 7);
    const wb = b.weight + (fnv1a(`${seedBase}:w:${b.kind}`) % 7);
    return wb - wa;
  });

  const selected = ranked.slice(0, 3);
  return selected.map((c, index) => {
    const message =
      pickOne(c.messages, `${seedBase}:msg:${c.kind}:${index}`) ?? c.messages[0]!;
    const reason = pickOne(c.reasons, `${seedBase}:reason:${c.kind}:${index}`);
    const foodHints = [...c.foodHints]
      .map((h, i) => ({ h, rank: fnv1a(`${seedBase}:food:${c.kind}:${h}:${i}`) }))
      .sort((a, b) => a.rank - b.rank)
      .map((x) => x.h)
      .slice(0, 4);
    const recipeHint = pickOne(c.recipeHints, `${seedBase}:recipe:${c.kind}:${index}`);
    const hint = foodHints.length > 0 ? foodHints.join(', ') : undefined;
    return {
      kind: c.kind,
      message,
      reason,
      foodHints,
      recipeHint,
      hint,
    };
  });
}

/** Alias evoluído — mantém assinatura antiga e aceita campos extras. */
export function balanceSuggestions(
  input: RecommendationInput,
): NutritionRecommendation[] {
  return buildNutritionRecommendations(input);
}

export interface MealPlanFoodSuggestion {
  name: string;
  pinned: boolean;
}

export interface MealPlanSuggestion {
  meal_type: MealType;
  foods: MealPlanFoodSuggestion[];
  message: string;
  reason?: string;
}

export interface MealPlanInput extends RecommendationInput {
  planned_slots: MealType[];
  pins?: Partial<Record<MealType, string[]>>;
  swap_nonce?: Partial<Record<MealType, number>>;
}

const POOL_SIZE = 3;

function mealFoodPool(
  meal: MealType,
  goal: NutritionGoal,
  diet: ReturnType<typeof resolveDiet>,
  remaining: RecommendationInput['remaining'],
): string[] {
  const base = mealHints(meal, goal);
  const extras: string[] = [];
  if (remaining.protein_g >= 20) extras.push(...proteinHints(diet).slice(0, 3));
  if (remaining.carbs_g >= 30) extras.push(...carbHints().slice(0, 2));
  if (remaining.fat_g >= 15) extras.push(...fatHints(diet).slice(0, 2));
  if (goal === 'gain' && remaining.calories >= 200) extras.push(...energyHints(diet).slice(0, 3));
  if (meal === 'breakfast') extras.push('Aveia', 'Banana', 'Ovos', 'Pão integral');
  if (meal === 'lunch' || meal === 'dinner') extras.push('Arroz', 'Feijão', 'Verduras', 'Frango grelhado');
  if (meal === 'snack' || meal === 'supper') extras.push('Maçã', 'Iogurte', 'Castanha de caju');
  const merged = [...base, ...extras];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of merged) {
    const key = foldText(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(name);
  }
  return out;
}

function pickUniqueFoods(
  pool: string[],
  count: number,
  seed: string,
  blocked: string[],
): string[] {
  const filtered = filterHints(pool, blocked);
  if (filtered.length === 0) return [];
  const ranked = filtered
    .map((name, i) => ({ name, rank: fnv1a(`${seed}:pick:${name}:${i}`) }))
    .sort((a, b) => a.rank - b.rank);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const row of ranked) {
    const key = foldText(row.name);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row.name);
    if (out.length >= count) break;
  }
  return out;
}

/**
 * Plano recomendado por refeição planejada.
 * Itens fixados não mudam; não fixados variam de forma determinística (dia + nonce de troca).
 */
export function buildRecommendedMealPlan(input: MealPlanInput): MealPlanSuggestion[] {
  const diet = resolveDiet(input);
  const blocked = allergyFolds(input.allergies, input.avoid_foods);
  const slots = input.planned_slots.length > 0 ? input.planned_slots : (['breakfast', 'lunch', 'snack', 'dinner'] as MealType[]);

  return slots.map((meal) => {
    const pins = (input.pins?.[meal] ?? [])
      .map((name) => String(name).trim())
      .filter(Boolean)
      .slice(0, POOL_SIZE);
    const pinnedFoods: MealPlanFoodSuggestion[] = pins
      .filter((name) => !isBlocked(name, blocked))
      .map((name) => ({ name, pinned: true }));

    const need = Math.max(0, POOL_SIZE - pinnedFoods.length);
    const nonce = Math.max(0, Math.floor(Number(input.swap_nonce?.[meal] ?? 0)));
    const seed = `${input.userId ?? 'anon'}:${input.dayKey ?? 'day'}:${meal}:swap:${nonce}`;
    const pool = mealFoodPool(meal, input.goal, diet, input.remaining);
    const pinnedFolds = new Set(pinnedFoods.map((f) => foldText(f.name)));
    const freePool = pool.filter((name) => !pinnedFolds.has(foldText(name)));
    const freeFoods = pickUniqueFoods(freePool, need, seed, blocked).map((name) => ({
      name,
      pinned: false,
    }));

    const foods = [...pinnedFoods, ...freeFoods].slice(0, POOL_SIZE);
    const message =
      pickOne(
        [
          'Sugestão prática para esta refeição — ajuste como preferir.',
          'Uma combinação simples alinhada ao seu plano de hoje.',
          'Opções do catálogo para registrar em poucos toques.',
        ],
        `${seed}:msg`,
      ) ?? 'Sugestão prática para esta refeição.';

    return {
      meal_type: meal,
      foods,
      message,
      reason: 'Plano recomendado (bem-estar; não é orientação clínica)',
    };
  });
}

/** Troca o próximo item não fixado (ou o primeiro se todos livres) de forma determinística. */
export function swapMealPlanFood(
  suggestion: MealPlanSuggestion,
  input: MealPlanInput,
  foodName?: string,
): MealPlanSuggestion {
  const diet = resolveDiet(input);
  const blocked = allergyFolds(input.allergies, input.avoid_foods);
  const meal = suggestion.meal_type;
  const nonce = Math.max(0, Math.floor(Number(input.swap_nonce?.[meal] ?? 0))) + 1;
  const seed = `${input.userId ?? 'anon'}:${input.dayKey ?? 'day'}:${meal}:swap:${nonce}`;
  const pool = mealFoodPool(meal, input.goal, diet, input.remaining);
  const currentFolds = new Set(suggestion.foods.map((f) => foldText(f.name)));
  const candidates = filterHints(pool, blocked).filter((name) => !currentFolds.has(foldText(name)));
  const replacement = pickOne(candidates, `${seed}:replace`) ?? pickOne(filterHints(pool, blocked), `${seed}:fallback`);

  if (!replacement) return suggestion;

  const targetFold = foodName ? foldText(foodName) : null;
  let swapped = false;
  const foods = suggestion.foods.map((food) => {
    if (food.pinned) return food;
    if (swapped) return food;
    if (targetFold && foldText(food.name) !== targetFold) return food;
    swapped = true;
    return { name: replacement, pinned: false };
  });

  if (!swapped) {
    const idx = foods.findIndex((f) => !f.pinned);
    if (idx >= 0) foods[idx] = { name: replacement, pinned: false };
  }

  return {
    ...suggestion,
    foods,
    message: 'Sugestão atualizada — ainda dá para fixar ou registrar.',
  };
}

export function pinMealPlanFood(
  suggestion: MealPlanSuggestion,
  foodName: string,
): MealPlanSuggestion {
  const fold = foldText(foodName);
  return {
    ...suggestion,
    foods: suggestion.foods.map((food) =>
      foldText(food.name) === fold ? { ...food, pinned: true } : food,
    ),
  };
}

export function unpinMealPlanFood(
  suggestion: MealPlanSuggestion,
  foodName: string,
): MealPlanSuggestion {
  const fold = foldText(foodName);
  return {
    ...suggestion,
    foods: suggestion.foods.map((food) =>
      foldText(food.name) === fold ? { ...food, pinned: false } : food,
    ),
  };
}
