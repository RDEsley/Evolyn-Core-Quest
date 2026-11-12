# myplant

MyPlant (jardim 3D, hidratação, coleção de espécies, presentes e Folhas passivas), desativado na reconstrução 1.0. Está guardado inteiro aqui porque pode virar um app próprio.

**Os dados continuam no banco.** Nenhuma tabela, função ou linha foi alterada: o recurso só deixou de ter rota e tela. O estado de cada usuário (árvores, água do dia, presentes, Folhas pendentes no chão) ficou congelado como estava.

## O que está aqui

- `client/src/features/myplant/` — telas, cena 3D (`tree3d/`), música, coleção, presentes e testes.
- `client/src/pages/MyPlant*.tsx` — página principal, personalização, coleção e inventário.
- `client/src/lib/api/plant*.ts` — cliente da API.
- `client/public/media/myplant/` — plantas, vasos, cenários, folhas e músicas; `client/public/media/sounds/events/water-sound-regar-planta.mp3`.
- `server/src/routes/plant.ts`, `server/src/services/myplant.ts`, `myplant-reminder-state.ts`, `quest-myplant-progress.ts` e os testes do servidor.
- `server/test/helpers/garden-database.ts` — banco PGlite com as migrations do jardim.
- `shared/myplant.ts`, `shared/myplant-catalog.ts` — regras e catálogo.
- `docs/internal/MYPLANT*.md` — documentação, incluindo a entrega da coleção.
- `supabase/diagnostics/myplant-collection-integrity.sql` — consultas de integridade.

## O que foi desligado no app

- Rota `/api/plant` (em `server/src/app.ts`) e rotas `/myplant*` do cliente (agora redirecionam para o Início).
- Aviso derivado "Cuidar da MyPlant" (`deriveMyPlantReminder` saiu de `shared/reminders.ts`, do dispatcher e do agendador).
- Missão diária `daily_myplant_care` e os campos `hasMyPlant`/`wateredMyPlantToday` do contexto de missões.
- Bônus de jardim no Presente Diário (`bonus_rewards`) e os seis cosméticos `myplant_*` de `shared/cosmetics.ts`.
- Dependências `three`, `@react-three/fiber` e `@types/three`.
- As fontes de Dia Ativo `hydration_logged` e `myplant_watered` continuam válidas no histórico.

## Banco de dados (intacto)

Tabelas:

- `plant_account_care_days`
- `plant_boost_executions`
- `plant_boost_state`
- `plant_collection_catalog`
- `plant_collection_config`
- `plant_collection_operations`
- `plant_collection_reservations`
- `plant_collection_state`
- `plant_daily_progress`
- `plant_gift_config`
- `plant_gifts`
- `plant_growth_reward_claims`
- `plant_growth_rewards`
- `plant_passive_claim_executions`
- `plant_passive_harvest_executions`
- `plant_passive_wallet`
- `plant_pending_leaves`
- `plant_phrase_slot_prices`
- `plant_phrase_slot_purchases`
- `plant_pots`
- `plant_species`
- `plant_species_reward_tracks`
- `plant_water_logs`
- `user_plants`

Funções SQL:

- `activate_myplant_boost_atomic`
- `activate_myplant_boost_v`
- `claim_myplant_gift_atomic`
- `claim_myplant_growth_gift_atomic`
- `claim_myplant_growth_reward_atomic`
- `claim_myplant_passive_atomic`
- `claim_myplant_passive_v`
- `harvest_myplant_pending_leaves_atomic`
- `harvest_myplant_pending_leaves_v`
- `myplant_home_atomic`
- `purchase_myplant_phrase_slot_atomic`
- `water_myplant_atomic`

Migrations que criaram ou alteraram o recurso (ficam em `supabase/migrations/`):

- `20260914141228_myplant_vertical_slice.sql`
- `20260914192945_myplant_v4_experience.sql`
- `20260915012505_index_plant_growth_reward_claims_reward_day.sql`
- `20260915174612_myplant_water_goal_modes.sql`
- `20260916100000_myplant_boost_economy_v6.sql`
- `20260923151657_myplant_configured_cup_size.sql`
- `20260924225506_myplant_water_active_day_atomic.sql`
- `20260928232228_myplant_v4_personalization.sql`
- `20260929150000_myplant_phrase_slots_atomic.sql`
- `20260929173423_myplant_passive_leaf_rake.sql`
- `20260929182656_myplant_persistent_gifts.sql`
- `20261001053000_myplant_boost_v_home_reproducibility.sql`
- `20261001171819_myplant_boost_source_multiplier.sql`
- `20261004200014_global_service_only_grants.sql`
- `20261004200419_plant_pending_leaf_lookup_index.sql`
- `20261005173736_myplant_species_collection.sql`

`plant_collection_config.enabled` continua `false`.

## Levar os dados para outro app

Exportar só as tabelas acima, com as credenciais do projeto fora do repositório, por exemplo:

```bash
pg_dump "$DATABASE_URL" --data-only --table='public.plant_*' --table='public.user_plants' > myplant-dados.sql
```

Nunca versionar o arquivo gerado: ele contém dados reais de usuários.

## Para voltar ao Evolyn

Mover as pastas de volta, reinstalar as três dependências, remontar `/api/plant` em `server/src/app.ts`, as rotas `/myplant*` e o `MyPlantMusicScope` em `client/src/App.tsx`, e religar os pontos listados em "O que foi desligado".
