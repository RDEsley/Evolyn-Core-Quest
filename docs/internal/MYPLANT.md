# MyPlant V3

MyPlant é o jardim persistente do Evolyn. A primeira espécie (`sprout_01`) progride por hidratação e nunca morre nem regride.

## Regras do vertical slice

- Cada hold completo registra exatamente 250 ml; soltar antes de 1,5 s cancela sem persistir.
- Atingir 80% da meta diária libera no máximo um dia de crescimento por `day_key` de São Paulo.
- `growth_day` vai de 0 a 30. A forma D7 permanece após o dia 30.
- D0=0, D1=1, D2=2, D3=3, D4=4–9, D5=10–19, D6=20–29 e D7=30+.
- A planta equipada gera até 100 Folhas em 24 horas. A geração é linear, lazy e usa horário do servidor.
- Rega e claim são server-authoritative, serializados e idempotentes por usuário e UUID de execução.
- `myplant_watered` entra em `active_days`; Folhas usam a carteira existente.

## Runtime visual

A composição é `pot-back → PlantCharacterRig → pot-front`. O rig contém o body PNG sem rosto e, em D5–D7, um rosto SVG leve ancorado no mesmo wrapper. Blink, gaze e reação feliz são apresentação local e respeitam `prefers-reduced-motion`.

Arquivos canônicos esperados:

- `client/public/media/myplant/plants/sprout-01/stage-d0.png` … `stage-d7.png`
- `client/public/media/myplant/pots/default/back.png`
- `client/public/media/myplant/pots/default/front.png`

A imagem D7 com rosto aprovada é somente referência visual e não integra o manifest/runtime.

## Música

As 13 faixas ficam como assets estáticos em `client/public/media/myplant/music/`. O canal existe somente durante a página MyPlant, usa dois elementos de áudio para transição, pausa quando a página fica oculta e respeita o master global. O mute local usa `evolyn:myplant-music-muted`; o volume alvo é `min(0.18, sfx_volume × 0.22)`.

## Banco e API

A migration `20260914141228_myplant_vertical_slice.sql` cria catálogos, planta/vaso do usuário, progresso diário, logs de rega, carteira passiva e recibos de claim. Todas as tabelas têm RLS e acesso direto revogado para `anon`/`authenticated`; apenas o backend com service role executa as RPCs.

- `GET /api/plant/home`
- `POST /api/plant/water`
- `POST /api/plant/passive/claim`
