import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(import.meta.dirname, '../..');
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');
const migration = read('supabase/migrations/20260929150000_myplant_phrase_slots_atomic.sql');
const service = read('server/src/services/myplant.ts');
const route = read('server/src/routes/plant.ts');

describe('MyPlant phrase slot purchases', () => {
  it('defines the approved price schedule in the server-side catalog', () => {
    for (const row of [
      "(6, 'leaves', 5000)",
      "(7, 'leaves', 7000)",
      "(8, 'leaves', 9000)",
      "(9, 'leaves', 11000)",
      "(10, 'leaves', 13000)",
      "(11, 'golden_leaves', 100)",
      "(12, 'golden_leaves', 100)",
      "(13, 'golden_leaves', 100)",
      "(14, 'golden_leaves', 100)",
      "(15, 'golden_leaves', 100)",
    ]) expect(migration).toContain(row);
  });

  it('debits currency, advances capacity and records idempotency in one locked RPC', () => {
    expect(migration).toContain('pg_advisory_xact_lock');
    expect(migration).toContain('where id = p_user_id for update');
    expect(migration).toContain('where user_id = p_user_id for update');
    expect(migration).toContain('primary key (user_id, idempotency_key)');
    expect(migration).toContain('unique (user_id, slot)');
    expect(migration).toContain('insert into public.plant_phrase_slot_purchases');
    expect(migration).toContain('update public.profiles set gems = v_balance');
    expect(migration).toContain("'{moedas}'");
    expect(migration).not.toMatch(/\b(drop|truncate)\s+(table|column)\b/i);
  });

  it('keeps purchase tables and RPC unavailable to browser roles', () => {
    expect(migration).toContain('alter table public.plant_phrase_slot_prices enable row level security');
    expect(migration).toContain('alter table public.plant_phrase_slot_purchases enable row level security');
    expect(migration).toContain('from public, anon, authenticated');
    expect(migration).toContain('to service_role');
  });

  it('loads prices from the database and does not accept price or currency from the client', () => {
    expect(service).toContain(".from('plant_phrase_slot_prices')");
    expect(service).toContain("rpc('purchase_myplant_phrase_slot_atomic'");
    expect(route).toContain("plantRouter.post('/phrase-slots/purchase'");
    expect(route).toContain('readIdempotencyKey(req)');
    expect(route).toContain('purchaseMyPlantPhraseSlot(req.userId!, idempotencyKey)');
  });

  it('bounds phrase writes by the capacity stored for the user', () => {
    expect(service).toContain(".select('custom_phrase_capacity')");
    expect(service).toContain('phrases.length > capacity');
    expect(migration).toContain('jsonb_array_length(custom_phrases) <= custom_phrase_capacity');
  });
});
