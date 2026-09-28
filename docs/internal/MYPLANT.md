# MyPlant V4

MyPlant é o jardim persistente do Evolyn. Esta versão entrega um único vertical slice honesto: a espécie `sprout_01`, o vaso `default` e o cenário Jardim Evolyn. Não existe loja, preço, raridade, espécie, vaso ou desbloqueio futuro fictício.

As regras de gameplay abaixo continuam server-authoritative. A representação visual atual da árvore é uma cena 3D procedural; descrições anteriores de corpos SVG, vaso em camadas e cenário CSS são históricas.

## Regras de cuidado

- Cada hold completo registra o volume do copo configurado; soltar antes de 1,5 s cancela sem persistir.
- O volume selecionado também dirige o feedback visual de água. O servidor continua validando a ação e o progresso diário.
- Atingir 80% da meta diária libera no máximo um dia de crescimento por `day_key` de São Paulo.
- `growth_day` vai de 0 a 30; a planta nunca morre nem regride.
- D0=0, D1=1, D2=2, D3=3, D4=4–9, D5=10–19, D6=20–29 e D7=30+.
- Níveis conceituais: Semente (0–3), Broto (4–10), Jovem (11–20), Crescida (21–29) e Completa (30).
- A planta equipada gera até 100 Folhas em 24 horas. A geração é linear, lazy e usa horário do servidor.
- Rega, renda passiva e rewards são server-authoritative, serializados e idempotentes.

## Jardim e interação

A cena usa Three.js e React Three Fiber em um chunk carregado sob demanda na rota MyPlant. Uma geração procedural determinística recebe o ID/data de plantio e o `growth_day` (0–30); o crescimento altera altura, galhos e densidade da copa. O tema padrão usa tronco low-poly, folhas em blocos instanciados e terreno de grama/solo em blocos. `default` e `summer` são as paletas implementadas atualmente. A hora `America/Sao_Paulo` escolhe o céu da cena: manhã 05:00–10:59, dia 11:00–16:59, pôr do sol 17:00–18:59 e noite 19:00–04:59.

A cena é apenas visual: rega, `growth_day`, Folhas, boosts e recompensas continuam usando os contratos server-authoritative existentes. A câmera ortográfica reenquadra a árvore pelo tamanho do canvas; dispositivos compactos usam qualidade e DPR reduzidos. Se WebGL não iniciar ou perder contexto, a página mostra uma árvore DOM de fallback e permite tentar novamente. A animação idle pausa com a aba oculta e respeita `prefers-reduced-motion`.

O hold de rega exibe o volume do copo selecionado, gotas, reação e feedback háptico/sonoro. Os sons de água são síntese WebAudio original e respeitam master/SFX; não há asset sonoro externo novo. Folhas passivas continuam DOM clicável/swipe, ancoradas sobre a ilha de grama, com a regra **1 folha visual = 5 Folhas reais** (`floor(accrued / 5)`, cap **10** sprites). Variantes verdes são usadas para folhas comuns; douradas ficam reservadas a recompensas especiais. A coleta mantém a RPC existente, rollback visual em falha e voo para a carteira.

Compartilhar captura o canvas 3D atual sob demanda para compor o card de compartilhamento. A captura temporária não mantém `preserveDrawingBuffer` ligado nem cria um segundo Canvas; se falhar, o card usa uma imagem de fallback. O enquadramento final e o comportamento real precisam ser confirmados em browser e dispositivo antes da aprovação visual.

## Crescimento e economia

`plant_growth_rewards` é a fonte server-authoritative da trilha fixa de 30 dias. Todas as recompensas são somente Folhas ou Folhas Douradas, sem cosméticos ou unlocks. `plant_growth_reward_claims` garante unicidade por planta/dia e por UUID de execução. A RPC resolve o reward no banco e aplica a economia dentro da mesma transação.

## Lembretes

As preferências vivem em `user_plant_settings`: opt-in, janela de início/fim, intervalo, copo e meta. O reminder é derivado pelo scheduler existente, aponta para `/myplant` e é suprimido quando os 80% do dia já foram atingidos, quando desativado ou fora dos horários configurados pelo próprio scheduler. Não existe um segundo sistema de notificações.

## API

- `GET /api/plant/home`
- `POST /api/plant/water`
- `POST /api/plant/passive/claim`
- `GET /api/plant/collection`
- `PATCH /api/plant/:id/name`
- `POST /api/plant/reward/claim`
- `GET /api/plant/settings`
- `PATCH /api/plant/settings`

## Persistência e segurança

V3 permanece em `20260914141228_myplant_vertical_slice.sql`. V4 usa uma migration posterior, sem editar histórico. As novas tabelas têm RLS habilitado, acesso revogado de `public`/`anon`/`authenticated` e execução apenas via backend `service_role`. A migration V4 deve ser validada por dry-run e não aplicada automaticamente durante desenvolvimento.
