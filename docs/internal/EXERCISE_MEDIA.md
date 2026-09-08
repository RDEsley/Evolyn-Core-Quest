# Mídia didática dos exercícios

## Estado auditado

O catálogo ativo contém 28 exercícios. Nenhum arquivo atual possui origem ou licença documentada, portanto os 17 GIFs válidos permanecem como `legacy`; o arquivo de abdominal canivete é um WebP animado chamado `.gif` e fica como `needs_review`. Dez movimentos novos estão como `missing` e usam fallback textual sem gerar requisição 404.

Os 25 arquivos de exercícios aposentados foram removidos do runtime. Treinos históricos continuam legíveis por nome, prescrição e instruções, mas não exigem mídia antiga.

| Slug | Nome | Status | Arquivo | Auditoria atual | Câmera / loop-alvo |
|---|---|---|---|---|---|
| `crunch` | Abdominal curto | legacy | `crunch.gif` | 1040×690 · 42f · 1,68s · 2,50 MiB | lateral · 2,5–3,5s |
| `reverse-crunch` | Abdominal reverso | legacy | `reverse-crunch.gif` | 572×294 · 169f · 5,63s · 2,28 MiB | lateral · 2,5–3,5s |
| `bicycle-crunch` | Abdominal bicicleta | legacy | `bicycle-crunch.gif` | 980×980 · 26f · 2,60s · 1,54 MiB | 3/4 · 3–4s |
| `mountain-climbers` | Escalador | legacy | `mountain-climbers.gif` | 1040×690 · 70f · 2,80s · 5,52 MiB | 3/4 · 1,8–2,8s |
| `leg-raises` | Elevação de pernas | legacy | `leg-raises.gif` | 1000×1000 · 40f · 4,00s · 2,02 MiB | lateral · 3–4s |
| `plank` | Prancha | legacy | `plank.gif` | 628×353 · 9f · 0,72s · 0,14 MiB | lateral · 3–4s |
| `heel-touches` | Toque nos calcanhares | legacy | `heel-touches.gif` | 529×385 · 4f · 2,00s · 0,19 MiB | frontal · 2,5–3,5s |
| `hollow-hold` | Posição oca | legacy | `hollow-hold.gif` | 980×980 · 78f · 6,51s · 15,02 MiB | lateral · 3–4s |
| `scissor-kicks` | Tesoura abdominal | legacy | `scissor-kicks.gif` | 480×270 · 35f · 3,50s · 1,04 MiB | lateral · 2,5–3,5s |
| `jackknife-sit-up` | Abdominal canivete | needs_review | `jackknife-sit-up.gif` | WebP 600×600 · 23f · 2,30s · 2,91 MiB | lateral · 3–4s |
| `windshield-wipers` | Limpador de para-brisa | legacy | `windshield-wipers.gif` | 1500×750 · 2f · 0,80s · 1,92 MiB | frontal · 3–4s |
| `plank-jacks` | Prancha com polichinelo | legacy | `plank-jacks.gif` | 384×216 · 80f · 10,00s · 1,48 MiB | 3/4 · 2–3s |
| `v-hold` | Posição em V | legacy | `v-hold.gif` | 800×600 · 2f · 1,00s · 0,04 MiB | lateral · 3–4s |
| `russian-twist` | Rotação russa | legacy | `russian-twist.gif` | 1000×636 · 20f · 5,00s · 0,84 MiB | frontal · 3–4s |
| `flutter-kicks` | Chutes alternados | legacy | `flutter-kicks.gif` | 450×253 · 13f · 1,56s · 0,43 MiB | lateral · 2–3s |
| `sit-up` | Abdominal completo | legacy | `sit-up.gif` | 500×500 · 179f · 5,96s · 1,50 MiB | lateral · 3–4s |
| `side-plank` | Prancha lateral | legacy | `side-plank.gif` | 500×500 · 229f · 7,63s · 1,33 MiB | frontal · 3–4s |
| `spiderman-plank` | Prancha Homem-Aranha | legacy | `spiderman-plank.gif` | 480×270 · 184f · 18,40s · 4,45 MiB | 3/4 · 3–4s |
| `knee-tucks` | Joelhos ao peito sentado | missing | `knee-tucks.gif` | produção externa | lateral · 2,5–3,5s |
| `cross-crunch` | Abdominal cruzado | missing | `cross-crunch.gif` | produção externa | 3/4 · 3–4s |
| `frog-crunch` | Abdominal sapo | missing | `frog-crunch.gif` | produção externa | lateral · 2,5–3,5s |
| `reverse-crunch-hip-lift` | Abdominal reverso com elevação de quadril | missing | `reverse-crunch-hip-lift.gif` | produção externa | lateral · 3–4s |
| `v-ups` | Abdominal em V | missing | `v-ups.gif` | produção externa | lateral · 3–4s |
| `sprinter-sit-up` | Abdominal velocista | missing | `sprinter-sit-up.gif` | produção externa | 3/4 · 3–4s |
| `plank-knee-to-elbow` | Prancha com joelho ao cotovelo | missing | `plank-knee-to-elbow.gif` | produção externa | 3/4 · 3–4s |
| `plank-hip-dips` | Prancha com rotação de quadril | missing | `plank-hip-dips.gif` | produção externa | 3/4 traseiro · 3–4s |
| `cross-body-mountain-climbers` | Escalador cruzado | missing | `cross-body-mountain-climbers.gif` | produção externa | 3/4 · 2–3s |
| `standing-cross-crunch` | Abdominal cruzado em pé | missing | `standing-cross-crunch.gif` | produção externa | frontal · 3–4s |

Todos os arquivos existentes são usados no Player, guia, Biblioteca e previews por meio do manifest. A auditoria ao vivo — inclusive checksum SHA-256 — é gerada por `npm run media:audit`.

## Especificação visual Evolyn

- composição original, sem pessoa reconhecível, texto, logo, watermark ou anatomia copiada de fornecedor;
- fundo `#f7faf8`, exportação 640×480 (4:3), câmera estável e enquadramento legível a 320 px;
- corpo simplificado em cinza/branco; foco primário em coral e secundário em coral suave;
- movimentos dinâmicos mostram início, transição, final e retorno; alternados mostram os dois lados;
- isometrias usam respiração ou tensão visual sutil, sem fingir repetição;
- técnica segura tem prioridade sobre amplitude dramática. Conferir lombar em elevações, pescoço em flexões, quadril em pranchas e rotação controlada nos oblíquos;
- loop normalmente entre 2 e 4 segundos, a 12–20 fps; exceções rápidas estão registradas no manifest.

`primaryEmphasis` e `secondaryEmphasis` são destaques pedagógicos, não uma afirmação de isolamento muscular. `lower_emphasis` significa ênfase de movimento na região inferior do reto abdominal, não um músculo separado.

## Pipeline

1. Produza ou licencie uma fonte original e registre origem, licença e permissão comercial/redistribuição.
2. Rode `npm run media:prepare -- <slug> <fonte>` para gerar um candidato 640×480/15 fps em `artifacts/exercise-media/`. O script exige `ffmpeg` e usa `gifsicle -O3` quando disponível; essas ferramentas não entram no runtime.
3. Faça a revisão técnica manual abaixo.
4. Copie o candidato aprovado para `client/public/media/exercises/<slug>.gif`, atualize status/origem/licença no manifest e rode `npm run media:validate`.
5. Não marque `ready` sem proveniência. O validador rejeita essa combinação.

O diretório `artifacts/` é somente staging e não deve ser publicado. GIF permanece como formato canônico nesta fase por compatibilidade Web/PWA/WebView. WebP animado ou MP4/WebM só deve virar padrão depois de teste real em Android e iOS.

## Checklist manual obrigatório

- movimento completo e loop sem salto;
- postura segura e amplitude compreensível;
- ambos os lados quando `alternating`;
- highlight muscular coerente, sem anatomia enganosa;
- sem watermark, texto ou marca externa;
- licença e origem registradas;
- mãos/pés relevantes sem crop;
- leitura boa em 320 px e tamanho ideal abaixo de 2 MiB.

O validador automatiza cobertura do manifest, existência, magic bytes/formato, dimensões, frames, duração, tamanho e assets órfãos. Ele não substitui a revisão humana de técnica.

## Carregamento e acessibilidade

Listas carregam thumbnails com `loading="lazy"`. O Player pré-carrega somente o exercício atual e o próximo. Falhas e mídias `missing` exibem uma superfície neutra com nome e “Demonstração indisponível”, preservando as instruções. Com `prefers-reduced-motion`, GIFs nem são carregados; o usuário recebe o mesmo conteúdo textual. O guia permite pausar e reiniciar a demonstração sem criar um player de vídeo complexo.

## Impacto no pacote

Antes da limpeza, a pasta tinha 43 animações e 135.835.598 bytes (129,54 MiB). Depois, ficam somente 18 mídias do catálogo ativo e 47.339.833 bytes (45,15 MiB): redução de 88.495.765 bytes (84,40 MiB), sem apagar histórico do Git.
