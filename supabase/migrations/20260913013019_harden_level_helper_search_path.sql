-- These immutable helpers predate the admin QA tooling. Pinning search_path
-- removes the database advisor warning without changing the level curve.
alter function public.evolyn_xp_required_for_next_level(integer) set search_path = '';
alter function public.evolyn_xp_level_from_total(bigint) set search_path = '';
