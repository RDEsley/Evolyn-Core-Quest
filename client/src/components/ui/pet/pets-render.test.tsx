import { act, fireEvent, render } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PET_IDS } from '@shared/pets';
import { emitPetEvent, setPetCondition } from '@/lib/pet-store';
import { Broto } from '../Broto';
import { PetArt, buildPetLayers } from '../PetArt';
import { PET_MOTION, PREMIUM_PETS, type BrotoMood } from '../pet-moods';
import { loadPremiumArt } from './premium-registry';

const MOODS: BrotoMood[] = ['happy', 'wink', 'party', 'sleepy', 'worried', 'yawn', 'angry', 'surprised', 'love', 'laugh', 'shy', 'proud', 'dizzy', 'sad', 'bliss'];

beforeAll(async () => {
  await loadPremiumArt();
});

afterEach(() => {
  vi.useRealTimers();
  setPetCondition('ok');
});

describe('desenho dos pets', () => {
  it('todo pet desenha em todo humor, cena e com o violino tocando', () => {
    for (const pet of PET_IDS) {
      expect(PET_MOTION[pet], pet).toBeDefined();
      for (const mood of MOODS) {
        const html = renderToStaticMarkup(<svg><PetArt pet={pet} mood={mood} uid={`t${pet}${mood}`} /></svg>);
        expect(html, `${pet}/${mood}`).toMatch(/<(path|rect)/);
      }
      for (const scene of ['routine', 'training', 'nutrition'] as const) {
        expect(() => renderToStaticMarkup(<svg><PetArt pet={pet} scene={scene} uid="s" /></svg>)).not.toThrow();
      }
    }
  });

  it('camadas com nomes únicos e ponto de giro dentro do desenho', () => {
    for (const pet of PET_IDS) {
      const build = buildPetLayers({ pet, mood: 'happy', accessory: 'none', blink: false, gaze: 0, play: 'vivace' });
      const keys = build.layers.map((layer) => layer.key);
      expect(new Set(keys).size, pet).toBe(keys.length);
      for (const layer of build.layers) {
        if (!layer.origin) continue;
        expect(layer.origin[0], `${pet}/${layer.key}`).toBeGreaterThanOrEqual(0);
        expect(layer.origin[0], `${pet}/${layer.key}`).toBeLessThanOrEqual(120);
        expect(layer.origin[1], `${pet}/${layer.key}`).toBeLessThanOrEqual(132);
      }
    }
  });

  it('os pagos têm desenho próprio, mais detalhado que o rascunho', () => {
    for (const pet of PREMIUM_PETS) {
      const build = buildPetLayers({ pet, mood: 'happy', accessory: 'none', blink: false, gaze: 0, play: 'off' });
      expect(build.layers.length, pet).toBeGreaterThanOrEqual(7);
    }
    const violin = buildPetLayers({ pet: 'violinista', mood: 'bliss', accessory: 'none', blink: false, gaze: 0, play: 'vivace' });
    expect(violin.layers.map((layer) => layer.anim)).toEqual(expect.arrayContaining(['violin', 'bow', 'finger-a', 'finger-b', 'notes']));
  });
});

describe('Broto animado', () => {
  it('cada camada é um svg próprio (movimento no compositor)', () => {
    const { container } = render(<Broto pet="violinista" />);
    const root = container.querySelector('.broto')!;
    expect(root).toHaveClass('broto--live');
    expect(root.querySelectorAll('svg.broto__layer').length).toBeGreaterThan(5);
    expect(root.querySelector('.broto__rig .broto__layer--bow')).toBeInTheDocument();
  });

  it('com "reduzir movimento" vira um desenho só, parado', () => {
    const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({ matches: query.includes('reduce'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }) as unknown as MediaQueryList,
    );
    const { container } = render(<Broto pet="luminho" companion />);
    expect(container.querySelector('.broto')).not.toHaveClass('broto--live');
    expect(container.querySelectorAll('.broto > svg')).toHaveLength(1);
    matchMedia.mockRestore();
  });

  it('o pet da pessoa fica triste e cansado; outros pets não', () => {
    const { container, rerender } = render(<Broto pet="classico" companion />);
    const root = () => container.querySelector('.broto')!;
    act(() => setPetCondition('sad'));
    expect(root()).toHaveAttribute('data-state', 'sad');
    act(() => setPetCondition('tired'));
    expect(root()).toHaveAttribute('data-state', 'tired');
    rerender(<Broto pet="classico" />);
    expect(root()).toHaveAttribute('data-state', 'idle');
  });

  it('toque reage e volta ao repouso; o terceiro toque num pago faz a assinatura', () => {
    vi.useFakeTimers();
    const { container } = render(<Broto pet="violinista" interactive idle={false} />);
    const root = container.querySelector('.broto')!;
    fireEvent.click(root);
    expect(root).toHaveAttribute('data-action', 'tap');
    act(() => vi.advanceTimersByTime(800));
    expect(root).not.toHaveAttribute('data-action');
    fireEvent.click(root);
    act(() => vi.advanceTimersByTime(800));
    fireEvent.click(root);
    expect(root).toHaveAttribute('data-action', 'signature');
    expect(root).toHaveAttribute('data-play', 'vivace');
    expect(root.querySelector('.broto__burst--notes')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(5300));
    expect(root).not.toHaveAttribute('data-action');
  });

  it('comemora as conquistas do app e o evento tira a tristeza', () => {
    vi.useFakeTimers();
    const { container } = render(<Broto pet="companheiro" companion idle={false} />);
    const root = container.querySelector('.broto')!;
    act(() => setPetCondition('sad'));
    act(() => emitPetEvent('celebrate'));
    expect(root).toHaveAttribute('data-action', 'celebrate');
    expect(root).toHaveAttribute('data-state', 'idle');
    expect(root.querySelector('.broto__burst--confetti')).toBeInTheDocument();
  });

  it('marco num pet pago vira a apresentação dele', () => {
    const { container } = render(<Broto pet="espirito" reacts idle={false} />);
    act(() => emitPetEvent('milestone'));
    expect(container.querySelector('.broto')).toHaveAttribute('data-action', 'signature');
  });
});
