import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createGardenDatabase } from "./helpers/garden-database.js";
import { GARDEN_CATALOG } from "../../shared/myplant-catalog.js";

describe("garden collection PostgreSQL transactions", () => {
  let db: PGlite;
  const user = "10000000-0000-4000-8000-000000000001";
  let starter: string;
  let oak: string;
  const key = () => crypto.randomUUID();
  async function scalar<T>(sql: string, params: unknown[] = []): Promise<T> {
    const result = await db.query<{ value: T }>(sql, params);
    return result.rows[0]!.value;
  }
  const today = "(now() at time zone 'America/Sao_Paulo')::date";
  beforeAll(async () => {
    db = await createGardenDatabase();
    await db.exec("update public.plant_collection_config set enabled=true;");
    await db.query("insert into public.profiles(id) values($1)", [user]);
    starter = await scalar<string>(
      "select public.ensure_myplant_initialized_atomic($1) value",
      [user],
    );
  }, 30000);
  afterAll(async () => {
    await db?.close();
  });

  it("matches all species and cosmetic catalog prices", async () => {
    const rows = (
      await db.query<{ item_id: string; price: number }>(
        "select item_id,price from public.plant_collection_catalog",
      )
    ).rows;
    expect(rows).toHaveLength(GARDEN_CATALOG.length);
    for (const item of GARDEN_CATALOG)
      expect(rows.find((row) => row.item_id === item.id)?.price).toBe(
        item.price,
      );
  });
  it("purchases one inactive species once; retries never debit again", async () => {
    const request = key();
    const result = await scalar<{ rewards: Array<{ plant_id: string }> }>(
      "select public.purchase_garden_item_atomic($1,$2,$3) value",
      [user, "oak_01", request],
    );
    oak = result.rewards[0]!.plant_id;
    expect(
      await scalar(
        "select public.purchase_garden_item_atomic($1,$2,$3)->>'status' value",
        [user, "oak_01", request],
      ),
    ).toBe("already_applied");
    expect(
      await scalar(
        "select (cosmeticos->>'moedas')::int value from public.profiles where id=$1",
        [user],
      ),
    ).toBe(98200);
    expect(
      await scalar(
        "select equipped value from public.user_plants where id=$1",
        [oak],
      ),
    ).toBe(false);
    await expect(
      scalar("select public.purchase_garden_item_atomic($1,$2,$3) value", [
        user,
        "oak_01",
        key(),
      ]),
    ).rejects.toThrow(/already_owned/u);
  });
  it("binds care, blocks switching until 80%, and completes mature care independently", async () => {
    await scalar(
      `select public.water_myplant_v2_atomic($1,${today},250,$2,$3,0) value`,
      [user, key(), starter],
    );
    await expect(
      scalar(
        "select public.activate_myplant_species_atomic($1,$2,0,$3) value",
        [user, oak, key()],
      ),
    ).rejects.toThrow(/daily_care_incomplete/u);
    for (let index = 0; index < 6; index++)
      await scalar(
        `select public.water_myplant_v2_atomic($1,${today},250,$2,$3,0) value`,
        [user, key(), starter],
      );
    expect(
      await scalar(
        "select growth_day value from public.user_plants where id=$1",
        [starter],
      ),
    ).toBe(1);
    await scalar(
      "select public.activate_myplant_species_atomic($1,$2,0,$3) value",
      [user, oak, key()],
    );
    const request = key();
    await scalar(
      `select public.water_myplant_v2_atomic($1,${today},250,$2,$3,1) value`,
      [user, request, oak],
    );
    expect(
      await scalar(
        "select growth_day value from public.user_plants where id=$1",
        [oak],
      ),
    ).toBe(0);
    expect(
      await scalar(
        "select total_water_ml::int value from public.user_plants where id=$1",
        [oak],
      ),
    ).toBe(0);
    expect(
      await scalar(
        "select total_water_ml::int value from public.user_plants where id=$1",
        [starter],
      ),
    ).toBe(2000);
    expect(
      await scalar(
        `select public.water_myplant_v2_atomic($1,${today},250,$2,$3,1)->>'status' value`,
        [user, request, oak],
      ),
    ).toBe("already_applied");
    await expect(
      scalar(
        `select public.water_myplant_v2_atomic($1,${today},250,$2,$3,1) value`,
        [user, key(), oak],
      ),
    ).rejects.toThrow(/daily_water_complete/u);
  });
  it("rejects stale selection and legacy writes after a switch", async () => {
    await expect(
      scalar(
        `select public.water_myplant_v2_atomic($1,${today},250,$2,$3,0) value`,
        [user, key(), starter],
      ),
    ).rejects.toThrow(/plant_selection_changed/u);
    await expect(
      scalar(`select public.water_myplant_atomic($1,${today},250,$2) value`, [
        user,
        key(),
      ]),
    ).rejects.toThrow(/client_update_required/u);
  });
  it("freezes stored time and avoids inactive production backpay", async () => {
    await db.query(
      "update public.plant_passive_wallet set last_generation_at=now()-interval '20 days' where user_plant_id=$1",
      [starter],
    );
    const oldTime = await scalar<string>(
      "select active_seconds_total::text value from public.user_plants where id=$1",
      [starter],
    );
    await scalar(`select public.myplant_home_atomic($1,${today}) value`, [
      user,
    ]);
    expect(
      await scalar(
        "select active_seconds_total::text value from public.user_plants where id=$1",
        [starter],
      ),
    ).toBe(oldTime);
    await scalar(
      "select public.activate_myplant_species_atomic($1,$2,1,$3) value",
      [user, starter, key()],
    );
    expect(
      await scalar(
        "select count(*)::int value from public.plant_pending_leaves where user_plant_id=$1",
        [starter],
      ),
    ).toBeLessThan(5);
  });
  it("preserves gifted contents and reserves a new species until opening", async () => {
    await db.query("update public.user_plants set growth_day=30 where id=$1", [
      starter,
    ]);
    const gift = await scalar<{ gift: { id: string } }>(
      `select public.claim_myplant_growth_v2_atomic($1,${today},30,$2,$3) value`,
      [user, key(), starter],
    );
    const id = gift.gift.id;
    const reserved = await scalar<string>(
      "select item_id value from public.plant_collection_reservations where gift_id=$1",
      [id],
    );
    expect(reserved).not.toBe("sprout_01");
    expect(reserved).not.toBe("oak_01");
    const request = key();
    const first = await scalar<{
      rewards: Array<{ type: string; plant_id?: string }>;
    }>(`select public.claim_myplant_gift_atomic($1,${today},$2,$3) value`, [
      user,
      id,
      request,
    ]);
    expect(first.rewards.some((item) => item.type === "plant_species")).toBe(
      true,
    );
    const second = await scalar<{ rewards: unknown[]; status: string }>(
      `select public.claim_myplant_gift_atomic($1,${today},$2,$3) value`,
      [user, id, request],
    );
    expect(second.status).toBe("already_claimed");
    expect(second.rewards).toEqual(first.rewards);
    expect(
      await scalar(
        "select count(*)::int value from public.plant_collection_reservations where gift_id=$1",
        [id],
      ),
    ).toBe(0);
  });
  it("has no public grants on garden tables and RPCs", async () => {
    expect(
      await scalar(
        "select count(*)::int value from information_schema.role_table_grants where table_name like 'plant_collection_%' and grantee in ('anon','authenticated')",
      ),
    ).toBe(0);
    expect(
      await scalar(
        "select has_function_privilege('anon','public.purchase_garden_item_atomic(uuid,text,uuid)','EXECUTE') value",
      ),
    ).toBe(false);
  });
  async function fresh() {
    const id = crypto.randomUUID();
    await db.query("insert into public.profiles(id) values($1)", [id]);
    const tree = await scalar<string>(
      "select public.ensure_myplant_initialized_atomic($1) value",
      [id],
    );
    return { id, tree };
  }
  it("captures the goal at first watering and starts a fresh ledger after midnight", async () => {
    const { id, tree } = await fresh();
    await scalar(
      `select public.water_myplant_v2_atomic($1,${today},250,$2,$3,0) value`,
      [id, key(), tree],
    );
    await db.query(
      "update public.user_plant_settings set daily_water_goal_ml=250 where user_id=$1",
      [id],
    );
    expect(
      await scalar(
        `select public.myplant_home_atomic($1,${today})->'today'->>'goal_ml' value`,
        [id],
      ),
    ).toBe("2000");
    await db.query(
      `update public.plant_account_care_days set day_key=${today}-1 where user_id=$1`,
      [id],
    );
    await scalar(
      `select public.water_myplant_v2_atomic($1,${today},250,$2,$3,0) value`,
      [id, key(), tree],
    );
    expect(
      await scalar(
        `select goal_ml value from public.plant_account_care_days where user_id=$1 and day_key=${today}`,
        [id],
      ),
    ).toBe(250);
    expect(
      await scalar(
        "select growth_day value from public.user_plants where id=$1",
        [tree],
      ),
    ).toBe(1);
  });
  it("permits switching after mature care without awarding a 31st growth day", async () => {
    const { id, tree } = await fresh();
    await db.query("update public.user_plants set growth_day=30 where id=$1", [
      tree,
    ]);
    await db.query(
      "update public.user_plant_settings set daily_water_goal_ml=250 where user_id=$1",
      [id],
    );
    await scalar(
      `select public.water_myplant_v2_atomic($1,${today},250,$2,$3,0) value`,
      [id, key(), tree],
    );
    expect(
      await scalar(
        "select growth_day value from public.user_plants where id=$1",
        [tree],
      ),
    ).toBe(30);
    expect(
      await scalar(
        `select public.myplant_home_atomic($1,${today})->>'can_switch' value`,
        [id],
      ),
    ).toBe("true");
    expect(
      await scalar(
        "select care_completed and not growth_increment_awarded value from public.plant_account_care_days where user_id=$1",
        [id],
      ),
    ).toBe(true);
  });
  it("rolls back insufficient funds and rejects changed idempotency input", async () => {
    const { id } = await fresh();
    await db.query(
      "update public.profiles set cosmeticos=jsonb_set(cosmeticos,'{moedas}','1') where id=$1",
      [id],
    );
    await expect(
      scalar("select public.purchase_garden_item_atomic($1,$2,$3) value", [
        id,
        "aurora_01",
        key(),
      ]),
    ).rejects.toThrow(/insufficient_balance/u);
    expect(
      await scalar(
        "select count(*)::int value from public.user_plants where user_id=$1",
        [id],
      ),
    ).toBe(1);
    expect(
      await scalar(
        "select count(*)::int value from public.plant_collection_operations where user_id=$1",
        [id],
      ),
    ).toBe(0);
    const request = key();
    await scalar("select public.purchase_garden_item_atomic($1,$2,$3) value", [
      user,
      "myplant_leaves_red",
      request,
    ]);
    await expect(
      scalar("select public.purchase_garden_item_atomic($1,$2,$3) value", [
        user,
        "myplant_ground_moss",
        request,
      ]),
    ).rejects.toThrow(/idempotency_payload_changed/u);
  });
  it("keeps six stable floor slots and promotes the oldest overflow gift", async () => {
    const { id, tree } = await fresh();
    const giftIds: string[] = [];
    for (let i = 0; i < 8; i++)
      giftIds.push(
        await scalar<string>(
          `insert into public.plant_gifts(user_id,user_plant_id,source_kind,gift_kind,source_key,reward_payload,create_idempotency_key) values($1,$2,'watering','watering',$3,'{"leaves":123,"golden_leaves":0}',$4) returning id value`,
          [id, tree, String(i), key()],
        ),
      );
    expect(
      await scalar(
        "select count(distinct ground_slot)::int value from public.plant_gifts where user_id=$1 and ground_slot is not null",
        [id],
      ),
    ).toBe(6);
    for (let index = 0; index < giftIds.length; index++) await db.query("update public.plant_gifts set created_at=now()-interval '1 hour'+$2::int*interval '1 second' where id=$1", [giftIds[index], index]);
    const initialSlot = await scalar<number>(
      "select ground_slot value from public.plant_gifts where id=$1",
      [giftIds[0]],
    );
    const first = await scalar<{ rewards: unknown[] }>(
      `select public.claim_myplant_gift_atomic($1,${today},$2,$3) value`,
      [id, giftIds[0], key()],
    );
    expect(first.rewards).toEqual([{ type: "leaves", amount: 123 }]);
    expect(
      await scalar(
        "select ground_slot value from public.plant_gifts where id=$1",
        [giftIds[6]],
      ),
    ).toBe(initialSlot);
    expect(
      await scalar(
        "select ground_slot value from public.plant_gifts where id=$1",
        [giftIds[7]],
      ),
    ).toBeNull();
  });
  it("compensates a reserved item bought before opening using its saved price", async () => {
    const { id, tree } = await fresh();
    await db.query("update public.user_plants set growth_day=30 where id=$1", [
      tree,
    ]);
    const gift = await scalar<{ gift: { id: string } }>(
      `select public.claim_myplant_growth_v2_atomic($1,${today},30,$2,$3) value`,
      [id, key(), tree],
    );
    const payload = await scalar<
      Array<{ item_id: string; compensation: number }>
    >(
      "select reward_payload->'bonus_rewards' value from public.plant_gifts where id=$1",
      [gift.gift.id],
    );
    await scalar("select public.purchase_garden_item_atomic($1,$2,$3) value", [
      id,
      payload[0]!.item_id,
      key(),
    ]);
    const opened = await scalar<{
      rewards: Array<{ compensated?: boolean; amount: number }>;
    }>(`select public.claim_myplant_gift_atomic($1,${today},$2,$3) value`, [
      id,
      gift.gift.id,
      key(),
    ]);
    expect(opened.rewards.find((reward) => reward.compensated)?.amount).toBe(
      payload[0]!.compensation,
    );
    expect(
      await scalar(
        "select count(*)::int value from public.user_plants where user_id=$1",
        [id],
      ),
    ).toBe(2);
  });
  it("has 30 versioned days per species and preserves the original starter rewards", async () => {
    expect(
      await scalar(
        "select count(*)::int value from public.plant_species_reward_tracks where track_version=2",
      ),
    ).toBe(210);
    expect(
      await scalar(
        `select count(*)::int value from public.plant_species_reward_tracks t join public.plant_species s on s.id=t.species_id join public.plant_growth_rewards r on r.reward_day=t.reward_day where s.slug='sprout_01' and t.track_version=1 and (t.leaves<>r.leaves or t.golden_leaves<>r.golden_leaves)`,
      ),
    ).toBe(0);
  });
  it("disables new rolls and acquisitions when the rollout flag is off", async () => {
    const { id } = await fresh();
    await db.exec("update public.plant_collection_config set enabled=false");
    expect(
      await scalar("select public.garden_roll_bonus($1,'day30') value", [id]),
    ).toEqual([]);
    await expect(
      scalar("select public.purchase_garden_item_atomic($1,$2,$3) value", [
        id,
        "oak_01",
        key(),
      ]),
    ).rejects.toThrow(/garden_collection_unavailable/u);
    await db.exec("update public.plant_collection_config set enabled=true");
  });
  it('keeps boost quotas global and replays harvest receipts after switching', async () => {
    const { id, tree } = await fresh();
    const bought = await scalar<{ rewards: Array<{ plant_id: string }> }>('select public.purchase_garden_item_atomic($1,$2,$3) value', [id,'oak_01',key()]);
    const other = bought.rewards[0]!.plant_id;
    const boostKey = key();
    const boost = await scalar<{ status: string; multiplier: number }>("select public.activate_myplant_boost_v2_atomic($1,'free',$2,$3,0) value", [id,boostKey,tree]);
    expect(boost.status).toBe('activated'); expect(boost.multiplier).toBe(2);
    const leaf = await scalar<string>("insert into public.plant_pending_leaves(user_id,user_plant_id,tone) values($1,$2,'common') returning id value", [id,tree]);
    const harvestKey = key();
    const receipt = await scalar<{ leaves: number }>(`select public.harvest_myplant_pending_leaves_v2_atomic($1,${today},$2::uuid[],$3,$4,0) value`, [id,[leaf],harvestKey,tree]);
    expect(receipt.leaves).toBe(1);
    await scalar('select public.activate_myplant_species_atomic($1,$2,0,$3) value', [id,other,key()]);
    expect(await scalar('select free_used and user_plant_id=$2 value from public.plant_boost_state where user_id=$1', [id,other])).toBe(true);
    const retry = await scalar<{ status: string; leaves: number }>(`select public.harvest_myplant_pending_leaves_v2_atomic($1,${today},$2::uuid[],$3,$4,0) value`, [id,[leaf],harvestKey,tree]);
    expect(retry.status).toBe('already_claimed'); expect(retry.leaves).toBe(1);
    expect(await scalar("select public.activate_myplant_boost_v2_atomic($1,'free',$2,$3,0)->>'status' value", [id,boostKey,tree])).toBe('already_applied');
    await expect(scalar(`select public.harvest_myplant_pending_leaves_v2_atomic($1,${today},$2::uuid[],$3,$4,0) value`, [id,[leaf],key(),tree])).rejects.toThrow(/plant_selection_changed/u);
  });
  it('materializes each species rate and retains the 100-leaf floor capacity', async () => {
    for (const species of GARDEN_CATALOG.filter(item => item.category === 'species')) {
      const { id, tree } = await fresh();
      await db.query('update public.user_plants set species_id=(select id from public.plant_species where slug=$2) where id=$1', [tree, species.id]);
      await scalar(`select public.myplant_home_atomic($1,${today}) value`, [id]);
      await db.query("update public.plant_passive_wallet set last_generation_at=now()-interval '6 hours',accrued_leaves=0 where user_plant_id=$1", [tree]);
      await scalar(`select public.myplant_home_atomic($1,${today}) value`, [id]);
      expect(await scalar('select count(*)::int value from public.plant_pending_leaves where user_plant_id=$1', [tree])).toBe(Math.floor(species.leaves_per_day! / 4));
      await db.query("update public.plant_passive_wallet set last_generation_at=now()-interval '30 days' where user_plant_id=$1", [tree]);
      await scalar(`select public.myplant_home_atomic($1,${today}) value`, [id]);
      expect(await scalar('select count(*)::int value from public.plant_pending_leaves where user_plant_id=$1', [tree])).toBe(100);
    }
  });
  it('uses fixed compensation when the collection is complete', async () => {
    const { id } = await fresh();
    for (const item of GARDEN_CATALOG.filter(item => item.price > 0)) await scalar('select public.garden_grant_bonus($1,$2::jsonb) value', [id, JSON.stringify([{ type: item.category === 'species' ? 'plant_species' : 'plant_cosmetic', item_id: item.id, amount: 1, compensation: Math.floor(item.price / 4) }])]);
    expect(await scalar("select public.garden_roll_bonus($1,'day30') value", [id])).toEqual([{ type: 'leaves', amount: 1000, label: 'Coleção de árvores', compensated: true, reason: 'no_unowned_unreserved_species' }]);
    await db.exec("update public.plant_collection_config set bonus_chances=jsonb_set(bonus_chances,'{daily}','10000')");
    try {
      const result = await scalar<Array<{ amount: number; label: string; compensated: boolean }>>("select public.garden_roll_bonus($1,'daily') value", [id]);
      expect(result[0]?.compensated).toBe(true);
      expect(result[0]?.amount).toBe(Math.floor(GARDEN_CATALOG.find(item => item.name === result[0]?.label)!.price / 4));
    } finally { await db.exec("update public.plant_collection_config set bonus_chances=jsonb_set(bonus_chances,'{daily}','1000')"); }
  });
  it('preserves the points gate and receipts across daily, nutrition and level bonuses', async () => {
    const { id } = await fresh();
    const chances = await scalar<Record<string, number>>('select bonus_chances value from public.plant_collection_config');
    await db.query('update public.plant_collection_config set bonus_chances=$1::jsonb', [JSON.stringify(Object.fromEntries(Object.keys(chances).map(source => [source, 10000])))]);
    try {
      await db.query(`update public.profiles set xp_diario=jsonb_build_object('data_reset',${today}::text,'activity_ganho_hoje',500,'activity_pontos_hoje',99) where id=$1`, [id]);
      await expect(scalar(`select public.evolyn_claim_daily_gift_atomic_impl($1,${today},'{"type":"leaves","leaves":10}',null,false) value`, [id])).rejects.toThrow(/daily_gift_locked/u);
      await db.query("update public.profiles set xp_diario=jsonb_set(xp_diario,'{activity_pontos_hoje}','100') where id=$1", [id]);
      const daily = await scalar<{ reward: { bonus_rewards: unknown[] } }>(`select public.evolyn_claim_daily_gift_atomic_impl($1,${today},'{"type":"leaves","leaves":10}',null,false) value`, [id]);
      expect(daily.reward.bonus_rewards).toHaveLength(1);
      const again = await scalar<{ status: string; reward: unknown }>(`select public.evolyn_claim_daily_gift_atomic_impl($1,${today},'{"type":"leaves","leaves":30}',null,false) value`, [id]);
      expect(again.status).toBe('already_claimed'); expect(again.reward).toEqual(daily.reward);
      const nutrition = await scalar<{ reward: { bonus_rewards: unknown[] } }>(`select public.claim_nutrition_meal_reward_atomic($1,${today},'{"type":"leaves","leaves":10}','[]','{"type":"leaves","leaves":10}') value`, [id]);
      expect(nutrition.reward.bonus_rewards).toHaveLength(1);
      const level = [{ level: 2, xpFloor: 0, items: [{ type: 'leaves', amount: 100 }], giftCandidates: [{ candidate: { type: 'leaves', leaves: 10 }, nonXp: { type: 'leaves', leaves: 10 } }] }, { level: 3, xpFloor: 0, items: [{ type: 'leaves', amount: 150 }], megaPlant: { drops: [{ type: 'leaves' }, { type: 'leaves' }, { type: 'leaves' }] } }];
      const result = await scalar<{ rewards: Array<{ bonus_rewards: unknown[] }> }>('select public.claim_level_rewards($1,1,$2::jsonb) value', [id, JSON.stringify(level)]);
      expect(result.rewards.map(reward => reward.bonus_rewards.length)).toEqual([1, 1]);
      const retry = await scalar<{ rewards: unknown[] }>('select public.claim_level_rewards($1,1,$2::jsonb) value', [id, JSON.stringify(level)]);
      expect(retry.rewards).toEqual(result.rewards);
    } finally { await db.query('update public.plant_collection_config set bonus_chances=$1::jsonb', [JSON.stringify(chances)]); }
  });
});
