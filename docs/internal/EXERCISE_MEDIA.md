# Mídia didática dos exercícios

## Estado atual

Os 28 exercícios ativos possuem demonstração vetorial procedural original do Evolyn. Não há arquivos de terceiros, watermark ou dependência de GIF remoto. Os 18 binários antigos sem proveniência comprovada — incluindo o WebP chamado incorretamente de `.gif` do abdominal canivete — foram removidos do runtime e continuam recuperáveis pelo histórico do Git.

`shared/exercise-media.json` é a fonte de verdade. Cada item registra slug, nome, status, tipo de movimento, lateralidade, câmera, ênfases e duração alvo. Todos os itens ativos estão em `ready` com formato `procedural`; aposentados não precisam de mapping.

## Linguagem visual

- composição 4:3 original, sem pessoa reconhecível, texto, logo ou watermark;
- fundo mint muito claro, corpo simplificado em cinza e foco abdominal em coral;
- câmera lateral, frontal ou 3/4 conforme o movimento;
- loops controlados: em geral 2–4 segundos; movimentos alternados demonstram os dois lados;
- isometrias usam apenas respiração/tensão sutil;
- amplitude didática e postura segura têm prioridade sobre dramatização.

`primaryEmphasis` e `secondaryEmphasis` são destaques pedagógicos, não afirmações de isolamento muscular. `lower_emphasis` descreve ênfase do movimento na região inferior do reto abdominal, não um músculo separado.

## Runtime e acessibilidade

O renderer fica em `client/src/components/exercises/ExerciseMotionDemo.tsx` e é compartilhado por Player, guia, Biblioteca e previews. Thumbnails são estáticos; somente a demonstração em destaque anima. O usuário pode pausar/reiniciar no guia, e `prefers-reduced-motion` congela o movimento mantendo nome, instruções e cues acessíveis.

Se um slug legado não possuir mapping, `ExerciseDemo` mantém fallback neutro e nunca esconde as instruções. Como as demonstrações são SVG no próprio bundle, não há download antecipado de dezenas de binários nem stutter de troca.

## Validação

`npm run media:audit` gera o inventário e `npm run media:validate` bloqueia:

- exercício ativo sem mapping;
- slug duplicado;
- status/formato incompatível;
- binário órfão em `client/public/media/exercises/`;
- arquivo externo ausente, inválido ou acima do limite quando um formato binário voltar a ser usado.

A revisão técnica de postura continua manual no smoke visual. O checklist é: movimento reconhecível, alternância correta, alinhamento seguro, destaque coerente, leitura a 320 px e reduced motion funcional.

## Impacto no pacote

Antes da limpeza, a pasta tinha 43 animações e 135.835.598 bytes (129,54 MiB). A rodada anterior reduziu para 18 mídias ativas e 47.339.833 bytes (45,15 MiB). Nesta consolidação, os binários restantes foram removidos: as 28 demonstrações são renderizadas pelo código vetorial compartilhado e a pasta pública não carrega mídia de exercício binária.

O pipeline `media:prepare` permanece disponível apenas para uma futura mídia externa aprovada. Qualquer retorno a GIF/WebP/vídeo exige origem/licença explícita, revisão manual e atualização do manifest; não substitui silenciosamente o renderer atual.
