# MyPlant V4

MyPlant é o jardim persistente do Evolyn. Esta versão entrega um único vertical slice honesto: a espécie `sprout_01`, o vaso `default` e o cenário Jardim Evolyn. Não existe loja, preço, raridade, espécie, vaso ou desbloqueio futuro fictício.

## Regras de cuidado

- Cada hold completo registra exatamente 250 ml; soltar antes de 1,5 s cancela sem persistir.
- O copo configurado é uma preferência informativa. A dose canônica da interação permanece 250 ml.
- Atingir 80% da meta diária libera no máximo um dia de crescimento por `day_key` de São Paulo.
- `growth_day` vai de 0 a 30. A forma D7 permanece ativa após o dia 30; a planta nunca morre nem regride.
- D0=0, D1=1, D2=2, D3=3, D4=4–9, D5=10–19, D6=20–29 e D7=30+.
- Níveis conceituais: Semente (0–3), Broto (4–10), Jovem (11–20), Crescida (21–29) e Completa (30).
- A planta equipada gera até 100 Folhas em 24 horas. A geração é linear, lazy e usa horário do servidor.
- Rega, renda passiva e rewards são server-authoritative, serializados e idempotentes.

## Jardim e interação

O cenário é montado em CSS por camadas e muda com o horário `America/Sao_Paulo`: manhã 05:00–10:59, dia 11:00–16:59, pôr do sol 17:00–18:59 e noite 19:00–04:59. A composição da planta continua `pot-back → body + Face Rig → pot-front`.

O hold de rega exibe progresso 0–250 ml, gotas, onda, reação e feedback háptico/sonoro. Os sons de água são síntese WebAudio original e respeitam master/SFX; não há asset sonoro externo novo. D5–D7 usam o Face Rig SVG. Animações decorativas são removidas com `prefers-reduced-motion`.

Folhas passivas aparecem agregadas sobre a mesa em até sete elementos. Tocar qualquer uma coleta o saldo inteiro pela RPC existente, com rollback visual em falha e voo para a carteira. O modo foto esconde HUD, controles e navegação; exportação/salvamento não é oferecido porque não há captura confiável cross-platform nesta versão.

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
