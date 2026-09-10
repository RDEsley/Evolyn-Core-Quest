import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  completeWorkingPhase,
  continueAfterSideTransition,
  goBackWorkoutStep,
  INITIAL_WORKOUT_PLAYER_STATE,
  SIDE_TRANSITION_MS,
  shouldPauseWorkoutForGuide,
} from '../../shared/workout-player.js';

const root = resolve(import.meta.dirname, '../..');
const readSrc = (relativePath: string) => readFileSync(resolve(root, relativePath), 'utf8');

describe('progressão bilateral do Player', () => {
  const queue = [
    { sets: 2, laterality: 'per_side' as const },
    { sets: 1, laterality: 'none' as const },
  ];
  it('conclui esquerda, troca de lado e só então avança a série', () => {
    const transition = completeWorkingPhase(INITIAL_WORKOUT_PLAYER_STATE, queue);
    expect(transition).toMatchObject({ setIndex: 0, sideIndex: 0, phase: 'side_transition' });
    const rightReady = continueAfterSideTransition(transition);
    expect(rightReady).toMatchObject({ setIndex: 0, sideIndex: 1, phase: 'ready' });
    expect(completeWorkingPhase({ ...rightReady, phase: 'working' }, queue)).toMatchObject({
      setIndex: 1,
      sideIndex: 0,
      phase: 'resting',
    });
  });

  it('define ~3s como duração da transição visual entre lados', () => {
    expect(SIDE_TRANSITION_MS).toBe(3000);
  });

  it('ignore continueAfterSideTransition fora da fase de troca', () => {
    const ready = { ...INITIAL_WORKOUT_PLAYER_STATE, phase: 'ready' as const };
    expect(continueAfterSideTransition(ready)).toEqual(ready);
  });

  it('não entra em side_transition para laterality none ou alternating', () => {
    expect(
      completeWorkingPhase(INITIAL_WORKOUT_PLAYER_STATE, [{ sets: 2, laterality: 'none' }]),
    ).toMatchObject({ setIndex: 1, sideIndex: 0, phase: 'resting' });
    expect(
      completeWorkingPhase(INITIAL_WORKOUT_PLAYER_STATE, [{ sets: 2, laterality: 'alternating' }]),
    ).toMatchObject({ setIndex: 1, sideIndex: 0, phase: 'resting' });
  });

  it('volta por lado, série e exercício sem misturar índices', () => {
    expect(
      goBackWorkoutStep({ exerciseIndex: 0, setIndex: 1, sideIndex: 0, phase: 'working' }, queue),
    ).toMatchObject({ exerciseIndex: 0, setIndex: 0 });
    expect(
      goBackWorkoutStep({ exerciseIndex: 1, setIndex: 0, sideIndex: 0, phase: 'ready' }, queue),
    ).toMatchObject({ exerciseIndex: 0, setIndex: 1, sideIndex: 1 });
  });

  it('pausa somente cronômetros ativos ao abrir o guia', () => {
    expect(shouldPauseWorkoutForGuide('working', 'tempo', false)).toBe(true);
    expect(shouldPauseWorkoutForGuide('resting', 'reps', false)).toBe(true);
    expect(shouldPauseWorkoutForGuide('working', 'reps', false)).toBe(false);
    expect(shouldPauseWorkoutForGuide('ready', 'tempo', false)).toBe(false);
    expect(shouldPauseWorkoutForGuide('working', 'tempo', true)).toBe(false);
  });
});

describe('Player: troca de lado sem TTS', () => {
  it('remove SpeechSynthesis e usa SFX do pack + overlay visual', () => {
    const player = readSrc('client/src/pages/PlayerPage.tsx');
    const engine = readSrc('client/src/lib/sounds/engine.ts');

    expect(player).not.toMatch(/SpeechSynthesisUtterance|speechSynthesis/);
    expect(player).toContain('playSideChange');
    expect(player).toContain('SIDE_TRANSITION_MS');
    expect(player).toContain('Troque de lado');
    expect(player).toContain('Prepare-se para o lado direito');
    expect(player).toMatch(/role="status"/);

    expect(engine).toContain('export function playSideChange');
    expect(engine).toContain('getPack().restEnd');
    expect(engine).not.toMatch(/speechSynthesis|SpeechSynthesis/);
  });
});
