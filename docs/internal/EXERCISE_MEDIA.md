# Mídia didática dos exercícios

## Estado atual

Os 27 exercícios ativos possuem demonstração pronta: 20 GIFs, 4 PNGs de holds isométricos (plank, side-plank, hollow-hold, v-hold) e 3 demonstrações procedurais (heel-touches, plank-jacks, reverse-crunch-hip-lift). O Jackknife foi aposentado; V-Ups é a única progressão equivalente no catálogo atual. Não há dependência de mídia remota.

`shared/exercise-media.json` é a fonte de verdade. Cada item registra slug, nome, status, formato, tipo de movimento, lateralidade, câmera, ênfases e duração alvo. Todos os itens ativos estão em `ready`; aposentados não precisam de mapping.

## Linguagem visual

- composição 4:3 original, sem pessoa reconhecível, texto, logo ou watermark;
- fundo mint muito claro; GIFs/procedurais usam corpo simplificado em cinza e foco abdominal em coral; holds isométricos usam PNG estático autorizado;
- câmera lateral, frontal ou 3/4 conforme o movimento;
- loops controlados: em geral 2–4 segundos; movimentos alternados demonstram os dois lados;
- isometrias PNG são pose estática (sem loop animado);
- amplitude didática e postura segura têm prioridade sobre dramatização.

`primaryEmphasis` e `secondaryEmphasis` são destaques pedagógicos, não afirmações de isolamento muscular. `lower_emphasis` descreve ênfase do movimento na região inferior do reto abdominal, não um músculo separado.

## Runtime e acessibilidade

`ExerciseDemo` e `ExerciseMediaThumbnail` compartilham o mesmo manifest no Player, guia, Biblioteca e previews. Os GIFs usam carregamento lazy nas listas; ao iniciar o treino, somente a mídia atual e a próxima entram em preload. Holds isométricos usam PNG estático (sem stick-figure e sem placeholder). As três demonstrações procedurais cobrem movimentos cujo GIF fornecido não atingia a qualidade mínima. O usuário pode pausar/reiniciar no guia, e `prefers-reduced-motion` desativa o movimento mantendo nome, instruções e cues acessíveis.

Se um slug legado não possuir mapping, `ExerciseDemo` mantém fallback neutro e nunca esconde as instruções.

## Validação

`npm run media:audit` gera o inventário e `npm run media:validate` bloqueia:

- exercício ativo sem mapping;
- slug duplicado;
- status/formato incompatível;
- binário órfão em `client/public/media/exercises/`;
- arquivo externo ausente ou com formato incompatível.

A revisão técnica de postura continua manual no smoke visual. O checklist é: movimento reconhecível, alternância correta, alinhamento seguro, destaque coerente, leitura a 320 px e reduced motion funcional.

## Impacto no pacote

Os 20 GIFs e 4 PNGs de holds foram renomeados por slug e otimizados para no máximo 640×480. O conjunto binário fica abaixo do limite individual de 2 MiB, sem carregamento integral no boot.

O pipeline `media:prepare` permanece disponível para novas mídias aprovadas. Qualquer GIF/WebP/PNG/vídeo exige origem/licença explícita, revisão manual e atualização do manifest; não substitui silenciosamente uma demonstração atual.
