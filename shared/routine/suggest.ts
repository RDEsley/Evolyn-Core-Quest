import type { RoutineBlockKind, RoutineTone } from './types.js';

/** Ícones disponíveis para blocos (nomes do lucide em kebab-case). */
export const ROUTINE_ICONS = [
  'circle-check', 'footprints', 'dumbbell', 'bike', 'briefcase', 'laptop', 'book-open', 'graduation-cap',
  'languages', 'brain', 'coffee', 'utensils', 'apple', 'droplet', 'pill', 'bed-double', 'moon', 'sun',
  'sparkles', 'heart', 'hand-heart', 'music', 'gamepad-2', 'tv', 'shopping-cart', 'house', 'car',
  'baby', 'dog', 'phone', 'users', 'pen-line', 'flower-2', 'church', 'shower-head', 'wallet', 'bell',
] as const;

export type RoutineIcon = (typeof ROUTINE_ICONS)[number];

interface Rule {
  words: string[];
  icon: RoutineIcon;
  tone: RoutineTone;
  kind?: RoutineBlockKind;
  duration?: number;
}

const RULES: Rule[] = [
  { words: ['corr', 'caminh', 'cooper'], icon: 'footprints', tone: 'treino', duration: 30 },
  { words: ['trein', 'academ', 'muscula', 'abdom', 'exercic', 'malhar'], icon: 'dumbbell', tone: 'treino', duration: 45 },
  { words: ['pedal', 'bike', 'bicicl'], icon: 'bike', tone: 'treino', duration: 45 },
  { words: ['acabou o trab', 'fim do trab', 'sair do trab', 'fim do expediente'], icon: 'briefcase', tone: 'rotina', kind: 'notice' },
  { words: ['trabalh', 'expedient', 'reuni', 'servi'], icon: 'briefcase', tone: 'rotina', kind: 'notice', duration: 240 },
  { words: ['program', 'codar', 'projeto', 'computador'], icon: 'laptop', tone: 'rotina', duration: 60 },
  { words: ['japon', 'ingl', 'espanh', 'idioma', 'franc', 'corean', 'alem'], icon: 'languages', tone: 'xp', duration: 60 },
  { words: ['estud', 'aula', 'faculdade', 'escola', 'curso', 'prova'], icon: 'graduation-cap', tone: 'xp', duration: 60 },
  { words: ['ler', 'leitura', 'livro'], icon: 'book-open', tone: 'xp', duration: 30 },
  { words: ['medit', 'respir', 'mindful'], icon: 'brain', tone: 'lilas', duration: 15 },
  { words: ['orar', 'oração', 'oracao', 'reza', 'devocion', 'biblia', 'bíblia', 'culto', 'missa', 'igreja'], icon: 'hand-heart', tone: 'lilas', duration: 15 },
  { words: ['caf', 'lanche'], icon: 'coffee', tone: 'alimentacao', duration: 20 },
  { words: ['almo', 'jant', 'refei', 'comer', 'cozinh'], icon: 'utensils', tone: 'alimentacao', duration: 45 },
  { words: ['água', 'agua', 'hidrat', 'beber'], icon: 'droplet', tone: 'rotina', duration: 5 },
  { words: ['remédio', 'remedio', 'vitamina', 'medica', 'suplement'], icon: 'pill', tone: 'social', duration: 5 },
  { words: ['dormir', 'sono', 'deitar', 'cama'], icon: 'bed-double', tone: 'lilas', duration: 30 },
  { words: ['descans', 'pausa', 'cochil', 'relax'], icon: 'coffee', tone: 'lilas', kind: 'notice', duration: 60 },
  { words: ['acordar', 'despert', 'levantar'], icon: 'sun', tone: 'xp', kind: 'notice', duration: 15 },
  { words: ['banho', 'skincare', 'higien', 'escovar'], icon: 'shower-head', tone: 'rotina', duration: 20 },
  { words: ['along', 'yoga', 'pilates'], icon: 'heart', tone: 'treino', duration: 15 },
  { words: ['music', 'violão', 'violao', 'piano', 'guitarra', 'cantar'], icon: 'music', tone: 'social', duration: 30 },
  { words: ['jog', 'game', 'videogame'], icon: 'gamepad-2', tone: 'social', duration: 60 },
  { words: ['limp', 'arrum', 'faxin', 'lavar', 'organiz', 'casa'], icon: 'house', tone: 'brand', duration: 30 },
  { words: ['compra', 'mercado', 'feira'], icon: 'shopping-cart', tone: 'brand', duration: 45 },
  { words: ['dirig', 'trânsito', 'transito', 'carro', 'ônibus', 'onibus', 'metr'], icon: 'car', tone: 'rotina', kind: 'notice', duration: 30 },
  { words: ['filho', 'criança', 'crianca', 'escola das'], icon: 'baby', tone: 'social', duration: 30 },
  { words: ['cachorr', 'pet', 'gato', 'passear com'], icon: 'dog', tone: 'brand', duration: 20 },
  { words: ['ligar', 'ligação', 'ligacao', 'mãe', 'mae', 'pai', 'família', 'familia', 'amigo'], icon: 'users', tone: 'social', duration: 30 },
  { words: ['diário', 'diario', 'escrever', 'journal'], icon: 'pen-line', tone: 'xp', duration: 15 },
  { words: ['plant', 'jardim', 'regar'], icon: 'flower-2', tone: 'brand', duration: 10 },
  { words: ['conta', 'finan', 'pagar', 'boleto'], icon: 'wallet', tone: 'dourada', duration: 20 },
  { words: ['tv', 'série', 'serie', 'filme', 'netflix'], icon: 'tv', tone: 'lilas', duration: 60 },
];

function fold(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

export interface RoutineSuggestion {
  icon: RoutineIcon;
  tone: RoutineTone;
  kind: RoutineBlockKind;
  duration_min: number;
}

/** Sugere ícone, cor, tipo e duração enquanto o nome é digitado. */
export function suggestForTitle(title: string): RoutineSuggestion | null {
  const folded = fold(title.trim());
  if (folded.length < 2) return null;
  for (const rule of RULES) {
    const hit = rule.words.some((word) => {
      const w = fold(word);
      // Palavras curtas só valem no começo de uma palavra ("ler" não casa com "alergia").
      return w.length < 4 ? new RegExp(`(^|[^a-z])${w}`).test(folded) : folded.includes(w);
    });
    if (hit) {
      return { icon: rule.icon, tone: rule.tone, kind: rule.kind ?? 'task', duration_min: rule.duration ?? 30 };
    }
  }
  return null;
}
