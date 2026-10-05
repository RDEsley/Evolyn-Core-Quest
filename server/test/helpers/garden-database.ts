import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";

export const gardenMigrationDirectory = fileURLToPath(
  new URL("../../../supabase/migrations/", import.meta.url),
);
export const gardenMigrationName =
  "20261005173736_myplant_species_collection.sql";
export const gardenMigrationSql = readFileSync(
  `${gardenMigrationDirectory}/${gardenMigrationName}`,
  "utf8",
);

/** PostgreSQL execution, with isolated baseline tables and the actual economy/pity functions.
 * This verifies garden SQL and transaction rollback; it does not emulate network concurrency.
 */
export async function createGardenDatabase() {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create table public.profiles(id uuid primary key, cosmeticos jsonb not null default '{"moedas":100000,"desbloqueados":[]}',
      gamificacao jsonb not null default '{"nivel_xp":100000}', inventario jsonb not null default '{"itens":[]}', preferencias jsonb not null default '{}',
      xp_diario jsonb not null default '{}', gift_xp_pity_streak integer not null default 0, gems integer not null default 0, updated_at timestamptz default now());`);
  const created = new Set<string>();
  const isRelevant = (name: string) =>
    /^(plant_|user_plant)/u.test(name) ||
    [
      "daily_reward_claims",
      "nutrition_daily_meal_claims",
      "level_reward_claims",
    ].includes(name);
  for (const name of readdirSync(gardenMigrationDirectory)
    .sort()
    .filter((name) => name.endsWith(".sql") && name < gardenMigrationName)) {
    const sql = readFileSync(`${gardenMigrationDirectory}/${name}`, "utf8");
    for (const match of sql.matchAll(
      /create table (?:if not exists )?public\.(\w+)[\s\S]*?\n\);/giu,
    )) {
      const table = match[1]!;
      if (isRelevant(table) && !created.has(table)) {
        await db.exec(match[0]);
        created.add(table);
      }
    }
    for (const match of sql.matchAll(/alter table public\.(\w+)[\s\S]*?;/giu)) {
      if (created.has(match[1]!) && (name.includes("myplant") || ['daily_reward_claims', 'nutrition_daily_meal_claims', 'level_reward_claims'].includes(match[1]!)))
        await db.exec(match[0]);
    }
    for (const match of sql.matchAll(
      /create unique index (?:if not exists )?\w+ on public\.(\w+)[\s\S]*?;/giu,
    )) {
      if (created.has(match[1]!) && name.includes("myplant"))
        await db.exec(match[0]);
    }
  }
  await db.exec(`insert into public.plant_species(slug,name,asset_key) values('sprout_01','Broto Evolyn','sprout-01');
    insert into public.plant_pots(slug,name,asset_key) values('default','Vaso natural','default');
    insert into public.plant_gift_config(source_kind,chance_basis_points,min_leaves,max_leaves) values('watering',100,10,30);
    create table public.garden_test_actions(user_id uuid, happened_at timestamptz);
    create function public.record_valid_daily_action_with_status(p_user_id uuid,p_source text,p_at timestamptz) returns jsonb
    language plpgsql as $$ begin insert into public.garden_test_actions values(p_user_id,p_at); return '{}'; end $$;
`);
  for (const [file, functionName] of [
    [
      "20261001171758_activity_meta_points_xp_separation.sql",
      "evolyn_apply_economy_delta",
    ],
    ["20260914220000_gift_xp_pity.sql", "evolyn_pick_gift_reward_with_pity"],
  ]) {
    const source = readFileSync(`${gardenMigrationDirectory}/${file}`, "utf8");
    const start = source.indexOf(
      `create or replace function public.${functionName}(`,
    );
    const end = source.indexOf("$$;", start) + 3;
    if (start < 0 || end < 3)
      throw new Error(`Missing economy helper ${functionName}`);
    await db.exec(source.slice(start, end));
  }
  const rewardSql = readFileSync(
    `${gardenMigrationDirectory}/20260914192945_myplant_v4_experience.sql`,
    "utf8",
  ).match(/insert into public\.plant_growth_rewards[\s\S]*?;/u)?.[0];
  if (!rewardSql) throw new Error("Growth reward baseline missing");
  await db.exec(rewardSql);
  await db.exec(gardenMigrationSql);
  return db;
}
