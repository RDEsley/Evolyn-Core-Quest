# Proveniência de assets da beta

Este inventário é um gate de distribuição, não uma declaração de autoria.

| Família | Local | Situação |
| --- | --- | --- |
| Marca e boot | `client/public/brand/`, `client/public/media/boot/` | fornecidos/aprovados pelo mantenedor do Evolyn |
| MyPlant: plantas, vasos e cenários | `client/public/media/myplant/` (exceto `music/`) | fornecidos/aprovados pelo mantenedor; preservar os originais |
| Demonstrações de exercício | `client/public/media/exercises/` | inventário detalhado em `EXERCISE_MEDIA.md` e no manifest |
| Áudios de eventos | `client/public/media/sounds/events/` | somente Frozen permanece; os demais MP3s sem prova foram removidos e usam fallback sintetizado |
| Músicas MyPlant | removidas de `client/public/media/myplant/music/` | bloqueadas até existir prova de licença por faixa; runtime usa fallback silencioso |
| Músicas de treino | removidas de `client/public/media/exercises_musics/` | bloqueadas até existir prova de licença por faixa; runtime usa fallback silencioso |

O inventário individual e a decisão de distribuição ficam em [`docs/media-licensing.md`](../media-licensing.md). Nenhuma música deve ser restaurada no runtime apenas pelo arquivo existir no histórico do Git.

Auditoria de hash em 2026-09-15 removeu uma cópia binária exata: `background-music-training (18).mp3` duplicava a faixa `(17)`.
