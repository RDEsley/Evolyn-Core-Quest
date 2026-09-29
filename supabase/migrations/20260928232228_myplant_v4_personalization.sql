-- Preferencias visuais e falas curtas da MyPlant; escritas permanecem server-side.
alter table public.user_plant_settings
  add column tree_skin_id text not null default 'myplant_tree_classic',
  add column ground_skin_id text not null default 'myplant_ground_meadow',
  add column leaf_skin_id text not null default 'myplant_leaves_verdant',
  add column custom_phrases jsonb not null default '[]'::jsonb;

alter table public.user_plant_settings
  add constraint user_plant_settings_tree_skin_length_check
    check (char_length(tree_skin_id) between 1 and 64),
  add constraint user_plant_settings_ground_skin_length_check
    check (char_length(ground_skin_id) between 1 and 64),
  add constraint user_plant_settings_leaf_skin_length_check
    check (char_length(leaf_skin_id) between 1 and 64),
  add constraint user_plant_settings_custom_phrases_check
    check (
      case
        when jsonb_typeof(custom_phrases) = 'array'
          then jsonb_array_length(custom_phrases) <= 5
        else false
      end
    );
