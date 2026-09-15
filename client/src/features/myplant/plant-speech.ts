import type { PlantStage } from '@shared/myplant';
import { PLANT_STAGES } from '@shared/myplant';

/** Frases curtas (≤20 chars) da plantinha a partir do estágio D3. */
export const PLANT_DEFAULT_SPEECH_LINES = [
  'Aí sim, água!',
  'Ohh sede da gota!',
  'Glub glub!',
  'Mais um gole!',
  'Refrescante, Uff!',
  'Água premium!',
  'Ebaa!',
  'Aí sim, continua!',
  'Hidratadíssima!',
  'Tô brilhando!',
  'Vou me afogar, aah!',
  'Um gole de cada vez!',
  'Chuva? Ebaa!',
  'Mais, chefia!',
  'Amo gosto de terra!',
] as const;

export const PLANT_SPEECH_MAX_CHARS = 20;
export const PLANT_SPEECH_MAX_LINES = 15;
export const PLANT_SPEECH_VISIBLE_MS = 5_000;
export const PLANT_SPEECH_UNLOCK_STAGE: PlantStage = 'd3';

const STORAGE_KEY = 'evolyn:myplant-speech-lines:v2';

export function canPlantSpeak(stage: PlantStage): boolean {
  return PLANT_STAGES.indexOf(stage) >= PLANT_STAGES.indexOf(PLANT_SPEECH_UNLOCK_STAGE);
}

export function assertPlantSpeechLine(line: string): string {
  const trimmed = line.trim();
  if (trimmed.length === 0 || trimmed.length > PLANT_SPEECH_MAX_CHARS) {
    throw new Error(`Frase inválida (1–${PLANT_SPEECH_MAX_CHARS} caracteres).`);
  }
  return trimmed;
}

function sanitizeLines(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...PLANT_DEFAULT_SPEECH_LINES];
  const cleaned = raw
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter((item) => item.length > 0 && item.length <= PLANT_SPEECH_MAX_CHARS)
    .slice(0, PLANT_SPEECH_MAX_LINES);
  return cleaned.length > 0 ? cleaned : [...PLANT_DEFAULT_SPEECH_LINES];
}

/** Carrega falas editáveis (máx. 15). Sem criação de slots extras — só as existentes. */
export function loadPlantSpeechLines(): string[] {
  if (typeof window === 'undefined') return [...PLANT_DEFAULT_SPEECH_LINES];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...PLANT_DEFAULT_SPEECH_LINES];
    return sanitizeLines(JSON.parse(raw) as unknown);
  } catch {
    return [...PLANT_DEFAULT_SPEECH_LINES];
  }
}

export function savePlantSpeechLines(lines: string[]): string[] {
  const next = sanitizeLines(lines).slice(0, PLANT_SPEECH_MAX_LINES);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

/** Atualiza uma fala existente por índice (não cria slots novos). */
export function updatePlantSpeechLine(index: number, line: string, current = loadPlantSpeechLines()): string[] {
  if (index < 0 || index >= current.length || current.length > PLANT_SPEECH_MAX_LINES) {
    throw new Error('Só é possível editar falas existentes.');
  }
  const next = [...current];
  next[index] = assertPlantSpeechLine(line);
  return savePlantSpeechLines(next);
}

/** Escolhe uma frase diferente da última, quando possível. */
export function pickPlantSpeechLine(previous?: string | null, lines = loadPlantSpeechLines()): string {
  const pool = lines.filter((line) => line !== previous);
  const choices = pool.length > 0 ? pool : lines.length > 0 ? lines : [...PLANT_DEFAULT_SPEECH_LINES];
  return choices[Math.floor(Math.random() * choices.length)]!;
}
