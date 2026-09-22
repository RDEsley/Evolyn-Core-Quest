# Evolyn core upgrade checkpoint

- Base inicial: `main` at `c92c969` (`style: ajute design front myplant`).
- Etapa atual: contratos de Alimentacao, Atividades e Treino reforcados; recordes separados por modalidade; gates finais concluidos.
- Baseline: lint passou; testes passaram (27 client, 678 server, media 27/27); build inicialmente bloqueado por referencias orfas a `setLoading` em `MyPlantPage.tsx`.
- Trabalho desta rodada: preservar os anexos do usuario, corrigir falha de build, validar payloads server-side, tornar lotes nutricionais idempotentes, endurecer importacao/recomendacao, separar medidas prescritas de realizadas e melhorar o estado visual de atividades concluidas. Metas nutricionais agora distinguem campo ausente de `null`, e atualizacoes de porcao nao reutilizam gramas antigas silenciosamente.
- Validacao final desta etapa: lint passou (apenas 5 avisos Fast Refresh preexistentes), 27 testes client e 688 server passaram, media 27/27, build client/server passou e `git diff --check` passou.
- Regras: nao alterar migrations historicas, nao fazer deploy/release/tag, nao mexer na economia ou no MyPlant alem de correcoes necessarias.
- Proximo passo: revisao humana da migration de idempotencia e aplicacao coordenada em ambiente Supabase antes de habilitar lotes idempotentes em producao. O lote grava os food logs em uma insercao unica e reserva a chave de forma duravel; a limpeza de skip e a marcacao de Dia Ativo continuam etapas separadas da transacao do banco.
