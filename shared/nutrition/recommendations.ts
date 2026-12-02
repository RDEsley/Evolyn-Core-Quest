import type {
  DietStyle,
  FoodRecord,
  MealType,
  NutritionGoal,
  NutritionMacros,
  NutritionPreferences,
} from './types.js';
import { foldText } from '../utils/text-fold.js';
import { scaleMacros } from './macros.js';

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

function isCompatibleWithDiet(name: string, diet: ReturnType<typeof resolveDiet>): boolean {
  const fold = foldText(name);
  const dairy = ['leite', 'iogurte', 'queijo', 'requeijao', 'whey', 'manteiga', 'mingau de aveia'];
  const animal = ['ovo', 'frango', 'peru', 'atum', 'carne', 'peixe', 'presunto', ...dairy];
  if (diet.vegan && animal.some((token) => fold.includes(token))) return false;
  if (diet.vegetarian && !diet.vegan && ['frango', 'peru', 'atum', 'carne', 'peixe', 'presunto'].some((token) => fold.includes(token))) return false;
  if (diet.lactoseFree && dairy.some((token) => fold.includes(token))) return false;
  return true;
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
  const vegetarianCombos = diet.vegetarian ? combos.map((combo) => combo.replace('frango', 'ovos')) : combos;
  return vegetarianCombos.filter((combo) => isCompatibleWithDiet(combo, diet));
}

/** Alimentos típicos de almoço/jantar — proibidos no café/lanche/ceia padrão. */
const HEAVY_MEAL_FOLDS = [
  'arroz',
  'feijao',
  'macarrao',
  'massa',
  'prato feito',
  'feijoada',
  'estrogonofe',
  'lasanha',
  'carne moida',
  'bife',
  'peixe frito',
];

function isHeavyMainDish(name: string): boolean {
  const fold = foldText(name);
  return HEAVY_MEAL_FOLDS.some((token) => fold.includes(token));
}

/** Catálogo permitido por refeição (restrição forte de contexto). */
function mealAllowedCatalog(meal: MealType, diet: ReturnType<typeof resolveDiet>): string[] {
  const dairy = diet.lactoseFree
    ? []
    : diet.vegan
      ? []
      : ['Iogurte', 'Iogurte grego', 'Leite', 'Queijo cottage', 'Queijo minas'];
  const eggs = diet.vegan ? [] : ['Ovos', 'Omelete simples (2 ovos)'];
  const animalProtein = diet.vegan || diet.vegetarian
    ? diet.vegetarian && !diet.vegan
      ? eggs
      : ['Lentilha', 'Feijão', 'Grão-de-bico', 'Pasta de amendoim']
    : ['Frango grelhado', 'Peito de peru', 'Atum', ...eggs];

  if (meal === 'breakfast') {
    return [
      'Pão integral',
      'Pão',
      'Tapioca',
      'Tapioca com ovo',
      'Cuscuz',
      'Cuscuz com ovo',
      'Aveia',
      'Mingau de aveia',
      'Granola',
      'Banana',
      'Maçã',
      'Mamão formosa',
      'Papaia',
      'Morango',
      'Vitamina de banana com leite',
      'Iogurte com granola e banana',
      'Iogurte com frutas',
      'Pasta de amendoim',
      ...eggs,
      ...dairy,
    ];
  }
  if (meal === 'snack' || meal === 'supper') {
    return [
      'Maçã',
      'Banana',
      'Morango',
      'Melancia',
      'Uva roxa',
      'Iogurte',
      'Iogurte grego',
      'Iogurte com frutas',
      'Sanduíche natural de frango',
      'Pão com ovo',
      'Aveia',
      'Granola',
      'Castanha de caju',
      'Amendoim',
      'Pasta de amendoim',
      'Vitamina de banana com leite',
      'Salada de frutas',
      ...dairy.filter((d) => !foldText(d).includes('queijo')),
      ...eggs.slice(0, 1),
    ];
  }
  if (meal === 'lunch' || meal === 'dinner') {
    return [
      'Arroz',
      'Feijão',
      'Arroz integral',
      'Macarrão',
      'Batata-doce',
      'Batata',
      'Brócolis',
      'Alface',
      'Tomate',
      'Verduras',
      'Salada',
      'Prato feito leve (arroz feijão frango salada)',
      'Wrap de frango e salada',
      'Sopa de legumes',
      ...animalProtein,
      ...(diet.vegan ? ['Lentilha'] : []),
    ];
  }
  return [...animalProtein, 'Aveia', 'Banana', 'Pão'];
}

type MealCombo = { foods: string[]; reason: string };

/** Automatic suggestions use exact names from the shipped catalog. Imported names stay untouched. */
const PLAN_CATALOG_NAMES: Record<string, string> = {
  arroz: 'Arroz branco cozido',
  'arroz integral': 'Arroz integral cozido',
  feijao: 'Feijão carioca cozido',
  ovos: 'Ovo cozido',
  frango: 'Frango grelhado',
  pao: 'Pão francês',
  leite: 'Leite integral',
  iogurte: 'Iogurte natural',
  'iogurte grego': 'Iogurte grego natural',
  'queijo minas': 'Queijo minas frescal',
  aveia: 'Aveia em flocos',
  banana: 'Banana prata',
  papaia: 'Mamão papaia',
  batata: 'Batata cozida',
  'batata doce': 'Batata-doce cozida',
  macarrao: 'Macarrão cozido',
  tapioca: 'Tapioca (goma hidratada)',
  cafe: 'Café preto sem açúcar',
  brocolis: 'Brócolis cozido',
  verduras: 'Alface',
  salada: 'Alface',
  amendoim: 'Amendoim torrado',
  lentilha: 'Lentilha cozida',
  'grao de bico': 'Grão-de-bico cozido',
  cuscuz: 'Cuscuz de milho cozido',
  'castanha de caju': 'Castanha de caju torrada',
  fruta: 'Maçã',
  'iogurte com frutas': 'Iogurte com granola e banana',
};

function planCatalogName(name: string): string {
  return PLAN_CATALOG_NAMES[foldText(name)] ?? name;
}

function mealCombos(
  meal: MealType,
  goal: NutritionGoal,
  diet: ReturnType<typeof resolveDiet>,
): MealCombo[] {
  const combos: MealCombo[] = [];
  if (meal === 'breakfast') {
    if (!diet.vegan) {
      combos.push({ foods: ['Ovos', 'Pão integral', 'Banana'], reason: 'Café com proteína e fruta' });
      combos.push({ foods: ['Tapioca com ovo', 'Café'], reason: 'Café rápido com ovo' });
      combos.push({ foods: ['Cuscuz com ovo', 'Mamão formosa'], reason: 'Café nordestino leve' });
    }
    if (!diet.lactoseFree && !diet.vegan) {
      combos.push({ foods: ['Aveia', 'Banana', 'Leite'], reason: 'Misture a aveia e o leite; finalize com banana.' });
      combos.push({ foods: ['Iogurte grego', 'Granola', 'Morango'], reason: 'Iogurte com fruta' });
      combos.push({ foods: ['Vitamina de banana com leite', 'Pão'], reason: 'Vitamina prática' });
    }
    if (diet.vegan || diet.lactoseFree) {
      combos.push({ foods: ['Aveia', 'Banana', 'Pasta de amendoim'], reason: 'Amasse a banana e misture com aveia e pasta de amendoim.' });
      combos.push({ foods: ['Tapioca', 'Pasta de amendoim', 'Maçã'], reason: 'Tapioca + fruta' });
    }
    if (goal === 'gain' && !diet.vegan) {
      combos.push({ foods: ['Aveia', 'Banana', 'Pasta de amendoim'], reason: 'Amasse a banana e misture com aveia e pasta de amendoim.' });
    }
  } else if (meal === 'lunch') {
    if (diet.vegan) {
      combos.push({ foods: ['Arroz', 'Feijão', 'Verduras', 'Lentilha'], reason: 'Prato principal vegetal' });
    } else if (diet.vegetarian) {
      combos.push({ foods: ['Arroz', 'Feijão', 'Ovos', 'Verduras'], reason: 'Almoço com ovo' });
    } else {
      combos.push({ foods: ['Arroz', 'Feijão', 'Frango grelhado', 'Verduras'], reason: 'Prato feito equilibrado' });
      combos.push({ foods: ['Macarrão', 'Frango grelhado', 'Salada'], reason: 'Massa com proteína' });
      if (goal === 'lose') {
        combos.push({ foods: ['Frango grelhado', 'Brócolis', 'Batata-doce'], reason: 'Almoço mais leve' });
      }
    }
  } else if (meal === 'dinner') {
    if (diet.vegan) {
      combos.push({ foods: ['Arroz', 'Feijão', 'Sopa de legumes'], reason: 'Jantar vegetal' });
    } else if (diet.vegetarian) {
      combos.push({ foods: ['Arroz', 'Feijão', 'Ovos'], reason: 'Arroz e feijão com ovo.' });
      combos.push({ foods: ['Sopa de legumes', 'Pão integral'], reason: 'Sopa com pão para acompanhar.' });
    } else {
      combos.push({ foods: ['Arroz', 'Feijão', 'Frango grelhado', 'Salada'], reason: 'Jantar completo' });
      combos.push({ foods: ['Wrap de frango e salada'], reason: 'Jantar prático' });
      if (goal === 'lose') {
        combos.push({ foods: ['Peito de peru', 'Salada', 'Batata-doce'], reason: 'Jantar leve' });
      }
    }
  } else if (meal === 'snack' || meal === 'supper') {
    if (!diet.lactoseFree && !diet.vegan) {
      combos.push({ foods: ['Iogurte', 'Maçã'], reason: 'Lanche leve' });
      combos.push({ foods: ['Iogurte grego', 'Granola'], reason: 'Lanche com proteína' });
    }
    combos.push({ foods: ['Banana', 'Pasta de amendoim'], reason: 'Lanche rápido' });
    combos.push({ foods: ['Maçã', 'Castanha de caju'], reason: 'Fruta + oleaginosa' });
    if (!diet.vegan) {
      combos.push({ foods: ['Pão com ovo'], reason: 'Lanche com ovo' });
    }
    if (meal === 'supper') {
      combos.push({ foods: ['Iogurte com frutas'], reason: 'Ceia simples' });
      combos.push({ foods: ['Salada de frutas'], reason: 'Ceia leve' });
    }
  }
  return combos.filter((combo) =>
    combo.foods.every((food) => !isBlocked(food, [])),
  );
}

function filterComboForDiet(
  combo: MealCombo,
  diet: ReturnType<typeof resolveDiet>,
  blocked: string[],
): MealCombo | null {
  const foods = filterHints(combo.foods, blocked).filter((name) => isCompatibleWithDiet(name, diet));
  if (foods.length === 0) return null;
  return { ...combo, foods };
}

/** Estimativas simples para totais do plano (não substituem o catálogo). */
function sumMealMacros(foods: MealPlanFoodSuggestion[]) {
  const totals = { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, known: true };
  for (const food of foods) {
    const macros = food.macros;
    if (!macros) return { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, known: false };
    totals.calories += macros.calories;
    totals.protein_g += macros.protein_g;
    totals.carbs_g += macros.carbs_g;
    totals.fat_g += macros.fat_g;
  }
  return totals;
}

function buildCandidates(input: RecommendationInput): Candidate[] {
  const diet = resolveDiet(input);
  const blocked = allergyFolds(input.allergies, input.avoid_foods);
  const { remaining, goal } = input;
  const meal = input.meal_type ?? null;
  const out: Candidate[] = [];
  const allowed =
    meal != null
      ? new Set(mealAllowedCatalog(meal, diet).map((n) => foldText(n)))
      : null;

  const constrainHints = (hints: string[]) => {
    let next = filterHints(hints, blocked).filter((hint) => isCompatibleWithDiet(hint, diet));
    if (allowed) {
      next = next.filter((h) => {
        const fold = foldText(h);
        if (meal === 'breakfast' || meal === 'snack' || meal === 'supper') {
          if (isHeavyMainDish(h)) return false;
        }
        return [...allowed].some((a) => fold.includes(a) || a.includes(fold));
      });
    }
    return next;
  };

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
      foodHints: constrainHints(proteinHints(diet)),
      recipeHints: diet.vegan
        ? ['Receita com lentilha ou grão-de-bico']
        : meal === 'breakfast'
          ? ['Omelete simples', 'Aveia com banana']
          : ['Iogurte com granola', 'Omelete simples'],
    });
  }

  if (remaining.carbs_g >= 40) {
    out.push({
      kind: 'carbs',
      weight: meal ? 35 : 60 + Math.min(30, remaining.carbs_g / 2),
      messages: [
        'Carboidratos ainda abertos — dá para completar com algo prático.',
        'Uma base de carboidrato pode deixar a refeição mais completa.',
        meal === 'breakfast'
          ? 'No café, aveia, fruta ou tapioca costumam encaixar bem.'
          : 'Tem espaço para carboidrato no restante do dia.',
      ],
      reasons: ['Ainda há espaço para carboidratos no dia'],
      foodHints: constrainHints(carbHints()),
      recipeHints: meal === 'breakfast' ? ['Overnight de aveia', 'Tapioca recheada'] : ['Arroz e acompanhamento'],
    });
  }

  if (remaining.fat_g >= 20) {
    out.push({
      kind: 'fat',
      weight: meal ? 30 : 50 + Math.min(20, remaining.fat_g),
      messages: [
        'Uma porção pequena de gordura boa pode fechar o dia.',
        'Dá para acrescentar azeite, abacate ou oleaginosas com calma.',
      ],
      reasons: ['Espaço para uma porção de gorduras boas'],
      foodHints: constrainHints(fatHints(diet)),
      recipeHints: [],
    });
  }

  if (goal === 'gain' && remaining.calories >= 250) {
    out.push({
      kind: 'energy',
      weight: meal ? 40 : 90 + Math.min(50, remaining.calories / 20),
      messages: [
        'Para ganhar energia no dia, dá para reforçar a refeição sem exagerar no volume.',
        meal === 'breakfast'
          ? 'No café, aveia com banana e pasta de amendoim costuma reforçar bem.'
          : 'Uma combinação mais densa pode ajudar a chegar na referência com praticidade.',
      ],
      reasons: ['Objetivo de ganho com calorias ainda abertas'],
      foodHints: constrainHints(energyHints(diet)).slice(0, 6),
      recipeHints: constrainHints(gainCombos(diet)),
    });
  }

  if (goal === 'lose' && remaining.protein_g >= 15) {
    out.push({
      kind: 'balance',
      weight: meal ? 45 : 70,
      messages: [
        'Proteína e legumes ajudam a manter saciedade no restante do dia.',
        'Uma refeição com proteína e verduras costuma fechar bem o ritmo.',
      ],
      reasons: ['Foco em saciedade e equilíbrio'],
      foodHints: constrainHints(
        [...proteinHints(diet).slice(0, 2), 'Brócolis', 'Alface', 'Tomate', meal === 'breakfast' ? 'Aveia' : 'Feijão'],
      ),
      recipeHints: ['Prato com proteína + verdura'],
    });
  }

  if (goal === 'maintain') {
    out.push({
      kind: 'balance',
      weight: meal ? 35 : 55,
      messages: [
        'Variedade simples já ajuda a manter o equilíbrio do dia.',
        'Uma refeição completa — base, proteína e cor — costuma bastar.',
      ],
      reasons: ['Objetivo de manutenção'],
      foodHints: constrainHints(
        meal === 'breakfast'
          ? [...proteinHints(diet).slice(0, 1), 'Aveia', 'Banana']
          : [...proteinHints(diet).slice(0, 1), ...carbHints().slice(0, 2), 'Verduras'],
      ),
      recipeHints: meal === 'breakfast' ? ['Café com ovo e fruta'] : ['Arroz, feijão e acompanhamento'],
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
    const hints = constrainHints(mealHints(meal, goal));
    if (hints.length > 0) {
      const mealMessages: Record<string, string[]> = {
        breakfast: [
          'Que tal um café da manhã simples com fruta ou aveia?',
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
          'Um lanche com fruta pode encaixar agora.',
        ],
        supper: [
          'Na ceia, uma opção leve pode bastar.',
          'Uma ceia simples ajuda a fechar o dia sem complicar.',
        ],
        other: ['Uma opção simples do catálogo já ajuda a registrar.'],
      };
      out.push({
        kind: 'meal',
        /** meal_type vence genéricos — restrição forte de contexto. */
        weight: 120,
        messages: mealMessages[meal] ?? mealMessages.other,
        reasons: [`Contexto de ${meal}`],
        foodHints: hints,
        recipeHints: meal === 'snack' ? ['Iogurte com granola'] : meal === 'breakfast' ? ['Omelete + fruta'] : [],
      });
    }
  }

  // Bebida calórica só como opção secundária no gain (não hidratação).
  if (goal === 'gain' && remaining.calories >= 400 && !diet.lactoseFree) {
    const drinkHints = constrainHints(['Leite', 'Suco de uva integral']);
    if (drinkHints.length > 0) {
      out.push({
        kind: 'energy',
        weight: 45,
        messages: [
          'Uma bebida pode complementar a energia da refeição.',
          'Uma bebida mais energética pode complementar — sem substituir a fruta inteira.',
        ],
        reasons: ['Opção calórica líquida auxiliar'],
        foodHints: drinkHints,
        recipeHints: ['Vitamina de banana'],
      });
    }
  }

  return out.map((candidate) => ({
    ...candidate,
    recipeHints: filterHints(candidate.recipeHints, blocked).filter((hint) => isCompatibleWithDiet(hint, diet)),
  }));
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
  food_id?: string | null;
  serving_grams?: number | null;
  serving_description?: string;
  name_fold?: string;
  emoji?: string | null;
  resolved_quantity?: number | null;
  catalog_macros?: NutritionMacros | null;
  macros?: NutritionMacros | null;
  quantity?: number | null;
  unit?: string | null;
  imported_status?: 'matched' | 'unmatched';
}

export interface MealPlanMacros {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  /** False when the catalog lacks authoritative macro data. */
  known?: boolean;
}

export interface MealPlanSuggestion {
  /** Identidade estável do bloco; permite dois lanches no mesmo plano importado. */
  slot_id?: string;
  meal_type: MealType;
  foods: MealPlanFoodSuggestion[];
  message: string;
  reason?: string;
  macros: MealPlanMacros;
}

export interface MealPlanInput extends RecommendationInput {
  planned_slots: MealType[];
  pins?: Partial<Record<MealType, string[]>>;
  swap_nonce?: Partial<Record<MealType, number>>;
  /** Meta diária (kcal) para comparar o plano completo. */
  calorie_target?: number | null;
  /** Plano importado do nutricionista — tem prioridade sobre sugestões automáticas. */
  imported_meal_plan?: NutritionPreferences['imported_meal_plan'];
}

export interface MealPlanDaySummary {
  meals: MealPlanSuggestion[];
  totals: MealPlanMacros;
  calorie_target: number | null;
  /** 0–100+ quanto o plano cobre da meta. */
  plan_vs_target_pct: number | null;
  note: string;
}

/** Attach exact catalog IDs and known macros; unsupported units remain unavailable. */
export function enrichMealPlanWithCatalog(
  plan: MealPlanSuggestion[],
  catalog: FoodRecord[],
): MealPlanSuggestion[] {
  const byFold = new Map(catalog.map((food) => [foldText(food.name_fold), food]));
  return plan.map((meal) => {
    const foods = meal.foods.map((item) => {
      const food = item.imported_status === 'unmatched' ? undefined : byFold.get(foldText(item.name));
      const isImported = meal.slot_id?.startsWith('imported:') || item.imported_status != null;
      const quantity = item.quantity ?? (!isImported && item.quantity === undefined ? 1 : null);
      if (!food || quantity == null || !Number.isFinite(quantity) || quantity <= 0) {
        return {
          ...item,
          food_id: null,
          serving_grams: null,
          serving_description: undefined,
          catalog_macros: null,
          macros: null,
          resolved_quantity: null,
        };
      }
      let multiplier = quantity;
      if (item.unit === 'g') {
        if (!food.serving_grams || food.serving_grams <= 0) {
          return {
            ...item,
            food_id: null,
            serving_grams: food.serving_grams,
            serving_description: food.serving_description,
            name_fold: food.name_fold,
            emoji: food.emoji,
            catalog_macros: null,
            macros: null,
            resolved_quantity: null,
          };
        }
        multiplier = quantity / food.serving_grams;
      } else if (item.unit) {
        return {
          ...item,
          food_id: null,
          serving_grams: food.serving_grams,
          serving_description: food.serving_description,
          name_fold: food.name_fold,
          emoji: food.emoji,
          catalog_macros: null,
          macros: null,
          resolved_quantity: null,
        };
      }
      const catalogMacros = {
        calories: food.calories,
        protein_g: food.protein_g,
        carbs_g: food.carbs_g,
        fat_g: food.fat_g,
        fiber_g: food.fiber_g,
      };
      return {
        ...item,
        food_id: food.id,
        serving_grams: food.serving_grams,
        serving_description: food.serving_description,
        name_fold: food.name_fold,
        emoji: food.emoji,
        resolved_quantity: multiplier,
        catalog_macros: catalogMacros,
        macros: scaleMacros(catalogMacros, multiplier),
      };
    });
    return { ...meal, foods, macros: sumMealMacros(foods) };
  });
}

/** Peso de cada refeição na meta do dia (normalizado entre as refeições planejadas). */
const MEAL_TARGET_SHARE: Record<MealType, number> = {
  breakfast: 0.25,
  lunch: 0.35,
  snack: 0.15,
  dinner: 0.25,
  supper: 0.1,
  other: 0.15,
};

const PORTION_MIN = 0.5;
const PORTION_MAX = 3;

/**
 * Ajusta as porções do plano sugerido para que o dia chegue perto da meta de calorias.
 * Sem isso o plano usava sempre 1 porção e cobria só metade da meta de quem quer ganhar peso.
 * Plano importado do nutricionista nunca é alterado; refeição com macros desconhecidos também não.
 */
export function scaleMealPlanToTarget(
  plan: MealPlanSuggestion[],
  calorieTarget: number | null | undefined,
): MealPlanSuggestion[] {
  if (!calorieTarget || calorieTarget <= 0) return plan;
  const scalable = plan.filter(
    (meal) => !meal.slot_id?.startsWith('imported:') && meal.macros.known !== false && meal.macros.calories > 0,
  );
  const shareTotal = scalable.reduce((sum, meal) => sum + MEAL_TARGET_SHARE[meal.meal_type], 0);
  if (shareTotal <= 0) return plan;

  return plan.map((meal) => {
    if (!scalable.includes(meal)) return meal;
    const mealTarget = (calorieTarget * MEAL_TARGET_SHARE[meal.meal_type]) / shareTotal;
    const raw = mealTarget / meal.macros.calories;
    const factor = Math.min(PORTION_MAX, Math.max(PORTION_MIN, Math.round(raw * 4) / 4));
    if (factor === 1) return meal;
    const foods = meal.foods.map((food) => {
      if (!food.macros || food.resolved_quantity == null) return food;
      return {
        ...food,
        quantity: Math.round((food.quantity ?? 1) * factor * 100) / 100,
        resolved_quantity: Math.round(food.resolved_quantity * factor * 100) / 100,
        macros: scaleMacros(food.macros, factor),
      };
    });
    return { ...meal, foods, macros: sumMealMacros(foods) };
  });
}

const POOL_SIZE = 3;

function mealFoodPool(
  meal: MealType,
  goal: NutritionGoal,
  diet: ReturnType<typeof resolveDiet>,
  _remaining: RecommendationInput['remaining'],
): string[] {
  const catalog = mealAllowedCatalog(meal, diet);
  const hints = mealHints(meal, goal);
  const merged = [...hints, ...catalog];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const rawName of merged) {
    const name = planCatalogName(rawName);
    const key = foldText(name);
    if (!key || seen.has(key)) continue;
    if (!isCompatibleWithDiet(name, diet)) continue;
    if ((meal === 'breakfast' || meal === 'snack' || meal === 'supper') && isHeavyMainDish(name)) {
      continue;
    }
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

function pickCoherentCombo(
  meal: MealType,
  goal: NutritionGoal,
  diet: ReturnType<typeof resolveDiet>,
  blocked: string[],
  seed: string,
  excludeSignature?: string,
): MealCombo | null {
  const raw = mealCombos(meal, goal, diet)
    .map((combo) => ({ ...combo, foods: combo.foods.map(planCatalogName) }))
    .map((combo) => filterComboForDiet(combo, diet, blocked))
    .filter((c): c is MealCombo => Boolean(c));
  if (raw.length === 0) return null;
  const filtered = excludeSignature
    ? raw.filter((c) => c.foods.map((f) => foldText(f)).sort().join('|') !== excludeSignature)
    : raw;
  const pool = filtered.length > 0 ? filtered : raw;
  return pickOne(pool, `${seed}:combo`) ?? pool[0] ?? null;
}

function withMacros(foods: MealPlanFoodSuggestion[], rest: Omit<MealPlanSuggestion, 'foods' | 'macros'>): MealPlanSuggestion {
  return {
    ...rest,
    foods,
    macros: sumMealMacros(foods),
  };
}

/**
 * Plano recomendado por refeição planejada.
 * Combinações coerentes por meal_type; itens fixados não mudam.
 * Plano importado tem prioridade e não é trocado automaticamente.
 */
export function buildRecommendedMealPlan(input: MealPlanInput): MealPlanSuggestion[] {
  const diet = resolveDiet(input);
  const blocked = allergyFolds(input.allergies, input.avoid_foods);
  const imported = input.imported_meal_plan?.meals ?? [];

  if (imported.length > 0) {
    return imported.map((meal, index) => {
      const foods: MealPlanFoodSuggestion[] = meal.items
        .map((item) => ({
          name: String(item.matched_food_name || item.food_query).trim(),
          pinned: true,
          quantity: item.quantity,
          unit: item.unit,
          imported_status: item.status,
        }))
        .filter((item) => item.name);
      return withMacros(foods, {
        slot_id: `imported:${index}:${meal.meal_type}`,
        meal_type: meal.meal_type,
        message: meal.time
          ? `Plano importado · ${meal.time}`
          : 'Plano importado do nutricionista',
        reason: 'Fonte: plano importado — Trocar diverge do original.',
      });
    });
  }

  const slots = input.planned_slots.length > 0 ? input.planned_slots : (['breakfast', 'lunch', 'snack', 'dinner'] as MealType[]);

  return slots.map((meal) => {
    const pins = (input.pins?.[meal] ?? [])
      .map((name) => String(name).trim())
      .filter(Boolean)
      .slice(0, POOL_SIZE);
    const pinnedFoods: MealPlanFoodSuggestion[] = pins
      .filter((name) => !isBlocked(name, blocked))
      .filter((name) => isCompatibleWithDiet(name, diet))
      .filter((name) => {
        if (meal === 'breakfast' || meal === 'snack' || meal === 'supper') {
          return !isHeavyMainDish(name);
        }
        return true;
      })
      .map((name) => ({ name, pinned: true }));

    const nonce = Math.max(0, Math.floor(Number(input.swap_nonce?.[meal] ?? 0)));
    const seed = `${input.userId ?? 'anon'}:${input.dayKey ?? 'day'}:${meal}:swap:${nonce}`;

    let freeFoods: MealPlanFoodSuggestion[] = [];
    let reason = 'Plano recomendado (bem-estar; não é orientação clínica)';

    if (pinnedFoods.length >= POOL_SIZE) {
      freeFoods = [];
    } else if (pinnedFoods.length === 0) {
      const combo = pickCoherentCombo(meal, input.goal, diet, blocked, seed);
      if (combo) {
        freeFoods = combo.foods.slice(0, POOL_SIZE).map((name) => ({ name, pinned: false }));
        reason = combo.reason;
      } else {
        const pool = mealFoodPool(meal, input.goal, diet, input.remaining);
        freeFoods = pickUniqueFoods(pool, POOL_SIZE, seed, blocked).map((name) => ({
          name,
          pinned: false,
        }));
      }
    } else {
      const need = Math.max(0, POOL_SIZE - pinnedFoods.length);
      const pinnedFolds = new Set(pinnedFoods.map((f) => foldText(f.name)));
      const pool = mealFoodPool(meal, input.goal, diet, input.remaining).filter(
        (name) => !pinnedFolds.has(foldText(name)),
      );
      freeFoods = pickUniqueFoods(pool, need, seed, blocked).map((name) => ({
        name,
        pinned: false,
      }));
    }

    const foods = [...pinnedFoods, ...freeFoods].slice(0, POOL_SIZE);
    const message =
      pickOne(
        [
          'Sugestão prática para esta refeição — ajuste como preferir.',
          'Uma combinação alinhada ao horário e ao seu plano.',
          'Opções coerentes para registrar em poucos toques.',
        ],
        `${seed}:msg`,
      ) ?? 'Sugestão prática para esta refeição.';

    return withMacros(foods, {
      slot_id: `planned:${meal}`,
      meal_type: meal,
      message,
      reason,
    });
  });
}

/** Totais do plano do dia + comparação com meta. */
export function summarizeMealPlanDay(
  meals: MealPlanSuggestion[],
  calorieTarget?: number | null,
  goal?: NutritionGoal,
): MealPlanDaySummary {
  const totals = meals.reduce(
    (acc, meal) => {
      acc.calories += meal.macros.calories;
      acc.protein_g += meal.macros.protein_g;
      acc.carbs_g += meal.macros.carbs_g;
      acc.fat_g += meal.macros.fat_g;
      acc.known = acc.known && meal.macros.known !== false;
      return acc;
    },
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, known: true },
  );
  const target = calorieTarget != null && calorieTarget > 0 ? calorieTarget : null;
  const pct = target != null && totals.known ? Math.round((totals.calories / target) * 100) : null;
  let note = 'Ideias para o dia. Ajuste ao seu apetite e à sua rotina.';
  if (pct != null && goal === 'gain' && pct < 85) {
    note = `Se seguir o plano, você chega a ~${pct}% da meta — pode reforçar uma refeição.`;
  } else if (pct != null && goal === 'lose' && pct > 100) {
    note = `O plano fica um pouco acima da meta (~${pct}%). Troque por opções mais leves se quiser.`;
  } else if (pct != null) {
    note = `Se seguir todo o plano, você chega a ~${pct}% da sua meta.`;
  }
  return {
    meals,
    totals,
    calorie_target: target,
    plan_vs_target_pct: pct,
    note,
  };
}

/** Troca a combinação (ou um item) mantendo o mesmo meal_type. */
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

  if (!foodName) {
    const signature = suggestion.foods.map((f) => foldText(f.name)).sort().join('|');
    const combo = pickCoherentCombo(meal, input.goal, diet, blocked, seed, signature);
    if (combo) {
      const pinned = suggestion.foods.filter((f) => f.pinned);
      const pinnedFolds = new Set(pinned.map((f) => foldText(f.name)));
      const free = combo.foods
        .filter((name) => !pinnedFolds.has(foldText(name)))
        .slice(0, Math.max(0, POOL_SIZE - pinned.length))
        .map((name) => ({ name, pinned: false }));
      return withMacros([...pinned, ...free].slice(0, POOL_SIZE), {
        meal_type: meal,
        message: 'Sugestão atualizada — ainda dá para fixar ou registrar.',
        reason: combo.reason,
      });
    }
  }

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

  return withMacros(foods, {
    meal_type: meal,
    message: 'Sugestão atualizada — ainda dá para fixar ou registrar.',
    reason: suggestion.reason,
  });
}

export function pinMealPlanFood(
  suggestion: MealPlanSuggestion,
  foodName: string,
): MealPlanSuggestion {
  const fold = foldText(foodName);
  return withMacros(
    suggestion.foods.map((food) =>
      foldText(food.name) === fold ? { ...food, pinned: true } : food,
    ),
    {
      meal_type: suggestion.meal_type,
      message: suggestion.message,
      reason: suggestion.reason,
    },
  );
}

export function unpinMealPlanFood(
  suggestion: MealPlanSuggestion,
  foodName: string,
): MealPlanSuggestion {
  const fold = foldText(foodName);
  return withMacros(
    suggestion.foods.map((food) =>
      foldText(food.name) === fold ? { ...food, pinned: false } : food,
    ),
    {
      meal_type: suggestion.meal_type,
      message: suggestion.message,
      reason: suggestion.reason,
    },
  );
}

/** Helper de teste / guards: breakfast padrão nunca traz prato de almoço. */
export function mealPlanContainsHeavyDish(suggestion: MealPlanSuggestion): boolean {
  if (suggestion.meal_type !== 'breakfast' && suggestion.meal_type !== 'snack' && suggestion.meal_type !== 'supper') {
    return false;
  }
  return suggestion.foods.some((f) => isHeavyMainDish(f.name));
}
