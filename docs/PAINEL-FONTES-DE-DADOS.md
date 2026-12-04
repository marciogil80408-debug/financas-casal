# Painel "Como estou" — fontes de dados (reconhecimento da Fase 3)

Levantado em 03/12/2026 sobre `main` @ `1780b9f` (Fase 2 em produção no v3).
Linhas citadas são do código nesse commit. Todo o painel é calculado no aparelho a partir de `dados`
(o mesmo objeto que o app já carrega via `useSincronizacaoV3` → `montarDados` → `normalizarDados`).

## 1. Origens de dinheiro em `dados`

| # | Origem | Onde nasce | Data | Valor (unidade) | Categoria | Centro de custo / titular | Gera registro em paralelo? |
|---|---|---|---|---|---|---|---|
| 1 | `comprasCartao` (compra nova) | `useAcoesCartoes.js:133-193` (`registrarCompraCartao`) | `dataISO` (dia do lançamento) + `competenciaInicial` (AAAA-MM, mês em que a fatura **fecha**) — `migracaoFaturas.js:17-24` | `valorParcela` em **reais** (por parcela) | `categoria` ∈ `CATEGORIAS_CARTAO` (`normalizarDados.js:82-90`), inválida vira `Outros` (`:101-104`) | `centroCusto` ∈ Casa/Márcio/Joélia/JM Docinhos (`:100`), padrão `Casa`; titular = `cartao.titular` | **Sim**: grava o mesmo `id` em `movimentosCartoes` (`useAcoesCartoes.js:179-190`) e soma em `cartao.gasto`/`gastoComprasNovasMes` (`:171-177`) |
| 2 | Compra sintética "Saldo anterior" | `migracaoFaturas.js:59-83` | `competenciaInicial` = competência aberta no dia da migração; `dataISO` = dia da migração | `valorParcela` em reais | gravada como `Outros`, marcada por `origem: 'legado'` (`:67`) | `JM Docinhos` se o cartão é da empresa (texto "JM Docinhos/Doceria"), senão `Casa` (`:76`) | Não (marca `cartao.legadoMigrado = true`) |
| 3 | `movimentosCartoes` (legado) | antes da Fase 1; hoje só como espelho de (1) | `dataISO` (sem competência) | `valor` em reais | `categoria` normalizada (`normalizarDados.js:345`) | `centroCusto` (padrão Casa, `:346-348`) | É o espelho de (1): **todo id que também está em `comprasCartao` é duplicata** e não pode contar |
| 4 | `comprasParceladas` (legado v1) | só leitura | — | — | — | — | `normalizarDados.js:382-403` converte para `comprasCartao` e zera a lista (`:405`); nada a fazer no painel |
| 5 | `movimentosDoceria` tipo `entrada` | `useAcoesDoceria.js:12-39` (manual) e `:56-81` (venda precificada) | `dataISO` | `valor` em reais | não tem | empresa (Doceria JM) | Não |
| 6 | `movimentosDoceria` tipo `saida` | `useAcoesDoceria.js:12-39` | `dataISO` | `valor` em reais | **não tem** (só `desc`, padrão "Insumo / Despesa") | empresa | Não |
| 7 | **Pró-labore** = `movimentosDoceria` tipo **`retirada`** | `useAcoesDoceria.js:83-115` | `dataISO` | `valor` em reais | não tem | empresa → conta pessoal escolhida (`destino`) | **Não cria `extratoRendas`**; só move saldo de `doceriaSaldo` para a conta de destino |
| 8 | **Acerto JM** | `useAcoesCartoes.js:255-278` | **não tem data**: só marca `reembolsadoMes = competência` nas compras JM | soma dos `valorParcela` (reais) das compras marcadas | — | empresa → casa | **Não cria registro nenhum** (nem `movimentosDoceria`, nem `extratoRendas`): debita `picpayDiaADiaDoceria`/`mercadoPagoDoceria` e marca as compras. O painel deriva o acerto das compras com `reembolsadoMes` |
| 9 | Pagamento de fatura | `useAcoesCartoes.js:327-356` | `pagamentos[].dataISO` dentro de `faturas['cartaoId|competencia']` | `valorCentavos` em **centavos** inteiros | — | `contaOrigem`, `parteEmpresaCentavos` (centavos) | Opcionalmente debita a conta de origem (`aplicarSaldoOrigem`); não cria outro registro |
| 10 | `extratoRendas` tipo `aporte` | Início/cofrinhos (`InicioTab.jsx:106-131`), Investir (`useAcoesInvestimentos.js:84,148-165`), Radar (`useAcoesRadar.js:29`, `useModalAporte.js:69,79`) | `data` | `valor` em reais | `categoria` ("Cofrinhos pessoais", "Investimentos"…) | pessoal | Não |
| 11 | `extratoRendas` tipo `retirada` | retirada de cofrinho (`InicioTab.jsx:106-131`) | `data` | reais | idem | pessoal | Não |
| 12 | `extratoRendas` tipo `rendimento` | CDI automático (`rendimentoCDI.js:47-48,118`) e **conciliação** com delta > 0 (`useAcoesContas.js:25`, `categoria: 'Conciliação'`) | `data` | reais | "Cofrinhos pessoais" / "Conciliação" | pessoal | Não |
| 13 | `extratoRendas` tipo `dividendo` | Radar (`useAcoesRadar.js:15`) | `data` | reais | "Investimentos" | pessoal | Não |
| 14 | `rendaMensal` (config) | `normalizarDados.js:14` (padrão 14000) | — | reais/mês | — | casa | — |
| 15 | `aporteMensalBase` (config) | `normalizarDados.js:21,244-247` | — | reais/mês | — | casa | — |
| 16 | `rendasMensais` (config, **Etapa C**) | `useAcoesPainel.js` → `registrarRendaMensal` (`data/rendasMensais.js`), pelo modal "Informar renda real" | `mes` (AAAA-MM) | `valor` em **reais** por mês | — | casa; `atualizadoPor` = e-mail de quem informou | Não. Campo aditivo de `config/geral`; `rendaMensal` (14) continua como padrão |

**Gasto fora do cartão (pessoal):** não existe hoje. `gastoCasaTotal` (`useAcoesCartoes.js:34-42`) é só
cartão: itens da **fatura aberta** de cada cartão ativo sem a parte JM, mais o saldo legado de cartão
não migrado. Ajustes de saldo de conta/cofrinho viram `extratoRendas` aporte/retirada (transferência,
não gasto) ou não deixam registro (caixa de giro da Doceria, `useAcoesDoceria.js:141-146`).

**Fora de `dados` (não entram no painel):** transações da Fábrica JM (`DoceriaTab.jsx:138-155`), que só
existem depois do login da fábrica e vêm de outro projeto Firebase.

### Classificação resultante (seção 2 da OS)

| Origem | Classe no painel |
|---|---|
| (1) e (2) parcela com centro Casa/Márcio/Joélia | **Gasto Pessoal** |
| (1) e (2) parcela com centro JM Docinhos | **Gasto Empresa** |
| (3) sem id em `comprasCartao` | Gasto Pessoal/Empresa pelo `centroCusto`, mês = `dataISO` ("lançamento antigo, mês da compra") |
| (3) com id em `comprasCartao` | **ignorado** (duplicata) |
| (6) | **Gasto Empresa** |
| (5) | Entrada da Doceria |
| (7) pró-labore, (8) Acerto JM, (9) pagamento de fatura, (10) aporte, (11) retirada de cofrinho, (12) conciliação | **Transferência** |
| (12) rendimento CDI, (13) dividendo | Rendimento: nem gasto, nem renda do mês, nem transferência (fica fora do painel nesta fase) |

## 2. Transferências e contagem dupla

- Pagar fatura (9) não gera gasto: as compras (1)/(2) já foram contadas no mês do vencimento.
- Acerto JM (8) não muda a classe da compra JM: ela continua **Gasto Empresa**; o acerto aparece só na
  lista de transferências (Doceria JM → Casa), no mês do vencimento da competência acertada.
- Pró-labore (7) não é saída da Doceria nem entrada da Casa: linha separada, nunca somada à renda.
- Toda compra nova cria a cópia em `movimentosCartoes` (3) com o mesmo `id` → deduplicar por `id`.
- **Risco conhecido (já existe na tela Cartões hoje):** movimentos legados (3) de antes da Fase 1 que
  não têm par em `comprasCartao` podem se sobrepor ao "Saldo anterior" (2), porque o saldo anterior foi
  calculado de `cartao.gasto`, que somava esses mesmos lançamentos. A tela Cartões soma os dois em
  "Gastos por categoria" (`CartoesTab.jsx:284-297`). O painel faz igual e mostra o aviso em Qualidade
  dos dados quando os dois existem no mesmo cartão.

## 3. Onde estão as fórmulas hoje

| Fórmula | Local |
|---|---|
| Limite bloqueado (centavos) | `utils/fatura.js:216-232` (`limiteBloqueadoCentavos`) |
| Uso de limite (saldo legado + bloqueado, % e faixas 70/90) | `CartoesTab.jsx:134-143,179-180,320-321` (dentro de `resumoCartao`/`renderCartao`) |
| Projeção de parcelas (3 meses por mês de vencimento, a partir do 1º vencimento aberto) | `CartoesTab.jsx:299-312` (`projecaoGeral`) e por cartão `:162-169` |
| Gastos por categoria (fatura aberta de cada cartão + legados do mês civil) | `CartoesTab.jsx:284-297` |
| Reserva pessoal (`META_RESERVA_PESSOAL` 20.000, `META_NUBANK` 5.000) | `InicioTab.jsx:11-12,80-81,333-341` |
| `resumoDaFatura` / `alertasDeVencimento` | `utils/fatura.js:101-135` / `:150-185` |
| `gastoCasaTotal` | `useAcoesCartoes.js:34-42` |

## 4. Mês mais antigo com registro

Não há backup real local (`tests/fixtures/backup-real.json` ausente), então não dá para responder com os
dados do casal aqui. O painel calcula em tempo de execução (`qualidadeDosDados().porOrigem`): o mês
mais antigo de cada origem e o "Histórico desde …" (o mais antigo entre as origens de gasto).
Observação: `movimentosDoceria` sem `dataISO` válida recebem a data do dia da normalização
(`normalizarDados.js:314`); os dois movimentos de exemplo de `INITIAL_DATA` (`:55-58`) não têm data, então
esse mês pode aparecer como o primeiro da Doceria.

## 5. Ambiente de testes

`jsdom`, `happy-dom` e `@testing-library/*` **ausentes** (`package.json`, `node_modules`). Vitest roda com
`environment: 'node'` (`vite.config.js`). Testes desta fase: funções puras + `renderToString`/
`renderToStaticMarkup` quando precisar de renderização. Nenhum pacote novo.

## 6. `rendasMensais` em `config/geral` (Etapa C)

- `decomporEstado` (`data/v3/decompor.js:156-164`) põe toda chave de topo **não mapeada** em
  `config/geral`. `rendasMensais` não está em `MAPEAMENTO` (`esquema.js:24-36`) → vai para `config/geral`,
  sem subcoleção.
- `diferencaDeCampos` (`calcularOperacoes.js:34-53`) só desce em objeto plano; array é comparado inteiro
  com `iguais` → **1 operação `update` em `config/geral` com o campo inteiro** (`caminho: ['rendasMensais']`).
  Não precisa de ajuste no motor.
- `normalizarDadosBase` faz `...dadosComPadrao` (`normalizarDados.js:239`) → a chave é **preservada**,
  porém sem validação. Ajuste da Etapa C: validar (`mes` AAAA-MM, `valor` ≥ 0).
- **Cuidado:** a base do diff é o estado **cru** (`useSincronizacaoV3.js:52,85`). Se a normalização
  passar a injetar `rendasMensais: []` quando a chave não existe, a primeira gravação qualquer depois de
  abrir o app levaria junto um `update` de `rendasMensais` vazio (inofensivo, mas é uma escrita a mais).
  Proposta para a Etapa C: só normalizar quando a chave existir; ausente continua ausente (leitores usam
  `?? []`).

**Status (Etapa C): implementado como proposto.**

- Validação em `data/rendasMensais.js` (`normalizarRendasMensais`): descarta item sem `mes` AAAA-MM ou com
  `valor` inválido/negativo, arredonda o valor em centavos, mantém um item por mês (o último) e ordena por
  mês. É idempotente e preserva campos extras de cada item.
- `normalizarDadosBase` só chama a validação **quando a chave existe** (`hasOwnProperty`); ausente continua
  ausente. Testado: `src/data/__tests__/rendasMensais.test.js`.
- A ação grava pelo `setDados` existente. Testado no motor v3 (`src/data/v3/__tests__/rendasMensais.test.js`):
  informar ou corrigir a renda gera **exatamente 1 `update` em `config/geral`** (`caminho: ['rendasMensais']`,
  lista inteira) e 0 outras operações. O round-trip `montarDados` + `normalizarDados` preserva o campo
  integralmente, e sem o campo gravado ele não é inventado.
- Nenhum import novo de `firebase/*`, nenhuma subcoleção nova, nenhum `useEffect` que grave dados.

## 7. Desempenho (Etapa C)

- `montarViewModelPainel` é memorizado na aba (`useMemo` por `dados`, `mes`, `filtros`, `ocultarSaldos`,
  `hojeISO` e `periodo`; `filtros` também memorizado). A faixa da Início memoriza `montarResumoInicio`.
- `lancamentosDeGasto`, `comprasPorCartao`, `comprasRelevantesDoCartao` e `usoDeLimitePorCartao` são
  memorizados pela referência de `dados` (estado imutável: dado novo = objeto novo).
- `limiteBloqueadoCentavos` e `alertasDeVencimento` (`utils/fatura.js`, compartilhados com a tela Cartões,
  **não alterados**) recebem do painel só as compras do cartão que ainda têm parcela na janela de faturas
  ou depois dela. O resultado é idêntico (teste de equivalência em `features/painel/__tests__/etapaC.test.js`).
- Carga com ~2.000 compras (`fixtureCarga`): `features/painel/__tests__/desempenho.carga.test.js`, medido
  com `performance.now()`, melhor de 5 execuções com dados novos (sem cache). Roda sozinho, no fim da
  suíte (projeto Vitest `carga`, `sequence.groupOrder: 1`), para não medir a disputa de CPU dos outros
  arquivos. Isolado: 12–27 ms por execução.
