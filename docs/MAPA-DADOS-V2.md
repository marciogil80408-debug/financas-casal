# Mapa dos dados v2 (estado antes da Fase 2)

Levantamento feito no início da Fase 2 (03/12/2026), sobre o código da tag local `pre-fase-2` (commit `e9bd57a`).
"Linha antes" = linha em `src/App.jsx` naquele commit. "Onde está agora" = arquivo depois da Etapa A (modularização, sem mudança de lógica).

## 1. Documentos no Firestore (projeto financas-marcio-joelia)

| Documento | Conteúdo | Quem grava |
|---|---|---|
| `casal/financas_principais` | `{ dados: {...}, ativos: [...] }` — **os dois estados no MESMO documento** | `gravarComGuardaRev` (transação com guarda de `rev`), a cada alteração |
| `casal/backup_pre_v2` | `{ dados, ativos, salvoEm, salvoPor }` — cópia anterior à migração v2 (Fase 1) | `salvarBackupPreV2Nuvem`, uma única vez (só cria se não existir) |

Não existe documento separado para `ativos`. Consequência para a Etapa B: congelamento, checagem de `rev`, verificação e rollback tratam um único documento (`casal/financas_principais`), e os dois estados (`dados` e `ativos`) saem dele.

### localStorage (por aparelho)

| Chave | Conteúdo | Quem usa |
|---|---|---|
| `marcio_joelia_v2_dados` | cópia de `dados` | sync v1 (`saveLocalState` / `loadLocalState`) |
| `marcio_joelia_v2_ativos` | cópia de `ativos` | sync v1 |
| `financas_backup_pre_v2` | backup local pré-v2 (grava uma vez) | sync v1 |
| `brapi_token_v1` | token da Brapi | `useBrapi` |
| `brapi_cotacoes_map_v2_<token>` | cache de cotações (30 min) | `useBrapi` |
| `brapi_uso_AAAA-MM`, `brapi_ultima_busca_auto` | cota mensal da Brapi | `utils/brapiCota.js` |
| `financas_casal_cripto_sync`, `financas_casal_cripto_cache` e caches de mercado | cotações de cripto/dólar | `InvestirTab` |

Só as três primeiras são dados do casal; o resto é cache de cotação e não entra na migração.

## 2. Chaves de `dados` (dentro de `casal/financas_principais`)

Tipos: **E** = escalar, **O** = objeto, **A-id** = array de itens com `id`, **A** = array sem `id`.

| Chave | Tipo | Destino v3 (tabela B3) | Quem escreve (função → arquivo atual) |
|---|---|---|---|
| `rendaMensal`, `metaCasa`, `fundoObra`, `doceriaTeto` | E | `config/geral` | só o estado inicial / restauração de backup (nenhum handler) |
| `reservaPicPay` | E (espelho de `contas.picpayMarcio121.saldo`) | `config/geral` | CDI, `aplicarSaldoConta`, `conciliarSaldoConta`, `retirarProLabore`, `removerMovimentoDoceria`, pagamento de fatura |
| `doceriaSaldo` | E (espelho de `contas.picpayJMDocinhos.saldo`) | `config/geral` | CDI, `aplicarSaldoConta`, conciliação, `lancarMovimentoDoceria`, `registrarVendaPrecificada`, `retirarProLabore`, `removerMovimentoDoceria` |
| `nubankSaldo` | E (soma dos dois Nubank) | `config/geral` | CDI, `aplicarSaldoConta`, conciliação |
| `mercadoPagoSaldo` | E (espelho de `contas.mercadoPago.saldo`) | `config/geral` | CDI, `aplicarSaldoConta`, conciliação |
| `picpayDiaADiaDoceria`, `mercadoPagoDoceria` | E (caixa de giro) | `config/geral` | CDI, `atualizarCaixaGiro`, `fazerAcertoJMCartao`, pagamento de fatura |
| `tesouroSaldo` | E | `config/geral` | `confirmarAporteOuCompra`, `registrarComprasRebalanceamento` |
| `exteriorSaldo`, `criptoSaldo` | E | `config/geral` | `atualizarSaldoPilar`, `registrarComprasRebalanceamento` |
| `ultimaAtualizacaoCDI` | E (data ISO) | `config/geral` | efeito do CDI |
| `aporteMensalBase` | E | `config/geral` | `salvarAportePadrao` |
| `selicAtual`, `ipca12m` | E | `config/geral` | `atualizarTaxaEconomica` |
| `modoLivreInvestimentos`, `modoOportunidadeExtrema` | E | `config/geral` | `atualizarModoLivreInvestimentos`, `atualizarModoOportunidadeExtrema` |
| `nubankDestino` | E | `config/geral` | ninguém (só normalização) |
| `metasAlocacao` | O `{tesouro,fiis,acoes,exterior,cripto}` | `config/geral` (field path `metasAlocacao.x`) | `salvarMetasAlocacao`, `sincronizarMetasNivel` |
| `metasAlocacaoCustomizadas` | E | `config/geral` | idem |
| `metasAlocacaoClasses` | **A de strings** (ou `null`) | `config/geral` (campo array inteiro) | idem |
| `versaoSchema` | E (Fase 1, = 2) | `config/geral` | `migrarDadosV2` |
| `rev` | E (Fase 1) | `config/geral` | `gravarComGuardaRev` |
| `atualizadoPor`, `idGravacao` | E (gravados pelo sync v1 dentro de `dados`) | `config/geral` | `gravarComGuardaRev` |
| `faturas` | O `{ 'cartaoId\|AAAA-MM': { pagamentos: [...] } }` (Fase 1, valores em **centavos**) | `statements/` (id com `\|`→`__`, `_chave` original) | `confirmarPagamentoFatura`, `desfazerPagamentoFatura` |
| `contas` | O `{ picpayMarcio121, picpayJMDocinhos, picpayJoelia110, nubankMarcio, nubankJoelia, bancoInter, mercadoPago }` | `contas/{chave}` | CDI, `aplicarSaldoConta`, conciliação, regra 121%, doceria, pagamento de fatura |
| `cartoes` | A-id (id numérico) | `cards/` | `salvarCartao`, `removerCartao` (desativa, não apaga), `registrarCompraCartao`, `removerCompraCartao`, `contarCompraPicPay`, `virarMesCartoes` (desligado) |
| `comprasCartao` | A-id (id numérico, ou `legado-<cartao>`) | `purchases/` | `registrarCompraCartao`, `removerCompraCartao`, `editarCompraCartao`, `removerCartao`, `fazerAcertoJMCartao`, `virarMesCartoes`, `migrarDadosV2` |
| `movimentosCartoes` | A-id (legado) | `legadoMovimentosCartoes/` | `registrarCompraCartao`, `removerCompraCartao`, `removerCartao` |
| `comprasParceladas` | A-id (legado; a normalização move tudo para `comprasCartao` e deixa `[]`) | `legadoParceladas/` | `removerCartao`, `virarMesCartoes`; normalização |
| `movimentosDoceria` | A-id (id numérico `Date.now()`) | `doceriaMovimentos/` | `lancarMovimentoDoceria`, `registrarVendaPrecificada`, `retirarProLabore`, `removerMovimentoDoceria` |
| `extratoRendas` | A-id (**mais novo primeiro**) | `extratoRendas/` | `adicionarExtratoRenda`, `removerExtratoRenda`, CDI (`cdi-AAAA-MM-DD`), conciliação (`conciliacao-<conta>-AAAA-MM-DD`) |
| `receitasSalvas` | A-id | `receitas/` | `salvarReceitaDoceria`, `excluirReceitaDoceria` |
| `cofrinhosExtras` | A-id (`cofrinho-<n>`) | `cofrinhos/` | `onSalvarCofrinhoExtra`, `onRemoverCofrinhoExtra`, `onAtualizarSaldoCofrinhoExtra`, CDI, pagamento de fatura |
| `criptos` | A-id (`bitcoin`, `solana`…) | `criptos/` | `salvarCriptos`, `atualizarCotacoesCripto` |

### Campos da Fase 1 que NÃO são chaves de topo

- `inicioCicloV2` e `legadoMigrado` ficam **dentro de cada cartão** (`cartoes[].inicioCicloV2`), não em `dados`. Vão junto com o cartão para `cards/`.
- `competenciaInicial` fica dentro de cada compra (`purchases/`).
- `faturas[*].pagamentos` é um **array dentro do documento da fatura** (id `cartaoId|AAAA-MM#n`), não uma coleção.

### `ativos` (mesmo documento, chave `ativos`)

Array de itens **sem campo `id`**; a identidade é `ticker` (o Radar já trata `ticker` como chave única em `salvarAtivoRadar`). Destino v3: `ativos/{ticker}`.

### Pontos de atenção para a Etapa B (nenhum bloqueia a tabela B3)

1. **Ids repetidos possíveis em `extratoRendas`:** a conciliação gera `conciliacao-<conta>-<data>` — conciliar a mesma conta duas vezes no mesmo dia, com diferença positiva, cria dois itens com o mesmo id. Pela regra B3 a migração aborta e lista o caso. Precisa de decisão sua se aparecer no seu backup.
2. **Ids numéricos x texto:** `String(1)` e `'1'` geram o mesmo id de documento. A checagem de duplicados deve comparar `String(id)`. O valor original (número) fica no campo `id` do documento, então a remontagem devolve o tipo original.
3. **`ativos` com `ticker` vazio** (a normalização aceita `''`) → a migração aborta, que é o comportamento pedido.
4. **Campos espelho** (`reservaPicPay` ↔ `contas.picpayMarcio121.saldo`, etc.) vão parar em documentos diferentes (`config/geral` e `contas/X`). Uma ação que muda os dois vira um único `writeBatch`, então continua atômica.
5. **Pagamentos de fatura** são um array dentro de `statements/{id}`. Dois aparelhos pagando a **mesma** fatura ao mesmo tempo: vale a última gravação do campo `pagamentos` inteiro (o mesmo comportamento de "mesmo item, último ganha" da B4).
6. `metasAlocacaoClasses` é array de strings, não de itens: fica como campo em `config/geral` (não vira coleção).

## 3. Quem chama `setDados` / `setAtivos`

| Função | Linha antes | Onde está agora | Chaves alteradas |
|---|---|---|---|
| `aplicarEstadoRemoto` (snapshot remoto) | 988–989 | `src/data/legacy/sincronizacaoV1.js` | tudo (`dados` + `ativos`) |
| fallback local (`aplicarEstadoLocal`, doc inexistente, evento `storage`) | 1045–1046, 1082–1083, 1098–1099 | idem | tudo |
| `restaurarBackupJSON` | 956–957 | `src/features/backup/useBackup.js` → `restaurarEstado` no sync v1 | tudo |
| efeito do CDI | 1135 | `src/app/providers/DadosProvider.jsx` + `src/features/contas/rendimentoCDI.js` | saldos e espelhos, `cofrinhosExtras[].saldo`, `ultimaAtualizacaoCDI`, `extratoRendas` |
| `atualizarCotacoesB3` | 1150, 1199 (`setAtivos`) | `src/features/radar/useBrapi.js` | `ativos[].preco`, `variacao` |
| `confirmarAporteOuCompra` | 1560 (`setAtivos`), 1578 | `src/features/radar/useModalAporte.js` | `ativos[].cotas/pm` ou `tesouroSaldo`; + `extratoRendas` |
| `salvarAportePadrao` | 1593 | `src/features/investir/useAcoesInvestimentos.js` | `aporteMensalBase` |
| `salvarMetasAlocacao` | 1607 | idem | `metasAlocacao*` |
| `registrarComprasRebalanceamento` | 1636, 1645 (`setAtivos`) | idem | `tesouroSaldo`, `exteriorSaldo`, `criptoSaldo`, `ativos[].cotas/pm`; + `extratoRendas` |
| `salvarAtivoRadar` | 1670 (`setAtivos`) | `src/features/radar/useAcoesRadar.js` | inclui/atualiza ativo |
| `executarComprasRadar` | 1682 (`setAtivos`) | idem | `ativos[].cotas/pm`; + `extratoRendas` |
| `atualizarSaldoPilar` | 1703 | `useAcoesInvestimentos.js` | `exteriorSaldo` ou `criptoSaldo` |
| `atualizarTaxaEconomica` | 1711 | idem | `selicAtual` ou `ipca12m` |
| `atualizarModoLivreInvestimentos` / `…OportunidadeExtrema` | 1716 / 1720 | idem | `modoLivreInvestimentos` / `modoOportunidadeExtrema` |
| `sincronizarMetasNivel` | 1726 | idem | `metasAlocacao*` |
| `salvarCriptos` / `atualizarCotacoesCripto` | 1738 / 1746 | idem | `criptos` |
| `adicionarExtratoRenda` / `removerExtratoRenda` | 1760 / 1775 | idem | `extratoRendas` |
| `salvarCartao` | 1816 | `src/features/cartoes/useAcoesCartoes.js` | `cartoes` |
| `removerCartao` | 1843 | idem | `cartoes` (ativo:false), `comprasCartao`, `comprasParceladas`, `movimentosCartoes` |
| `registrarCompraCartao` | 1890 | idem | `cartoes[].gasto*`, `comprasCartao`, `movimentosCartoes` |
| `removerCompraCartao` | 1923 | idem | `cartoes[].gasto*`, `comprasCartao`, `movimentosCartoes` |
| `editarCompraCartao` | 1942 | idem | `comprasCartao` |
| `contarCompraPicPay` | 1959 | idem | `cartoes[].picpayContagem*` |
| `fazerAcertoJMCartao` | 1990 | idem | caixa de giro, `comprasCartao[].reembolsadoMes` |
| `virarMesCartoes` (desligado: `FLAGS.virarMesLegado`) | 2010 | idem | `cartoes`, `comprasCartao`, `comprasParceladas` |
| `confirmarPagamentoFatura` | 2060 | idem | `faturas` + conta de origem (opcional) |
| `desfazerPagamentoFatura` | 2100 | idem | `faturas` + devolve à conta de origem |
| `atualizarSaldoConta` | 2050 | `src/features/contas/useAcoesContas.js` | `contas.X` + espelho |
| `conciliarSaldoConta` | 2124 | idem | `contas.X` + espelho + `extratoRendas` |
| `onSalvarCofrinhoExtra` / `onRemover…` / `onAtualizarSaldo…` (= `onConciliar…`) | 2141 / 2148 / 2149 | idem | `cofrinhosExtras` |
| `atualizarRegraPicPay121` | 2153 | idem | `contas.picpayMarcio121.regra121*` |
| `lancarMovimentoDoceria` | 2170 | `src/features/doceria/useAcoesDoceria.js` | `doceriaSaldo`, `contas.picpayJMDocinhos`, `movimentosDoceria` |
| `salvarReceitaDoceria` / `excluirReceitaDoceria` | 2196 / 2203 | idem | `receitasSalvas` |
| `registrarVendaPrecificada` | 2213 | idem | `doceriaSaldo`, `contas.picpayJMDocinhos`, `movimentosDoceria` |
| `retirarProLabore` | 2247 | idem | `doceriaSaldo`, `reservaPicPay`, `contas.<destino>`, `contas.picpayJMDocinhos`, `movimentosDoceria` |
| `removerMovimentoDoceria` | 2272 | idem | `doceriaSaldo`, `reservaPicPay`, `contas.picpayJMDocinhos/picpayMarcio121`, `movimentosDoceria` |
| `onAtualizarCaixaGiro` (era inline na prop da DoceriaTab) | 2563–2568 | idem (`atualizarCaixaGiro`) | `picpayDiaADiaDoceria` ou `mercadoPagoDoceria` |

## 4. `useEffect` que leem/gravam Firestore ou localStorage

| Efeito | Linha antes | Onde está agora | O que faz |
|---|---|---|---|
| Sessão (`onAuthStateChanged` + `getRedirectResult`) | 847–874 | `src/app/providers/AuthProvider.jsx` | Auth do app principal (não lê dados) |
| Sincronização em tempo real | 1031–1114 | `src/data/legacy/sincronizacaoV1.js` | `onSnapshot(casal/financas_principais)`; erro → `localStorage`; evento `storage` entre abas; evento `online` reprocessa a fila |
| Persistência | 1117–1129 | idem | grava `localStorage` sempre; Firestore pela fila `gravarComGuardaRev` |
| CDI (uma vez por sessão) | 1132–1136 | `src/app/providers/DadosProvider.jsx` | `setDados(aplicarRendimentoCDI)` → cai na persistência acima |
| Busca automática da Brapi | 1219–1231 | `src/features/radar/useBrapi.js` | lê/grava cache e cota em `localStorage` |
| Fábrica JM | — | `src/features/doceria/DoceriaTab.jsx:53` | 3 `onSnapshot` somente leitura no app secundário `fabricaJM` (`transacoes`, `devedores`, `contas_pagar`), sem login |
| Cotações cripto/dólar | — | `src/features/investir/InvestirTab.jsx:179, 224` | `fetch` + cache em `localStorage` (não grava dados do casal; atualiza por `onAtualizarCotacoesCripto`) |

## 5. Recharts e tamanho dos chunks

Antes: só `src/components/InvestirTab.jsx` importava `recharts` (Simulação, Pizza de alocação, Evolução do extrato).
Agora: só `src/features/graficos/Grafico{Simulacao,Alocacao,Evolucao}.jsx` importam; a InvestirTab usa os wrappers lazy de `src/features/graficos/index.jsx`.

| Chunk | Antes (kB) | Depois (kB) |
|---|---|---|
| `index` (entrada) | 914,51 | 136,32 |
| `InvestirTab` | 526,29 | 75,61 |
| `react` | (dentro de index) | 218,23 |
| `firebase-firestore` | (dentro de index) | 457,00 |
| `firebase-auth` | (dentro de index) | 71,46 |
| `firebase-app` | (dentro de index) | 29,15 |
| `icons` | (dentro de index) | 15,04 |
| `charts` (Recharts + d3) | (dentro de InvestirTab) | 446,48 — só quando um gráfico aparece |
| `GraficoSimulacao` / `GraficoEvolucao` / `GraficoAlocacao` | — | 2,82 / 1,25 / 0,38 |
| `CartoesTab` | 33,33 | 32,44 |
| `DoceriaTab` | 30,94 | 31,13 |
| `RadarB3Tab` | 14,59 | 13,61 |
| aviso "chunks larger than 500 kB" | sim | **não** |

## 6. Rendimento do CDI hoje (`aplicarRendimentoCDI`, linhas antes 698–744)

- **Quando:** uma vez por sessão, no primeiro render com `hidratado = true` (trava `cdiProcessadoRef`, por aparelho e por sessão; nada impede os dois celulares de aplicarem no mesmo dia — o guarda de `rev` só faz um deles perder a gravação e refazer a partir do remoto, que já tem `ultimaAtualizacaoCDI` = hoje).
- **Entradas:** `ultimaAtualizacaoCDI`, `selicAtual`, `contas.*.saldo`, `picpayDiaADiaDoceria`, `mercadoPagoDoceria`, `cofrinhosExtras[]` (`saldo`, `percentualCDI`, `categoria`, `ativo`), `comprasCartao` do mês (contagem para a JM), `contas.picpayMarcio121.regra121CumpridaMes`.
- **Regras:** dias úteis entre `ultimaAtualizacaoCDI` e hoje (`contarDiasUteisEntre`); se não há data anterior, só grava hoje e não rende; com 0 dia útil não muda nada. Taxa = `(1 + taxaDiária(selic, %))^dias − 1`, arredondada em centavos por conta.
  - PicPay Márcio: 121% se a regra do mês foi cumprida, senão 102%.
  - PicPay JM Docinhos: 110% com ≥ 10 compras do mês fora do centro JM Docinhos, senão 102%.
  - PicPay Joélia 110%; Nubank Márcio e Joélia 100%; Caixa PicPay Dia a Dia 100%.
  - Mercado Pago e Caixa Mercado Pago Joélia: 105% até R$ 20.000 e 100% no excedente.
  - Cofrinhos extras: o próprio `percentualCDI`.
- **Saídas:** novos `contas.*.saldo` e espelhos (`reservaPicPay`, `doceriaSaldo`, `mercadoPagoSaldo`, `nubankSaldo`), caixa de giro, `cofrinhosExtras[].saldo`, `ultimaAtualizacaoCDI = hoje`.
- **Efeito colateral:** se o ganho pessoal (PicPay Márcio + Joélia 110% + Nubanks + Mercado Pago + cofrinhos extras pessoais ativos) passar de R$ 0,01 e ainda não houver o id `cdi-AAAA-MM-DD`, insere no **início** de `extratoRendas` a linha "Cofrinhos CDI (Automático)", com dias úteis e Selic na observação.
- **Onde grava:** no estado `dados`; daí a persistência v1 leva para `localStorage` e para `casal/financas_principais`.
