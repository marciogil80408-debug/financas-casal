# Painel "Como estou" — glossário financeiro (fonte da verdade)

Seção 2 da OS da Fase 3, com os ajustes que o reconhecimento exigiu (marcados com **Ajuste**).
O código em `src/features/painel/calculos/` cita esta seção. Origens e linhas: `docs/PAINEL-FONTES-DE-DADOS.md`.

| Termo | Definição |
|---|---|
| Mês de referência de compra no cartão | Mês do vencimento da fatura em que a parcela cai. Uma compra 10x aparece 10 vezes, uma em cada mês, com o valor da parcela. **Ajuste:** usa o vencimento **original** (`datasDaFatura().vencimentoOriginalISO`), o mesmo mês do rótulo "Fatura de {mês}" da tela Cartões, para os totais baterem com as faturas. Só difere de `vencimentoISO` quando o vencimento cai no fim do mês num dia não útil (**Decisão 1, aprovada na Etapa A**). |
| Mês de referência fora do cartão | Mês da data do próprio registro. `movimentosCartoes` legados, sem competência, usam a própria `dataISO` ("lançamento antigo, mês da compra"). |
| Gasto Pessoal | Parcela de compra com centro de custo Casa, Márcio ou Joélia (mais saídas pessoais fora do cartão, que hoje não existem). |
| Gasto Empresa (Doceria JM) | Parcela de compra com centro JM Docinhos, mais `movimentosDoceria` do tipo `saida`. **Ajuste:** essas saídas não têm categoria; ficam em "Despesas da Doceria (caixa)" (não em "Outros"). |
| Transferência (nunca é gasto) | Acerto JM (empresa devolve à casa), retirada de pró-labore, aporte/retirada de investimento ou cofrinho, conciliação de saldo, pagamento de fatura. **Ajuste:** pró-labore = `movimentosDoceria` tipo `retirada`; Acerto JM não tem registro próprio e é derivado das compras JM com `reembolsadoMes` (mês = vencimento da competência acertada); conciliação = `extratoRendas` com categoria "Conciliação". |
| Rendimento | **Ajuste (não estava na OS):** `extratoRendas` tipo `rendimento` (CDI automático) e `dividendo` não são gasto, nem renda do mês, nem transferência. Ficam fora do painel nesta fase. |
| "Saldo anterior (sem detalhe)" | Compra sintética `origem: 'legado'` criada na Fase 1. Entra no total do mês dela, na categoria própria "Saldo anterior (sem detalhe)". |
| Renda do mês | Valor informado para o mês em `rendasMensais` (renda **informada**). Sem valor informado, usa `rendaMensal` e marca "renda estimada". `rendaMensal` continua sendo o padrão e nunca é alterado pelo painel. Pró-labore aparece em linha separada e não é somado. |
| Renda informada (Etapa C) | Um item por mês em `rendasMensais` de `config/geral`: `{ mes: AAAA-MM, valor (reais, arredondado em centavos), atualizadoPor (e-mail) }`. Gravada só pela ação explícita "Informar renda real" / "Corrigir renda real" no KPI de taxa de poupança. Informar de novo o mesmo mês substitui o valor. Pede confirmação quando o valor novo varia **mais de 50%** (para cima ou para baixo) em relação à renda em vigor no mês (informada ou estimada). Vale só para aquele mês. |
| Taxa de poupança | (renda do mês − gastos pessoais do mês) / renda do mês, em %. Renda 0 ou ausente → "—". Gasto da empresa não entra. |
| Sobra para investir | renda do mês − gastos pessoais do mês. Negativa → "Faltaram R$ X". Ao lado: meta `aporteMensalBase`, já aportado no mês (`extratoRendas` tipo `aporte` com data no mês) e ainda cabe aportar = max(0, min(sobra, meta) − já aportado). |
| Mês corrente | Parcial ("mês em andamento") em todo gráfico. |
| Histórico insuficiente (Etapa C) | Menos de 2 meses com registro no período: a evolução mensal mostra "Ainda não há meses suficientes para comparar" no lugar do gráfico; categorias mostram só o mês escolhido, sem o marcador e o "vs" do mês anterior, com o mesmo aviso. |
| Sem cartão ativo (Etapa C) | Uso de limite e parcelas comprometidas mostram "Nenhum cartão ativo para calcular este bloco." e o atalho "Cadastrar cartão" (abre a aba Cartões). |
| Resumo da Início (Etapa C) | Faixa compacta logo abaixo dos alertas de vencimento: taxa de poupança, sobra do mês e semáforo de saúde das faturas do mês atual, sem filtros, e "Ver painel completo". Mesmos números do painel (`calculos/kpis.js`), sem Recharts; com o olho fechado só o percentual e o semáforo aparecem. |
| Meses futuros | Só parcelas já compradas ("comprometido"). Nunca estimativa. |
| Reserva pessoal | Exatamente a fórmula da Início (PicPay Márcio 121% + Nubank Márcio + Nubank Joélia, meta R$ 20.000; metas Nubank de R$ 5.000). Extraída para `reserva.js`. |
| Uso de limite | Exatamente a fórmula da tela Cartões (saldo legado não migrado + limite bloqueado, ÷ limite; limite 0 com algo bloqueado = 100%), faixas ≥ 70% atenção e ≥ 90% crítico. Extraída para `limites.js`. |
| Saúde das faturas | Por cartão: verde sem fatura atrasada e uso < 70%; amarelo fatura não paga vencendo em ≤ 3 dias ou uso 70–89%; vermelho fatura atrasada ou uso ≥ 90%. Geral = pior cartão. Status de `resumoDaFatura` (via `alertasDeVencimento`). Sempre texto + ícone + cor. |
| Filtro de titular | **Ajuste:** titular do **cartão** (como a tela Cartões). Registros sem cartão (saídas da Doceria) só entram com "Todos" (**Decisão 2, aprovada na Etapa A**). Com Márcio ou Joélia selecionado, a tela mostra o aviso discreto "Despesas do caixa da Doceria JM aparecem só em "Todos"." |

Dinheiro: cálculos internos em centavos inteiros (`toCentavos`/`fromCentavos`); formatação só no view-model.
