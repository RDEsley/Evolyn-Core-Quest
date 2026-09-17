# Licenciamento de áudio da beta

## Animações MyPlant

`Flying-Bee.json` e `Butterfly.json` foram restaurados do commit histórico
`c660e4d` conforme autorização explícita do mantenedor para uso no runtime do
Evolyn. Os arquivos são carregados pelo `useLottieAsset` e renderizados pelo
`LottieView`; não são substituídos por placeholders SVG.

> Atualização do hotfix de áudio: as 34 faixas originais foram restauradas
> byte a byte do commit histórico `d865d076c9e30ee994438534cb45a88404ea63a1`
> para manter a experiência existente. A presença do arquivo comprova
> integridade/proveniência no histórico do repositório, mas não substitui a
> confirmação jurídica da licença de redistribuição. O script
> `npm run audio:integrity` valida existência, cabeçalho MP3 e hash de origem.
> Até que o mantenedor registre a licença, trate as faixas como beta interna,
> não como material com autorização comercial comprovada.

Auditoria realizada em 15 de setembro de 2026. Este documento registra somente evidências presentes no repositório; nomes de arquivo não são considerados prova de licença.

Status:

- **OK PARA BETA**: origem verificável no próprio projeto ou declaração de autoria já documentada pelo mantenedor.
- **BLOQUEADA**: removida do runtime público por ausência de prova suficiente.

## Músicas de treino

Origem, autor/site, licença e autorização de redistribuição não estão documentados no snapshot atual. As faixas históricas foram restauradas no runtime interno para preservar a experiência; a playlist usa nomes abstratos e o controle permanece opt-in/mutado por padrão.

| Path anterior | Nome | Origem | Autor/site | Licença/autorização | Evidência | Status |
|---|---|---|---|---|---|---|
| `client/public/media/exercises_musics/background-music-training (1).mp3` | Faixa 1 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (2).mp3` | Faixa 2 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (3).mp3` | Faixa 3 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (4).mp3` | Faixa 4 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (5).mp3` | Faixa 5 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (6).mp3` | Faixa 6 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (7).mp3` | Faixa 7 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (8).mp3` | Faixa 8 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (9).mp3` | Faixa 9 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (10).mp3` | Faixa 10 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (11).mp3` | Faixa 11 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (12).mp3` | Faixa 12 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (13).mp3` | Faixa 13 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (14).mp3` | Faixa 14 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (15).mp3` | Faixa 15 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (16).mp3` | Faixa 16 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (17).mp3` | Faixa 17 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (18).mp3` | Faixa 18 | Cópia binária da faixa 17 | Não documentado | Não comprovada | SHA-256 idêntico à faixa 17 | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (19).mp3` | Faixa 19 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (20).mp3` | Faixa 20 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/exercises_musics/background-music-training (21).mp3` | Faixa 21 | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |

## Músicas do MyPlant

Os nomes sugerem possíveis autores, mas isso não comprova origem nem licença. As 13 faixas foram restauradas no runtime interno e são tocadas apenas quando o usuário habilita a música do MyPlant.

| Path anterior | Nome | Origem | Autor/site | Licença/autorização | Evidência | Status |
|---|---|---|---|---|---|---|
| `client/public/media/myplant/music/calm-piano.mp3` | Calm Piano | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/myplant/music/leberch-piano.mp3` | Piano | Não comprovada | “leberch” apenas no filename | Não comprovada | Filename não é prova | BLOQUEADA |
| `client/public/media/myplant/music/leberch-unbreakable-ties.mp3` | Unbreakable Ties | Não comprovada | “leberch” apenas no filename | Não comprovada | Filename não é prova | BLOQUEADA |
| `client/public/media/myplant/music/leberch-wedding.mp3` | Wedding | Não comprovada | “leberch” apenas no filename | Não comprovada | Filename não é prova | BLOQUEADA |
| `client/public/media/myplant/music/lovely-piano.mp3` | Lovely Piano | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/myplant/music/maksymmalko-piano.mp3` | Piano | Não comprovada | “maksymmalko” apenas no filename | Não comprovada | Filename não é prova | BLOQUEADA |
| `client/public/media/myplant/music/marlowemusic-peaceful-piano.mp3` | Peaceful Piano | Não comprovada | “marlowemusic” apenas no filename | Não comprovada | Filename não é prova | BLOQUEADA |
| `client/public/media/myplant/music/mickeyscat-moment-of-peace.mp3` | Moment of Peace | Não comprovada | “mickeyscat” apenas no filename | Não comprovada | Filename não é prova | BLOQUEADA |
| `client/public/media/myplant/music/paulyudin-piano.mp3` | Piano | Não comprovada | “paulyudin” apenas no filename | Não comprovada | Filename não é prova | BLOQUEADA |
| `client/public/media/myplant/music/peaceful-piano.mp3` | Peaceful Piano | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa | BLOQUEADA |
| `client/public/media/myplant/music/the-mountain-inspiring-emotional.mp3` | Inspiring Emotional | Não comprovada | “the-mountain” apenas no filename | Não comprovada | Filename não é prova | BLOQUEADA |
| `client/public/media/myplant/music/the-mountain-interstellar.mp3` | Interstellar | Não comprovada | “the-mountain” apenas no filename | Não comprovada | Filename não é prova | BLOQUEADA |
| `client/public/media/myplant/music/the-mountain-love.mp3` | Love | Não comprovada | “the-mountain” apenas no filename | Não comprovada | Filename não é prova | BLOQUEADA |

## Áudios de eventos

| Path | Nome | Origem | Autor/site | Licença/autorização | Evidência | Status |
|---|---|---|---|---|---|---|
| `client/public/media/sounds/events/frozen-streak-sound.mp3` | Frozen Streak | Produção original Evolyn | Evolyn/mantenedor | Uso autorizado no Evolyn | `docs/internal/NOTES.md` registra a substituição do sample externo por áudio original | OK PARA BETA |
| `client/public/media/sounds/events/levelup.mp3` | Level Up | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa; fallback Web Audio existe | BLOQUEADA |
| `client/public/media/sounds/events/streakup.mp3` | Streak Up | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa; fallback Web Audio existe | BLOQUEADA |
| `client/public/media/sounds/events/opening-gift.mp3` | Opening Gift | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa; fallback Web Audio existe | BLOQUEADA |
| `client/public/media/sounds/events/plant-grown-up.mp3` | Plant Grown Up | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa; fallback Web Audio existe | BLOQUEADA |
| `client/public/media/sounds/events/water-sound-regar-planta.mp3` | Plant Watering | Não comprovada | Não documentado | Não comprovada | Nenhuma por faixa; fallback Web Audio existe | BLOQUEADA |
| `client/public/media/sounds/events/opening.mp3` | App Opening | Não comprovada | Não documentado | Não comprovada | Sem hook e sem prova por faixa | BLOQUEADA |
| `client/public/media/sounds/events/animated-music.mp3` | Animated Music | Não comprovada | Não documentado | Não comprovada | Sem hook e sem prova por faixa | BLOQUEADA |

Os sete itens bloqueados foram removidos de `client/public`. Os fluxos ativos usam os tons sintetizados existentes; não há request para arquivo removido.

## Sons nativos de notificação

Todos os WAVs abaixo são gerados deterministicamente pelo script versionado `scripts/generate-reminder-sounds.mjs`, sem samples externos, a partir do catálogo de frequências/ondas em `client/src/lib/sounds/catalog.ts`. Autor/origem: projeto Evolyn. Licença/autorização: criação interna autorizada para o produto. Evidência: código-fonte do gerador e reprodução determinística.

| Path | Status |
|---|---|
| `client/public/media/notifications/sounds/evolyn_8bit.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_arcade.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_bolha.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_boss.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_chime.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_classico.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_cristal.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_epico.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_metal.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_noturno.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_pixel.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_pop.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_retro.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_silent.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_suave.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_treino.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_vitoria.wav` | OK PARA BETA |
| `client/public/media/notifications/sounds/evolyn_zen.wav` | OK PARA BETA |

## Lottie e mídia não sonora

Os Lotties `Flying-Bee.json` e `Butterfly.json` fazem parte do runtime autorizado do MyPlant e são carregados sob demanda pelo `useLottieAsset`.
