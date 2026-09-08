# Treinos Abdominais 2.0

## Escopo

O módulo Treino usa movimentos de peso corporal com papel abdominal direto: flexão do tronco, controle pélvico, oblíquos, estabilização e core dinâmico. `superior` e `inferior` continuam persistidos por compatibilidade, mas representam **ênfase do movimento**, não músculos independentes.

O treino fortalece e desenvolve o abdômen. A interface não promete redução localizada de gordura nem resultado estético garantido; composição corporal e alimentação também influenciam a visibilidade abdominal.

## Auditoria do catálogo anterior

### KEEP

- `crunch`, `bicycle-crunch`, `heel-touches`, `hollow-hold`;
- `scissor-kicks`, `windshield-wipers`, `plank-jacks`, `v-hold`;
- `russian-twist`, `flutter-kicks`, `side-plank`, `spiderman-plank`.

### KEEP_BUT_RECLASSIFY

- `reverse-crunch`: nível 2 → 1 e foco explícito em controle pélvico;
- `mountain-climbers`: prescrição por tempo e categoria `dynamic_core`;
- `leg-raises`: nível 2 → 3 por alavanca e demanda lombopélvica;
- `plank`: modo reps → tempo;
- `jackknife-sit-up`: nível 3 → 4;
- `sit-up`: nível 1 → 2 e contraindicações de lombar/quadril/pescoço.

### RETIRE

Os slugs abaixo não entram em catálogo, presets ou recomendação novos. Permanecem no banco/histórico para sessões antigas:

- cardio/calistenia geral: `burpee`, `l-sit`;
- flexões: `push-up`, `decline-push-up`, `wide-push-up`, `close-grip-push-up`, `diamond-push-up`, `pseudo-planche-push-up`, `scapular-push-up`, `wide-scapular-push-up`;
- pernas/glúteos/costas/ombros: `bodyweight-squat`, `sumo-squat`, `lunge`, `reverse-lunge`, `glute-bridge`, `single-leg-glute-bridge`, `wall-sit`, `squat-jump`, `pike-push-up`, `superman`.

### Retirados que continuam retirados

`dead-bug`, `bird-dog`, `toe-touches`, `thread-the-needle`, `bear-crawl`, `dragon-flag`, `copenhagen-plank`, `chair-dips`, `calf-raise`, `incline-push-up`, `knee-push-up`, exercícios de barra, rolinho, bola e os slugs legados da prancha de flexão continuam disponíveis somente para compatibilidade histórica.

## Novos movimentos

- fundamentos: `knee-tucks`, `cross-crunch`, `frog-crunch`, `standing-cross-crunch`;
- progressões: `reverse-crunch-hip-lift`, `v-ups`;
- core dinâmico: `sprinter-sit-up`, `plank-knee-to-elbow`, `cross-body-mountain-climbers`;
- oblíquos/estabilidade: `plank-hip-dips`.

Cada exercício novo possui nome em português, aliases de busca, nível mínimo, prescrição por nível, lateralidade, contraindicações simples e conteúdo educacional com posição, movimento, controle e erro comum.

Também foram avaliados `high-knees`, `fast-knee-drives`, `straight-leg-sit-up`, `alternating-v-ups`, `RKC-plank` e `plank-body-saw`. Eles não entraram na V2 por estímulo abdominal menos direto, redundância com progressões escolhidas ou execução doméstica mais difícil de explicar com segurança. `dead-bug` e `bird-dog` seguem respeitados como movimentos de controle, mas permanecem fora do foco mais direto deste programa.

## Presets

Os 21 presets antigos foram arquivados e substituídos por sete famílias coerentes, cada uma com versões Iniciante, Intermediário e Evolyn:

1. Fundamentos;
2. Reto abdominal;
3. Controle pélvico;
4. Oblíquos;
5. Estabilidade;
6. Core dinâmico;
7. Intensidade Evolyn.

Presets iniciantes aceitam somente exercícios de nível 1–2 com `minimumLevel: iniciante`. O volume padrão separa responsabilidades: `volume` define 4/5/6 exercícios e `intensity` define dificuldade e dose. A configuração explícita de descanso do usuário continua prioritária.

## Recomendação

- intensidade do Plano de Core resolve o nível físico (`leve`, `moderado`, `evolyn` → iniciante, intermediário, avançado), sem usar o Level global da conta;
- restrições, bloqueios, nível e catálogo ativo são filtrados antes de fixados ou sugestões;
- histórico recente recebe penalidade ponderada, com treinos mais recentes pesando mais;
- a seleção equilibra os cinco padrões e usa variação determinística por usuário/dia;
- exercícios fixados têm prioridade dentro do volume-alvo, desde que sejam elegíveis e não contrariem uma restrição;
- a progressão de aderência possui quatro estágios curtos e altera somente a dose (repetições ou tempo); dificuldade, volume, séries e descanso continuam governados pelo Plano de Core e não sobem juntos automaticamente.

O card de equilíbrio semanal também usa os cinco padrões acima. Cada sessão conta no máximo uma vez por padrão, e exercícios históricos fora do programa abdominal não poluem o gráfico.

## Mídia didática

O inventário versionado e as especificações ficam em `shared/exercise-media.json` e `docs/internal/EXERCISE_MEDIA.md`. Ainda precisam de produção original exatamente:

- `cross-body-mountain-climbers.gif`;
- `cross-crunch.gif`;
- `frog-crunch.gif`;
- `knee-tucks.gif`;
- `plank-hip-dips.gif`;
- `plank-knee-to-elbow.gif`;
- `reverse-crunch-hip-lift.gif`;
- `sprinter-sit-up.gif`;
- `standing-cross-crunch.gif`;
- `v-ups.gif`.

Até esses arquivos serem publicados, o fallback visual existente é usado. O teste de catálogo fixa essa lista para impedir que uma mídia ausente passe despercebida ou que a lista fique desatualizada.

## Referências de curadoria

- [ACSM Position Stand 2026 sobre prescrição de treino resistido](https://pubmed.ncbi.nlm.nih.gov/41843416/) — progressão deve considerar capacidade, volume e objetivo; mais complexidade não é automaticamente melhor.
- [Estudo de atividade abdominal em crunch e variações de V-up](https://pubmed.ncbi.nlm.nih.gov/21088553/) — sustentou a inclusão de flexões de tronco e V-up como padrões distintos, sem alegar isolamento absoluto de regiões.
- [ACE — execução do abdominal reverso](https://www.acefitness.org/resources/everyone/exercise-library/76/reverse-crunch/) — referência para controle pélvico, retorno lento e cuidado lombar.
- [ACSM sobre atividade física e composição corporal](https://pubmed.ncbi.nlm.nih.gov/39277776/) — fundamenta a copy responsável que não atribui definição abdominal garantida a um movimento isolado.
