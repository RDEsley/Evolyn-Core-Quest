-- Level Pass V2: watermark de grandfather para não paywallar progresso V1 já alcançado.
-- Claims continuam em track_version=1; has_level_pass já existe.

alter table public.profiles
  add column if not exists level_pass_legacy_through integer;

comment on column public.profiles.level_pass_legacy_through is
  'Congela o nível do usuário no primeiro contato com lanes V2. Premium ≤ este valor permanece claimável sem pass (montante free). Null = ainda não migrado.';
