-- Level Path: real gift rolls + Mega pity sequencing + XP item grants.
-- Depends on gift_xp_pity helpers from 20260914220000_gift_xp_pity.sql.

create or replace function public.claim_level_rewards(
  p_user_id uuid,
  p_track_version integer,
  p_rewards jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_gam jsonb;
  v_cos jsonb;
  v_inv jsonb;
  v_pref jsonb;
  v_gems integer;
  v_lifetime_xp bigint;
  v_entry jsonb;
  v_item jsonb;
  v_level integer;
  v_xp_floor bigint;
  v_amount integer;
  v_type text;
  v_cosmetic_id text;
  v_fallback integer;
  v_inserted_count integer;
  v_inventory_items jsonb;
  v_frozen_current integer;
  v_frozen_added integer;
  v_frozen_discarded integer;
  v_claimed_levels jsonb := '[]'::jsonb;
  v_existing_levels jsonb := '[]'::jsonb;
  v_claimed_rewards jsonb := '[]'::jsonb;
  v_existing_rewards jsonb := '[]'::jsonb;
  v_total_leaves integer := 0;
  v_total_golden integer := 0;
  v_total_frozen integer := 0;
  v_total_fallback_leaves integer := 0;
  v_total_cosmetics jsonb := '[]'::jsonb;
  v_reward_leaves integer;
  v_reward_golden integer;
  v_reward_frozen integer;
  v_reward_fallback integer;
  v_reward_cosmetics jsonb;
  v_effective_reward jsonb;
  v_gift_rolls jsonb;
  v_gift_pair jsonb;
  v_gift_pick jsonb;
  v_gift_reward jsonb;
  v_drop jsonb;
  v_reward_xp integer;
  v_total_xp integer := 0;
  v_items_work jsonb;
begin
  if p_track_version is distinct from 1 then
    raise exception using errcode = 'P0001', message = 'unsupported_level_reward_track';
  end if;

  if jsonb_typeof(p_rewards) <> 'array' or jsonb_array_length(p_rewards) = 0 then
    raise exception using errcode = 'P0001', message = 'invalid_level_rewards_payload';
  end if;

  select
    coalesce(gamificacao, '{}'::jsonb),
    coalesce(cosmeticos, '{}'::jsonb),
    coalesce(inventario, '{"itens":[]}'::jsonb),
    coalesce(preferencias, '{}'::jsonb),
    greatest(0, coalesce(gems, 0))
  into v_gam, v_cos, v_inv, v_pref, v_gems
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception using errcode = 'P0001', message = 'level_reward_profile_missing';
  end if;

  v_lifetime_xp := greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0));

  for v_entry in
    select value
    from jsonb_array_elements(p_rewards)
    order by (value->>'level')::integer
  loop
    v_level := coalesce((v_entry->>'level')::integer, 0);
    v_xp_floor := coalesce((v_entry->>'xpFloor')::bigint, -1);

    if v_level < 1 or v_level > 250 or v_xp_floor < 0 then
      raise exception using errcode = 'P0001', message = 'invalid_level_reward';
    end if;
    if v_lifetime_xp < v_xp_floor then
      raise exception using errcode = 'P0001', message = 'level_reward_locked';
    end if;
    if jsonb_typeof(v_entry->'items') <> 'array' or jsonb_array_length(v_entry->'items') = 0 then
      raise exception using errcode = 'P0001', message = 'invalid_level_reward_items';
    end if;

    insert into public.level_reward_claims (
      user_id,
      level,
      track_version,
      reward_snapshot
    ) values (
      p_user_id,
      v_level,
      p_track_version,
      v_entry
    )
    on conflict (user_id, level, track_version) do nothing;

    get diagnostics v_inserted_count = row_count;

    if v_inserted_count = 0 then
      v_existing_levels := v_existing_levels || jsonb_build_array(v_level);
      select v_existing_rewards || jsonb_build_array(reward_snapshot)
      into v_existing_rewards
      from public.level_reward_claims
      where user_id = p_user_id
        and level = v_level
        and track_version = p_track_version;
      continue;
    end if;

    v_reward_leaves := 0;
    v_reward_xp := 0;
    v_gift_rolls := '[]'::jsonb;
    v_items_work := coalesce(v_entry->'items', '[]'::jsonb);

    -- Mega Plant drops are RNG: each non-XP drop resets pity (pool has no XP today).
    if jsonb_typeof(v_entry->'megaPlant'->'drops') = 'array' then
      for v_drop in select value from jsonb_array_elements(v_entry->'megaPlant'->'drops')
      loop
        update public.profiles
        set gift_xp_pity_streak = 0, updated_at = now()
        where id = p_user_id;
      end loop;
    end if;

    -- Normal gift rolls share global pity; resolve under the same profile lock.
    if jsonb_typeof(v_entry->'giftCandidates') = 'array' then
      for v_gift_pair in select value from jsonb_array_elements(v_entry->'giftCandidates')
      loop
        v_gift_pick := public.evolyn_pick_gift_reward_with_pity(
          p_user_id,
          v_gift_pair->'candidate',
          v_gift_pair->'nonXp'
        );
        v_gift_reward := v_gift_pick->'reward';
        v_gift_rolls := v_gift_rolls || jsonb_build_array(v_gift_reward);

        if coalesce(v_gift_reward->>'type','') = 'xp' or coalesce((v_gift_reward->>'xp')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'xp',
            'amount', coalesce((v_gift_reward->>'xp')::integer, 0)
          ));
        elsif coalesce(v_gift_reward->>'type','') = 'leaves' or coalesce((v_gift_reward->>'leaves')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'leaves',
            'amount', coalesce((v_gift_reward->>'leaves')::integer, 0)
          ));
        elsif coalesce(v_gift_reward->>'type','') = 'golden' or coalesce((v_gift_reward->>'golden')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'golden_leaves',
            'amount', coalesce((v_gift_reward->>'golden')::integer, 0)
          ));
        elsif coalesce(v_gift_reward->>'type','') = 'frozen' or coalesce((v_gift_reward->>'frozen')::integer,0) > 0 then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'frozen_streak',
            'amount', coalesce((v_gift_reward->>'frozen')::integer, 0),
            'fallbackLeaves', 25
          ));
        elsif nullif(trim(v_gift_reward->>'cosmetic_id'), '') is not null then
          v_items_work := v_items_work || jsonb_build_array(jsonb_build_object(
            'type', 'cosmetic',
            'cosmeticId', v_gift_reward->>'cosmetic_id',
            'fallbackLeaves', 1000
          ));
        end if;
      end loop;
    end if;

    v_reward_golden := 0;
    v_reward_frozen := 0;
    v_reward_fallback := 0;
    v_reward_cosmetics := '[]'::jsonb;

    for v_item in select value from jsonb_array_elements(v_items_work)
    loop
      v_type := coalesce(v_item->>'type', '');
      v_amount := greatest(0, coalesce((v_item->>'amount')::integer, 0));

      if v_type = 'leaves' then
        v_reward_leaves := v_reward_leaves + v_amount;
      elsif v_type = 'golden_leaves' then
        v_reward_golden := v_reward_golden + v_amount;
      elsif v_type = 'frozen_streak' then
        v_fallback := greatest(0, coalesce((v_item->>'fallbackLeaves')::integer, 0));
        select coalesce(sum(greatest(0, coalesce((item->>'quantidade')::integer, 0))), 0)
        into v_frozen_current
        from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
        where item->>'item_id' in ('frozen_streak', 'energy_drink');

        v_frozen_added := least(v_amount, greatest(0, 99 - v_frozen_current));
        v_frozen_discarded := v_amount - v_frozen_added;

        select coalesce(jsonb_agg(item), '[]'::jsonb)
        into v_inventory_items
        from jsonb_array_elements(coalesce(v_inv->'itens', '[]'::jsonb)) item
        where item->>'item_id' not in ('frozen_streak', 'energy_drink');

        if v_frozen_current + v_frozen_added > 0 then
          v_inventory_items := v_inventory_items || jsonb_build_array(
            jsonb_build_object(
              'item_id', 'frozen_streak',
              'quantidade', v_frozen_current + v_frozen_added
            )
          );
        end if;
        v_inv := jsonb_set(v_inv, '{itens}', v_inventory_items, true);
        v_reward_frozen := v_reward_frozen + v_frozen_added;

        if v_frozen_discarded > 0 then
          v_reward_fallback := v_reward_fallback +
            floor((v_fallback::numeric * v_frozen_discarded) / greatest(1, v_amount))::integer;
        end if;
      elsif v_type = 'xp' then
        v_gam := jsonb_set(
          v_gam,
          '{nivel_xp}',
          to_jsonb(greatest(0, coalesce((v_gam->>'nivel_xp')::bigint, 0) + v_amount)),
          true
        );
        v_reward_xp := v_reward_xp + v_amount;
      elsif v_type = 'cosmetic' then
        v_cosmetic_id := nullif(trim(v_item->>'cosmeticId'), '');
        v_fallback := greatest(0, coalesce((v_item->>'fallbackLeaves')::integer, 0));
        if v_cosmetic_id is null then
          raise exception using errcode = 'P0001', message = 'invalid_level_reward_cosmetic';
        end if;

        if exists (
          select 1
          from jsonb_array_elements_text(coalesce(v_cos->'desbloqueados', '[]'::jsonb)) owned(id)
          where owned.id = v_cosmetic_id
        ) then
          v_reward_fallback := v_reward_fallback + v_fallback;
        else
          v_cos := jsonb_set(
            v_cos,
            '{desbloqueados}',
            coalesce(v_cos->'desbloqueados', '[]'::jsonb) || jsonb_build_array(v_cosmetic_id),
            true
          );
          v_cos := jsonb_set(
            v_cos,
            '{desbloqueios_pendentes}',
            coalesce(v_cos->'desbloqueios_pendentes', '[]'::jsonb) || jsonb_build_array(v_cosmetic_id),
            true
          );
          v_pref := jsonb_set(
            v_pref,
            '{unseen_cosmetic_ids}',
            coalesce(v_pref->'unseen_cosmetic_ids', '[]'::jsonb) || jsonb_build_array(v_cosmetic_id),
            true
          );
          v_reward_cosmetics := v_reward_cosmetics || jsonb_build_array(v_cosmetic_id);
        end if;
      else
        raise exception using errcode = 'P0001', message = 'unsupported_level_reward_type';
      end if;
    end loop;

    v_reward_leaves := v_reward_leaves + v_reward_fallback;
    v_total_leaves := v_total_leaves + v_reward_leaves;
    v_total_golden := v_total_golden + v_reward_golden;
    v_total_frozen := v_total_frozen + v_reward_frozen;
    v_total_fallback_leaves := v_total_fallback_leaves + v_reward_fallback;
    v_total_xp := v_total_xp + v_reward_xp;
    v_total_cosmetics := v_total_cosmetics || v_reward_cosmetics;

    v_effective_reward := (v_entry - 'giftCandidates') || jsonb_build_object(
      'giftRolls', v_gift_rolls,
      'grant', jsonb_build_object(
        'leaves', v_reward_leaves,
        'goldenLeaves', v_reward_golden,
        'frozenStreak', v_reward_frozen,
        'fallbackLeaves', v_reward_fallback,
        'cosmeticIds', v_reward_cosmetics,
        'xp', v_reward_xp
      )
    );

    update public.level_reward_claims
    set reward_snapshot = v_effective_reward
    where user_id = p_user_id
      and level = v_level
      and track_version = p_track_version;

    v_claimed_levels := v_claimed_levels || jsonb_build_array(v_level);
    v_claimed_rewards := v_claimed_rewards || jsonb_build_array(v_effective_reward);
  end loop;

  if jsonb_array_length(v_claimed_levels) > 0 then
    if v_total_leaves > 0 then
      v_cos := jsonb_set(
        v_cos,
        '{moedas}',
        to_jsonb(greatest(0, coalesce((v_cos->>'moedas')::integer, 0)) + v_total_leaves),
        true
      );
      v_cos := jsonb_set(
        v_cos,
        '{moedas_total_ganhas}',
        to_jsonb(greatest(0, coalesce((v_cos->>'moedas_total_ganhas')::integer, 0)) + v_total_leaves),
        true
      );
    end if;

    update public.profiles
    set
      gamificacao = v_gam,
      cosmeticos = v_cos,
      inventario = v_inv,
      preferencias = v_pref,
      gems = v_gems + v_total_golden,
      updated_at = now()
    where id = p_user_id;
  end if;

  return jsonb_build_object(
    'status', case
      when jsonb_array_length(v_claimed_levels) > 0 then 'awarded'
      else 'already_claimed'
    end,
    'claimed_levels', v_claimed_levels,
    'already_claimed_levels', v_existing_levels,
    'rewards', v_claimed_rewards || v_existing_rewards,
    'summary', jsonb_build_object(
      'leaves', v_total_leaves,
      'goldenLeaves', v_total_golden,
      'frozenStreak', v_total_frozen,
      'fallbackLeaves', v_total_fallback_leaves,
      'cosmeticIds', v_total_cosmetics,
      'xp', v_total_xp
    )
  );
end;
$$;


revoke all on function public.claim_level_rewards(uuid, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.claim_level_rewards(uuid, integer, jsonb) to service_role;
