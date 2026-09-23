create table if not exists public.workout_completion_feedback (
  workout_history_id uuid primary key references public.workout_history(id) on delete cascade,
  usuario_id uuid not null references public.profiles(id) on delete cascade,
  effort text check (effort in ('easy', 'adequate', 'difficult')),
  pain_reported boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.workout_completion_feedback enable row level security;
revoke all on public.workout_completion_feedback from public, anon, authenticated;
grant select, insert, update, delete on public.workout_completion_feedback to service_role;

create or replace function public.save_workout_completion_feedback(
  p_user_id uuid,
  p_workout_history_id uuid,
  p_effort text,
  p_pain_reported boolean
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_rows integer;
begin
  if p_effort is not null and p_effort not in ('easy', 'adequate', 'difficult') then
    raise exception 'invalid workout effort' using errcode = '22023';
  end if;

  insert into public.workout_completion_feedback (
    workout_history_id, usuario_id, effort, pain_reported
  )
  select p_workout_history_id, p_user_id, p_effort, coalesce(p_pain_reported, false)
  where exists (
    select 1 from public.workout_history h
    where h.id = p_workout_history_id and h.usuario_id = p_user_id
  )
  on conflict (workout_history_id) do update
  set effort = excluded.effort,
      pain_reported = excluded.pain_reported,
      updated_at = now()
  where public.workout_completion_feedback.usuario_id = p_user_id;

  get diagnostics v_rows = row_count;
  return v_rows > 0;
end;
$$;

revoke all on function public.save_workout_completion_feedback(uuid, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.save_workout_completion_feedback(uuid, uuid, text, boolean) to service_role;
