# trash/

Recursos retirados do Evolyn durante a reconstrução 1.0. Nada aqui foi apagado: o código, os testes, a mídia e a documentação de cada recurso foram **movidos** para cá e podem voltar.

Esta pasta não participa do app: fica fora de build, lint, testes e deploy.

## Regras

- Uma subpasta por recurso.
- Dentro dela, cada arquivo mantém o caminho que tinha no repositório. Restaurar é mover de volta (`trash/<recurso>/client/src/...` → `client/src/...`).
- Mover com `git mv`, para o histórico acompanhar o arquivo.
- Cada subpasta tem um `README.md` dizendo o que o recurso fazia, o que dependia dele e o que precisa ser religado para ele voltar.
- Banco de dados não vem para cá. Migrations aplicadas são histórico imutável e continuam em `supabase/migrations/`; tabelas e dados dos recursos retirados permanecem intactos no banco. O `README.md` de cada recurso lista suas tabelas e funções SQL.
- Nunca guardar aqui exportações com dados reais de usuários.

## Índice

| Pasta | Recurso | Retirado em |
| --- | --- | --- |
| `home-legacy/` | Início antigo (hero, momentum, retrospectiva, guia do dia, prompts de avaliação/sugestão) | 2026-11-12 |
| `profile-legacy/` | Perfil antigo: troca de banner, simulador de definição, painel de nível, páginas de Amigos e Conquistas (viraram abas do Perfil) | 2026-11-12 |
| `training-legacy/` | Peças sem uso da página de Treino (aviso do limite de XP, modal de treinos parecidos) | 2026-11-12 |
| `activities-legacy/` | Telas antigas de Atividades, Notas Rápidas e Meta de Atividade | 2026-11-12 |
| `myplant/` | MyPlant completo (jardim 3D, hidratação, coleção, presentes) — dados intactos no banco | 2026-11-12 |
| `level-path/` | Caminho da Evolução e recompensas por nível | 2026-11-12 |
| `admin-test-codes/` | Códigos de teste de QA e aba QA Lab | 2026-11-12 |
| `streak-recovery/` | Recuperar sequência e igualar ao recorde | 2026-11-12 |
| `sound-packs/` | Escolha de pacote de sons | 2026-11-12 |
| `loading-cat/` | Animação de carregamento antiga (Lottie), abertura sazonal com fundos e dicas, esqueletos de carregamento | 2026-11-11 |
| `legacy-styles/` | Folhas de estilo antigas substituídas pelo tema novo (começa com `navbar.css`) | 2026-11-11 |

O plano completo da reconstrução está em `docs/internal/REBUILD_PLAN.md`.
