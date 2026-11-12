import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(root, relativePath), 'utf8');
}


describe('lazy route white-screen resilience', () => {
  it('App usa lazyWithRecovery + RouteErrorBoundary + fallback visível', () => {
    const app = readSrc('client/src/App.tsx');
    expect(app).toContain('lazyWithRecovery');
    expect(app).toContain('RouteErrorBoundary');
    expect(app).toContain('<PageLoader />');
    expect(app).not.toMatch(/className="route-fallback"/);
  });

  it('boundary e recovery helpers existem', () => {
    const boundary = readSrc('client/src/components/routing/RouteErrorBoundary.tsx');
    const lazy = readSrc('client/src/lib/lazy-with-recovery.ts');
    expect(boundary).toContain('Não foi possível abrir esta página.');
    expect(boundary).toContain('Tentar novamente');
    expect(boundary).toContain('Ir para o início');
    expect(lazy).toContain('shouldReloadForChunkError');
    expect(lazy).toContain('window.location.reload');
  });
});

describe('training loading + core plan polish', () => {
  it('distingue carga inicial vs refresh e remove copy de espera', () => {
    const page = readSrc('client/src/pages/TrainingPage.tsx');
    expect(page).toContain('holdInitialSkeleton');
    expect(page).toContain("runRecommendLoad('initial')");
    expect(page).toContain("runRecommendLoad('background')");
    expect(page).toContain('Não conseguimos montar seu treino agora.');
    expect(page).not.toContain('Aguardando recomendação de treino');
    expect(page).not.toContain('Ajustar Plano de Core');
    expect(page).not.toContain('Recomendado para hoje');
    const hero = readSrc('client/src/features/training/TodayWorkoutCard.tsx');
    expect(page).toContain('<TodayWorkoutCard');
    expect(hero).toContain('Criar treino');
    expect(hero).toContain('Trocar treino');
    expect(hero).toContain('Começar treino');
    expect(page).not.toContain('Progresso do core');
    expect(page).toContain('core-balance-title');
    expect(page).toContain('CoreJourneySection');
    expect(page).not.toContain('core-progress-title');
    expect(page).toContain("openAbPlan('custom')");
    expect(page).toContain("entryScreen=");
  });

  it('intensidade é lista vertical com variants próprias', () => {
    const css = readSrc('client/src/styles/product-polish.css');
    expect(css).toMatch(/\.builder-level-options\s*\{[^}]*flex-direction:\s*column/s);
    expect(css).toContain('.builder-level-switch--leve.is-active');
    expect(css).toContain('.builder-level-switch--evolyn.is-active');
    expect(css).toContain('.builder-level-switch--custom.is-active');
    expect(css).toContain('@media (hover: hover) and (pointer: fine)');
  });

  it('wizard: entry custom, 5 cards sem Modalidade', () => {
    const wizard = readSrc('client/src/components/training/AbTrainingProfileWizard.tsx');
    expect(wizard).not.toContain('monte-sua-semana.json');
    expect(wizard).toContain("entryScreen?: 'default' | 'custom'");
    expect(wizard).toContain('ab-plan-summary__grid--five');
    expect(wizard).not.toContain('Modalidade');
    expect(wizard).not.toMatch(/PersonStanding/);
  });
});
