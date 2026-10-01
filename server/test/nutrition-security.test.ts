import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock('../src/db.js', () => ({ getSupabase: () => db }));

import { Foods } from '../src/repositories/nutrition-repository.js';
import type { FoodRecord } from '../../shared/nutrition/index.js';

function food(owner: string | null, source: 'global' | 'user'): FoodRecord {
  return {
    id: `${source}-${owner ?? 'catalog'}`,
    owner_user_id: owner,
    source,
    name: 'Teste',
    name_fold: 'teste',
    brand: null,
    serving_description: 'porção',
    serving_grams: 100,
    calories: 100,
    protein_g: 1,
    carbs_g: 1,
    fat_g: 1,
    fiber_g: null,
    sodium_mg: null,
    verified: false,
    archived_at: null,
    created_at: '',
    updated_at: '',
    favorited: false,
  };
}

describe('Nutrition A × B visibility boundary', () => {
  afterEach(() => vi.restoreAllMocks());

  it('A can see global and own food, but receives null for B private food', async () => {
    const get = vi.spyOn(Foods, 'get');
    get.mockResolvedValueOnce(food(null, 'global'));
    await expect(Foods.getVisibleToUser('A', 'global')).resolves.toMatchObject({ source: 'global' });
    get.mockResolvedValueOnce(food('A', 'user'));
    await expect(Foods.getVisibleToUser('A', 'own')).resolves.toMatchObject({ owner_user_id: 'A' });
    get.mockResolvedValueOnce(food('B', 'user'));
    await expect(Foods.getVisibleToUser('A', 'private-b')).resolves.toBeNull();
  });

  it('routes every indirect write through the shared visibility boundary', () => {
    const routes = readFileSync(
      fileURLToPath(new URL('../src/routes/nutrition.ts', import.meta.url)),
      'utf8',
    );
    const repository = readFileSync(
      fileURLToPath(new URL('../src/repositories/nutrition-repository.ts', import.meta.url)),
      'utf8',
    );
    expect(routes.match(/Foods\.getVisibleToUser/g)?.length).toBeGreaterThanOrEqual(4);
    expect(repository).toContain(".rpc('write_user_nutrition_recipe'");
    expect(repository).toContain('.or(`source.eq.global,owner_user_id.eq.${userId}`)');
    expect(repository).not.toContain('replaceRecipeItems(');
  });

  it('looks up legacy hyphenated names without widening ownership or archived-food access', async () => {
    const chain = {
      select: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(), or: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
    db.from.mockReturnValue(chain);
    await Foods.visibleByNames('A', ['Batata-doce cozida', 'Grão-de-bico cozido']);
    expect(chain.in).toHaveBeenCalledWith('name_fold', [
      'batata doce cozida', 'batata-doce cozida', 'grao de bico cozido', 'grao-de-bico cozido',
    ]);
    expect(chain.is).toHaveBeenCalledWith('archived_at', null);
    expect(chain.or).toHaveBeenCalledWith('source.eq.global,owner_user_id.eq.A');
  });

  it('keeps weight writes canonical per day and refreshes recorded_at', () => {
    const repository = readFileSync(
      fileURLToPath(new URL('../src/repositories/nutrition-repository.ts', import.meta.url)),
      'utf8',
    );
    expect(repository).toContain("recorded_at: new Date().toISOString()");
    expect(repository).toContain("{ onConflict: 'user_id,day_key' }");
    expect(repository).toContain(".order('day_key', { ascending: true })");
  });
});
