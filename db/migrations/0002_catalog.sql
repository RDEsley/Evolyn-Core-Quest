-- Catálogos do app (exercícios, alimentos, receitas, recompensas). Não contém dados de usuários.
--
-- PostgreSQL database dump
--

-- Dumped from database version 18.7 (Debian 18.7-1.pgdg13+5)
-- Dumped by pg_dump version 18.7 (Debian 18.7-1.pgdg13+5)

SET LOCAL statement_timeout = 0;
SET LOCAL lock_timeout = 0;
SET LOCAL idle_in_transaction_session_timeout = 0;
SET LOCAL client_encoding = 'UTF8';
SET LOCAL standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', true);
SET LOCAL check_function_bodies = false;
SET LOCAL xmloption = content;
SET LOCAL client_min_messages = warning;
SET LOCAL row_security = off;

--
-- Data for Name: profiles; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: active_days; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: activities; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: routines; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: activity_logs; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: admin_test_code_executions; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: admin_test_state; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: app_ratings; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: app_suggestions; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: auth_rate_limits; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: auth_token_revocations; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: daily_goal_claims; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: daily_harvest_claims; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: daily_reward_claims; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: daily_workout_rewards; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: email_verification_status; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: exercises; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.exercises (id, slug, nome, nome_pt, nivel, musculo_principal, musculos_secundarios, tempo_recomendado, prioridade, modo, repeticoes_iniciante, repeticoes_intermediario, repeticoes_avancado, tempo_seg_iniciante, tempo_seg_intermediario, tempo_seg_avancado, descanso_seg_iniciante, descanso_seg_intermediario, descanso_seg_avancado, descricao, media, ativo, created_at, updated_at, equipamento, grupos, contraindicacoes, laterality) VALUES
	('28a3cdbb-3c90-40dc-8e3f-4fb3f2b6475f', 'wide-push-up', 'Wide Push-Up', 'Flexão aberta', 2, 'superior', '{core}', 30, 'A', 'reps', 6, 10, 15, 25, 35, 45, 40, 25, 18, 'Foco: peito. Mãos mais abertas que os ombros e descida controlada.', '{"gif": "push-up.gif"}', false, '2026-12-24 14:59:42.328108+00', '2026-12-24 14:59:52.432945+00', NULL, '{peito,bracos}', '{punhos}', 'none'),
	('eb1646bc-0f3a-4ab8-91b4-3493a267dec3', 'close-grip-push-up', 'Close-Grip Push-Up', 'Flexão fechada', 2, 'superior', '{core}', 30, 'A', 'reps', 5, 9, 13, 25, 35, 45, 40, 25, 18, 'Foco: tríceps. Mãos próximas e cotovelos junto ao corpo.', '{"gif": "push-up.gif"}', false, '2026-12-24 14:59:42.328108+00', '2026-12-24 14:59:52.432945+00', NULL, '{bracos,peito}', '{punhos}', 'none'),
	('77bbcf8a-854b-44f1-859c-641c941b6e31', 'diamond-push-up', 'Diamond Push-Up', 'Flexão diamante', 3, 'superior', '{core}', 30, 'A', 'reps', 4, 8, 12, 25, 35, 45, 40, 25, 18, 'Foco: tríceps. Mãos juntas sob o peito formando um diamante.', '{"gif": "push-up.gif"}', false, '2026-12-24 14:59:42.328108+00', '2026-12-24 14:59:52.432945+00', NULL, '{bracos,peito}', '{punhos}', 'none'),
	('3c7f28d8-beba-4535-b964-5af505969134', 'pseudo-planche-push-up', 'Pseudo Planche Push-Up', 'Flexão pseudo planche', 4, 'superior', '{core}', 30, 'B', 'reps', 3, 6, 10, 25, 35, 45, 40, 25, 18, 'Foco: ombros. Incline o corpo à frente e mantenha os cotovelos controlados.', '{"gif": "pike-push-up.gif"}', false, '2026-12-24 14:59:42.328108+00', '2026-12-24 14:59:52.432945+00', NULL, '{ombros,bracos}', '{ombros,punhos}', 'none'),
	('ce08dce6-874b-467d-9406-5bf4a65448c3', 'scapular-push-up', 'Scapular Push-Up', 'Flexão escapular', 2, 'superior', '{core}', 30, 'B', 'reps', 8, 12, 16, 25, 35, 45, 40, 25, 18, 'Foco: costas. Braços estendidos; aproxime e afaste as escápulas sem dobrar os cotovelos.', '{"gif": "push-up.gif"}', false, '2026-12-24 14:59:42.328108+00', '2026-12-24 14:59:52.432945+00', NULL, '{costas,ombros}', '{ombros,punhos}', 'none'),
	('bc2a6057-6267-4872-b064-bd0464f9dd18', 'wide-scapular-push-up', 'Wide Scapular Push-Up', 'Flexão escapular aberta', 3, 'superior', '{core,obliquos}', 30, 'B', 'reps', 8, 12, 15, 25, 35, 45, 40, 25, 18, 'Foco: costas. Mãos abertas e movimento curto apenas das escápulas.', '{"gif": "push-up.gif"}', false, '2026-12-24 14:59:42.328108+00', '2026-12-24 14:59:52.432945+00', NULL, '{costas,ombros}', '{ombros,punhos}', 'none'),
	('ab5de3ce-db64-45a5-9330-5ee4eb16faf3', 'crunch', 'Crunch', 'Abdominal curto', 1, 'superior', '{}', 30, 'S', 'reps', 10, 14, 18, 0, 0, 0, 45, 35, 25, 'Flexão curta e controlada do tronco com ênfase no reto abdominal.', '{"gif": "crunch.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{pescoco}', 'none'),
	('0a99d664-85bc-42be-853c-e17424531ca2', 'reverse-crunch', 'Reverse Crunch', 'Abdominal reverso', 1, 'inferior', '{core}', 30, 'S', 'reps', 8, 12, 15, 0, 0, 0, 45, 35, 25, 'Retroversão da pelve e elevação curta do quadril, sem embalo das pernas.', '{"gif": "reverse-crunch.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril}', 'none'),
	('e81f76c6-d09a-464f-93da-90e6ed403653', 'bicycle-crunch', 'Bicycle Crunch', 'Abdominal bicicleta', 2, 'obliquos', '{superior}', 30, 'S', 'reps', 10, 14, 18, 0, 0, 0, 45, 35, 25, 'Flexão e rotação alternadas do tronco com ritmo controlado.', '{"gif": "bicycle-crunch.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{pescoco,quadril}', 'alternating'),
	('a29b17c6-d279-4fb5-b63e-a855b05689bb', 'mountain-climbers', 'Mountain Climbers', 'Escalador', 3, 'completo', '{core}', 30, 'S', 'tempo', 0, 0, 0, 15, 25, 35, 50, 35, 25, 'Core dinâmico em prancha alta, mantendo quadril e tronco estáveis.', '{"gif": "mountain-climbers.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{punhos,ombros,quadril}', 'alternating'),
	('530934fa-57a3-4074-892e-2c6d80d92762', 'leg-raises', 'Leg Raises', 'Elevação de pernas', 3, 'inferior', '{core}', 30, 'S', 'reps', 6, 10, 14, 0, 0, 0, 55, 40, 30, 'Elevação das pernas com controle lombopélvico e sem impulso.', '{"gif": "leg-raises.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril}', 'none'),
	('18ec7fcd-367b-4256-b6c2-970e777ab3bd', 'plank', 'Plank', 'Prancha', 1, 'core', '{}', 30, 'S', 'tempo', 0, 0, 0, 20, 30, 45, 45, 35, 25, 'Anti-extensão abdominal com o corpo alinhado sobre os antebraços.', '{"gif": "plank.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{}', 'none'),
	('ef2097ec-d875-4e2f-94b8-c7b4adb2c3c2', 'heel-touches', 'Heel Touches', 'Toque nos calcanhares', 1, 'obliquos', '{}', 30, 'A', 'reps', 12, 16, 20, 0, 0, 0, 40, 25, 18, 'Inclinação lateral curta do tronco com tensão abdominal contínua.', '{"gif": "heel-touches.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{pescoco}', 'alternating'),
	('486001d9-32bc-49e9-ab4c-f89987d343ea', 'hollow-hold', 'Hollow Hold', 'Posição oca', 3, 'core', '{}', 30, 'isometrico', 'tempo', 0, 0, 0, 15, 25, 40, 50, 40, 30, 'Anti-extensão avançada com lombar controlada contra o chão.', '{"gif": "hollow-hold.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril}', 'none'),
	('f62746fe-05d7-4d53-a80e-4976a36c9827', 'scissor-kicks', 'Scissor Kicks', 'Tesoura abdominal', 2, 'inferior', '{}', 30, 'A', 'reps', 10, 14, 18, 0, 0, 0, 40, 25, 18, 'Cruzamento alternado das pernas mantendo a pelve estável.', '{"gif": "scissor-kicks.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril}', 'alternating'),
	('dd2954d9-faa1-4835-a57c-8a2b24e04c00', 'windshield-wipers', 'Windshield Wipers', 'Limpador de para-brisa', 4, 'obliquos', '{core}', 30, 'B', 'reps', 4, 6, 10, 0, 0, 0, 60, 50, 40, 'Rotação controlada das pernas com forte exigência dos oblíquos.', '{"gif": "windshield-wipers.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril}', 'alternating'),
	('54fcdef6-db00-4988-a94d-5ce2f9b2e503', 'plank-jacks', 'Plank Jacks', 'Prancha com polichinelo', 2, 'core', '{completo}', 30, 'dinamico', 'tempo', 0, 0, 0, 15, 25, 35, 40, 25, 18, 'Prancha dinâmica que combina estabilização abdominal e ritmo.', '{"gif": "plank-jacks.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{punhos,ombros}', 'none'),
	('511b16ce-22b2-458e-b385-501acddffed6', 'v-hold', 'V-Hold', 'Posição em V', 4, 'core', '{inferior}', 30, 'isometrico', 'tempo', 0, 0, 0, 10, 20, 30, 60, 50, 40, 'Isometria avançada em V com tronco alto e abdômen firme.', '{"gif": "v-hold.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril}', 'none'),
	('ebaaddb5-312d-46bf-988c-22b2e7b3b45c', 'russian-twist', 'Russian Twist', 'Rotação russa', 2, 'obliquos', '{}', 30, 'A', 'reps', 10, 14, 18, 0, 0, 0, 40, 25, 18, 'Rotação de tronco sentada com amplitude que preserve o controle lombar.', '{"gif": "russian-twist.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar}', 'alternating'),
	('42c8fc82-9a42-408d-a87b-3dba5bfbf3fc', 'flutter-kicks', 'Flutter Kicks', 'Chutes alternados', 2, 'inferior', '{}', 30, 'A', 'reps', 12, 16, 20, 0, 0, 0, 40, 25, 18, 'Alternância curta das pernas sem perder o controle da lombar.', '{"gif": "flutter-kicks.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril}', 'alternating'),
	('326a0207-adee-479c-ba76-62685bd60613', 'sit-up', 'Sit-Up', 'Abdominal completo', 2, 'superior', '{core}', 30, 'A', 'reps', 8, 12, 16, 0, 0, 0, 50, 40, 30, 'Flexão ampla do tronco, executada sem puxar o pescoço ou usar impulso.', '{"gif": "sit-up.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril,pescoco}', 'none'),
	('a72673f2-2ba8-4018-acca-316ed895af3a', 'side-plank', 'Side Plank', 'Prancha lateral', 2, 'obliquos', '{core}', 30, 'isometrico', 'tempo', 0, 0, 0, 15, 25, 35, 45, 35, 25, 'Anti-inclinação lateral, sustentada separadamente em cada lado.', '{"gif": "side-plank.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{ombros}', 'per_side'),
	('220c2c87-61b5-4bcd-bb3b-2700a0baade2', 'spiderman-plank', 'Spiderman Plank', 'Prancha Homem-Aranha', 3, 'obliquos', '{core}', 30, 'B', 'reps', 6, 10, 14, 0, 0, 0, 40, 25, 18, 'Prancha com aproximação lateral do joelho e quadril estável.', '{"gif": "spiderman-plank.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{punhos,ombros,quadril}', 'alternating'),
	('65e11d84-3c86-4c4f-a8ef-f8ac97361dde', 'knee-tucks', 'Seated Knee Tucks', 'Joelhos ao peito sentado', 1, 'inferior', '{core}', 30, 'A', 'reps', 8, 12, 16, 0, 0, 0, 40, 25, 18, 'Flexão de quadril e tronco sentada, com amplitude fácil de ajustar.', '{"gif": "knee-tucks.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril}', 'none'),
	('1e9ac5f8-e7ed-431e-88e5-b473795a9a81', 'cross-crunch', 'Cross Crunch', 'Abdominal cruzado', 1, 'obliquos', '{superior}', 30, 'A', 'reps', 8, 12, 16, 0, 0, 0, 40, 25, 18, 'Flexão diagonal curta, aproximando o ombro do joelho oposto.', '{"gif": "cross-crunch.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{pescoco}', 'alternating'),
	('33988912-e4d5-49b6-a536-792a96bf4ad1', 'frog-crunch', 'Frog Crunch', 'Abdominal sapo', 1, 'superior', '{core}', 30, 'A', 'reps', 8, 12, 16, 0, 0, 0, 40, 25, 18, 'Crunch com solas dos pés unidas, usando uma amplitude curta e confortável.', '{"gif": "frog-crunch.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{pescoco,quadril}', 'none'),
	('f4c3004d-f947-4105-96ff-409e796cb6c3', 'reverse-crunch-hip-lift', 'Reverse Crunch with Hip Lift', 'Abdominal reverso com elevação de quadril', 3, 'inferior', '{core}', 30, 'B', 'reps', 5, 8, 12, 0, 0, 0, 55, 45, 35, 'Progressão do abdominal reverso com elevação vertical curta da pelve.', '{"gif": "reverse-crunch-hip-lift.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril}', 'none'),
	('e7a24f45-b5fc-4d51-9d81-67ccc1fd126d', 'v-ups', 'V-Ups', 'Abdominal em V', 4, 'superior', '{inferior}', 30, 'B', 'reps', 4, 7, 10, 0, 0, 0, 60, 50, 40, 'Flexão simultânea do tronco e das pernas com alto controle corporal.', '{"gif": "v-ups.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril,pescoco}', 'none'),
	('cc6e0762-99a7-411f-acc2-758bf975b621', 'sprinter-sit-up', 'Sprinter Sit-Up', 'Abdominal velocista', 3, 'completo', '{obliquos}', 30, 'dinamico', 'reps', 6, 10, 14, 0, 0, 0, 55, 40, 30, 'Abdominal alternado com ação coordenada de braços e joelhos.', '{"gif": "sprinter-sit-up.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{lombar,quadril,pescoco}', 'alternating'),
	('a1e237b4-fdbb-4240-98d9-2e66bbdcbe03', 'plank-knee-to-elbow', 'Plank Knee-to-Elbow', 'Prancha com joelho ao cotovelo', 2, 'core', '{obliquos}', 30, 'dinamico', 'reps', 6, 10, 14, 0, 0, 0, 40, 25, 18, 'Prancha lenta com joelho à frente e controle do tronco.', '{"gif": "plank-knee-to-elbow.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{punhos,ombros,quadril}', 'alternating'),
	('590c011e-c86c-4280-9c28-22ba83d2c326', 'plank-hip-dips', 'Plank Hip Dips', 'Prancha com rotação de quadril', 3, 'obliquos', '{core}', 30, 'B', 'reps', 6, 10, 14, 0, 0, 0, 40, 25, 18, 'Rotação pélvica alternada em prancha de antebraços.', '{"gif": "plank-hip-dips.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{ombros,lombar}', 'alternating'),
	('34fe4b9e-a381-4c2e-82e8-f04ce378caf1', 'cross-body-mountain-climbers', 'Cross-Body Mountain Climbers', 'Escalador cruzado', 3, 'completo', '{obliquos,core}', 30, 'dinamico', 'tempo', 0, 0, 0, 15, 25, 35, 55, 40, 30, 'Escalador diagonal com rotação controlada e demanda dos oblíquos.', '{"gif": "cross-body-mountain-climbers.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{punhos,ombros,quadril}', 'alternating'),
	('69585475-85de-4d2a-ab9f-69f3d2f3c7e3', 'standing-cross-crunch', 'Standing Cross Crunch', 'Abdominal cruzado em pé', 1, 'obliquos', '{completo}', 30, 'dinamico', 'reps', 10, 14, 18, 0, 0, 0, 40, 25, 18, 'Flexão diagonal em pé que combina coordenação e ativação dos oblíquos.', '{"gif": "standing-cross-crunch.gif"}', true, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00', NULL, '{abdomen}', '{quadril}', 'alternating'),
	('c9b23684-7b12-478f-88b5-8d2d06f3ae6f', 'jackknife-sit-up', 'Jackknife Sit-Up', 'Abdominal canivete', 4, 'superior', '{inferior}', 30, 'B', 'reps', 5, 8, 12, 0, 0, 0, 60, 45, 35, 'Flexão simultânea de tronco e quadril para praticantes avançados.', '{"gif": "jackknife-sit-up.gif"}', false, '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:55.68995+00', NULL, '{abdomen}', '{lombar,quadril,pescoco}', 'none');

--
-- Data for Name: follows; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: foods; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.foods (id, owner_user_id, source, name, brand, serving_description, serving_grams, calories, protein_g, carbs_g, fat_g, fiber_g, sodium_mg, name_fold, verified, archived_at, created_at, updated_at, emoji, external_source, external_id, source_license, source_url) VALUES
	('b272d32e-3edc-40b6-b61a-1a37b215722e', NULL, 'global', 'Arroz branco cozido', NULL, '1 colher de servir (45 g)', 45.00, 58.00, 1.20, 12.60, 0.10, 0.20, NULL, 'arroz branco cozido', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍚', NULL, NULL, NULL, NULL),
	('8588bd8b-1235-4cac-be14-86abf4bae10e', NULL, 'global', 'Arroz integral cozido', NULL, '1 colher de servir (45 g)', 45.00, 56.00, 1.30, 11.50, 0.40, 1.00, NULL, 'arroz integral cozido', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍚', NULL, NULL, NULL, NULL),
	('85dfcfd1-8164-4fc5-9e52-834309049273', NULL, 'global', 'Feijão carioca cozido', NULL, '1 concha (86 g)', 86.00, 76.00, 4.80, 13.60, 0.50, 7.10, NULL, 'feijao carioca cozido', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🫘', NULL, NULL, NULL, NULL),
	('107bd7d2-6d82-400c-b971-f01214c87239', NULL, 'global', 'Lentilha cozida', NULL, '1 concha (80 g)', 80.00, 75.00, 5.50, 12.50, 0.30, 4.00, NULL, 'lentilha cozida', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🫘', NULL, NULL, NULL, NULL),
	('45146dc4-cfdc-452d-aeb7-350819293651', NULL, 'global', 'Grão-de-bico cozido', NULL, '1 concha (80 g)', 80.00, 110.00, 6.00, 18.00, 2.00, 5.00, NULL, 'grao-de-bico cozido', true, NULL, '2026-12-24 14:59:49.96606+00', '2026-12-24 14:59:51.639891+00', '🫘', NULL, NULL, NULL, NULL),
	('af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', NULL, 'global', 'Ovo cozido', NULL, '1 unidade (50 g)', 50.00, 74.00, 6.50, 0.60, 5.00, 0.00, NULL, 'ovo cozido', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥚', NULL, NULL, NULL, NULL),
	('1d99ca4b-88c4-4107-ab39-3191222ab8a6', NULL, 'global', 'Frango grelhado', NULL, '100 g', 100.00, 159.00, 32.00, 0.00, 2.50, 0.00, NULL, 'frango grelhado', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍗', NULL, NULL, NULL, NULL),
	('57df06a4-e1aa-4ef6-a918-d482662e6461', NULL, 'global', 'Carne bovina magra grelhada', NULL, '100 g', 100.00, 219.00, 32.00, 0.00, 9.00, 0.00, NULL, 'carne bovina magra grelhada', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥩', NULL, NULL, NULL, NULL),
	('7b8e3f1f-e79a-458a-b3ee-7459bd8f5175', NULL, 'global', 'Peixe grelhado (tilápia)', NULL, '100 g', 100.00, 128.00, 26.00, 0.00, 2.50, 0.00, NULL, 'peixe grelhado tilapia', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🐟', NULL, NULL, NULL, NULL),
	('aeb3acd7-6179-4787-9161-785c9978c831', NULL, 'global', 'Atum em água (lata escorrida)', NULL, '100 g', 100.00, 116.00, 26.00, 0.00, 1.00, 0.00, NULL, 'atum em agua lata escorrida', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🐟', NULL, NULL, NULL, NULL),
	('2e9dbba9-f6b2-41e7-95ad-0aa0eb01b8e3', NULL, 'global', 'Pão francês', NULL, '1 unidade (50 g)', 50.00, 150.00, 4.00, 29.00, 1.60, 1.20, NULL, 'pao frances', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍞', NULL, NULL, NULL, NULL),
	('e16e67f4-7cad-4af8-986d-bce6580c2b01', NULL, 'global', 'Pão integral', NULL, '1 fatia (30 g)', 30.00, 75.00, 3.00, 13.00, 1.20, 2.00, NULL, 'pao integral', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍞', NULL, NULL, NULL, NULL),
	('c7f16e03-ee86-4e21-b775-1665be40e9c6', NULL, 'global', 'Pão de forma integral', NULL, '1 fatia (25 g)', 25.00, 62.00, 2.80, 11.00, 1.00, 1.80, NULL, 'pao de forma integral', true, NULL, '2026-12-24 14:59:49.96606+00', '2026-12-24 14:59:51.639891+00', '🍞', NULL, NULL, NULL, NULL),
	('56d9f380-696b-46fb-87db-20c7a3b8d704', NULL, 'global', 'Leite integral', NULL, '1 copo (200 ml)', 200.00, 120.00, 6.40, 9.00, 6.40, 0.00, NULL, 'leite integral', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥛', NULL, NULL, NULL, NULL),
	('d9c16ee0-a306-43c9-bb0a-fe6b5d35e41d', NULL, 'global', 'Leite desnatado', NULL, '1 copo (200 ml)', 200.00, 70.00, 6.80, 9.60, 0.20, 0.00, NULL, 'leite desnatado', true, NULL, '2026-12-24 14:59:49.96606+00', '2026-12-24 14:59:51.639891+00', '🥛', NULL, NULL, NULL, NULL),
	('903df9bd-1e50-4e31-ad00-2320f8c1d586', NULL, 'global', 'Leite em pó integral', NULL, '2 colheres (20 g)', 20.00, 99.00, 5.20, 7.70, 5.30, 0.00, NULL, 'leite em po integral', true, NULL, '2026-12-24 14:59:50.829952+00', '2026-12-24 14:59:51.639891+00', '🥛', NULL, NULL, NULL, NULL),
	('3cceb6dd-824b-4832-8940-17a9b3fe2e6c', NULL, 'global', 'Iogurte natural', NULL, '1 pote (170 g)', 170.00, 91.00, 7.00, 7.50, 3.00, 0.00, NULL, 'iogurte natural', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥣', NULL, NULL, NULL, NULL),
	('7fd37d3d-b42c-458a-9005-360583237033', NULL, 'global', 'Aveia em flocos', NULL, '3 colheres (30 g)', 30.00, 118.00, 4.20, 20.00, 2.30, 2.80, NULL, 'aveia em flocos', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥣', NULL, NULL, NULL, NULL),
	('898b1fab-5c8e-41eb-8f98-6dfddb6b80f6', NULL, 'global', 'Granola', NULL, '2 colheres (30 g)', 30.00, 140.00, 3.00, 20.00, 5.00, 2.50, NULL, 'granola', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥣', NULL, NULL, NULL, NULL),
	('89157fc7-af00-444a-b53c-153d3a3e7dd0', NULL, 'global', 'Iogurte grego natural', NULL, '1 pote (100 g)', 100.00, 97.00, 9.00, 3.50, 5.00, 0.00, NULL, 'iogurte grego natural', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥣', NULL, NULL, NULL, NULL),
	('3b773514-1141-4c1b-9f04-cf679c7fe295', NULL, 'global', 'Queijo minas frescal', NULL, '1 fatia (30 g)', 30.00, 79.00, 5.20, 0.90, 6.10, 0.00, NULL, 'queijo minas frescal', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🧀', NULL, NULL, NULL, NULL),
	('9e6f2b55-19d9-448c-9a9b-e8539490e0d9', NULL, 'global', 'Queijo cottage', NULL, '2 colheres (50 g)', 50.00, 49.00, 6.00, 1.50, 2.00, 0.00, NULL, 'queijo cottage', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🧀', NULL, NULL, NULL, NULL),
	('946df82d-6e73-4347-9e5c-f9080fcae4a9', NULL, 'global', 'Requeijão light', NULL, '1 colher (20 g)', 20.00, 35.00, 2.00, 1.00, 2.50, 0.00, NULL, 'requeijao light', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🧀', NULL, NULL, NULL, NULL),
	('a5b527b0-7ae6-4169-9a92-1127d8a53a3f', NULL, 'global', 'Queijo mussarela', NULL, '1 fatia (20 g)', 20.00, 66.00, 4.50, 0.40, 5.20, 0.00, NULL, 'queijo mussarela', true, NULL, '2026-12-24 14:59:49.96606+00', '2026-12-24 14:59:51.639891+00', '🧀', NULL, NULL, NULL, NULL),
	('a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', NULL, 'global', 'Banana prata', NULL, '1 unidade (100 g)', 100.00, 98.00, 1.30, 26.00, 0.10, 2.00, NULL, 'banana prata', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍌', NULL, NULL, NULL, NULL),
	('253a9bf9-ce3b-47f6-a38f-8a15a54473b0', NULL, 'global', 'Maçã', NULL, '1 unidade (130 g)', 130.00, 73.00, 0.30, 19.00, 0.20, 2.00, NULL, 'maca', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍎', NULL, NULL, NULL, NULL),
	('7eb66333-fecb-495a-84e8-eac084ddb34e', NULL, 'global', 'Mamão papaia', NULL, '1 fatia (100 g)', 100.00, 40.00, 0.50, 10.00, 0.10, 1.00, NULL, 'mamao papaia', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥭', NULL, NULL, NULL, NULL),
	('7b0aecec-2fc1-4235-8ba5-e1edd6f69ab3', NULL, 'global', 'Laranja', NULL, '1 unidade (130 g)', 130.00, 61.00, 1.20, 15.00, 0.20, 2.00, NULL, 'laranja', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍊', NULL, NULL, NULL, NULL),
	('3a8af35a-210f-46e3-97b9-5e29f22f6368', NULL, 'global', 'Melancia', NULL, '1 fatia (150 g)', 150.00, 50.00, 1.40, 12.20, 0.20, 0.20, NULL, 'melancia', true, NULL, '2026-12-24 14:59:50.829952+00', '2026-12-24 14:59:51.639891+00', '🍉', NULL, NULL, NULL, NULL),
	('8f217189-4ab0-4736-8104-1fabc84bac19', NULL, 'global', 'Batata cozida', NULL, '100 g', 100.00, 52.00, 1.20, 12.00, 0.10, 1.30, NULL, 'batata cozida', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥔', NULL, NULL, NULL, NULL),
	('78fa19f6-f54e-4b53-aecd-be0818e4539e', NULL, 'global', 'Mandioca cozida', NULL, '100 g', 100.00, 125.00, 0.60, 30.00, 0.30, 1.60, NULL, 'mandioca cozida', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥔', NULL, NULL, NULL, NULL),
	('089b7c8e-cb5f-42d9-b08f-68c2da4f5833', NULL, 'global', 'Batata-doce cozida', NULL, '100 g', 100.00, 77.00, 0.60, 18.00, 0.10, 2.20, NULL, 'batata-doce cozida', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍠', NULL, NULL, NULL, NULL),
	('7b02c662-2b7f-4ab5-891f-f7db063453e5', NULL, 'global', 'Macarrão cozido', NULL, '1 prato (100 g)', 100.00, 131.00, 4.50, 25.00, 0.90, 1.50, NULL, 'macarrao cozido', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍝', NULL, NULL, NULL, NULL),
	('2bf7e7cc-ad33-4a90-b72f-e75bd7a5a770', NULL, 'global', 'Tapioca (goma hidratada)', NULL, '1 unidade média (50 g)', 50.00, 80.00, 0.10, 20.00, 0.00, 0.00, NULL, 'tapioca goma hidratada', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🫓', NULL, NULL, NULL, NULL),
	('9052c019-98f9-47c7-9d4f-f68c5a063ed7', NULL, 'global', 'Café preto sem açúcar', NULL, '1 xícara (50 ml)', 50.00, 2.00, 0.10, 0.30, 0.00, 0.00, NULL, 'cafe preto sem acucar', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '☕', NULL, NULL, NULL, NULL),
	('ba828876-1853-4caf-9e5d-fe1c8fec326f', NULL, 'global', 'Azeite de oliva', NULL, '1 colher de sopa (8 g)', 8.00, 72.00, 0.00, 0.00, 8.00, 0.00, NULL, 'azeite de oliva', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🫒', NULL, NULL, NULL, NULL),
	('c8481089-90ce-4e6f-acda-ee9e97516462', NULL, 'global', 'Abacate', NULL, '2 colheres (50 g)', 50.00, 96.00, 1.00, 3.00, 9.00, 3.00, NULL, 'abacate', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥑', NULL, NULL, NULL, NULL),
	('86f3f796-3b7b-47b7-8f4d-21d3967ece5c', NULL, 'global', 'Brócolis cozido', NULL, '1 xícara (100 g)', 100.00, 25.00, 2.10, 4.40, 0.30, 2.90, NULL, 'brocolis cozido', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥦', NULL, NULL, NULL, NULL),
	('ab3d815b-30d5-416b-87da-c287b8a793b4', NULL, 'global', 'Alface', NULL, '1 xícara (50 g)', 50.00, 7.00, 0.70, 1.20, 0.10, 0.80, NULL, 'alface', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥬', NULL, NULL, NULL, NULL),
	('a03ded55-dc8c-463b-85af-76239fba0ceb', NULL, 'global', 'Espinafre refogado', NULL, '1 xícara (100 g)', 100.00, 40.00, 3.00, 3.50, 2.00, 2.50, NULL, 'espinafre refogado', true, NULL, '2026-12-24 14:59:49.96606+00', '2026-12-24 14:59:51.639891+00', '🥬', NULL, NULL, NULL, NULL),
	('2a024a83-cb64-49ee-9353-08579bd0b7c1', NULL, 'global', 'Couve refogada', NULL, '1 xícara (60 g)', 60.00, 35.00, 2.00, 4.00, 1.50, 2.00, NULL, 'couve refogada', true, NULL, '2026-12-24 14:59:49.96606+00', '2026-12-24 14:59:51.639891+00', '🥬', NULL, NULL, NULL, NULL),
	('169bd934-ff2e-4010-89b4-bc60c36db0b3', NULL, 'global', 'Tomate', NULL, '1 unidade (100 g)', 100.00, 15.00, 0.90, 3.10, 0.20, 1.20, NULL, 'tomate', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍅', NULL, NULL, NULL, NULL),
	('c2c31537-15bd-4e86-ab95-21edde7bd7b2', NULL, 'global', 'Cenoura crua', NULL, '1 unidade (60 g)', 60.00, 25.00, 0.60, 5.70, 0.10, 1.90, NULL, 'cenoura crua', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥕', NULL, NULL, NULL, NULL),
	('4c9bb90b-7ebb-40c6-a874-feb2a1200202', NULL, 'global', 'Whey protein (scoop médio)', NULL, '1 scoop (30 g)', 30.00, 120.00, 24.00, 2.00, 1.50, 0.00, NULL, 'whey protein scoop medio', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥤', NULL, NULL, NULL, NULL),
	('3799e366-bbac-45d9-8b40-c7b27f863ccf', NULL, 'global', 'Peito de peru', NULL, '2 fatias (40 g)', 40.00, 42.00, 8.00, 0.50, 0.80, 0.00, NULL, 'peito de peru', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🦃', NULL, NULL, NULL, NULL),
	('cef83040-4081-4e89-ae43-b969719bc2e0', NULL, 'global', 'Suco de laranja natural', NULL, '1 copo (200 ml)', 200.00, 90.00, 1.40, 21.00, 0.20, 0.40, NULL, 'suco de laranja natural', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🧃', NULL, NULL, NULL, NULL),
	('1f1d2700-0b1e-45e4-8585-2ac2757dedb5', NULL, 'global', 'Suco de uva integral', NULL, '1 copo (200 ml)', 200.00, 120.00, 0.60, 29.00, 0.20, 0.20, NULL, 'suco de uva integral', true, NULL, '2026-12-24 14:59:50.829952+00', '2026-12-24 14:59:51.639891+00', '🧃', NULL, NULL, NULL, NULL),
	('8b341168-db04-4e14-98a1-c8c82a04d90e', NULL, 'global', 'Amendoim torrado', NULL, '1 colher (15 g)', 15.00, 90.00, 4.00, 2.50, 7.50, 1.00, NULL, 'amendoim torrado', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🥜', NULL, NULL, NULL, NULL),
	('60e71622-bdfa-40b9-a831-ad74bbc35e0f', NULL, 'global', 'Castanha de caju torrada', NULL, '1 colher (15 g)', 15.00, 85.00, 2.50, 4.50, 6.50, 0.50, NULL, 'castanha de caju torrada', true, NULL, '2026-12-24 14:59:49.96606+00', '2026-12-24 14:59:51.639891+00', '🥜', NULL, NULL, NULL, NULL),
	('7effb26f-19b9-46ee-9c54-22835f78abec', NULL, 'global', 'Pasta de amendoim', NULL, '1 colher de sopa (15 g)', 15.00, 88.00, 3.80, 3.00, 7.50, 1.00, NULL, 'pasta de amendoim', true, NULL, '2026-12-24 14:59:50.829952+00', '2026-12-24 14:59:51.639891+00', '🥜', NULL, NULL, NULL, NULL),
	('b436ac1e-3a79-41ed-bf1a-ea62f3d8ed7e', NULL, 'global', 'Chocolate 70%', NULL, '2 quadrados (20 g)', 20.00, 110.00, 1.50, 8.00, 8.00, 2.00, NULL, 'chocolate 70%', true, NULL, '2026-12-24 14:59:48.717721+00', '2026-12-24 14:59:51.639891+00', '🍫', NULL, NULL, NULL, NULL),
	('baac67c6-bd32-4a81-bd0a-0046c7ba0842', NULL, 'global', 'Cuscuz de milho cozido', NULL, '1 fatia (70 g)', 70.00, 78.00, 1.80, 17.00, 0.30, 1.20, NULL, 'cuscuz de milho cozido', true, NULL, '2026-12-24 14:59:49.96606+00', '2026-12-24 14:59:51.639891+00', '🌽', NULL, NULL, NULL, NULL),
	('6a44f99a-09f5-4780-b9a9-a205c67cc8f6', NULL, 'global', 'Mel', NULL, '1 colher de sopa (15 g)', 15.00, 46.00, 0.10, 12.50, 0.00, 0.00, NULL, 'mel', true, NULL, '2026-12-24 14:59:49.96606+00', '2026-12-24 14:59:51.639891+00', '🍯', NULL, NULL, NULL, NULL),
	('579d4c98-b69e-4208-a11d-3e5673598cf3', NULL, 'global', 'Gergelim', NULL, '1 colher de sopa (10 g)', 10.00, 57.00, 1.80, 2.30, 5.00, 1.20, NULL, 'gergelim', true, NULL, '2026-12-24 14:59:50.829952+00', '2026-12-24 14:59:51.639891+00', '🌱', NULL, NULL, NULL, NULL),
	('18e26ead-e091-408f-b11b-cb565020a3a8', NULL, 'global', 'Beterraba cozida', NULL, '100 g', 100.00, 44.00, 1.70, 10.00, 0.20, 2.00, NULL, 'beterraba cozida', true, NULL, '2026-12-24 14:59:49.96606+00', '2026-12-24 14:59:51.639891+00', '🟣', NULL, NULL, NULL, NULL),
	('12bb00e9-3940-4c93-87e2-54dbcb8f980a', NULL, 'global', 'Arroz parboilizado cozido', NULL, '100 g', 100.00, 123.00, 2.91, 26.00, 0.37, 0.90, 2.00, 'arroz parboilizado cozido', true, NULL, '2026-12-24 14:59:53.63499+00', '2026-12-24 14:59:53.63499+00', '🍚', 'usda_fdc', '169708', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/169708'),
	('62f96267-f16e-49ee-a43a-4d4c433cf8a7', NULL, 'global', 'Feijão preto cozido', NULL, '1 concha (100 g)', 100.00, 132.00, 8.86, 23.70, 0.54, 8.70, 1.00, 'feijao preto cozido', true, NULL, '2026-12-24 14:59:53.63499+00', '2026-12-24 14:59:53.63499+00', '🫘', 'usda_fdc', '173735', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/173735'),
	('d264d5d6-9434-4d34-a3f2-276e9da6f43c', NULL, 'global', 'Ovo inteiro cozido (100 g)', NULL, '2 unidades (100 g)', 100.00, 155.00, 12.60, 1.12, 10.60, 0.00, 124.00, 'ovo inteiro cozido 100 g', true, NULL, '2026-12-24 14:59:53.63499+00', '2026-12-24 14:59:53.63499+00', '🥚', 'usda_fdc', '173424', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/173424'),
	('4360a43a-c1dc-44e8-b3c1-820e78fa866d', NULL, 'global', 'Carne moída magra cozida', NULL, '100 g', 100.00, 214.00, 26.60, 0.00, 11.10, 0.00, 61.00, 'carne moida magra cozida', true, NULL, '2026-12-24 14:59:53.63499+00', '2026-12-24 14:59:53.63499+00', '🥩', 'usda_fdc', '171795', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/171795'),
	('5b77c731-4a3d-497b-9494-68a1ef8e841f', NULL, 'global', 'Banana comum', NULL, '1 porção (100 g)', 100.00, 89.00, 1.09, 22.80, 0.33, 2.60, 1.00, 'banana comum', true, NULL, '2026-12-24 14:59:53.63499+00', '2026-12-24 14:59:53.63499+00', '🍌', 'usda_fdc', '173944', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/173944'),
	('ff2dbd67-2994-4595-9594-be2eab6f9011', NULL, 'global', 'Pão de forma integral', NULL, '1 fatia (25 g)', 25.00, 63.00, 3.10, 10.68, 0.88, 1.50, 114.00, 'pao de forma integral', true, NULL, '2026-12-24 14:59:53.63499+00', '2026-12-24 14:59:53.63499+00', '🍞', 'usda_fdc', '172688', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/172688'),
	('eea1be6f-6a05-4808-a310-cfc1da740cfa', NULL, 'global', 'Leite integral', NULL, '1 copo (200 ml)', 200.00, 120.00, 6.54, 9.26, 6.40, 0.00, 76.00, 'leite integral', true, NULL, '2026-12-24 14:59:53.63499+00', '2026-12-24 14:59:53.63499+00', '🥛', 'usda_fdc', '746782', 'CC0 1.0 / domínio público', 'https://fdc.nal.usda.gov/fdc-app.html#/food-details/746782'),
	('6d0c58c3-320e-4e25-b2a3-8a70b42d79b1', NULL, 'global', 'Açaí polpa sem açúcar', NULL, '100 g', 100.00, 58.00, 0.80, 6.20, 3.90, 2.00, NULL, 'acai polpa sem acucar', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🫐', NULL, NULL, NULL, NULL),
	('09669daf-35e9-42d0-90f5-30fa76186db4', NULL, 'global', 'Mamão formosa', NULL, '1 fatia (150 g)', 150.00, 54.00, 0.70, 13.50, 0.20, 2.20, NULL, 'mamao formosa', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🧡', NULL, NULL, NULL, NULL),
	('7200ad51-5df2-4b39-afdc-c03ab116c776', NULL, 'global', 'Tapioca com ovo', NULL, '1 unidade', 120.00, 210.00, 10.00, 24.00, 8.00, 1.00, NULL, 'tapioca com ovo', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🫓', NULL, NULL, NULL, NULL),
	('63548ae4-0db6-406b-9046-a0493f920be9', NULL, 'global', 'Pera', NULL, '1 unidade (150 g)', 150.00, 57.00, 0.40, 15.00, 0.10, 3.00, NULL, 'pera', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🍐', NULL, NULL, NULL, NULL),
	('3a3da999-d308-43a5-99ac-0bb4da342e86', NULL, 'global', 'Omelete simples (2 ovos)', NULL, '1 porção', 120.00, 180.00, 14.00, 1.50, 13.00, 0.00, NULL, 'omelete simples 2 ovos', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🍳', NULL, NULL, NULL, NULL),
	('102befa1-3e36-4332-ae79-fa1a342d1712', NULL, 'global', 'Vitamina de banana com leite', NULL, '1 copo (300 ml)', 300.00, 220.00, 9.00, 32.00, 6.50, 2.00, NULL, 'vitamina de banana com leite', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🥤', NULL, NULL, NULL, NULL),
	('54ca82b5-220a-4ce0-a90a-9bfe7dd8b49d', NULL, 'global', 'Pitaya', NULL, '100 g', 100.00, 50.00, 1.20, 11.00, 0.40, 1.50, NULL, 'pitaya', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🐉', NULL, NULL, NULL, NULL),
	('ad3bdd3c-a4cd-42c2-af1a-e856b99fb8d7', NULL, 'global', 'Abacaxi', NULL, '1 fatia (100 g)', 100.00, 48.00, 0.50, 12.30, 0.10, 1.00, NULL, 'abacaxi', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🍍', NULL, NULL, NULL, NULL),
	('ee512cd0-901d-4337-b678-b3a9ec484978', NULL, 'global', 'Goiaba vermelha', NULL, '1 unidade (150 g)', 150.00, 68.00, 1.10, 13.00, 0.70, 6.00, NULL, 'goiaba vermelha', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🟢', NULL, NULL, NULL, NULL),
	('7029650b-3ba3-4a7b-b71e-3464a8140bff', NULL, 'global', 'Jabuticaba', NULL, '1 xícara (100 g)', 100.00, 58.00, 0.60, 15.00, 0.10, 2.30, NULL, 'jabuticaba', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🟣', NULL, NULL, NULL, NULL),
	('1888bc4b-e4d5-470f-829e-9c609e173d1f', NULL, 'global', 'Acerola', NULL, '1 xícara (100 g)', 100.00, 32.00, 0.90, 7.70, 0.20, 1.50, NULL, 'acerola', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🍒', NULL, NULL, NULL, NULL),
	('5e6eeab3-7fd7-468c-b731-65ea4c429f59', NULL, 'global', 'Salada de frutas', NULL, '1 tigela (200 g)', 200.00, 95.00, 1.20, 23.00, 0.40, 3.50, NULL, 'salada de frutas', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🥗', NULL, NULL, NULL, NULL),
	('c1c9e2dd-24ce-42b4-8d25-8feac9555d94', NULL, 'global', 'Mingau de aveia', NULL, '1 tigela (250 g)', 250.00, 210.00, 8.00, 32.00, 5.50, 3.50, NULL, 'mingau de aveia', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🥣', NULL, NULL, NULL, NULL),
	('d6bbaff7-dc77-461b-80e0-8115aa833413', NULL, 'global', 'Coco fresco ralado', NULL, '2 colheres (20 g)', 20.00, 71.00, 0.70, 3.00, 6.70, 1.80, NULL, 'coco fresco ralado', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🥥', NULL, NULL, NULL, NULL),
	('d422a094-fe36-4d75-8738-45e803d498e9', NULL, 'global', 'Iogurte com granola e banana', NULL, '1 pote', 220.00, 260.00, 12.00, 38.00, 6.00, 3.00, NULL, 'iogurte com granola e banana', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🥣', NULL, NULL, NULL, NULL),
	('525f23f3-a47f-420d-943f-2f27c45ef20d', NULL, 'global', 'Wrap de frango e salada', NULL, '1 unidade', 220.00, 340.00, 28.00, 32.00, 10.00, 4.00, NULL, 'wrap de frango e salada', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🌯', NULL, NULL, NULL, NULL),
	('152a33ee-880d-43c9-9b10-b0f9d6f3641e', NULL, 'global', 'Caju', NULL, '1 unidade (90 g)', 90.00, 43.00, 1.00, 10.00, 0.30, 1.70, NULL, 'caju', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🥜', NULL, NULL, NULL, NULL),
	('28a4007b-f1a2-4328-bfaf-502021a91d33', NULL, 'global', 'Mexerica / tangerina', NULL, '1 unidade (100 g)', 100.00, 37.00, 0.80, 9.00, 0.20, 1.80, NULL, 'mexerica tangerina', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🍊', NULL, NULL, NULL, NULL),
	('02b7caff-5fc2-4f34-9a84-1e262538251d', NULL, 'global', 'Melão', NULL, '1 fatia (100 g)', 100.00, 28.00, 0.60, 6.50, 0.10, 0.60, NULL, 'melao', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🍈', NULL, NULL, NULL, NULL),
	('b811ff12-1eb0-48f9-8418-4ac218df9879', NULL, 'global', 'Sopa de legumes', NULL, '1 concha (250 ml)', 250.00, 90.00, 3.50, 14.00, 2.00, 3.50, NULL, 'sopa de legumes', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🍲', NULL, NULL, NULL, NULL),
	('408e89d0-4246-455c-b5e0-8fd0a8fd500d', NULL, 'global', 'Prato feito leve (arroz feijão frango salada)', NULL, '1 prato', 450.00, 520.00, 38.00, 55.00, 12.00, 8.00, NULL, 'prato feito leve arroz feijao frango salada', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🍽️', NULL, NULL, NULL, NULL),
	('cecf6f35-6c5f-4292-8e91-63994752e895', NULL, 'global', 'Maracujá', NULL, '1 unidade polpa (50 g)', 50.00, 48.00, 1.10, 6.20, 2.10, 0.80, NULL, 'maracuja', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🟡', NULL, NULL, NULL, NULL),
	('351aab0c-f73e-4efa-b1d7-b76d23cd0b18', NULL, 'global', 'Kiwi', NULL, '1 unidade (90 g)', 90.00, 55.00, 1.00, 12.00, 0.50, 2.70, NULL, 'kiwi', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🥝', NULL, NULL, NULL, NULL),
	('52f4270b-9bb1-458c-9faa-5699ed57ca8b', NULL, 'global', 'Sanduíche natural de frango', NULL, '1 unidade', 180.00, 280.00, 22.00, 28.00, 8.00, 3.00, NULL, 'sanduiche natural de frango', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00', '🥪', NULL, NULL, NULL, NULL),
	('cedd7d57-d4cb-4955-835d-9c23c2855586', NULL, 'global', 'Manga Tommy', NULL, '1 unidade (200 g)', 200.00, 120.00, 1.60, 30.00, 0.80, 3.20, NULL, 'manga tommy', false, NULL, '2026-12-24 14:59:58.943464+00', '2026-12-24 14:59:58.943464+00', '🥭', NULL, NULL, NULL, NULL),
	('19a917c3-30b4-4a26-9945-eb9b61862d7d', NULL, 'global', 'Morango', NULL, '1 xícara (144 g)', 144.00, 46.00, 1.00, 11.00, 0.40, 2.90, NULL, 'morango', false, NULL, '2026-12-24 14:59:58.943464+00', '2026-12-24 14:59:58.943464+00', '🍓', NULL, NULL, NULL, NULL),
	('2cc086a2-c3f7-41b7-811d-7104ea12e97e', NULL, 'global', 'Uva roxa', NULL, '1 cacho pequeno (100 g)', 100.00, 69.00, 0.70, 18.00, 0.20, 0.90, NULL, 'uva roxa', false, NULL, '2026-12-24 14:59:58.943464+00', '2026-12-24 14:59:58.943464+00', '🍇', NULL, NULL, NULL, NULL),
	('7ceea0a9-89bd-4328-a86d-9a0a15df3239', NULL, 'global', 'Uva verde', NULL, '1 cacho pequeno (100 g)', 100.00, 69.00, 0.70, 18.00, 0.20, 0.90, NULL, 'uva verde', false, NULL, '2026-12-24 14:59:58.943464+00', '2026-12-24 14:59:58.943464+00', '🍇', NULL, NULL, NULL, NULL),
	('4876b8ee-3377-4bf5-aff5-ad5d08bd2821', NULL, 'global', 'Cuscuz com ovo', NULL, '1 porção', 180.00, 250.00, 12.00, 28.00, 9.00, 2.00, NULL, 'cuscuz com ovo', false, NULL, '2026-12-24 14:59:58.943464+00', '2026-12-24 14:59:58.943464+00', '🌽', NULL, NULL, NULL, NULL),
	('51b28b29-4c28-4d54-a11f-77c45de28efe', NULL, 'global', 'Pão com ovo', NULL, '1 unidade', 120.00, 220.00, 11.00, 22.00, 9.50, 1.50, NULL, 'pao com ovo', false, NULL, '2026-12-24 14:59:58.943464+00', '2026-12-24 14:59:58.943464+00', '🍳', NULL, NULL, NULL, NULL),
	('c71cc173-8af4-42c1-9b9c-c4e1dbb8afbb', NULL, 'global', 'Iogurte com frutas', NULL, '1 pote (170 g)', 170.00, 150.00, 8.00, 22.00, 3.00, 1.00, NULL, 'iogurte com frutas', false, NULL, '2026-12-24 14:59:58.943464+00', '2026-12-24 14:59:58.943464+00', '🥛', NULL, NULL, NULL, NULL);

--
-- Data for Name: food_favorites; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: food_logs; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: gift_code_redemptions; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: google_calendar_connections; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: google_calendar_event_links; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: google_calendar_imports; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: google_calendar_oauth_states; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: health_ping; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.health_ping (id) VALUES
	(1);

--
-- Data for Name: launch_conversions; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: leaderboard_podium_history; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: leaderboard_week_payouts; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: level_pass_orders; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: level_reward_claims; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: mission_gift_claims; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: notifications; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: nutrition_daily_meal_claims; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: nutrition_daily_meal_states; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: nutrition_log_batch_idempotency; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: nutrition_profiles; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: nutrition_recipes; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.nutrition_recipes (id, owner_user_id, source, name, description, servings, prep_minutes, difficulty, meal_types, tags, instructions, verified, archived_at, created_at, updated_at) VALUES
	('b84820e5-9120-4c9e-8d6e-0770cd6a83fd', NULL, 'global', 'Iogurte grego com amendoim', 'Lanche proteico com gordura boa.', 1.00, 2, 'easy', '{snack,supper}', '{proteina,rapido}', '["Coloque o iogurte grego na tigela.", "Adicione banana fatiada.", "Polvilhe amendoim torrado."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 14:59:49.119899+00'),
	('c736ed07-06cb-4ca3-8d8d-8a1b0c6ec801', NULL, 'global', 'Maçã com amendoim', 'Lanche de duas mãos, sem preparo.', 1.00, 1, 'easy', '{snack}', '{rapido,sem_cozimento}', '["Lave a maçã.", "Sirva com uma colher de amendoim torrado."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 14:59:49.119899+00'),
	('064c6b41-c16d-4d70-8312-e1847941b4dc', NULL, 'global', 'Pão com queijo e suco', 'Lanche clássico da tarde.', 1.00, 5, 'easy', '{snack,breakfast}', '{classico,rapido}', '["Recheie o pão francês com queijo minas.", "Sirva com suco de laranja natural."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 14:59:49.119899+00'),
	('b1cf136a-514b-4e6f-95e2-b9cd003f20fb', NULL, 'global', 'Ceia leve de iogurte', 'Iogurte e maçã antes de dormir.', 1.00, 2, 'easy', '{supper,snack}', '{ceia,leve}', '["Sirva o iogurte natural.", "Acompanhe com maçã fatiada."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 14:59:49.119899+00'),
	('845c6f8e-1920-4f43-b37b-130216f006d6', NULL, 'global', 'Chocolate 70% com café', 'Pequeno prazer controlado.', 1.00, 1, 'easy', '{snack}', '{doce,rapido}', '["Prepare o café preto.", "Acompanhe com dois quadrados de chocolate 70%."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 14:59:49.119899+00'),
	('396bd7c0-c077-47fd-b4c6-bde485ec9878', NULL, 'global', 'Batata com ovo e azeite', 'Jantar simples e reconfortante.', 1.00, 20, 'easy', '{dinner,lunch}', '{simples,economico}', '["Aqueça a batata cozida.", "Sirva com ovos.", "Regue com azeite."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 14:59:49.119899+00'),
	('0d8f12ad-267f-459a-ba3c-e0496c3e47c6', NULL, 'global', 'Frango com arroz integral', 'Versão mais fibrosa do PF de frango.', 1.00, 25, 'easy', '{lunch,dinner}', '{integral,proteina,fitness}', '["Sirva o arroz integral.", "Adicione o frango grelhado.", "Complete com alface."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 14:59:49.119899+00'),
	('d2c641a5-ebd4-45df-a681-bb4dd88f2e46', NULL, 'global', 'Lentilha com legumes', 'Prato vegetariano colorido.', 1.00, 15, 'easy', '{lunch,dinner}', '{vegetariano,fibra,vegano}', '["Aqueça a lentilha.", "Misture cenoura e brócolis.", "Tempere com azeite."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 14:59:49.119899+00'),
	('0ddca531-1548-4dec-8b0a-c8522ed1bf0e', NULL, 'global', 'Tilápia com tomate e arroz', 'Peixe temperado com tomate e arroz soltinho.', 1.00, 25, 'medium', '{lunch,dinner}', '{peixe,leve}', '["Grelhe a tilápia com azeite.", "Sirva com arroz branco.", "Finalize com tomate fresco picado."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 14:59:49.119899+00'),
	('96b6f57d-ff25-4cab-bd01-793fd1dcae7b', NULL, 'global', 'Arroz parboilizado, feijão preto e carne moída', 'Prato completo para almoço ou jantar.', 1.00, 15, 'easy', '{lunch,dinner}', '{brasileiro,refeicao-completa}', '["Aqueça os ingredientes separadamente.", "Monte o prato e ajuste os temperos sem exagerar no sal."]', true, NULL, '2026-12-24 14:59:53.63499+00', '2026-12-24 14:59:53.63499+00'),
	('26922054-cd21-48fb-9b75-8d44ec25ac6c', NULL, 'global', 'Iogurte com mamão e aveia', 'Lanche rápido, cremoso e com fibras.', 1.00, 5, 'easy', '{breakfast,snack,supper}', '{rapido,fibras}', '["Corte o mamão.", "Misture com o iogurte e finalize com aveia."]', true, NULL, '2026-12-24 14:59:53.63499+00', '2026-12-24 14:59:53.63499+00'),
	('554d33b2-c108-47c6-a79f-32e335939ba3', NULL, 'global', 'Vitamina tropical rápida', 'Banana + aveia + leite — reforço prático (valores estimados nos alimentos).', 1.00, 5, 'easy', '{breakfast,snack}', '{pratico,rapido}', '["Bata banana, aveia e leite até ficar homogêneo.", "Sirva imediatamente."]', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00'),
	('248ba61a-3808-41b3-b907-db85fc501613', NULL, 'global', 'Prato feito Evolyn', 'Arroz, feijão, proteína e salada — combinação do dia a dia BR.', 1.00, 25, 'easy', '{lunch,dinner}', '{pratico,almoco}', '["Monte o prato com arroz e feijão.", "Adicione proteína grelhada e salada."]', false, NULL, '2026-12-24 14:59:58.546306+00', '2026-12-24 14:59:58.546306+00'),
	('1e05b75f-bed2-40d2-ad22-a1451c785f4e', NULL, 'global', 'Ovos mexidos com pão francês', 'Café proteico em poucos minutos.', 1.00, 8, 'easy', '{breakfast}', '{rapido,ovo}', '["Prepare os ovos mexidos ou use ovo cozido picado refogado.", "Sirva com pão francês."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('68598da5-6dcd-4f31-9206-a44785205490', NULL, 'global', 'Banana aveia e pasta de amendoim', 'Pré-treino ou café sem fogão.', 1.00, 5, 'easy', '{breakfast,snack}', '{rapido,sem_cozimento}', '["Amasse a banana, misture aveia e pasta de amendoim.", "Coma na hora."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('b29f1ce9-e86d-4829-ac7f-6e5046c8c5ea', NULL, 'global', 'Sanduíche de ovo no pão', 'Sanduíche clássico para sair correndo.', 1.00, 5, 'easy', '{breakfast,snack}', '{sanduiche,rapido}', '["Fatie o ovo e monte no pão integral.", "Leve ou coma na hora."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('1b351893-19f5-4940-ac93-997bede03a55', NULL, 'global', 'Pão com queijo e maçã', 'Doce-salado equilibrado no café.', 1.00, 3, 'easy', '{breakfast,snack}', '{rapido}', '["Monte o pão com queijo.", "Acompanhe com maçã fatiada."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('f93f7842-1ee6-4732-a9dd-b75c95d1f657', NULL, 'global', 'Cuscuz de milho com ovo', 'Café nordestino rápido.', 1.00, 10, 'easy', '{breakfast}', '{cuscuz,brasileiro}', '["Aqueça o cuscuz.", "Sirva com ovos cozidos ou mexidos."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('5037ebcc-3051-43e2-b6bb-ebc94adf272f', NULL, 'global', 'Iogurte aveia e laranja', 'Café cremoso com vitamina C.', 1.00, 5, 'easy', '{breakfast,snack}', '{iogurte,fibras}', '["Misture iogurte e aveia.", "Finalize com gomos de laranja."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('6e5026e5-9ede-4b32-9f3e-b2c5ab20a618', NULL, 'global', 'Iogurte granola e morango', 'Lanche crocante com fruta.', 1.00, 3, 'easy', '{breakfast,snack}', '{granola,rapido}', '["Monte iogurte, granola e morangos fatiados."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('178ae643-3360-48e1-9123-96990e34a776', NULL, 'global', 'Sanduíche rápido de atum', 'Proteína prática no lanche.', 1.00, 5, 'easy', '{snack,lunch}', '{sanduiche,atum}', '["Escorra o atum e misture com tomate picado.", "Recheie o pão integral."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('66006f16-6f50-4967-984e-0d694b046c3f', NULL, 'global', 'Smoothie de banana e aveia', 'Bebida saciante em minutos.', 1.00, 5, 'easy', '{breakfast,snack}', '{smoothie,rapido}', '["Bata banana, aveia e leite até homogeneizar."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('44c23d72-b4ae-4810-8ea6-1e595bebe678', NULL, 'global', 'Ovo cozido com banana', 'Lanche proteico sem preparo.', 1.00, 2, 'easy', '{snack}', '{sem_cozimento}', '["Sirva ovo cozido com banana."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('3ec239cc-fcbd-46f8-a3f5-ebcc066f9371', NULL, 'global', 'Pão integral com cottage', 'Lanche proteico e leve.', 1.00, 3, 'easy', '{snack}', '{cottage,rapido}', '["Espalhe cottage no pão integral."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('4f20c55b-411d-4638-ac71-263607dc05be', NULL, 'global', 'Banana com pasta de amendoim', 'Energia rápida pré ou pós treino.', 1.00, 2, 'easy', '{snack}', '{rapido}', '["Passe pasta de amendoim na banana."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('7d93ef2f-96bc-4089-a737-31628183b9bd', NULL, 'global', 'Macarrão com atum', 'Almoço rápido com massa e proteína.', 1.00, 12, 'easy', '{lunch,dinner}', '{massa,atum}', '["Aqueça o macarrão.", "Misture atum escorrido e tomate."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('3fbfca3b-8565-4283-b73e-3d7b54b82df4', NULL, 'global', 'Bowl arroz frango e legumes', 'Marmita equilibrada em bowl.', 1.00, 15, 'easy', '{lunch,dinner}', '{bowl,proteina}', '["Monte arroz, frango e legumes no bowl."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('a3a318ff-29aa-43df-8d33-7b0a84138966', NULL, 'global', 'Omelete reforçado com legumes', 'Jantar proteico com verduras.', 1.00, 12, 'easy', '{lunch,dinner}', '{ovo,legumes}', '["Refogue tomate e espinafre no azeite.", "Adicione ovos batidos e cozinhe até firmar."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('f2cb2010-6f27-48b6-a3d3-3921ab4795b9', NULL, 'global', 'Arroz carne moída e brócolis', 'Prato completo para almoço.', 1.00, 15, 'easy', '{lunch,dinner}', '{carne,legumes}', '["Monte arroz, carne moída e brócolis."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('17c770e6-e401-49b7-9361-16fa01ff23f9', NULL, 'global', 'Frango com batata cozida', 'Clássico simples de jantar.', 1.00, 15, 'easy', '{lunch,dinner}', '{frango}', '["Sirva frango grelhado com batata cozida."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('3ab33c14-bc5e-4700-8769-e5f2d19bd7f7', NULL, 'global', 'Carne magra com batata-doce', 'Prato fitness do dia a dia.', 1.00, 15, 'easy', '{lunch,dinner}', '{proteina}', '["Monte carne grelhada com batata-doce."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('03596f22-91f0-4433-8bcd-664aae089473', NULL, 'global', 'Tigela de sopa de legumes', 'Jantar leve e reconfortante.', 1.00, 10, 'easy', '{lunch,dinner}', '{sopa,leve}', '["Aqueça a sopa e acompanhe com pão integral."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('377b92c6-9676-4970-a9f0-ad2b5f04d900', NULL, 'global', 'Wrap completo de frango', 'Refeição portátil pronta.', 1.00, 5, 'easy', '{lunch,dinner,snack}', '{wrap,rapido}', '["Use o wrap montado ou aqueça levemente antes de servir."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('69510de0-a2e8-4e89-9f63-bcce49a12939', NULL, 'global', 'Aveia com leite (ceia)', 'Ceia leve antes de dormir.', 1.00, 5, 'easy', '{supper}', '{ceia,leve}', '["Misture aveia e leite morno ou frio."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('69a76118-5a83-495a-9805-55fabb1b474e', NULL, 'global', 'Iogurte com morango (ceia)', 'Doce leve para fechar o dia.', 1.00, 3, 'easy', '{supper,snack}', '{ceia}', '["Misture iogurte com morangos."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('7639f022-1491-4222-80ae-390acb053e2d', NULL, 'global', 'Sanduíche leve de peru', 'Ceia ou lanche magro.', 1.00, 4, 'easy', '{supper,snack}', '{sanduiche,leve}', '["Monte pão integral com peito de peru."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('6df98211-b8a0-4dda-b14a-1aa77df360ac', NULL, 'global', 'Vitamina leve de banana', 'Ceia líquida e leve.', 1.00, 3, 'easy', '{supper,breakfast}', '{vitamina,leve}', '["Bata ou sirva a vitamina de banana com leite."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('e6f75653-fcf7-4e68-9240-22d523e92f35', NULL, 'global', 'Tapioca ovo e queijo minas', 'Café nordestino completo.', 1.00, 10, 'easy', '{breakfast}', '{tapioca,proteina}', '["Prepare a tapioca.", "Recheie com ovo e queijo minas."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('d20dcd0e-97f7-496c-bd53-78e7d912c4b7', NULL, 'global', 'Mix de frutas da estação', 'Lanche natural sem fogão.', 1.00, 5, 'easy', '{snack,breakfast}', '{frutas}', '["Corte as frutas e sirva juntas."]', false, NULL, '2026-12-24 15:00:00.516059+00', '2026-12-24 15:00:00.516059+00'),
	('8766ce51-2a64-43c2-902a-ecd009684f5d', NULL, 'global', 'Café da manhã clássico', 'Pão, ovo e café; confira se o ovo já está cozido antes de contar o tempo.', 1.00, 10, 'easy', '{breakfast}', '{classico,rapido}', '["Confira se o ovo está cozido; se não estiver, cozinhe primeiro e conte esse tempo.", "Toste o pão e aqueça o ovo já cozido.", "Sirva com o café e a fruta previstos nos ingredientes."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('9fc68474-3e24-443a-9aed-6358ffd22c6a', NULL, 'global', 'Aveia com banana e leite', 'Aveia cremosa para fazer na hora; mexa durante o aquecimento para não transbordar.', 1.00, 8, 'easy', '{breakfast,snack}', '{aveia,fibra,rapido}', '["Coloque aveia e leite em uma panela pequena ou recipiente próprio para micro-ondas.", "Aqueça em intervalos curtos, mexendo entre eles, até chegar à textura desejada.", "Finalize com a banana; acrescente líquido se engrossar demais."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('760d4d0d-079d-4625-af93-083925a101ca', NULL, 'global', 'Iogurte com granola', 'Lanche frio de montagem rápida; mantenha o iogurte refrigerado até servir.', 1.00, 3, 'easy', '{breakfast,snack}', '{rapido,sem_cozimento}', '["Coloque o iogurte em uma tigela.", "Adicione a granola somente na hora de comer para preservar a crocância.", "Confira no rótulo se a granola atende às suas restrições."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('826d5889-77a7-4527-945c-67d262d1330c', NULL, 'global', 'Tapioca com queijo minas', 'Tapioca feita na frigideira; o tempo inclui aquecer e rechear, não o preparo de massa caseira.', 1.00, 10, 'easy', '{breakfast,snack}', '{brasileiro,tapioca}', '["Aqueça uma frigideira antiaderente em fogo médio.", "Espalhe a goma hidratada em camada uniforme e espere firmar.", "Vire, distribua o queijo, dobre e aqueça até o recheio amolecer."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('ab805de4-0106-4be5-9449-7211c367fe4a', NULL, 'global', 'Tapioca com ovo', 'Prepare o ovo antes se quiser reduzir o tempo final; a tapioca ainda exige frigideira.', 1.00, 12, 'easy', '{breakfast}', '{proteina,tapioca}', '["Prepare o ovo na frigideira e reserve.", "Espalhe a goma hidratada em frigideira aquecida e deixe firmar.", "Recheie com o ovo, dobre e sirva."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('4983b6ee-af75-4dd1-a95c-b088cf955168', NULL, 'global', 'Pão integral com requeijão', 'Montagem sem fogão; o tempo considera apenas separar e montar os ingredientes.', 1.00, 3, 'easy', '{breakfast,snack}', '{integral,rapido,sem_cozimento}', '["Separe o pão e o requeijão nas porções descritas.", "Passe o requeijão pouco antes de servir para o pão não amolecer.", "Acompanhe com a bebida ou fruta que já costuma consumir."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('e6791b4c-27cd-4816-8b51-87f3fff3aa0c', NULL, 'global', 'Omelete de tomate', 'O tomate solta água; corte pequeno e cozinhe até o centro do ovo firmar.', 1.00, 12, 'easy', '{breakfast,dinner}', '{ovo,proteina}', '["Lave e corte o tomate em cubos pequenos.", "Bata os ovos e misture o tomate.", "Cozinhe em frigideira untada em fogo baixo; vire ou tampe até o centro firmar."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('d9f9cdb3-ad9f-4f9f-8222-120315ce6bc5', NULL, 'global', 'Shake de whey com banana', 'Bebida de preparo imediato; confira a porção indicada no rótulo do suplemento.', 1.00, 3, 'easy', '{snack}', '{pos_treino,proteina,rapido,sem_cozimento}', '["Coloque leite ou bebida escolhida, banana e a porção de whey indicada no rótulo no liquidificador.", "Bata até ficar homogêneo.", "Sirva logo após preparar; ajuste a consistência com líquido."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('205cb8f5-f894-4e04-abd0-41e42cc191b1', NULL, 'global', 'Prato de frutas da manhã', 'Lave e corte as frutas na hora; não é necessário cozinhar.', 1.00, 8, 'easy', '{breakfast,snack}', '{frutas,leve,sem_cozimento,vegetariano}', '["Lave as frutas em água corrente e seque.", "Retire cascas e sementes quando necessário.", "Corte em pedaços e sirva; guarde sob refrigeração se preparar antes."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('0dfb72cd-609d-4288-aeb8-57601219a7c7', NULL, 'global', 'PF de frango', 'O tempo indicado pressupõe arroz, feijão e frango já cozidos; cozinhar do zero leva mais tempo.', 1.00, 15, 'medium', '{lunch,dinner}', '{classico,componentes_ja_cozidos,pf,proteina}', '["Use arroz, feijão e frango já cozidos; se ainda estiverem crus, prepare-os antes e não conte esta ficha como refeição pronta em 15 minutos.", "Aqueça cada item até ficar bem quente, evitando ressecar o frango.", "Monte com a salada ou acompanhamento previsto nos ingredientes."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('288ba05e-70be-40a7-a99e-8b1377dfdf3b', NULL, 'global', 'PF de carne magra', 'O tempo indicado pressupõe arroz e feijão já cozidos; a carne ainda precisa ser preparada.', 1.00, 20, 'medium', '{lunch,dinner}', '{componentes_ja_cozidos,pf,proteina}', '["Confirme que arroz e feijão estão cozidos; caso contrário, o tempo total será maior.", "Grelhe a carne em frigideira quente até o ponto seguro desejado.", "Aqueça os acompanhamentos e monte o prato."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('1dea7459-ca56-4476-aa43-86c384e6d993', NULL, 'global', 'Peixe com brócolis', 'O tempo considera filé descongelado; descongele com segurança antes de começar se necessário.', 1.00, 20, 'medium', '{lunch,dinner}', '{leve,peixe}', '["Se o peixe estiver congelado, descongele na geladeira ou pelo método indicado na embalagem.", "Cozinhe o brócolis até ficar macio, mas ainda firme.", "Grelhe o peixe em frigideira aquecida, virando uma vez, até ficar opaco e se desfazer em lascas."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('45784cf7-8e2f-4c52-8bfb-109aced84fed', NULL, 'global', 'Macarrão com frango', 'O tempo depende do cozimento da massa; frango já cozido reduz o preparo.', 1.00, 25, 'easy', '{lunch,dinner}', '{componentes_ja_cozidos,massa,proteina}', '["Cozinhe o macarrão conforme o tempo da embalagem e reserve um pouco da água do cozimento.", "Use frango já cozido ou cozinhe-o completamente antes de misturar.", "Junte o molho e os ingredientes previstos; ajuste a textura com a água reservada."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('0c7468bf-62be-40bd-8b42-7102471f6145', NULL, 'global', 'Arroz integral com lentilha', 'Prato com grãos que levam tempo para cozinhar; usar porções já cozidas torna a montagem rápida.', 1.00, 35, 'easy', '{lunch,dinner}', '{componentes_ja_cozidos,fibra,integral,vegetariano}', '["Confira se arroz integral e lentilha já estão cozidos; ambos podem exigir preparo prévio.", "Se estiverem prontos, aqueça com um pouco de água para não ressecar.", "Misture os temperos e legumes previstos e sirva."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('71e1fe35-f376-41f2-bf24-9afabe137e86', NULL, 'global', 'Salada completa com frango', 'Salada fria com frango previamente cozido; não conte o tempo de cozimento do frango nesta ficha.', 1.00, 12, 'easy', '{lunch,dinner}', '{componentes_ja_cozidos,leve,proteina,salada,sem_cozimento}', '["Lave e seque bem as folhas e os vegetais.", "Use frango já cozido e refrigerado; desfie ou corte em tiras.", "Monte perto da hora de comer e tempere somente ao servir."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('c3ce99ce-ca83-47c3-8457-b6b63b137717', NULL, 'global', 'Atum com batata-doce', 'O tempo indicado pressupõe batata-doce já cozida ou assada; o atum entra no final.', 1.00, 8, 'easy', '{lunch,dinner}', '{componentes_ja_cozidos,marmita,pos_treino,proteina}', '["Confira se a batata-doce está cozida; se não, cozinhe ou asse antes e some esse tempo.", "Escorra o atum conforme a embalagem.", "Aqueça a batata-doce e sirva com o atum e os acompanhamentos previstos."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('40862ee8-31bf-41c2-badb-3cda13ea987f', NULL, 'global', 'Marmita fitness frango', 'A ficha serve para montar porções com itens já cozidos; o preparo em lote leva mais tempo.', 1.00, 12, 'medium', '{lunch,dinner}', '{componentes_ja_cozidos,fitness,marmita,proteina}', '["Separe frango, batata-doce e brócolis já cozidos nas porções dos ingredientes.", "Aqueça completamente antes de consumir; mantenha refrigerado até aquecer.", "Ao preparar em lote, resfrie e guarde em recipientes fechados."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('33457a86-5f52-4f3e-9b6c-05ddd128e3ba', NULL, 'global', 'Arroz, feijão e ovo', 'Use arroz e feijão já cozidos para uma montagem rápida; o ovo ainda precisa cozinhar.', 1.00, 12, 'easy', '{lunch,dinner}', '{componentes_ja_cozidos,economico,pf,vegetariano}', '["Aqueça arroz e feijão já cozidos; cozinhar os grãos do zero aumenta bastante o tempo.", "Cozinhe o ovo na frigideira ou em água até o ponto desejado.", "Monte e confira se os alimentos aqueceram por completo."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('12b11f85-c945-4a64-a006-c03e3a1c33e7', NULL, 'global', 'Peixe com mandioca', 'A mandioca exige cozimento completo e pode ser preparada antes; não consuma mandioca crua.', 1.00, 30, 'medium', '{lunch,dinner}', '{brasileiro,componentes_ja_cozidos,peixe}', '["Cozinhe a mandioca em água até ficar macia por dentro; descarte a água do cozimento.", "Grelhe o peixe descongelado em frigideira até ficar opaco e se desfazer em lascas.", "Sirva com a mandioca já cozida e os temperos previstos."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('33b5e1e3-125e-4215-a43f-76fef1857e10', NULL, 'global', 'Toast de abacate e ovo', 'O pão pode ser tostado enquanto o ovo cozinha; o tempo varia com o ponto do ovo.', 1.00, 12, 'easy', '{breakfast,snack}', '{abacate,proteina}', '["Cozinhe o ovo em frigideira ou em água.", "Amasse o abacate na hora e tempere a gosto.", "Toste o pão, cubra com o abacate e sirva com o ovo."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('da8db7eb-eebc-4637-ba2d-ac2039f98dbc', NULL, 'global', 'Sanduíche de peito de peru', 'Montagem fria; mantenha frios os ingredientes que exigem refrigeração.', 1.00, 5, 'easy', '{snack,lunch}', '{lanche,rapido,sem_cozimento}', '["Separe o pão, o peito de peru e os demais ingredientes da ficha.", "Monte pouco antes de comer para o pão não ficar úmido.", "Mantenha o peito de peru refrigerado e respeite a validade após abrir."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('66cdd3cc-67cb-45b1-81d8-dd0a4de5c958', NULL, 'global', 'Cottage com mamão', 'Lanche frio de montagem; lave e corte o mamão na hora.', 1.00, 5, 'easy', '{snack,supper}', '{ceia,leve,proteina,sem_cozimento}', '["Lave o mamão antes de cortar.", "Retire sementes e corte a porção em cubos.", "Sirva com cottage refrigerado e os complementos da ficha."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('a98a3cf8-466e-4209-92c9-5681d4289272', NULL, 'global', 'Overnight oats estilo BR', 'Misture em cerca de 5 minutos e deixe na geladeira por pelo menos 6 horas; é para preparar antes, não para matar a fome na hora.', 1.00, 5, 'easy', '{breakfast}', '{aveia,meal_prep,preparar_antes,rapido,sem_cozimento}', '["Misture a aveia com o iogurte ou líquido previsto em pote limpo com tampa.", "Refrigere por pelo menos 6 horas, idealmente durante a noite; esse tempo de espera não está nos 5 minutos de preparo.", "Adicione frutas e complementos perto de servir; mantenha refrigerado."]', true, NULL, '2026-12-24 14:59:49.119899+00', '2026-12-24 15:00:07.129731+00'),
	('e709c6b4-3025-43f6-86aa-87e6664e6ec9', NULL, 'global', 'Cuscuz com ovo e queijo minas', 'Os cerca de 2 minutos de micro-ondas são só para aquecer cuscuz já hidratado e cozido; hidratação e cozimento vêm antes. Referencia de preparo consultada: https://panelinha.com.br/receita/cuscuz-de-milho-de-micro-ondas.', 1.00, 10, 'easy', '{breakfast,snack}', '{brasileiro,componentes_ja_cozidos,proteina}', '["Se o cuscuz ainda não estiver pronto, hidrate o flocão conforme a embalagem e cozinhe primeiro; essa etapa não está incluída nos 2 minutos de micro-ondas.", "Aqueça o cuscuz já cozido por cerca de 2 minutos em recipiente próprio, verificando a temperatura.", "Sirva com ovo já cozido e queijo minas nas porções da ficha."]', true, NULL, '2026-12-24 14:59:53.63499+00', '2026-12-24 15:00:07.129731+00');

--
-- Data for Name: nutrition_recipe_favorites; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: nutrition_recipe_items; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.nutrition_recipe_items (id, recipe_id, food_id, quantity, grams, "position", note) VALUES
	('0b4bdc66-89b0-4be2-8127-742e08b14064', '8766ce51-2a64-43c2-902a-ecd009684f5d', '2e9dbba9-f6b2-41e7-95ad-0aa0eb01b8e3', 1.000, NULL, 0, NULL),
	('9ac55c2e-46c9-4789-ad73-0fbc4f64c244', '8766ce51-2a64-43c2-902a-ecd009684f5d', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 1.000, NULL, 1, NULL),
	('e08fdf71-987b-4e0b-a4e9-1963f3e4ead4', '8766ce51-2a64-43c2-902a-ecd009684f5d', '9052c019-98f9-47c7-9d4f-f68c5a063ed7', 1.000, NULL, 2, NULL),
	('abca73bd-da50-405e-99c7-2afe369eefea', '8766ce51-2a64-43c2-902a-ecd009684f5d', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 1.000, NULL, 3, NULL),
	('9a63c6ca-4af8-47bf-93ab-2dd421f2367e', '9fc68474-3e24-443a-9aed-6358ffd22c6a', '7fd37d3d-b42c-458a-9005-360583237033', 1.000, NULL, 0, NULL),
	('b03bb037-3515-46c7-be72-2f275821444b', '9fc68474-3e24-443a-9aed-6358ffd22c6a', '56d9f380-696b-46fb-87db-20c7a3b8d704', 1.000, NULL, 1, NULL),
	('e4542ef9-e02f-45d8-8a5e-440f1b74a080', '9fc68474-3e24-443a-9aed-6358ffd22c6a', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 1.000, NULL, 2, NULL),
	('1377f0de-0dad-4bfc-b5c0-535db6776c46', '760d4d0d-079d-4625-af93-083925a101ca', '3cceb6dd-824b-4832-8940-17a9b3fe2e6c', 1.000, NULL, 0, NULL),
	('a6ff6884-ce09-4906-b2c2-f104a42bfe81', '760d4d0d-079d-4625-af93-083925a101ca', '898b1fab-5c8e-41eb-8f98-6dfddb6b80f6', 1.000, NULL, 1, NULL),
	('eefb5435-9439-4865-ae42-41dea2568ffa', '760d4d0d-079d-4625-af93-083925a101ca', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 0.500, NULL, 2, NULL),
	('1cffcf79-5b3a-4bed-b1b7-83c53b798b3a', '826d5889-77a7-4527-945c-67d262d1330c', '2bf7e7cc-ad33-4a90-b72f-e75bd7a5a770', 1.000, NULL, 0, NULL),
	('ecbe7da0-778f-469c-9b4c-78c2a76f687d', '826d5889-77a7-4527-945c-67d262d1330c', '3b773514-1141-4c1b-9f04-cf679c7fe295', 2.000, NULL, 1, NULL),
	('3021ba2a-a127-4e39-942e-616b22cbc77a', 'ab805de4-0106-4be5-9449-7211c367fe4a', '2bf7e7cc-ad33-4a90-b72f-e75bd7a5a770', 1.000, NULL, 0, NULL),
	('b856020f-7a76-44bb-8f0a-526389d58632', 'ab805de4-0106-4be5-9449-7211c367fe4a', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 1.000, NULL, 1, NULL),
	('c1e658a6-9453-47cd-812f-ecf795311eb7', '4983b6ee-af75-4dd1-a95c-b088cf955168', 'e16e67f4-7cad-4af8-986d-bce6580c2b01', 2.000, NULL, 0, NULL),
	('3e6b589f-2070-4db8-8bfd-d87c259724b1', '4983b6ee-af75-4dd1-a95c-b088cf955168', '946df82d-6e73-4347-9e5c-f9080fcae4a9', 1.000, NULL, 1, NULL),
	('a7708991-2aed-42ed-82ab-44232e9627b1', '4983b6ee-af75-4dd1-a95c-b088cf955168', '9052c019-98f9-47c7-9d4f-f68c5a063ed7', 1.000, NULL, 2, NULL),
	('6d053c53-56d8-4efd-aad7-0cc2d3cd0c98', 'e6791b4c-27cd-4816-8b51-87f3fff3aa0c', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 2.000, NULL, 0, NULL),
	('f833063f-b124-4bd4-959f-f6991b55bd4a', 'e6791b4c-27cd-4816-8b51-87f3fff3aa0c', '169bd934-ff2e-4010-89b4-bc60c36db0b3', 1.000, NULL, 1, NULL),
	('555ad431-e62e-45e7-ae92-458d0fd35976', 'e6791b4c-27cd-4816-8b51-87f3fff3aa0c', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 2, NULL),
	('bab3c235-ffe1-4619-a5df-415382bd79c2', 'd9f9cdb3-ad9f-4f9f-8222-120315ce6bc5', '4c9bb90b-7ebb-40c6-a874-feb2a1200202', 1.000, NULL, 0, NULL),
	('22c6cbf5-f325-4703-a60d-7bc0f20dd1ee', 'd9f9cdb3-ad9f-4f9f-8222-120315ce6bc5', '56d9f380-696b-46fb-87db-20c7a3b8d704', 1.000, NULL, 1, NULL),
	('60363cd8-af75-4643-97dc-39f61230b41e', 'd9f9cdb3-ad9f-4f9f-8222-120315ce6bc5', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 1.000, NULL, 2, NULL),
	('46f5d5a9-bc2c-4bdf-b2c7-7a07ccc2bc7d', '205cb8f5-f894-4e04-abd0-41e42cc191b1', '7eb66333-fecb-495a-84e8-eac084ddb34e', 1.000, NULL, 0, NULL),
	('cb2ca269-b696-4986-91eb-f2911f2c8360', '205cb8f5-f894-4e04-abd0-41e42cc191b1', '7b0aecec-2fc1-4235-8ba5-e1edd6f69ab3', 1.000, NULL, 1, NULL),
	('fc3b8bdb-96aa-421a-aff1-ca479066c1ea', '205cb8f5-f894-4e04-abd0-41e42cc191b1', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 1.000, NULL, 2, NULL),
	('9626ce0f-2f06-4b9d-aaed-5325402598e7', '0dfb72cd-609d-4288-aeb8-57601219a7c7', 'b272d32e-3edc-40b6-b61a-1a37b215722e', 3.000, NULL, 0, NULL),
	('24916c7b-4f37-4eff-96d1-ec27f9dce47a', '0dfb72cd-609d-4288-aeb8-57601219a7c7', '85dfcfd1-8164-4fc5-9e52-834309049273', 1.000, NULL, 1, NULL),
	('71fb07f6-4352-4e1a-8133-8d4d8676e431', '0dfb72cd-609d-4288-aeb8-57601219a7c7', '1d99ca4b-88c4-4107-ab39-3191222ab8a6', 1.000, NULL, 2, NULL),
	('7268ee44-9079-43d4-9300-2bba00959d7b', '0dfb72cd-609d-4288-aeb8-57601219a7c7', 'ab3d815b-30d5-416b-87da-c287b8a793b4', 1.000, NULL, 3, NULL),
	('b504250b-2120-47d3-ba04-84b11be1ae82', '0dfb72cd-609d-4288-aeb8-57601219a7c7', '169bd934-ff2e-4010-89b4-bc60c36db0b3', 0.500, NULL, 4, NULL),
	('40d52e21-acc7-4b17-9a2d-c0ee5bcef15f', '0dfb72cd-609d-4288-aeb8-57601219a7c7', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 5, NULL),
	('919b3a04-150d-45db-a876-a6ccc224e92d', '288ba05e-70be-40a7-a99e-8b1377dfdf3b', 'b272d32e-3edc-40b6-b61a-1a37b215722e', 3.000, NULL, 0, NULL),
	('6c89f059-748d-47d3-89a2-702c6859f554', '288ba05e-70be-40a7-a99e-8b1377dfdf3b', '85dfcfd1-8164-4fc5-9e52-834309049273', 1.000, NULL, 1, NULL),
	('18a05da7-b920-4759-a2f0-0447274111bc', '288ba05e-70be-40a7-a99e-8b1377dfdf3b', '57df06a4-e1aa-4ef6-a918-d482662e6461', 1.000, NULL, 2, NULL),
	('244544b8-6e45-4527-bffc-33cd1460b1ae', '288ba05e-70be-40a7-a99e-8b1377dfdf3b', '8f217189-4ab0-4736-8104-1fabc84bac19', 1.000, NULL, 3, NULL),
	('eb0cf06c-4806-4cdb-bca7-219a818c0178', '1dea7459-ca56-4476-aa43-86c384e6d993', '7b8e3f1f-e79a-458a-b3ee-7459bd8f5175', 1.000, NULL, 0, NULL),
	('bae111c3-9bb3-415f-ab5e-9ff6165e1c44', '1dea7459-ca56-4476-aa43-86c384e6d993', 'b272d32e-3edc-40b6-b61a-1a37b215722e', 2.000, NULL, 1, NULL),
	('61f64d8d-86da-4be3-aa0d-c237451da2f3', '1dea7459-ca56-4476-aa43-86c384e6d993', '86f3f796-3b7b-47b7-8f4d-21d3967ece5c', 1.000, NULL, 2, NULL),
	('51171614-c0b9-4711-b8bf-9a19c76c1c38', '1dea7459-ca56-4476-aa43-86c384e6d993', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 3, NULL),
	('37a14f6b-6717-4dd5-8903-652b2bf9dc9f', '45784cf7-8e2f-4c52-8bfb-109aced84fed', '7b02c662-2b7f-4ab5-891f-f7db063453e5', 1.500, NULL, 0, NULL),
	('cada1f18-a63a-4dce-824b-63be46bc9990', '45784cf7-8e2f-4c52-8bfb-109aced84fed', '1d99ca4b-88c4-4107-ab39-3191222ab8a6', 0.800, NULL, 1, NULL),
	('84d765e8-8a09-4eef-ab90-4e17fd3032e4', '45784cf7-8e2f-4c52-8bfb-109aced84fed', '169bd934-ff2e-4010-89b4-bc60c36db0b3', 1.000, NULL, 2, NULL),
	('f8b7342c-4a40-4138-a5a1-2e1cda826302', '45784cf7-8e2f-4c52-8bfb-109aced84fed', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 3, NULL),
	('0dd50daa-3fcd-42be-8f9b-52ee72e1072e', '0c7468bf-62be-40bd-8b42-7102471f6145', '8588bd8b-1235-4cac-be14-86abf4bae10e', 3.000, NULL, 0, NULL),
	('a774faee-f8c8-467e-a5a2-28ca3c062035', '0c7468bf-62be-40bd-8b42-7102471f6145', '107bd7d2-6d82-400c-b971-f01214c87239', 1.000, NULL, 1, NULL),
	('aa602282-b003-4721-806f-9906ed8f52b3', '0c7468bf-62be-40bd-8b42-7102471f6145', 'c2c31537-15bd-4e86-ab95-21edde7bd7b2', 1.000, NULL, 2, NULL),
	('c4995ef3-3253-4232-99a1-9994c4f92ea2', '0c7468bf-62be-40bd-8b42-7102471f6145', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 3, NULL),
	('25c664a7-7797-4768-9fb6-4cc25f8b450a', '71e1fe35-f376-41f2-bf24-9afabe137e86', 'ab3d815b-30d5-416b-87da-c287b8a793b4', 2.000, NULL, 0, NULL),
	('cd33cbc2-a231-4cfe-8666-bafed74f9f8d', '71e1fe35-f376-41f2-bf24-9afabe137e86', '169bd934-ff2e-4010-89b4-bc60c36db0b3', 1.000, NULL, 1, NULL),
	('4269541f-1114-4db1-bc2f-3a085f80fa58', '71e1fe35-f376-41f2-bf24-9afabe137e86', 'c2c31537-15bd-4e86-ab95-21edde7bd7b2', 1.000, NULL, 2, NULL),
	('7bd74ab5-f297-4df4-b0fe-350580913d0b', '71e1fe35-f376-41f2-bf24-9afabe137e86', '1d99ca4b-88c4-4107-ab39-3191222ab8a6', 1.000, NULL, 3, NULL),
	('904f07bc-3437-409c-b681-f9393925c548', '71e1fe35-f376-41f2-bf24-9afabe137e86', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 4, NULL),
	('5f63006b-69f2-4fba-86f4-3e3962875a39', 'c3ce99ce-ca83-47c3-8457-b6b63b137717', 'aeb3acd7-6179-4787-9161-785c9978c831', 1.000, NULL, 0, NULL),
	('64af7d0a-6574-4c3d-867c-ee2e8c0c13c9', 'c3ce99ce-ca83-47c3-8457-b6b63b137717', '089b7c8e-cb5f-42d9-b08f-68c2da4f5833', 1.500, NULL, 1, NULL),
	('d8391187-3d7d-4a4d-9280-fa5d9253d892', 'c3ce99ce-ca83-47c3-8457-b6b63b137717', '86f3f796-3b7b-47b7-8f4d-21d3967ece5c', 1.000, NULL, 2, NULL),
	('1e94136a-e891-410d-9e15-c1e5cd7b7dc2', '40862ee8-31bf-41c2-badb-3cda13ea987f', '1d99ca4b-88c4-4107-ab39-3191222ab8a6', 1.200, NULL, 0, NULL),
	('6514a0cd-b75c-4045-b978-14fa322fb257', '40862ee8-31bf-41c2-badb-3cda13ea987f', '089b7c8e-cb5f-42d9-b08f-68c2da4f5833', 1.500, NULL, 1, NULL),
	('5c826174-cab6-45c4-bce3-70d3a666b93f', '40862ee8-31bf-41c2-badb-3cda13ea987f', '86f3f796-3b7b-47b7-8f4d-21d3967ece5c', 1.000, NULL, 2, NULL),
	('79cabd27-1b1b-4065-9278-b1fc94af58e7', '40862ee8-31bf-41c2-badb-3cda13ea987f', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 0.500, NULL, 3, NULL),
	('969cf3b3-22df-4121-b32a-93bd479e7dc2', '33457a86-5f52-4f3e-9b6c-05ddd128e3ba', 'b272d32e-3edc-40b6-b61a-1a37b215722e', 3.000, NULL, 0, NULL),
	('a36a3904-23dc-42bc-a9d4-87239fd16b84', '33457a86-5f52-4f3e-9b6c-05ddd128e3ba', '85dfcfd1-8164-4fc5-9e52-834309049273', 1.000, NULL, 1, NULL),
	('5af763b6-5de1-40cc-817d-502b3b971583', '33457a86-5f52-4f3e-9b6c-05ddd128e3ba', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 2.000, NULL, 2, NULL),
	('25f2608e-2cab-422f-8092-0211cf0e4b60', '33457a86-5f52-4f3e-9b6c-05ddd128e3ba', 'ab3d815b-30d5-416b-87da-c287b8a793b4', 1.000, NULL, 3, NULL),
	('4c638d03-324c-4c82-9991-ad3ea47da8d8', '12b11f85-c945-4a64-a006-c03e3a1c33e7', '7b8e3f1f-e79a-458a-b3ee-7459bd8f5175', 1.000, NULL, 0, NULL),
	('dca90a20-19ba-4fb8-b4be-9ef879046b8a', '12b11f85-c945-4a64-a006-c03e3a1c33e7', '78fa19f6-f54e-4b53-aecd-be0818e4539e', 1.000, NULL, 1, NULL),
	('526924d5-a89b-4245-a743-432d60ce0fb1', '12b11f85-c945-4a64-a006-c03e3a1c33e7', 'ab3d815b-30d5-416b-87da-c287b8a793b4', 1.000, NULL, 2, NULL),
	('1f9daab8-ec82-4054-8097-1661a5fb71ae', '12b11f85-c945-4a64-a006-c03e3a1c33e7', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 3, NULL),
	('ab290d16-b8f2-472f-b067-0b0552526038', '33b5e1e3-125e-4215-a43f-76fef1857e10', 'e16e67f4-7cad-4af8-986d-bce6580c2b01', 2.000, NULL, 0, NULL),
	('e4c5168c-a3e1-4f2a-a472-c65b93a33792', '33b5e1e3-125e-4215-a43f-76fef1857e10', 'c8481089-90ce-4e6f-acda-ee9e97516462', 1.000, NULL, 1, NULL),
	('7a55107f-fffd-4f04-b49f-c5ca4090b90e', '33b5e1e3-125e-4215-a43f-76fef1857e10', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 1.000, NULL, 2, NULL),
	('1c2ea944-4860-4172-b040-c9446c9d2d46', '33b5e1e3-125e-4215-a43f-76fef1857e10', '169bd934-ff2e-4010-89b4-bc60c36db0b3', 0.500, NULL, 3, NULL),
	('8d0c884d-cdaa-4746-9708-fbc2de711b16', 'da8db7eb-eebc-4637-ba2d-ac2039f98dbc', 'e16e67f4-7cad-4af8-986d-bce6580c2b01', 2.000, NULL, 0, NULL),
	('e05ab4ba-b639-4468-b54c-f152f74e931d', 'da8db7eb-eebc-4637-ba2d-ac2039f98dbc', '3799e366-bbac-45d9-8b40-c7b27f863ccf', 1.000, NULL, 1, NULL),
	('f0ca2d76-83b1-402d-bca0-3b97a12f5c7a', 'da8db7eb-eebc-4637-ba2d-ac2039f98dbc', '946df82d-6e73-4347-9e5c-f9080fcae4a9', 1.000, NULL, 2, NULL),
	('493f633e-4922-451b-ab0c-0c6abecd6ead', 'da8db7eb-eebc-4637-ba2d-ac2039f98dbc', 'ab3d815b-30d5-416b-87da-c287b8a793b4', 1.000, NULL, 3, NULL),
	('5d88fc86-9698-4893-ae45-bf8444be2c9f', '66cdd3cc-67cb-45b1-81d8-dd0a4de5c958', '9e6f2b55-19d9-448c-9a9b-e8539490e0d9', 1.000, NULL, 0, NULL),
	('f015959b-3248-49ee-998b-c9655638cf68', '66cdd3cc-67cb-45b1-81d8-dd0a4de5c958', '7eb66333-fecb-495a-84e8-eac084ddb34e', 1.000, NULL, 1, NULL),
	('3695373e-27a4-4372-a210-81eec6119324', '66cdd3cc-67cb-45b1-81d8-dd0a4de5c958', '898b1fab-5c8e-41eb-8f98-6dfddb6b80f6', 0.500, NULL, 2, NULL),
	('1617cfe7-b5e9-4db8-bc58-265eb9743551', 'b84820e5-9120-4c9e-8d6e-0770cd6a83fd', '89157fc7-af00-444a-b53c-153d3a3e7dd0', 1.000, NULL, 0, NULL),
	('23b0674d-f61f-4c38-bfa4-f1466f3f60ee', 'b84820e5-9120-4c9e-8d6e-0770cd6a83fd', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 0.500, NULL, 1, NULL),
	('ec065f58-1891-47d2-a62e-49dc063f36e9', 'b84820e5-9120-4c9e-8d6e-0770cd6a83fd', '8b341168-db04-4e14-98a1-c8c82a04d90e', 1.000, NULL, 2, NULL),
	('864264b4-51d2-4fac-b218-838fab3438c5', 'c736ed07-06cb-4ca3-8d8d-8a1b0c6ec801', '253a9bf9-ce3b-47f6-a38f-8a15a54473b0', 1.000, NULL, 0, NULL),
	('d17a42f9-2660-44c0-b0e9-f8f4eba78000', 'c736ed07-06cb-4ca3-8d8d-8a1b0c6ec801', '8b341168-db04-4e14-98a1-c8c82a04d90e', 1.000, NULL, 1, NULL),
	('4585ce32-c995-4d28-8066-746e6edc8487', '064c6b41-c16d-4d70-8312-e1847941b4dc', '2e9dbba9-f6b2-41e7-95ad-0aa0eb01b8e3', 1.000, NULL, 0, NULL),
	('1391dece-6672-427d-b611-344d2ec650ba', '064c6b41-c16d-4d70-8312-e1847941b4dc', '3b773514-1141-4c1b-9f04-cf679c7fe295', 1.000, NULL, 1, NULL),
	('2cd35c8c-ca47-4057-84c5-ab91c56732e1', '064c6b41-c16d-4d70-8312-e1847941b4dc', 'cef83040-4081-4e89-ae43-b969719bc2e0', 1.000, NULL, 2, NULL),
	('098a07d6-2e91-4cee-beaa-63cb5ced6877', 'b1cf136a-514b-4e6f-95e2-b9cd003f20fb', '3cceb6dd-824b-4832-8940-17a9b3fe2e6c', 1.000, NULL, 0, NULL),
	('ff7f5176-7a8c-428b-b19a-27832b4a519d', 'b1cf136a-514b-4e6f-95e2-b9cd003f20fb', '253a9bf9-ce3b-47f6-a38f-8a15a54473b0', 1.000, NULL, 1, NULL),
	('ce138d0b-bdcc-4b14-87e9-9b391bf669a5', '845c6f8e-1920-4f43-b37b-130216f006d6', 'b436ac1e-3a79-41ed-bf1a-ea62f3d8ed7e', 1.000, NULL, 0, NULL),
	('1cc456f3-cef1-4446-9d09-6ad285748be3', '845c6f8e-1920-4f43-b37b-130216f006d6', '9052c019-98f9-47c7-9d4f-f68c5a063ed7', 1.000, NULL, 1, NULL),
	('9fb42eac-371d-4f1a-ab94-af20b572ad13', '396bd7c0-c077-47fd-b4c6-bde485ec9878', '8f217189-4ab0-4736-8104-1fabc84bac19', 1.500, NULL, 0, NULL),
	('0893ad9a-287a-4568-ae89-d303edf1497b', '396bd7c0-c077-47fd-b4c6-bde485ec9878', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 2.000, NULL, 1, NULL),
	('0efdfb16-0d47-4a51-8d92-dfac7185baf3', '396bd7c0-c077-47fd-b4c6-bde485ec9878', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 2, NULL),
	('2dc94d67-d3e1-4e63-a517-18c6b79d418f', '0d8f12ad-267f-459a-ba3c-e0496c3e47c6', '8588bd8b-1235-4cac-be14-86abf4bae10e', 3.000, NULL, 0, NULL),
	('cccbf079-1257-41a6-92a4-a505dd33ee27', '0d8f12ad-267f-459a-ba3c-e0496c3e47c6', '1d99ca4b-88c4-4107-ab39-3191222ab8a6', 1.000, NULL, 1, NULL),
	('271264ab-ea81-4eb7-a0ea-f3073f3ee97d', '0d8f12ad-267f-459a-ba3c-e0496c3e47c6', 'ab3d815b-30d5-416b-87da-c287b8a793b4', 1.000, NULL, 2, NULL),
	('bf0cc75e-3ca0-43f6-9f1b-e3df812f4892', '0d8f12ad-267f-459a-ba3c-e0496c3e47c6', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 0.500, NULL, 3, NULL),
	('28aeeae1-4279-4375-9a65-fd7dbdd25163', 'd2c641a5-ebd4-45df-a681-bb4dd88f2e46', '107bd7d2-6d82-400c-b971-f01214c87239', 1.500, NULL, 0, NULL),
	('d43787c0-11c1-43c4-8da1-1a1e6a3f3dac', 'd2c641a5-ebd4-45df-a681-bb4dd88f2e46', 'c2c31537-15bd-4e86-ab95-21edde7bd7b2', 1.000, NULL, 1, NULL),
	('8c7f2aea-9504-46b4-bc03-81ac7af984fe', 'd2c641a5-ebd4-45df-a681-bb4dd88f2e46', '86f3f796-3b7b-47b7-8f4d-21d3967ece5c', 1.000, NULL, 2, NULL),
	('a8362f4f-7e0e-486d-bc5d-d0efe51cc9b2', 'd2c641a5-ebd4-45df-a681-bb4dd88f2e46', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 3, NULL),
	('05a12260-a364-41d3-b0e4-5ab8dac9f084', 'a98a3cf8-466e-4209-92c9-5681d4289272', '7fd37d3d-b42c-458a-9005-360583237033', 1.000, NULL, 0, NULL),
	('c6c0e6af-1de5-4f15-89f8-e5898927991a', 'a98a3cf8-466e-4209-92c9-5681d4289272', '3cceb6dd-824b-4832-8940-17a9b3fe2e6c', 1.000, NULL, 1, NULL),
	('b258f0b6-5206-47ee-a7d2-afb15eaa7d6a', 'a98a3cf8-466e-4209-92c9-5681d4289272', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 0.500, NULL, 2, NULL),
	('23aeca1e-93da-4b0f-80f1-e2ae07c19bd4', 'a98a3cf8-466e-4209-92c9-5681d4289272', '898b1fab-5c8e-41eb-8f98-6dfddb6b80f6', 0.500, NULL, 3, NULL),
	('224706b7-248e-48f7-a399-fba7f873fa68', '0ddca531-1548-4dec-8b0a-c8522ed1bf0e', '7b8e3f1f-e79a-458a-b3ee-7459bd8f5175', 1.000, NULL, 0, NULL),
	('54039a58-5749-4fff-a968-ccb752874793', '0ddca531-1548-4dec-8b0a-c8522ed1bf0e', 'b272d32e-3edc-40b6-b61a-1a37b215722e', 2.500, NULL, 1, NULL),
	('047c0497-33c6-473a-a9ce-9a55a7ab7f60', '0ddca531-1548-4dec-8b0a-c8522ed1bf0e', '169bd934-ff2e-4010-89b4-bc60c36db0b3', 1.000, NULL, 2, NULL),
	('f036a0ee-4a18-4898-8494-428fc71af937', '0ddca531-1548-4dec-8b0a-c8522ed1bf0e', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 3, NULL),
	('e72b86d4-dcde-4792-8495-0f94ea673e8a', 'e709c6b4-3025-43f6-86aa-87e6664e6ec9', 'baac67c6-bd32-4a81-bd0a-0046c7ba0842', 1.000, NULL, 0, NULL),
	('4690658d-baa1-4eef-bf16-01342f6436b1', 'e709c6b4-3025-43f6-86aa-87e6664e6ec9', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 2.000, NULL, 1, NULL),
	('9760902c-7dd3-4140-9fef-0669d4bd1ba0', 'e709c6b4-3025-43f6-86aa-87e6664e6ec9', '3b773514-1141-4c1b-9f04-cf679c7fe295', 1.000, NULL, 2, NULL),
	('a6b113da-abfc-436c-a340-a7c0fbc687eb', '96b6f57d-ff25-4cab-bd01-793fd1dcae7b', '12bb00e9-3940-4c93-87e2-54dbcb8f980a', 1.000, 120.00, 0, NULL),
	('1e8d74d5-7340-494b-ba09-35c2b5e7640d', '96b6f57d-ff25-4cab-bd01-793fd1dcae7b', '62f96267-f16e-49ee-a43a-4d4c433cf8a7', 1.000, 100.00, 1, NULL),
	('27af7375-96d3-45e9-a753-9ffedb00e3bd', '96b6f57d-ff25-4cab-bd01-793fd1dcae7b', '4360a43a-c1dc-44e8-b3c1-820e78fa866d', 1.000, 100.00, 2, NULL),
	('5b2c10b9-2089-4f5a-abe0-534a6fcc49d0', '26922054-cd21-48fb-9b75-8d44ec25ac6c', '3cceb6dd-824b-4832-8940-17a9b3fe2e6c', 1.000, NULL, 0, NULL),
	('5e7cb68c-bfea-432d-8d8d-e1b127af2271', '26922054-cd21-48fb-9b75-8d44ec25ac6c', '7eb66333-fecb-495a-84e8-eac084ddb34e', 1.000, NULL, 1, NULL),
	('76dc6df3-ecbd-40d7-8a66-e1f5f0527174', '26922054-cd21-48fb-9b75-8d44ec25ac6c', '7fd37d3d-b42c-458a-9005-360583237033', 1.000, NULL, 2, NULL),
	('31410a83-c230-4f1f-b426-0b4c25f7e803', '554d33b2-c108-47c6-a79f-32e335939ba3', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 1.000, NULL, 0, NULL),
	('36748bfa-aea4-4c4f-848e-341be1e1cc45', '554d33b2-c108-47c6-a79f-32e335939ba3', '7fd37d3d-b42c-458a-9005-360583237033', 1.000, NULL, 1, NULL),
	('f4f13f78-6fdb-4b2d-b54d-8a9743ae2a53', '554d33b2-c108-47c6-a79f-32e335939ba3', '56d9f380-696b-46fb-87db-20c7a3b8d704', 1.000, NULL, 2, NULL),
	('67659513-e348-4776-ab74-f6ee03ab7b19', '248ba61a-3808-41b3-b907-db85fc501613', 'b272d32e-3edc-40b6-b61a-1a37b215722e', 3.000, NULL, 0, NULL),
	('bc8c936b-a08f-4bde-915c-fbf1dab20f47', '248ba61a-3808-41b3-b907-db85fc501613', '85dfcfd1-8164-4fc5-9e52-834309049273', 1.000, NULL, 1, NULL),
	('cbdebdb2-e8a0-4450-8418-ec2cbe24a51f', '248ba61a-3808-41b3-b907-db85fc501613', '1d99ca4b-88c4-4107-ab39-3191222ab8a6', 1.000, NULL, 2, NULL),
	('4b649dd1-2b64-466d-804e-5d8b6e362a9c', '248ba61a-3808-41b3-b907-db85fc501613', 'ab3d815b-30d5-416b-87da-c287b8a793b4', 1.000, NULL, 3, NULL),
	('6ea50841-e708-4fc7-9c3e-7cd3cb70b6ce', '248ba61a-3808-41b3-b907-db85fc501613', '169bd934-ff2e-4010-89b4-bc60c36db0b3', 0.500, NULL, 4, NULL),
	('253e07de-ae7e-4bff-9b6a-e9f4cb817089', '1e05b75f-bed2-40d2-ad22-a1451c785f4e', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 2.000, NULL, 0, NULL),
	('b2da786e-6806-4a7b-8e9f-f2176ee1f088', '1e05b75f-bed2-40d2-ad22-a1451c785f4e', '2e9dbba9-f6b2-41e7-95ad-0aa0eb01b8e3', 1.000, NULL, 1, NULL),
	('ef1291c3-b540-4d0f-8b9b-f15ec8deae06', '68598da5-6dcd-4f31-9206-a44785205490', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 1.000, NULL, 0, NULL),
	('3cd02c73-6c4a-4f42-b7cd-6f307660c02d', '68598da5-6dcd-4f31-9206-a44785205490', '7fd37d3d-b42c-458a-9005-360583237033', 0.500, NULL, 1, NULL),
	('2f3e20d1-c124-449c-b4cd-7a36cc3662bf', '68598da5-6dcd-4f31-9206-a44785205490', '7effb26f-19b9-46ee-9c54-22835f78abec', 1.000, NULL, 2, NULL),
	('3fea2f39-a66a-4a6f-a165-7ad1ebfcfc3a', 'b29f1ce9-e86d-4829-ac7f-6e5046c8c5ea', 'c7f16e03-ee86-4e21-b775-1665be40e9c6', 2.000, NULL, 0, NULL),
	('ff9e01e5-e9dd-43f8-bae7-41073802850c', 'b29f1ce9-e86d-4829-ac7f-6e5046c8c5ea', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 1.000, NULL, 1, NULL),
	('e7751596-88bc-46b0-9ed0-b8cf56be35c8', '1b351893-19f5-4940-ac93-997bede03a55', '2e9dbba9-f6b2-41e7-95ad-0aa0eb01b8e3', 1.000, NULL, 0, NULL),
	('f28b0b00-491a-4b20-a3fb-bd164ac48794', '1b351893-19f5-4940-ac93-997bede03a55', '3b773514-1141-4c1b-9f04-cf679c7fe295', 1.000, NULL, 1, NULL),
	('e2160304-9f81-4f34-80f0-c0fce0729baf', '1b351893-19f5-4940-ac93-997bede03a55', '253a9bf9-ce3b-47f6-a38f-8a15a54473b0', 1.000, NULL, 2, NULL),
	('24495d35-1d16-4841-a354-7d5713dba987', 'f93f7842-1ee6-4732-a9dd-b75c95d1f657', 'baac67c6-bd32-4a81-bd0a-0046c7ba0842', 1.000, NULL, 0, NULL),
	('12bdd3ce-fbf1-48fd-819b-2e5220fce5ec', 'f93f7842-1ee6-4732-a9dd-b75c95d1f657', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 2.000, NULL, 1, NULL),
	('8663d3b9-660b-423b-9fe7-08b616bb056e', '5037ebcc-3051-43e2-b6bb-ebc94adf272f', '3cceb6dd-824b-4832-8940-17a9b3fe2e6c', 1.000, NULL, 0, NULL),
	('1f0e8dc3-c05f-4d50-90dd-b6de2d18de48', '5037ebcc-3051-43e2-b6bb-ebc94adf272f', '7fd37d3d-b42c-458a-9005-360583237033', 0.500, NULL, 1, NULL),
	('2f94eeca-9416-4a76-a1e3-9e8c97ead9bd', '5037ebcc-3051-43e2-b6bb-ebc94adf272f', '7b0aecec-2fc1-4235-8ba5-e1edd6f69ab3', 1.000, NULL, 2, NULL),
	('8770a022-0d04-4dfb-b657-90e22b54d38e', '6e5026e5-9ede-4b32-9f3e-b2c5ab20a618', '3cceb6dd-824b-4832-8940-17a9b3fe2e6c', 1.000, NULL, 0, NULL),
	('86af1f5c-d626-47c4-9e0b-73e4b47383ec', '6e5026e5-9ede-4b32-9f3e-b2c5ab20a618', '898b1fab-5c8e-41eb-8f98-6dfddb6b80f6', 1.000, NULL, 1, NULL),
	('61251bf8-29a3-41d7-b795-8d2889faa340', '6e5026e5-9ede-4b32-9f3e-b2c5ab20a618', '19a917c3-30b4-4a26-9945-eb9b61862d7d', 1.000, NULL, 2, NULL),
	('cf12e508-dd46-49f1-971e-5520bbe7ee83', '178ae643-3360-48e1-9123-96990e34a776', 'e16e67f4-7cad-4af8-986d-bce6580c2b01', 2.000, NULL, 0, NULL),
	('c0bc5d0d-8eff-42ec-a5c7-15cfc6c832fe', '178ae643-3360-48e1-9123-96990e34a776', 'aeb3acd7-6179-4787-9161-785c9978c831', 1.000, NULL, 1, NULL),
	('f2a00206-45ae-440a-9b4d-06efc676e189', '178ae643-3360-48e1-9123-96990e34a776', '169bd934-ff2e-4010-89b4-bc60c36db0b3', 0.500, NULL, 2, NULL),
	('d71f9e9a-fed1-4a12-862f-dc4309045560', '66006f16-6f50-4967-984e-0d694b046c3f', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 1.000, NULL, 0, NULL),
	('d663044f-dc59-4225-b6e3-e6b85a14c68d', '66006f16-6f50-4967-984e-0d694b046c3f', '7fd37d3d-b42c-458a-9005-360583237033', 0.500, NULL, 1, NULL),
	('8d7c59ba-9f80-48e6-9eb6-ddf5ac849dfb', '66006f16-6f50-4967-984e-0d694b046c3f', '56d9f380-696b-46fb-87db-20c7a3b8d704', 1.000, NULL, 2, NULL),
	('697ee1e8-1f29-4a9d-8ed0-f52a7b06f2aa', '44c23d72-b4ae-4810-8ea6-1e595bebe678', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 1.000, NULL, 0, NULL),
	('2eddc683-c039-47a2-9252-7dc025d6ed0e', '44c23d72-b4ae-4810-8ea6-1e595bebe678', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 1.000, NULL, 1, NULL),
	('4512965e-4811-4de9-932b-912f37299ee9', '3ec239cc-fcbd-46f8-a3f5-ebcc066f9371', 'e16e67f4-7cad-4af8-986d-bce6580c2b01', 2.000, NULL, 0, NULL),
	('d0751eb1-82e7-484a-aada-a737a6ad6793', '3ec239cc-fcbd-46f8-a3f5-ebcc066f9371', '9e6f2b55-19d9-448c-9a9b-e8539490e0d9', 1.000, NULL, 1, NULL),
	('e0dfa600-4cdc-4686-a167-b75b05fa428f', '4f20c55b-411d-4638-ac71-263607dc05be', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 1.000, NULL, 0, NULL),
	('2bb1afc5-7a7a-414f-8e81-79bcb766cfcc', '4f20c55b-411d-4638-ac71-263607dc05be', '7effb26f-19b9-46ee-9c54-22835f78abec', 1.000, NULL, 1, NULL),
	('e2322c40-81aa-4660-98c0-86df6b4be2b2', '7d93ef2f-96bc-4089-a737-31628183b9bd', '7b02c662-2b7f-4ab5-891f-f7db063453e5', 1.500, NULL, 0, NULL),
	('8d2ccc34-dde6-4ca8-8690-55b9c409ba36', '7d93ef2f-96bc-4089-a737-31628183b9bd', 'aeb3acd7-6179-4787-9161-785c9978c831', 1.000, NULL, 1, NULL),
	('1e005aa6-38ae-4083-a540-b79435b5fc44', '7d93ef2f-96bc-4089-a737-31628183b9bd', '169bd934-ff2e-4010-89b4-bc60c36db0b3', 1.000, NULL, 2, NULL),
	('8e1b0875-5ac8-4d7e-95b2-656fd0cda04e', '3fbfca3b-8565-4283-b73e-3d7b54b82df4', 'b272d32e-3edc-40b6-b61a-1a37b215722e', 2.000, NULL, 0, NULL),
	('2245be06-2bc7-4017-ae78-86369c9f65a2', '3fbfca3b-8565-4283-b73e-3d7b54b82df4', '1d99ca4b-88c4-4107-ab39-3191222ab8a6', 1.000, NULL, 1, NULL),
	('c0caebec-6031-4585-a147-56ddc98f83c3', '3fbfca3b-8565-4283-b73e-3d7b54b82df4', '86f3f796-3b7b-47b7-8f4d-21d3967ece5c', 1.000, NULL, 2, NULL),
	('8701bfde-b094-4916-ba6d-936e9442fbfc', '3fbfca3b-8565-4283-b73e-3d7b54b82df4', 'c2c31537-15bd-4e86-ab95-21edde7bd7b2', 1.000, NULL, 3, NULL),
	('c60651c4-f9e5-445a-aba8-e09557084c3c', 'a3a318ff-29aa-43df-8d33-7b0a84138966', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 3.000, NULL, 0, NULL),
	('d0443c21-1ca9-4880-8c2e-7ec79592b98b', 'a3a318ff-29aa-43df-8d33-7b0a84138966', '169bd934-ff2e-4010-89b4-bc60c36db0b3', 1.000, NULL, 1, NULL),
	('b216ed66-79f3-489d-b9e7-a8d5b0e8ff0e', 'a3a318ff-29aa-43df-8d33-7b0a84138966', 'a03ded55-dc8c-463b-85af-76239fba0ceb', 1.000, NULL, 2, NULL),
	('8933c4d3-8355-438e-af67-d06380578889', 'a3a318ff-29aa-43df-8d33-7b0a84138966', 'ba828876-1853-4caf-9e5d-fe1c8fec326f', 1.000, NULL, 3, NULL),
	('9f2a27b6-594c-4838-b0a3-88a7d3e97221', 'f2cb2010-6f27-48b6-a3d3-3921ab4795b9', '12bb00e9-3940-4c93-87e2-54dbcb8f980a', 1.200, NULL, 0, NULL),
	('9de17c70-924a-4626-8180-141ad8dcaf15', 'f2cb2010-6f27-48b6-a3d3-3921ab4795b9', '4360a43a-c1dc-44e8-b3c1-820e78fa866d', 1.000, NULL, 1, NULL),
	('b734adea-721a-4d00-82c0-a22192e8f44a', 'f2cb2010-6f27-48b6-a3d3-3921ab4795b9', '86f3f796-3b7b-47b7-8f4d-21d3967ece5c', 1.000, NULL, 2, NULL),
	('2a64894b-e3aa-41af-a9e5-5c9211755d4c', '17c770e6-e401-49b7-9361-16fa01ff23f9', '1d99ca4b-88c4-4107-ab39-3191222ab8a6', 1.000, NULL, 0, NULL),
	('4233be06-6708-45e1-b00e-6fcf57d9d8b1', '17c770e6-e401-49b7-9361-16fa01ff23f9', '8f217189-4ab0-4736-8104-1fabc84bac19', 1.500, NULL, 1, NULL),
	('70c75256-54ad-49ca-85d0-2388c47e5e8c', '3ab33c14-bc5e-4700-8769-e5f2d19bd7f7', '57df06a4-e1aa-4ef6-a918-d482662e6461', 1.000, NULL, 0, NULL),
	('6a6e766f-580b-4561-8dce-a16e45dc2399', '3ab33c14-bc5e-4700-8769-e5f2d19bd7f7', '089b7c8e-cb5f-42d9-b08f-68c2da4f5833', 1.500, NULL, 1, NULL),
	('f694f1db-24f2-4a96-a1c5-5b1d41b35d1e', '03596f22-91f0-4433-8bcd-664aae089473', 'b811ff12-1eb0-48f9-8418-4ac218df9879', 1.000, NULL, 0, NULL),
	('4fb987fa-cb41-419f-baa4-8bc20f97d938', '03596f22-91f0-4433-8bcd-664aae089473', 'e16e67f4-7cad-4af8-986d-bce6580c2b01', 1.000, NULL, 1, NULL),
	('907ad9dc-fd2b-4205-bf80-9c313f054aea', '377b92c6-9676-4970-a9f0-ad2b5f04d900', '525f23f3-a47f-420d-943f-2f27c45ef20d', 1.000, NULL, 0, NULL),
	('f9ed4174-02bf-4613-9f93-5fd3c85fe03b', '69510de0-a2e8-4e89-9f63-bcce49a12939', '7fd37d3d-b42c-458a-9005-360583237033', 0.500, NULL, 0, NULL),
	('3431f99e-7089-4a71-bfc0-fea4fb25fdbb', '69510de0-a2e8-4e89-9f63-bcce49a12939', '56d9f380-696b-46fb-87db-20c7a3b8d704', 1.000, NULL, 1, NULL),
	('f49e4098-6200-422b-9587-705d9d58435b', '69a76118-5a83-495a-9805-55fabb1b474e', '3cceb6dd-824b-4832-8940-17a9b3fe2e6c', 1.000, NULL, 0, NULL),
	('4ccd9972-df5a-4784-b2e9-37edaea4720a', '69a76118-5a83-495a-9805-55fabb1b474e', '19a917c3-30b4-4a26-9945-eb9b61862d7d', 0.500, NULL, 1, NULL),
	('9f67833f-03c2-47ad-bfa6-68e81738567b', '7639f022-1491-4222-80ae-390acb053e2d', 'e16e67f4-7cad-4af8-986d-bce6580c2b01', 2.000, NULL, 0, NULL),
	('76ee605f-0d51-46e4-ad3e-21243904248a', '7639f022-1491-4222-80ae-390acb053e2d', '3799e366-bbac-45d9-8b40-c7b27f863ccf', 2.000, NULL, 1, NULL),
	('1244493b-3028-4b76-9c0e-bd949625a6d8', '6df98211-b8a0-4dda-b14a-1aa77df360ac', '102befa1-3e36-4332-ae79-fa1a342d1712', 0.750, NULL, 0, NULL),
	('31a5efb4-e917-478b-913f-95ca4436acd7', 'e6f75653-fcf7-4e68-9240-22d523e92f35', '2bf7e7cc-ad33-4a90-b72f-e75bd7a5a770', 1.000, NULL, 0, NULL),
	('4af6d674-f9d0-4e44-bcae-515cbd94e6db', 'e6f75653-fcf7-4e68-9240-22d523e92f35', 'af741f7e-7bc9-45d9-9d0e-0926cd9db5d2', 1.000, NULL, 1, NULL),
	('145b090e-6cc5-47c2-bb47-4fdeb4c45bd1', 'e6f75653-fcf7-4e68-9240-22d523e92f35', '3b773514-1141-4c1b-9f04-cf679c7fe295', 1.000, NULL, 2, NULL),
	('72766c07-94d0-477a-b049-1d464664631c', 'd20dcd0e-97f7-496c-bd53-78e7d912c4b7', 'a84bd95c-632c-49b8-b6e5-c1f1b45f8e85', 0.500, NULL, 0, NULL),
	('87db0903-6af3-41e3-9688-8703f0b1bc7a', 'd20dcd0e-97f7-496c-bd53-78e7d912c4b7', '7eb66333-fecb-495a-84e8-eac084ddb34e', 0.500, NULL, 1, NULL),
	('5fabac22-4be7-489b-838e-7a19fd51366f', 'd20dcd0e-97f7-496c-bd53-78e7d912c4b7', '7b0aecec-2fc1-4235-8ba5-e1edd6f69ab3', 0.500, NULL, 2, NULL);

--
-- Data for Name: plant_species; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.plant_species (id, slug, name, asset_key, passive_leaves_per_day, passive_cap_leaves, enabled, created_at, updated_at) VALUES
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 'sprout_01', 'Broto Evolyn', 'sprout-01', 100.000000, 100, true, '2026-12-24 15:00:00.953713+00', '2026-12-24 15:00:00.953713+00'),
	('7a44a789-781e-45e4-9744-549f3308e801', 'oak_01', 'Carvalho', 'oak_01', 140.000000, 100, true, '2026-12-24 15:00:13.585384+00', '2026-12-24 15:00:13.585384+00'),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 'cherry_01', 'Cerejeira', 'cherry_01', 200.000000, 100, true, '2026-12-24 15:00:13.585384+00', '2026-12-24 15:00:13.585384+00'),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 'glacial_pine_01', 'Pinheiro Glacial', 'glacial_pine_01', 260.000000, 100, true, '2026-12-24 15:00:13.585384+00', '2026-12-24 15:00:13.585384+00'),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 'jacaranda_01', 'Jacarandá', 'jacaranda_01', 330.000000, 100, true, '2026-12-24 15:00:13.585384+00', '2026-12-24 15:00:13.585384+00'),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 'aurora_01', 'Árvore Aurora', 'aurora_01', 400.000000, 100, true, '2026-12-24 15:00:13.585384+00', '2026-12-24 15:00:13.585384+00'),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 'midnight_01', 'Árvore Meia-noite', 'midnight_01', 200.000000, 100, true, '2026-12-24 15:00:13.585384+00', '2026-12-24 15:00:13.585384+00');

--
-- Data for Name: user_plants; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_account_care_days; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_boost_executions; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_boost_state; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_collection_catalog; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.plant_collection_catalog (item_id, category, name, description, rarity, price, colors, leaves_per_day, enabled) VALUES
	('sprout_01', 'species', 'Broto Evolyn', 'O começo de toda jornada.', 'comum', 0, '["#286e4d", "#3d9561", "#69b979", "#a2d98d"]', 100, true),
	('oak_01', 'species', 'Carvalho', 'Uma copa robusta que cresce com sua constância.', 'raro', 1800, '["#195539", "#287847", "#4c9c57", "#88c778"]', 140, true),
	('cherry_01', 'species', 'Cerejeira', 'Flores delicadas e uma copa em camadas.', 'epico', 4500, '["#a83e71", "#d45f95", "#ed96bd", "#ffd0de"]', 200, true),
	('glacial_pine_01', 'species', 'Pinheiro Glacial', 'Agulhas azuladas e camadas que apontam para o céu.', 'lendario', 10000, '["#236472", "#388e98", "#73bec6", "#c0e8ea"]', 260, true),
	('jacaranda_01', 'species', 'Jacarandá', 'Um jardim de flores violetas sobre galhos abertos.', 'mitico', 22000, '["#4d358a", "#7750b4", "#ab83db", "#d9c3f2"]', 330, true),
	('aurora_01', 'species', 'Árvore Aurora', 'Uma copa rara com tons de aurora.', 'secreto', 45000, '["#246c7a", "#44aea2", "#95d69e", "#e6ccf6"]', 400, true),
	('midnight_01', 'species', 'Árvore Meia-noite', 'Galhos sinuosos e magia de Halloween, o ano inteiro.', 'epico', 4500, '["#55356c", "#85529a", "#c078b7", "#f3b672"]', 200, true),
	('myplant_tree_silver', 'tree', 'Casca Prateada', 'Casca Prateada: personalize seu jardim sem alterar sua produção.', 'raro', 600, '["#536470", "#8199a4", "#c8d9de"]', NULL, true),
	('myplant_tree_ruby', 'tree', 'Rubi', 'Rubi: personalize seu jardim sem alterar sua produção.', 'epico', 1200, '["#692e42", "#a24758", "#db7b7d"]', NULL, true),
	('myplant_tree_obsidian', 'tree', 'Obsidiana', 'Obsidiana: personalize seu jardim sem alterar sua produção.', 'lendario', 2400, '["#343047", "#574664", "#9681ab"]', NULL, true),
	('myplant_leaves_red', 'leaves', 'Rubra', 'Rubra: personalize seu jardim sem alterar sua produção.', 'comum', 300, '["#7b2947", "#b24360", "#db7280", "#f3a99a"]', NULL, true),
	('myplant_leaves_ocean', 'leaves', 'Oceânica', 'Oceânica: personalize seu jardim sem alterar sua produção.', 'raro', 600, '["#255c8c", "#368bbb", "#6bbdda", "#aae6e8"]', NULL, true),
	('myplant_leaves_crystal', 'leaves', 'Cristal', 'Cristal: personalize seu jardim sem alterar sua produção.', 'epico', 1200, '["#56469b", "#8a77cb", "#c1b5f0", "#eee7ff"]', NULL, true),
	('myplant_leaves_solar', 'leaves', 'Solar', 'Solar: personalize seu jardim sem alterar sua produção.', 'lendario', 2400, '["#9c6228", "#d79335", "#f1bd57", "#ffdfa0"]', NULL, true),
	('myplant_leaves_nebula', 'leaves', 'Nebulosa', 'Nebulosa: personalize seu jardim sem alterar sua produção.', 'mitico', 4800, '["#594178", "#99629b", "#ce90c0", "#f3bada"]', NULL, true),
	('myplant_leaves_aurora', 'leaves', 'Aurora', 'Aurora: personalize seu jardim sem alterar sua produção.', 'secreto', 9600, '["#307e8b", "#6fb9a6", "#bad88e", "#eabef5"]', NULL, true),
	('myplant_ground_moss', 'ground', 'Musgo', 'Musgo: personalize seu jardim sem alterar sua produção.', 'comum', 300, '["#356946", "#568458", "#83a970"]', NULL, true),
	('myplant_ground_sand', 'ground', 'Areia', 'Areia: personalize seu jardim sem alterar sua produção.', 'raro', 600, '["#c29960", "#dbb87a", "#ead39c"]', NULL, true),
	('myplant_ground_snow', 'ground', 'Neve', 'Neve: personalize seu jardim sem alterar sua produção.', 'epico', 1200, '["#a0c8d5", "#c1e0e5", "#e8f4ef"]', NULL, true),
	('myplant_ground_crystals', 'ground', 'Cristais', 'Cristais: personalize seu jardim sem alterar sua produção.', 'lendario', 2400, '["#756ba2", "#a199c4", "#ccc4e5"]', NULL, true),
	('myplant_ground_eclipse', 'ground', 'Eclipse', 'Eclipse: personalize seu jardim sem alterar sua produção.', 'mitico', 4800, '["#514264", "#796284", "#ad87a0"]', NULL, true),
	('myplant_ground_stars', 'ground', 'Constelações', 'Constelações: personalize seu jardim sem alterar sua produção.', 'secreto', 9600, '["#34536d", "#587591", "#94abc2"]', NULL, true),
	('myplant_theme_summer', 'theme', 'Verão', 'Verão: personalize seu jardim sem alterar sua produção.', 'comum', 300, '["#aedac9", "#efdaa2", "#ffe5af"]', NULL, true),
	('myplant_theme_spring', 'theme', 'Primavera', 'Primavera: personalize seu jardim sem alterar sua produção.', 'raro', 600, '["#b2dac7", "#dfb3cf", "#f6e4bb"]', NULL, true),
	('myplant_theme_winter', 'theme', 'Inverno', 'Inverno: personalize seu jardim sem alterar sua produção.', 'epico', 1200, '["#aac9e2", "#d3e5f0", "#f2f5ed"]', NULL, true),
	('myplant_theme_halloween', 'theme', 'Halloween', 'Halloween: personalize seu jardim sem alterar sua produção.', 'epico', 1200, '["#625181", "#df9760", "#ffd692"]', NULL, true),
	('myplant_theme_moonlight', 'theme', 'Luar', 'Luar: personalize seu jardim sem alterar sua produção.', 'lendario', 2400, '["#7ca6c8", "#bdd8dc", "#e6ebcd"]', NULL, true),
	('myplant_theme_aurora', 'theme', 'Aurora', 'Aurora: personalize seu jardim sem alterar sua produção.', 'mitico', 4800, '["#79bea7", "#bcabd8", "#d8f1c8"]', NULL, true),
	('myplant_theme_stellar', 'theme', 'Vazio Estelar', 'Vazio Estelar: personalize seu jardim sem alterar sua produção.', 'secreto', 9600, '["#586888", "#a088b4", "#d5c8ea"]', NULL, true);

--
-- Data for Name: plant_collection_config; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.plant_collection_config (id, enabled, version, bonus_chances) VALUES
	(true, false, 2, '{"care": 1000, "mega": 3500, "daily": 1000, "level": 1000, "growth": 2000, "nutrition": 1000}');

--
-- Data for Name: plant_collection_operations; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_growth_rewards; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.plant_growth_rewards (reward_day, leaves, golden_leaves, created_at) VALUES
	(1, 8, 0, '2026-12-24 15:00:02.191952+00'),
	(2, 8, 0, '2026-12-24 15:00:02.191952+00'),
	(3, 10, 0, '2026-12-24 15:00:02.191952+00'),
	(4, 10, 0, '2026-12-24 15:00:02.191952+00'),
	(5, 20, 0, '2026-12-24 15:00:02.191952+00'),
	(6, 12, 0, '2026-12-24 15:00:02.191952+00'),
	(7, 0, 1, '2026-12-24 15:00:02.191952+00'),
	(8, 12, 0, '2026-12-24 15:00:02.191952+00'),
	(9, 14, 0, '2026-12-24 15:00:02.191952+00'),
	(10, 35, 0, '2026-12-24 15:00:02.191952+00'),
	(11, 14, 0, '2026-12-24 15:00:02.191952+00'),
	(12, 16, 0, '2026-12-24 15:00:02.191952+00'),
	(13, 16, 0, '2026-12-24 15:00:02.191952+00'),
	(14, 0, 1, '2026-12-24 15:00:02.191952+00'),
	(15, 45, 0, '2026-12-24 15:00:02.191952+00'),
	(16, 18, 0, '2026-12-24 15:00:02.191952+00'),
	(17, 18, 0, '2026-12-24 15:00:02.191952+00'),
	(18, 20, 0, '2026-12-24 15:00:02.191952+00'),
	(19, 20, 0, '2026-12-24 15:00:02.191952+00'),
	(20, 60, 0, '2026-12-24 15:00:02.191952+00'),
	(21, 0, 1, '2026-12-24 15:00:02.191952+00'),
	(22, 22, 0, '2026-12-24 15:00:02.191952+00'),
	(23, 24, 0, '2026-12-24 15:00:02.191952+00'),
	(24, 24, 0, '2026-12-24 15:00:02.191952+00'),
	(25, 80, 0, '2026-12-24 15:00:02.191952+00'),
	(26, 26, 0, '2026-12-24 15:00:02.191952+00'),
	(27, 28, 0, '2026-12-24 15:00:02.191952+00'),
	(28, 0, 1, '2026-12-24 15:00:02.191952+00'),
	(29, 30, 0, '2026-12-24 15:00:02.191952+00'),
	(30, 120, 2, '2026-12-24 15:00:02.191952+00');

--
-- Data for Name: plant_gifts; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_collection_reservations; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_collection_state; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_daily_progress; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_gift_config; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.plant_gift_config (source_kind, chance_basis_points, min_leaves, max_leaves, updated_at) VALUES
	('watering', 100, 10, 30, '2026-12-24 15:00:09.521822+00');

--
-- Data for Name: plant_growth_reward_claims; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_passive_claim_executions; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_passive_harvest_executions; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_passive_wallet; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_pending_leaves; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_phrase_slot_prices; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.plant_phrase_slot_prices (slot, currency, amount, updated_at) VALUES
	(6, 'leaves', 5000, '2026-12-24 15:00:08.750851+00'),
	(7, 'leaves', 7000, '2026-12-24 15:00:08.750851+00'),
	(8, 'leaves', 9000, '2026-12-24 15:00:08.750851+00'),
	(9, 'leaves', 11000, '2026-12-24 15:00:08.750851+00'),
	(10, 'leaves', 13000, '2026-12-24 15:00:08.750851+00'),
	(11, 'golden_leaves', 100, '2026-12-24 15:00:08.750851+00'),
	(12, 'golden_leaves', 100, '2026-12-24 15:00:08.750851+00'),
	(13, 'golden_leaves', 100, '2026-12-24 15:00:08.750851+00'),
	(14, 'golden_leaves', 100, '2026-12-24 15:00:08.750851+00'),
	(15, 'golden_leaves', 100, '2026-12-24 15:00:08.750851+00');

--
-- Data for Name: plant_phrase_slot_purchases; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: plant_pots; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.plant_pots (id, slug, name, asset_key, enabled, created_at, updated_at) VALUES
	('a5599f4c-165e-4d4e-9afd-d14ac991abc4', 'default', 'Vaso natural', 'default', true, '2026-12-24 15:00:00.953713+00', '2026-12-24 15:00:00.953713+00');

--
-- Data for Name: plant_species_reward_tracks; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.plant_species_reward_tracks (species_id, track_version, reward_day, leaves, golden_leaves) VALUES
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 1, 8, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 2, 8, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 3, 10, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 4, 10, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 5, 20, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 6, 12, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 7, 0, 1),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 8, 12, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 9, 14, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 10, 35, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 11, 14, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 12, 16, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 13, 16, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 14, 0, 1),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 15, 45, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 16, 18, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 17, 18, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 18, 20, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 19, 20, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 20, 60, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 21, 0, 1),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 22, 22, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 23, 24, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 24, 24, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 25, 80, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 26, 26, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 27, 28, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 28, 0, 1),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 29, 30, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 1, 30, 120, 2),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 1, 8, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 1, 9, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 1, 10, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 1, 12, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 1, 14, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 1, 16, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 1, 10, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 2, 8, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 2, 9, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 2, 10, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 2, 12, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 2, 14, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 2, 16, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 2, 10, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 3, 10, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 3, 12, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 3, 13, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 3, 15, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 3, 17, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 3, 20, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 3, 13, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 4, 10, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 4, 12, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 4, 13, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 4, 15, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 4, 17, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 4, 20, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 4, 13, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 5, 20, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 5, 23, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 5, 26, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 5, 30, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 5, 34, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 5, 40, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 5, 26, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 6, 12, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 6, 14, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 6, 16, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 6, 18, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 6, 20, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 6, 24, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 6, 16, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 7, 0, 1),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 7, 0, 1),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 7, 0, 1),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 7, 0, 2),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 7, 0, 2),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 7, 0, 2),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 7, 0, 1),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 8, 12, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 8, 14, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 8, 16, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 8, 18, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 8, 20, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 8, 24, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 8, 16, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 9, 14, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 9, 16, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 9, 18, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 9, 21, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 9, 24, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 9, 28, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 9, 18, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 10, 35, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 10, 40, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 10, 46, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 10, 53, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 10, 60, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 10, 70, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 10, 46, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 11, 14, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 11, 16, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 11, 18, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 11, 21, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 11, 24, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 11, 28, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 11, 18, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 12, 16, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 12, 18, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 12, 21, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 12, 24, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 12, 27, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 12, 32, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 12, 21, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 13, 16, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 13, 18, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 13, 21, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 13, 24, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 13, 27, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 13, 32, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 13, 21, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 14, 0, 1),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 14, 0, 1),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 14, 0, 1),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 14, 0, 2),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 14, 0, 2),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 14, 0, 2),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 14, 0, 1),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 15, 45, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 15, 52, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 15, 59, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 15, 68, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 15, 77, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 15, 90, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 15, 59, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 16, 18, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 16, 21, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 16, 23, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 16, 27, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 16, 31, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 16, 36, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 16, 23, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 17, 18, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 17, 21, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 17, 23, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 17, 27, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 17, 31, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 17, 36, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 17, 23, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 18, 20, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 18, 23, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 18, 26, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 18, 30, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 18, 34, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 18, 40, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 18, 26, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 19, 20, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 19, 23, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 19, 26, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 19, 30, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 19, 34, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 19, 40, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 19, 26, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 20, 60, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 20, 69, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 20, 78, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 20, 90, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 20, 102, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 20, 120, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 20, 78, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 21, 0, 1),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 21, 0, 1),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 21, 0, 1),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 21, 0, 2),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 21, 0, 2),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 21, 0, 2),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 21, 0, 1),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 22, 22, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 22, 25, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 22, 29, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 22, 33, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 22, 37, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 22, 44, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 22, 29, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 23, 24, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 23, 28, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 23, 31, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 23, 36, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 23, 41, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 23, 48, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 23, 31, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 24, 24, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 24, 28, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 24, 31, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 24, 36, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 24, 41, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 24, 48, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 24, 31, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 25, 80, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 25, 92, 0);
INSERT INTO public.plant_species_reward_tracks (species_id, track_version, reward_day, leaves, golden_leaves) VALUES
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 25, 104, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 25, 120, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 25, 136, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 25, 160, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 25, 104, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 26, 26, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 26, 30, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 26, 34, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 26, 39, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 26, 44, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 26, 52, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 26, 34, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 27, 28, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 27, 32, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 27, 36, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 27, 42, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 27, 48, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 27, 56, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 27, 36, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 28, 0, 1),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 28, 0, 1),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 28, 0, 1),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 28, 0, 2),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 28, 0, 2),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 28, 0, 2),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 28, 0, 1),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 29, 30, 0),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 29, 35, 0),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 29, 39, 0),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 29, 45, 0),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 29, 51, 0),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 29, 60, 0),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 29, 39, 0),
	('c4c7c13b-ca9d-4114-b781-dfe9c31388e8', 2, 30, 120, 2),
	('7a44a789-781e-45e4-9744-549f3308e801', 2, 30, 138, 2),
	('5347a0ce-a0b7-4320-bccf-f3e434d17d22', 2, 30, 156, 3),
	('c35e80e9-a4bf-4532-8c3d-81a6a67e8fed', 2, 30, 180, 3),
	('8c4759e8-da0d-4f0b-842a-1eaa0c0adb70', 2, 30, 204, 3),
	('b3beb7e0-10f6-432e-a7c8-8faabf7b3363', 2, 30, 240, 4),
	('3571ff4a-9ad6-429c-b795-69874d5a85f6', 2, 30, 156, 3);

--
-- Data for Name: plant_water_logs; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: profile_likes; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: profile_views; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: push_subscriptions; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: push_delivery_log; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: quest_assignments; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: quest_claims; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: reward_codes; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: reward_code_redemptions; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: routine_blocks; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: routine_block_logs; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: routine_day_bonuses; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: routine_imports; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: routine_items; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: saved_workout_slot_purchases; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: support_messages; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: user_plant_pots; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: user_plant_settings; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: user_reports; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: weight_logs; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: workout_history; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: workout_completion_feedback; Type: TABLE DATA; Schema: public; Owner: -
--

--
-- Data for Name: workout_presets; Type: TABLE DATA; Schema: public; Owner: -
--

INSERT INTO public.workout_presets (id, nome, nivel, objetivo, ciclo_id, descricao, recomendado, exercicios, created_at, updated_at) VALUES
	('eb82d20a-5758-477f-897b-84b9dd4be819', 'Oblíquos — Iniciante', 'iniciante', 'definicao', 'D', 'Flexões diagonais e laterais de baixa complexidade.', true, '[{"modo": "reps", "slug": "heel-touches", "series": 2, "repeticoes": 12, "descanso_seg": 40}, {"modo": "reps", "slug": "cross-crunch", "series": 2, "repeticoes": 8, "descanso_seg": 40}, {"modo": "reps", "slug": "bicycle-crunch", "series": 2, "repeticoes": 10, "descanso_seg": 45}, {"modo": "tempo", "slug": "side-plank", "series": 2, "tempo_seg": 15, "descanso_seg": 45}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('9d8ae791-b470-4be2-b5eb-5cb01d25fceb', 'Fundamentos — Intermediário', 'intermediario', 'manutencao', 'A', 'Fundamentos com mais variedade e controle de movimento.', true, '[{"modo": "reps", "slug": "crunch", "series": 3, "repeticoes": 14, "descanso_seg": 35}, {"modo": "reps", "slug": "knee-tucks", "series": 3, "repeticoes": 12, "descanso_seg": 25}, {"modo": "reps", "slug": "bicycle-crunch", "series": 3, "repeticoes": 14, "descanso_seg": 35}, {"modo": "tempo", "slug": "side-plank", "series": 3, "tempo_seg": 25, "descanso_seg": 35}, {"modo": "tempo", "slug": "plank", "series": 3, "tempo_seg": 30, "descanso_seg": 35}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('95a3cf6f-1adb-4d0b-aea5-fa5daa5aab82', 'Intensidade Evolyn — Iniciante', 'iniciante', 'forca', 'G', 'Preparação equilibrada para progredir com segurança.', true, '[{"modo": "reps", "slug": "crunch", "series": 2, "repeticoes": 10, "descanso_seg": 45}, {"modo": "reps", "slug": "reverse-crunch", "series": 2, "repeticoes": 8, "descanso_seg": 45}, {"modo": "reps", "slug": "cross-crunch", "series": 2, "repeticoes": 8, "descanso_seg": 40}, {"modo": "tempo", "slug": "plank", "series": 2, "tempo_seg": 20, "descanso_seg": 45}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('86be5f4f-7afa-4442-8ec9-5f579babbc7d', 'Core dinâmico — Iniciante', 'iniciante', 'resistencia', 'F', 'Coordenação e ritmo com movimentos abdominais de baixo impacto.', true, '[{"modo": "reps", "slug": "standing-cross-crunch", "series": 2, "repeticoes": 10, "descanso_seg": 40}, {"modo": "reps", "slug": "cross-crunch", "series": 2, "repeticoes": 8, "descanso_seg": 40}, {"modo": "reps", "slug": "knee-tucks", "series": 2, "repeticoes": 8, "descanso_seg": 40}, {"modo": "tempo", "slug": "plank", "series": 2, "tempo_seg": 20, "descanso_seg": 45}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('bacf1644-68d3-4cf7-b7fa-aafd3be103e3', 'Oblíquos — Intermediário', 'intermediario', 'definicao', 'D', 'Rotação e estabilidade lateral em diferentes posições.', true, '[{"modo": "reps", "slug": "bicycle-crunch", "series": 3, "repeticoes": 14, "descanso_seg": 35}, {"modo": "reps", "slug": "russian-twist", "series": 3, "repeticoes": 14, "descanso_seg": 25}, {"modo": "tempo", "slug": "side-plank", "series": 3, "tempo_seg": 25, "descanso_seg": 35}, {"modo": "reps", "slug": "spiderman-plank", "series": 3, "repeticoes": 10, "descanso_seg": 25}, {"modo": "reps", "slug": "plank-hip-dips", "series": 3, "repeticoes": 10, "descanso_seg": 25}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('b140385d-7adc-4dbb-863e-e4acfa707ccc', 'Estabilidade — Iniciante', 'iniciante', 'resistencia', 'E', 'Pranchas acessíveis para construir controle do tronco.', true, '[{"modo": "tempo", "slug": "plank", "series": 2, "tempo_seg": 20, "descanso_seg": 45}, {"modo": "tempo", "slug": "side-plank", "series": 2, "tempo_seg": 15, "descanso_seg": 45}, {"modo": "reps", "slug": "reverse-crunch", "series": 2, "repeticoes": 8, "descanso_seg": 45}, {"modo": "reps", "slug": "standing-cross-crunch", "series": 2, "repeticoes": 10, "descanso_seg": 40}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('0a29789a-9006-4e35-be8f-a67a45144871', 'Controle pélvico — Iniciante', 'iniciante', 'forca', 'C', 'Aprenda a aproximar a pelve das costelas sem embalo.', true, '[{"modo": "reps", "slug": "reverse-crunch", "series": 2, "repeticoes": 8, "descanso_seg": 45}, {"modo": "reps", "slug": "knee-tucks", "series": 2, "repeticoes": 8, "descanso_seg": 40}, {"modo": "tempo", "slug": "plank", "series": 2, "tempo_seg": 20, "descanso_seg": 45}, {"modo": "reps", "slug": "heel-touches", "series": 2, "repeticoes": 12, "descanso_seg": 40}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('ac46d1b7-c80b-47e9-b37c-a596d9b82ab3', 'Reto abdominal — Intermediário', 'intermediario', 'definicao', 'B', 'Maior estímulo do reto abdominal com amplitudes variadas.', true, '[{"modo": "reps", "slug": "crunch", "series": 3, "repeticoes": 14, "descanso_seg": 35}, {"modo": "reps", "slug": "frog-crunch", "series": 3, "repeticoes": 12, "descanso_seg": 25}, {"modo": "reps", "slug": "sit-up", "series": 3, "repeticoes": 12, "descanso_seg": 40}, {"modo": "reps", "slug": "bicycle-crunch", "series": 3, "repeticoes": 14, "descanso_seg": 35}, {"modo": "tempo", "slug": "hollow-hold", "series": 3, "tempo_seg": 25, "descanso_seg": 40}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('ce661447-b74d-484a-8d8e-835f2e0db246', 'Estabilidade — Intermediário', 'intermediario', 'resistencia', 'E', 'Anti-extensão e estabilidade lateral com mais tempo sob tensão.', true, '[{"modo": "tempo", "slug": "plank", "series": 3, "tempo_seg": 30, "descanso_seg": 35}, {"modo": "tempo", "slug": "side-plank", "series": 3, "tempo_seg": 25, "descanso_seg": 35}, {"modo": "tempo", "slug": "hollow-hold", "series": 3, "tempo_seg": 25, "descanso_seg": 40}, {"modo": "reps", "slug": "plank-knee-to-elbow", "series": 3, "repeticoes": 10, "descanso_seg": 25}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('a52eba05-e34e-4624-8563-6ac9aeb3647f', 'Intensidade Evolyn — Intermediário', 'intermediario', 'forca', 'G', 'Sessão completa que alterna força, estabilidade e ritmo.', true, '[{"modo": "reps", "slug": "sit-up", "series": 3, "repeticoes": 12, "descanso_seg": 40}, {"modo": "reps", "slug": "scissor-kicks", "series": 3, "repeticoes": 14, "descanso_seg": 25}, {"modo": "reps", "slug": "russian-twist", "series": 3, "repeticoes": 14, "descanso_seg": 25}, {"modo": "tempo", "slug": "hollow-hold", "series": 3, "tempo_seg": 25, "descanso_seg": 40}, {"modo": "tempo", "slug": "plank-jacks", "series": 3, "tempo_seg": 25, "descanso_seg": 25}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('1af7ce65-03bd-47b9-8a6b-736e7d222c6b', 'Oblíquos — Evolyn', 'avancado', 'definicao', 'D', 'Oblíquos sob maior alavanca, rotação e controle.', true, '[{"modo": "reps", "slug": "windshield-wipers", "series": 3, "repeticoes": 10, "descanso_seg": 40}, {"modo": "reps", "slug": "plank-hip-dips", "series": 3, "repeticoes": 14, "descanso_seg": 18}, {"modo": "reps", "slug": "spiderman-plank", "series": 3, "repeticoes": 14, "descanso_seg": 18}, {"modo": "reps", "slug": "russian-twist", "series": 3, "repeticoes": 18, "descanso_seg": 18}, {"modo": "tempo", "slug": "side-plank", "series": 3, "tempo_seg": 35, "descanso_seg": 25}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('0655419a-1e7e-429f-bf43-84ec553b0456', 'Reto abdominal — Iniciante', 'iniciante', 'definicao', 'B', 'Flexões curtas do tronco com execução controlada.', true, '[{"modo": "reps", "slug": "crunch", "series": 2, "repeticoes": 10, "descanso_seg": 45}, {"modo": "reps", "slug": "frog-crunch", "series": 2, "repeticoes": 8, "descanso_seg": 40}, {"modo": "reps", "slug": "reverse-crunch", "series": 2, "repeticoes": 8, "descanso_seg": 45}, {"modo": "tempo", "slug": "plank", "series": 2, "tempo_seg": 20, "descanso_seg": 45}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('a90ba7d4-a8e6-4527-9a84-4069c9195360', 'Fundamentos — Iniciante', 'iniciante', 'manutencao', 'A', 'Base técnica com flexão, controle pélvico, oblíquos e estabilidade.', true, '[{"modo": "reps", "slug": "crunch", "series": 2, "repeticoes": 10, "descanso_seg": 45}, {"modo": "reps", "slug": "reverse-crunch", "series": 2, "repeticoes": 8, "descanso_seg": 45}, {"modo": "reps", "slug": "heel-touches", "series": 2, "repeticoes": 12, "descanso_seg": 40}, {"modo": "tempo", "slug": "plank", "series": 2, "tempo_seg": 20, "descanso_seg": 45}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('385b1285-41fb-4d73-a6db-7342d10b0447', 'Core dinâmico — Evolyn', 'avancado', 'resistencia', 'F', 'Core e condicionamento em movimentos rápidos que mantêm função abdominal.', true, '[{"modo": "tempo", "slug": "mountain-climbers", "series": 3, "tempo_seg": 35, "descanso_seg": 25}, {"modo": "tempo", "slug": "cross-body-mountain-climbers", "series": 3, "tempo_seg": 35, "descanso_seg": 30}, {"modo": "reps", "slug": "sprinter-sit-up", "series": 3, "repeticoes": 14, "descanso_seg": 30}, {"modo": "tempo", "slug": "plank-jacks", "series": 3, "tempo_seg": 35, "descanso_seg": 18}, {"modo": "reps", "slug": "spiderman-plank", "series": 3, "repeticoes": 14, "descanso_seg": 18}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('4195fa1d-1148-4a99-9df3-1b85625e6f4d', 'Fundamentos — Evolyn', 'avancado', 'manutencao', 'A', 'Fundamentos em volume consistente, sem sacrificar a execução.', true, '[{"modo": "reps", "slug": "sit-up", "series": 3, "repeticoes": 16, "descanso_seg": 30}, {"modo": "reps", "slug": "reverse-crunch", "series": 3, "repeticoes": 15, "descanso_seg": 25}, {"modo": "reps", "slug": "russian-twist", "series": 3, "repeticoes": 18, "descanso_seg": 18}, {"modo": "tempo", "slug": "hollow-hold", "series": 3, "tempo_seg": 40, "descanso_seg": 30}, {"modo": "reps", "slug": "plank-knee-to-elbow", "series": 3, "repeticoes": 14, "descanso_seg": 18}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('09d0b2f4-7f57-4594-8d4b-d5d3800d5c6e', 'Controle pélvico — Intermediário', 'intermediario', 'forca', 'C', 'Elevações e alternâncias com a lombar sob controle.', true, '[{"modo": "reps", "slug": "reverse-crunch", "series": 3, "repeticoes": 12, "descanso_seg": 35}, {"modo": "reps", "slug": "knee-tucks", "series": 3, "repeticoes": 12, "descanso_seg": 25}, {"modo": "reps", "slug": "scissor-kicks", "series": 3, "repeticoes": 14, "descanso_seg": 25}, {"modo": "reps", "slug": "flutter-kicks", "series": 3, "repeticoes": 16, "descanso_seg": 25}, {"modo": "tempo", "slug": "plank", "series": 3, "tempo_seg": 30, "descanso_seg": 35}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('0b6b230b-64e6-4b89-aa21-3829a98f0ccc', 'Core dinâmico — Intermediário', 'intermediario', 'resistencia', 'F', 'Pranchas dinâmicas e flexões alternadas com pausas adequadas.', true, '[{"modo": "tempo", "slug": "plank-jacks", "series": 3, "tempo_seg": 25, "descanso_seg": 25}, {"modo": "reps", "slug": "plank-knee-to-elbow", "series": 3, "repeticoes": 10, "descanso_seg": 25}, {"modo": "reps", "slug": "bicycle-crunch", "series": 3, "repeticoes": 14, "descanso_seg": 35}, {"modo": "reps", "slug": "spiderman-plank", "series": 3, "repeticoes": 10, "descanso_seg": 25}, {"modo": "tempo", "slug": "mountain-climbers", "series": 3, "tempo_seg": 25, "descanso_seg": 35}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('57f1d594-d29f-461a-8aa7-e6a3f64eccf0', 'Intensidade Evolyn — Evolyn', 'avancado', 'forca', 'G', 'Seleção avançada com padrões complementares e recuperação suficiente.', true, '[{"modo": "reps", "slug": "v-ups", "series": 3, "repeticoes": 10, "descanso_seg": 40}, {"modo": "reps", "slug": "reverse-crunch-hip-lift", "series": 3, "repeticoes": 12, "descanso_seg": 35}, {"modo": "reps", "slug": "windshield-wipers", "series": 3, "repeticoes": 10, "descanso_seg": 40}, {"modo": "tempo", "slug": "hollow-hold", "series": 3, "tempo_seg": 40, "descanso_seg": 30}, {"modo": "tempo", "slug": "cross-body-mountain-climbers", "series": 3, "tempo_seg": 35, "descanso_seg": 30}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('87f9edfd-c7eb-4ddf-abcb-544fe72f3494', 'Estabilidade — Evolyn', 'avancado', 'resistencia', 'E', 'Isometrias de alto controle sem depender de equipamento.', true, '[{"modo": "tempo", "slug": "hollow-hold", "series": 3, "tempo_seg": 40, "descanso_seg": 30}, {"modo": "tempo", "slug": "v-hold", "series": 3, "tempo_seg": 30, "descanso_seg": 40}, {"modo": "tempo", "slug": "side-plank", "series": 3, "tempo_seg": 35, "descanso_seg": 25}, {"modo": "reps", "slug": "plank-hip-dips", "series": 3, "repeticoes": 14, "descanso_seg": 18}, {"modo": "reps", "slug": "leg-raises", "series": 3, "repeticoes": 14, "descanso_seg": 30}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('e85b3bb2-ad74-4ceb-bd4e-54014a337e27', 'Controle pélvico — Evolyn', 'avancado', 'forca', 'C', 'Progressões de alavanca longa e elevação de quadril.', true, '[{"modo": "reps", "slug": "leg-raises", "series": 3, "repeticoes": 14, "descanso_seg": 30}, {"modo": "reps", "slug": "reverse-crunch-hip-lift", "series": 3, "repeticoes": 12, "descanso_seg": 35}, {"modo": "reps", "slug": "scissor-kicks", "series": 3, "repeticoes": 18, "descanso_seg": 18}, {"modo": "tempo", "slug": "v-hold", "series": 3, "tempo_seg": 30, "descanso_seg": 40}, {"modo": "tempo", "slug": "hollow-hold", "series": 3, "tempo_seg": 40, "descanso_seg": 30}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:52.432945+00'),
	('f5ff50e5-48b4-4a22-9a3d-74e81505102e', 'Reto abdominal — Evolyn', 'avancado', 'definicao', 'B', 'Flexões exigentes de tronco e quadril para praticantes experientes.', true, '[{"modo": "reps", "slug": "crunch", "series": 3, "repeticoes": 18, "descanso_seg": 25}, {"modo": "reps", "slug": "sit-up", "series": 3, "repeticoes": 16, "descanso_seg": 30}, {"modo": "reps", "slug": "v-ups", "series": 3, "repeticoes": 10, "descanso_seg": 40}, {"modo": "tempo", "slug": "hollow-hold", "series": 3, "tempo_seg": 40, "descanso_seg": 30}]', '2026-12-24 14:59:52.432945+00', '2026-12-24 14:59:55.68995+00');

--
-- PostgreSQL database dump complete
--

