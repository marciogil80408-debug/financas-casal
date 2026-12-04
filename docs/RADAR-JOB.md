# Job do Radar mensal e das cotações (Fase 4, Etapas B e C)

Código em `scripts/radar/` (isolado do app: o app nunca importa nada daqui e o `vite build` não inclui esta pasta).
Workflow em `.github/workflows/radar.yml`. Grava com o Admin SDK (`firebase-admin`), que não passa pelas regras do Firestore — **nenhuma regra muda**.

## O que o job faz

### Tarefa `radar` — cron `0 12 1-7 * *` (09h de Brasília, dias 1 a 7)
Para cada household de `RADAR_HOUSEHOLDS`:
1. Lê `config/geral.radarConfig`. Se `ativo !== true` ou sem `canalYoutubeId` válido → registra no log e segue.
2. Decide (`lib/planejamento.mjs`, puro):
   - `radar/{mes}` confirmado → não faz nada (nem grava);
   - já tem vídeo do mês → só atualiza as cotações dos tickers detectados, no máximo 1×/dia;
   - dia > `diasDeBusca` sem vídeo → `status: 'sem_video'` uma única vez;
   - senão → busca o feed.
3. Feed: `https://www.youtube.com/feeds/videos.xml?playlist_id=UULF{canal sem UC}` (sem Shorts); se der erro, `?channel_id={canal}`. Considera só vídeos publicados no mês corrente **no fuso de São Paulo**.
4. Tickers = `extrairTickers(título + descrição)` (cópia fiel da função do app, com teste que compara as duas). Cada ticker só entra se a Brapi devolver cotação válida.
5. Grava `radar/{mes}` com `set(..., { merge: true })`: `videos`, `tickersDetectados`, `cotacoes`, `status: 'pendente_confirmacao'`, `execucoes + 1`, `ultimaExecucaoEm`, `detectadoEm` (só na 1ª vez), `brapiUso`, `avisos`. **Nunca** grava `confirmacao`. Rodar de novo no mesmo dia só muda `execucoes` e `ultimaExecucaoEm`.

### Tarefa `cotacoes` — cron `0 22 * * 1-5` (19h de Brasília, segunda a sexta)
1. Lê `ativos/` do household; consulta só tipos da B3 (`fiis`, `acoes`, `exterior` — os mesmos que a Brapi atende no navegador).
2. Pula ticker cujo `precoAtualizadoEm` já é de hoje (SP).
3. `update` só de `preco`, `variacao`, `precoAtualizadoEm` (string ISO), `fontePreco: 'job'`, `_atualizadoEm`, `_atualizadoPor: 'radar-job'`; só em doc que já existe e só se o preço mudou. Nunca cria/apaga ativo nem toca `cotas`, `pm`, `teto`, `dyAnual`, `vp`.
4. Soma as requisições em `radar/{mes}.brapiUso.requisicoes`.
5. **Também registra o `sem_video`**: como o cron do radar só roda nos dias 1 a 7, o "sem vídeo até o dia 7" é gravado pela primeira execução de cotações a partir do dia 8 (sem buscar o feed).

## Orçamento da Brapi

- Plano grátis: 1.000 requisições/mês, 1 ativo por chamada.
- Teto do job no mês = `limiteBrapiMes - reservaBrapiNavegador` = **800** (padrão), contado em `radar/{mes}.brapiUso.requisicoes` (retries contam).
- Atingiu o teto → para de chamar e grava o aviso "orçamento mensal do job atingido".
- 429/5xx → 1 nova tentativa após 2 s; persistindo, aviso e segue.
- **Estimativa:** ~11 ativos × ~22 pregões ≈ **242/mês** (cotações) + até ~20 (radar: validação dos tickers e cotações diárias dos detectados nos dias 1–7) ≈ **262/mês**, bem abaixo dos 800. O navegador fica com a reserva de 200 (a guarda da Fase 1 desliga a busca automática a partir de 900 por aparelho).

## Segurança e logs

- Segredos **só** por variável de ambiente (secrets do GitHub): `FIREBASE_SERVICE_ACCOUNT` (JSON da conta de serviço) e `BRAPI_TOKEN`. O token só vai na URL da requisição; nunca é logado.
- **Logs sempre como se o repositório fosse público:** só contagens e status ("15 vídeos lidos, 1 do mês, 4 tickers extraídos", "11 preços obtidos, 9 alterados"). Nunca preço, cotas, saldo, e-mail, ticker da carteira, id do household (aparece como "household 1/1") ou conteúdo de documento. Erros mostram só o código.
- `--dry-run`: lê feed, Brapi e Firestore (se houver credencial), imprime o plano de gravação (caminhos genéricos e nomes de campos, sem valores) e **não grava nada**. Sem `FIREBASE_SERVICE_ACCOUNT`, usa o canal de `RADAR_CANAL_DRYRUN`, considera que não existe `radar/{mes}` e carteira vazia.
- Execução real exige os dois segredos; sem eles, o job não faz nada e sai com código 1.
- Workflow: `permissions: contents: read`, `persist-credentials: false`, `concurrency: radar-job` (nunca duas execuções ao mesmo tempo), `timeout-minutes: 5`. Os inputs chegam ao script por variável de ambiente e a tarefa é validada (sem injeção em `run:`).
- ⚠️ **Repositório público:** o GitHub desativa os workflows agendados depois de **60 dias sem atividade** no repositório. Se isso acontecer, reative em Actions → Radar mensal e cotações → Enable workflow (ou faça qualquer commit).

## Rodar localmente

```powershell
# Dry-run sem credencial (não grava nada)
$env:RADAR_CANAL_DRYRUN = 'UC......................'   # id do canal (24 caracteres)
node scripts/radar/radar.mjs --tarefa=radar --dry-run
node scripts/radar/radar.mjs --tarefa=cotacoes --dry-run
```
Testes: `npm test` na raiz (projeto `job` do Vitest roda `scripts/**/*.test.mjs`, só partes puras, sem `firebase-admin`).

## Integração no app (Etapa C, código pronto; ativação C1 bloqueada)

- **Busca automática do navegador pulada** quando todos os ativos da B3 têm `fontePreco: 'job'` e `precoAtualizadoEm` com data de hoje em São Paulo. O botão manual continua funcionando.
- **Carimbo do navegador:** cada cotação obtida pelo navegador grava `preco`, `variacao`, `precoAtualizadoEm` e `fontePreco: 'navegador'` (só nos ativos consultados com sucesso). Cache local com chave nova `brapi_cotacoes_map_v3_`.
- **Uso da Brapi somado:** o modal do token mostra `Uso este mês: navegador N + job M = T / 1.000`; M vem de `radar/{mes}.brapiUso.requisicoes`. A busca automática desliga a partir de 900 no total.
- **Etiqueta** `preço de fechamento · dd/mm` (fuso de São Paulo) nos preços gravados pelo job, no card e na lista da aba Radar.
- **Card "Radar do mês"**: lista de vídeos com link montado só a partir do `videoId` validado (`https://www.youtube.com/watch?v=…`, `target=_blank`, `rel="noopener noreferrer"`), a url gravada no documento nunca é usada. Mostra data, tickers pré-marcados, última verificação, avisos e o status `sem_video` ("Sem vídeo até o dia 7").
- **Linguagem neutra na aba Radar:** vereditos antigos (COMPRA FORTE / PREÇO JUSTO / AGUARDAR (CARO)) trocados pelos rótulos do motor (Abaixo / Perto / Acima do seu teto, Defina seu preço-teto); botões "Pôr na lista" e "Registrar compras"; topo "Destaque pela sua regra". Pontuação e ordenação inalteradas.
- **Pendente fora do escopo:** a aba Investir ainda tem textos como "Recomendados" e "Comprar" (anteriores à Fase 4).

## Roteiro de ativação (Etapa C — cada [BLOQUEADO] depende do Márcio)

1. **[BLOQUEADO]** Criar conta de serviço dedicada no Google Cloud do projeto `financas-marcio-joelia` com papel mínimo **Cloud Datastore User**. Gerar a chave JSON e colocá-la **só** no secret `FIREBASE_SERVICE_ACCOUNT` do GitHub (Settings → Secrets and variables → Actions). Apagar o arquivo local. Rotacionar a cada 90 dias.
2. **[BLOQUEADO]** Criar o secret `BRAPI_TOKEN` no GitHub.
3. (Opcional) Variável `RADAR_HOUSEHOLDS` em Settings → Variables (padrão do workflow: `casa-marcio-joelia`).
4. Informar o `canalYoutubeId` em Radar → Ajustes do Radar no app (fica em `config/geral.radarConfig`).
5. **[BLOQUEADO]** Commit, push e merge na `main` (workflows agendados só rodam na branch padrão).
6. Actions → Radar mensal e cotações → Run workflow com `dry_run: true`, uma vez com `radar` e outra com `cotacoes`. Conferir que o log tem só contagens.
7. **[BLOQUEADO]** Run workflow com `dry_run: false` → conferir `radar/{mes}` no card "Radar do mês" e os preços na aba Radar.
8. Agendamentos automáticos ativos. Lembrete dos 60 dias sem atividade se o repositório for público.

## Pendências abertas

- **Versão do Node (resolvida):** Node 22 no workflow, `engines >= 22` e `firebase-admin@^14.5.1` (aprovado pelo Márcio na revisão da Etapa B). `npm audit` em `scripts/radar/`: 0 vulnerabilidades. (A v13 com Node 20 tinha 8 avisos moderados de `uuid < 11.1.1` e o Node 20 está fora de suporte desde abril de 2026.)
- Versões das actions: `actions/checkout@v6` e `actions/setup-node@v6` (confirmadas). Há indícios de v7; dá para subir depois de conferir a página oficial de releases.
