# Fase 4 — Reconhecimento do Radar (antes de alterar o código)

Branch `feat/fase-4-radar-mensal`, tag local `pre-fase-4` em `0be5be2`.
Baseline: lint 0/0, 279 testes verdes (+1 pulado: `roundTripReal` sem fixture), build verde, maior chunk `firebase-firestore` 498,43 kB, `charts` 480,71 kB.

## 1. Como a aba Radar B3 funciona hoje

- **Onde ficam os ativos:** estado `ativos` (array separado de `dados`), no v3 em `households/{hid}/ativos/{ticker}` (`COLECAO_ATIVOS`, id = `ticker`, ordem por `_pos`). Lido por `ouvirV3` → `montarDados` → `normalizarAtivos`.
- **Campos de cada ativo:** `ticker, tipo ('fiis'|'acoes'|'exterior'), setor, cotas, pm, preco, variacao, vp, dyAnual, teto`; `salvarAtivoRadar` também grava `precoAtual`. Derivados em memória (não gravados) por `useCarteira.ativosAnalisados`: `pvp, margemSeguranca, score, veredito, cotasComAporte, valorPosicao, yieldOnCost, pesoClasse, linkInvestidor10`.
- **Campos aditivos (`precoAtualizadoEm`, `fontePreco`):** `normalizarAtivos` faz `{ ...ativo, ... }` e só reescreve `ticker/tipo/cotas/pm/preco` → preserva os dois. `montarCru` remove só os campos com prefixo `_`. Como o diff (`calcularOperacoes`) compara o cru com o estado novo campo a campo, um campo que vem do Firestore e volta igual **não gera escrita**. Confirmado por teste (`radarMensal.test.js`, último caso). Requisito para a Etapa B: o job grava `precoAtualizadoEm` como **string ISO**, não `Timestamp` (um `Timestamp` não é objeto plano e quebraria a comparação/normalização).
- **Quem chama a Brapi:** `src/features/radar/useBrapi.js` → `atualizarCotacoesB3(token, forcar, automatica)`; 1 `fetch` por ativo (`/api/quote/{ticker}`), 350 ms entre chamadas; cache local `brapi_cotacoes_map_v2_{token}` por 30 min.
- **Guarda de cota da Fase 1 (`src/utils/brapiCota.js`):** contador por aparelho `localStorage['brapi_uso_AAAA-MM']` (+1 por requisição, antes do `fetch`); busca automática no máximo 1×/dia (`brapi_ultima_busca_auto`) e desligada a partir de 900 no mês; botão manual sempre funciona. Disparo automático em `useBrapi` no primeiro `hidratado` (uma vez por sessão).
- **Onde o preço é gravado:** `setAtivos(...)` com `{ preco, variacao }` → diff v3 → `update` só desses campos em `ativos/{ticker}`.

## 2. Metas por nível, Robô da Carteira, ordem equilibrada e "ainda cabe aportar"

- **Nível ("A Cara da Riqueza" no conceito):** `calcularNivelRiqueza(patrimonio)` e `obterMetasAlocacaoNivel(nivel)` em `src/utils/simulacao.js` (níveis 1–4: Construção/Aceleração/Expansão/Liberdade).
- **Metas efetivas:** `useCarteira` (`src/features/investir/useCarteira.js`) calcula `classesAtivas` (desbloqueio por nível ou modos livre/oportunidade extrema), `metasNivel` (metas personalizadas `dados.metasAlocacao` quando válidas, senão as do nível) e `rebalanceamento.classes` (`metaPercentual`, `percentualAtual`, `valorAtual`, `aporteSugerido`).
- **"Robô Inteligente da Carteira":** em `src/features/investir/InvestirTab.jsx`, consome `rebalanceamento` (vem do App via `data.rebalanceamento`).
- **`calcularOrdemEquilibrada`:** `src/utils/bancos.js`; usado pela "⚡ Ordem Pronta do Dia" do `RadarB3Tab` (seleção local `selecionados` + orçamento). É este o fluxo de "Lista de Compras" que o botão novo reaproveita.
- **"Ainda cabe aportar":** `aindaCabeAportar` em `src/features/painel/calculos/indicadores.js` (texto em `kpis.js`). Não é usado pelo Radar nesta fase.

## 3. Símbolos de `firebase/*` em `src/` (baseline)

Salvo em `docs/baseline-firebase-imports.json` e verificado por `src/__tests__/fronteiras.test.js`.

| Arquivo | firebase/app | firebase/auth | firebase/firestore |
|---|---|---|---|
| app/providers/AuthProvider.jsx | — | getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut | — |
| data/firebase.js | initializeApp | GoogleAuthProvider, getAuth | initializeFirestore, persistentLocalCache, persistentMultipleTabManager |
| data/firebaseFabrica.js | getApp, getApps, initializeApp | getAuth | getFirestore |
| data/legacy/sincronizacaoV1.js | — | — | doc, onSnapshot, runTransaction |
| data/sairDoAparelho.js | — | signOut | clearIndexedDbPersistence, terminate |
| data/v3/firestoreIo.js | — | — | FieldPath, collection, deleteField, doc, getDocFromServer, getDocsFromServer, onSnapshot, runTransaction, serverTimestamp, setDoc, writeBatch |
| data/v3/useStatusMigracao.js | — | — | onSnapshot |
| features/doceria/useFabricaJM.js | — | onAuthStateChanged, signInWithEmailAndPassword, signOut | collection, onSnapshot |

## 4. DadosProvider v3: listeners e gravação

- **Quais subcoleções escuta:** `ouvirV3` abre 1 `onSnapshot` em `config/geral` + 1 por item de `COLECOES_V3` (= `MAPEAMENTO` + `ativos`). **Acrescentar uma linha no `MAPEAMENTO` cria o listener sem símbolo novo** (`collection` e `onSnapshot` já são usados). `lerV3DoServidor`, `listarIdsV3`, a migração e o rollback também iteram `COLECOES_V3` automaticamente.
- **Como `calcularOperacoes` grava (antes da Fase 4):**
  - item novo → `batch.set(ref, dados)` **completo, sem merge** (sobrescreveria campos do job);
  - item alterado → `batch.update(ref, FieldPath, valor, ...)` **só dos caminhos que mudaram** (não toca outros campos);
  - item ausente no estado novo → `batch.delete(ref)` (apagaria o doc do job, por exemplo ao restaurar um backup antigo);
  - listas recebem `_pos`.
- **Solução adotada para `radar/{AAAA-MM}` (sem símbolo novo):** a linha do mapeamento tem regras próprias, aplicadas em `calcularOperacoes`:
  - `camposApp: ['mes', 'status', 'confirmacao']` → o diff só enxerga esses campos (o app nunca escreve `videos`, `tickersDetectados`, `cotacoes`, `execucoes`, `ultimaExecucaoEm`, `detectadoEm`, `brapiUso`, `avisos`, mesmo se o estado da UI os alterar);
  - `criarComMerge: true` → doc novo vira `set(ref, dados, { merge: true })` (o 3º argumento de `WriteBatch.set` já existe; nenhum import novo). Cobre a corrida "o job criou o doc entre o snapshot e o clique";
  - doc existente → `update` só de `status`/`confirmacao`;
  - `semDelete: true` → o app nunca apaga docs do radar;
  - `campoId: 'mes'` e `semPos: true` → id do doc = `mes`, ordem pelo id, sem `_pos`.

## 5. GitHub

- `.github/workflows/` **não existe**.
- **Visibilidade do repositório: não verificada** (sem `gh` instalado e sem consulta autenticada). Pergunta para o Márcio: o repositório `financas-casal` é público ou privado? (Se público: logs só com contagens — já previsto — e o lembrete de 60 dias sem commit desativando agendamentos.)

## 6. Ambiente local

- `node -v` → **v26.13.1** (o job vai declarar `engines >= 20` e rodar em Node 20 no Actions).
- `scripts/` **não existe** ainda.
- `.gitignore` tem `node_modules` sem barra → ignora em qualquer profundidade (inclui `scripts/radar/node_modules`).
- `oxlint` respeita `.gitignore` por padrão (não há `ignorePatterns` no `.oxlintrc.json`); na Etapa B, adicionar `ignorePatterns` explícito para `scripts/radar/node_modules/` por garantia.
- Vitest hoje inclui só `src/**/*.test.js` (projetos `unidade` e `carga`); a Etapa B acrescenta `scripts/**/*.test.mjs` excluindo `**/node_modules/**`.

## Observações para decisão do Márcio

1. **Linguagem do Radar antigo:** a aba atual já tem o selo "COMPRA FORTE" e o botão "Comprar" (anteriores à Fase 4). Mantidos intactos pela regra 1; o card novo usa só linguagem neutra. Trocar os rótulos antigos fica para uma decisão sua. **Etapa C:** aprovado e feito na aba Radar (rótulos do motor, "Pôr na lista", "Registrar compras", "Destaque pela sua regra"); a aba Investir segue pendente.
2. **`alocacaoVsMeta`** recebe `rebalanceamento.classes` (saída da própria tela Investir) em vez de `{ ativos, dados, nivel }`: é a forma de garantir metas idênticas sem recalcular (teste golden compara com `useCarteira`).
3. **Escolha do preço** quando falta data: se só um dos lados tem data (carteira com `precoAtualizadoEm` ou cotação do radar com `atualizadoEm`), vence o datado; sem data nos dois, vale a carteira. Hoje a Brapi do navegador não grava data — a cotação do job do mesmo mês venceria um preço do navegador mais novo. Pode ser revisto na Etapa C (o navegador passar a gravar `precoAtualizadoEm`). **Etapa C:** feito — o navegador grava `precoAtualizadoEm` e `fontePreco: 'navegador'`.
4. **Migração/rollback:** `operacoesDeLimpeza` (só usada numa nova migração após rollback) apagaria docs de `radar/`, como faz com qualquer subcoleção. Sem impacto em produção (migração já concluída).
