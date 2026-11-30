import { useState } from 'react';
import { ArrowRightLeft, Plus, Trash2, Wallet } from 'lucide-react';
import { formatBRL } from '../utils/simulacao';

const mesAtualISO = () => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
};

export default function DoceriaTab({
  dados,
  onAbrirLancamento,
  onRemoverMovimento,
  onRetirada,
  onSalvarReceita,
  onExcluirReceita,
  onRegistrarVenda,
  cartoes = [],
  comprasCartao = [],
  onAtualizarCaixaGiro,
  onFazerAcertoJM,
  ocultarSaldos = true,
}) {
  const [mesSelecionado, setMesSelecionado] = useState(mesAtualISO);
  const [valorRetirada, setValorRetirada] = useState('');
  const [produto, setProduto] = useState('');
  const [custoIngredientes, setCustoIngredientes] = useState('');
  const [custoEmbalagens, setCustoEmbalagens] = useState('');
  const [custosFixos, setCustosFixos] = useState('');
  const [quantidadeUnidades, setQuantidadeUnidades] = useState('1');
  const [margemDesejada, setMargemDesejada] = useState('50');
  const [percentualReinvestir, setPercentualReinvestir] = useState('50');
  const [valoresGiro, setValoresGiro] = useState({
    picpayDiaADiaDoceria: '',
    mercadoPagoDoceria: '',
  });
  const movimentos = Array.isArray(dados.movimentosDoceria) ? dados.movimentosDoceria : [];
  const movimentosDoMes = movimentos.filter(
    (movimento) => movimento.dataISO?.startsWith(`${mesSelecionado}-`)
  );
  const faturamento = movimentosDoMes
    .filter((movimento) => movimento.tipo === 'entrada')
    .reduce((total, movimento) => total + (Number(movimento.valor) || 0), 0);
  const custos = movimentosDoMes
    .filter((movimento) => movimento.tipo === 'saida')
    .reduce((total, movimento) => total + (Number(movimento.valor) || 0), 0);
  const lucroLiquido = faturamento - custos;
  const margem = faturamento > 0 ? (lucroLiquido / faturamento) * 100 : 0;
  const saldoDoceria = Number(dados.doceriaSaldo) || 0;
  const mostrarSaldo = (valor) => (ocultarSaldos ? 'R$ •••••' : formatBRL(valor));
  const retiradaNumerica = Number(valorRetirada);
  const custoTotal = Math.max(0, Number(custoIngredientes) || 0) +
    Math.max(0, Number(custoEmbalagens) || 0) + Math.max(0, Number(custosFixos) || 0);
  const unidades = Math.max(0, Math.floor(Number(quantidadeUnidades) || 0));
  const margemNumerica = Math.min(99, Math.max(0, Number(margemDesejada) || 0));
  const custoPorUnidade = unidades > 0 ? custoTotal / unidades : 0;
  const precoVendaSugerido = margemNumerica < 100
    ? Math.round((custoPorUnidade / (1 - margemNumerica / 100)) * 100) / 100
    : 0;
  const lucroTotalPrecificador = Math.max(0, Math.round(((precoVendaSugerido * unidades) - custoTotal) * 100) / 100);
  const percentualReinvestirNumerico = Math.min(100, Math.max(0, Number(percentualReinvestir) || 0));
  const receitasSalvas = Array.isArray(dados.receitasSalvas) ? dados.receitasSalvas : [];
  const precoVendaTotal = Math.round(precoVendaSugerido * unidades * 100) / 100;
  const caixaPicPay = Math.max(0, Number(dados.picpayDiaADiaDoceria) || 0);
  const caixaMercadoPago = Math.max(0, Number(dados.mercadoPagoDoceria) || 0);
  const caixaGiroTotal = caixaPicPay + caixaMercadoPago;
  const mesAtual = mesAtualISO();
  const compraDoceriaEmAberto = (compra) => (
    compra?.centroCusto === 'JM Docinhos' &&
    compra?.reembolsadoMes !== mesAtual &&
    (compra?.tipo === 'parcelada'
      ? Number(compra.parcelaAtual) <= Number(compra.totalParcelas)
      : compra?.dataISO?.startsWith(`${mesAtual}-`))
  );
  const dividasDoceria = cartoes
    .filter((cartao) => cartao?.ativo !== false)
    .map((cartao) => ({
      cartao,
      compras: comprasCartao.filter((compra) => (
        compra?.cartaoId === cartao.id && compraDoceriaEmAberto(compra)
      )),
    }))
    .map((item) => ({
      ...item,
      total: item.compras.reduce((total, compra) => total + (Number(compra.valorParcela) || 0), 0),
    }))
    .filter((item) => item.total > 0)
    .sort((a, b) => (
      (Number(a.cartao.diaVencimento) || 99) - (Number(b.cartao.diaVencimento) || 99)
    ));
  const totalDevidoDoceria = dividasDoceria.reduce((total, item) => total + item.total, 0);

  const ajustarCaixaGiro = (campo, delta) => {
    const atual = Math.max(0, Number(dados[campo]) || 0);
    const valor = Number(valoresGiro[campo]);
    if (!Number.isFinite(valor) || valor <= 0 || (delta < 0 && valor > atual)) return;
    onAtualizarCaixaGiro?.(campo, atual + (delta * valor));
    setValoresGiro((prev) => ({ ...prev, [campo]: '' }));
  };

  const pagarDividaDoceria = (item) => {
    const escolha = window.prompt(
      `Pagar ${formatBRL(item.total)} de ${item.cartao.nome}. Digite 1 para PicPay Dia a Dia ou 2 para Mercado Pago.`
    );
    const campo = escolha === '1'
      ? 'picpayDiaADiaDoceria'
      : escolha === '2' ? 'mercadoPagoDoceria' : null;
    if (!campo) return;
    if (item.total > Number(dados[campo] || 0)) {
      window.alert('Saldo insuficiente neste cofrinho operacional.');
      return;
    }
    onFazerAcertoJM?.(item.cartao.id, campo);
  };

  const salvarReceita = () => {
    const nome = produto.trim();
    if (!nome || unidades < 1) return;
    onSalvarReceita({
      id: Date.now(),
      nome,
      custoIngredientes: Math.max(0, Number(custoIngredientes) || 0),
      custoEmbalagens: Math.max(0, Number(custoEmbalagens) || 0),
      custosFixos: Math.max(0, Number(custosFixos) || 0),
      quantidadeUnidades: unidades,
      margemDesejada: margemNumerica,
      percentualReinvestir: percentualReinvestirNumerico,
    });
  };

  const carregarReceita = (receita) => {
    setProduto(receita.nome || '');
    setCustoIngredientes(String(receita.custoIngredientes ?? 0));
    setCustoEmbalagens(String(receita.custoEmbalagens ?? 0));
    setCustosFixos(String(receita.custosFixos ?? 0));
    setQuantidadeUnidades(String(receita.quantidadeUnidades ?? 1));
    setMargemDesejada(String(receita.margemDesejada ?? 50));
    setPercentualReinvestir(String(receita.percentualReinvestir ?? 50));
  };

  const confirmarVendaPrecificada = () => {
    if (!produto.trim() || precoVendaTotal <= 0) return;
    if (!window.confirm(`Registrar ${formatBRL(precoVendaTotal)} de faturamento para "${produto.trim()}" no Caixa da Doceria?`)) return;
    onRegistrarVenda(produto.trim(), precoVendaTotal);
  };

  const confirmarRetirada = (event) => {
    event.preventDefault();
    if (retiradaNumerica > 0 && retiradaNumerica <= saldoDoceria && onRetirada(retiradaNumerica)) {
      setValorRetirada('');
    }
  };

  const escolherPercentual = (percentual) => {
    setValorRetirada((saldoDoceria * percentual / 100).toFixed(2));
  };

  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <section className="space-y-4 lg:col-span-2 rounded-2xl border border-emerald-500/20 bg-slate-900/80 p-5 sm:p-6">
        <div>
          <h3 className="text-base font-bold text-white">Caixa de Giro / Contas a Pagar (2 Cofrinhos da Doceria)</h3>
          <p className="mt-1 text-xs text-slate-400">Caixas operacionais da JM Docinhos, separados do Cofrinho 110% CDI.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {[
            ['picpayDiaADiaDoceria', 'PicPay Dia a Dia (Márcio) • 100% CDI', caixaPicPay],
            ['mercadoPagoDoceria', 'Mercado Pago (Joélia) • 105% CDI', caixaMercadoPago],
          ].map(([campo, titulo, saldo]) => (
            <div key={campo} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <p className="text-xs font-semibold text-emerald-300">{titulo}</p>
              <p className="mt-2 text-2xl font-bold text-white">{mostrarSaldo(saldo)}</p>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={valoresGiro[campo]}
                onChange={(event) => setValoresGiro((prev) => ({ ...prev, [campo]: event.target.value }))}
                placeholder="Valor (R$)"
                aria-label={`Valor para movimentar ${titulo}`}
                className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => ajustarCaixaGiro(campo, 1)} className="flex-1 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950">+ Colocar</button>
                <button type="button" onClick={() => ajustarCaixaGiro(campo, -1)} className="flex-1 rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300">- Retirar</button>
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <p className="text-xs text-amber-200">Total Disponível para Pagar Contas</p>
          <p className="mt-1 text-2xl font-bold text-white">{mostrarSaldo(caixaGiroTotal)}</p>
        </div>
      </section>

      <section className="space-y-4 lg:col-span-2 rounded-2xl border border-amber-500/20 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Contas a Pagar nos Cartões (JM Docinhos)</h3>
            <p className="mt-1 text-xs text-slate-400">Compras e parcelas em aberto da doceria, em todos os cartões.</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400">Total Devido nos Cartões (JM Docinhos)</p>
            <p className="mt-1 text-xl font-bold text-white">{mostrarSaldo(totalDevidoDoceria)}</p>
          </div>
        </div>
        <p className={`rounded-lg px-3 py-2 text-xs font-semibold ${caixaGiroTotal >= totalDevidoDoceria ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'}`}>
          {caixaGiroTotal >= totalDevidoDoceria
            ? `Caixa cobre tudo • Sobra estimada: ${mostrarSaldo(caixaGiroTotal - totalDevidoDoceria)}`
            : `Falta juntar nas vendas: ${mostrarSaldo(totalDevidoDoceria - caixaGiroTotal)}`}
        </p>
        {dividasDoceria.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-5 text-sm text-slate-400">Nenhuma compra da Doceria pendente nos cartões</p>
        ) : (
          <div className="space-y-3">
            {dividasDoceria.map(({ cartao, compras, total }) => (
              <details key={cartao.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-white">{cartao.nome || cartao.apelido || cartao.modelo}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{cartao.titular || 'Titular não informado'} • {cartao.diaVencimento ? `Venc. dia ${cartao.diaVencimento}` : 'Venc. não informado'}</p>
                  </div>
                  <span className="text-sm font-bold text-amber-300">{mostrarSaldo(total)}</span>
                </summary>
                <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
                  {compras.map((compra) => (
                    <div key={compra.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-300">{compra.descricao} • {compra.tipo === 'parcelada' ? `${compra.parcelaAtual}/${compra.totalParcelas}` : compra.dataISO}</span>
                      <span className="font-semibold text-white">{mostrarSaldo(compra.valorParcela)}</span>
                    </div>
                  ))}
                  <button type="button" onClick={() => pagarDividaDoceria({ cartao, total })} className="mt-2 flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950">
                    <ArrowRightLeft className="h-3.5 w-3.5" /> Pagar / Quitar da Doceria
                  </button>
                </div>
              </details>
            ))}
          </div>
        )}
      </section>

      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
          <p className="text-xs font-medium text-amber-400">Cofrinho PicPay • 110% CDI</p>
          <p className="mt-1 text-3xl font-bold text-white">{mostrarSaldo(saldoDoceria)}</p>
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-amber-400"
              style={{ width: `${Math.min(100, (saldoDoceria / (dados.doceriaTeto || 1)) * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-400">
            <span>Livre: {mostrarSaldo(dados.doceriaTeto - saldoDoceria)}</span>
            <span>Teto: {formatBRL(dados.doceriaTeto)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div>
            <p className="text-xs text-slate-400">Fundo Obra / Casa</p>
            <p className="mt-0.5 text-xl font-bold text-white">{mostrarSaldo(dados.fundoObra)}</p>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-400">Protegido</span>
        </div>

        <button
          onClick={onAbrirLancamento}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" /> Lançar Venda ou Insumo
        </button>

        <form onSubmit={confirmarRetirada} className="space-y-3 rounded-2xl border border-emerald-500/20 bg-slate-900/80 p-5">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Retirada / Pró-labore</h3>
          </div>
          <p className="text-xs text-slate-400">Transfere do caixa da doceria para a reserva do casal.</p>
          <div className="flex gap-2">
            {[25, 50].map((percentual) => (
              <button
                key={percentual}
                type="button"
                onClick={() => escolherPercentual(percentual)}
                className="flex-1 cursor-pointer rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                {percentual}% ({mostrarSaldo(saldoDoceria * percentual / 100)})
              </button>
            ))}
          </div>
          <input
            type="number"
            min="0.01"
            max={saldoDoceria}
            step="0.01"
            required
            value={valorRetirada}
            onChange={(event) => setValorRetirada(event.target.value)}
            placeholder="Valor livre (R$)"
            aria-label="Valor da retirada ou pró-labore"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={!retiradaNumerica || retiradaNumerica > saldoDoceria}
            className="w-full cursor-pointer rounded-lg bg-emerald-500 px-3 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Registrar retirada
          </button>
        </form>

        <details className="group rounded-2xl border border-slate-800 bg-slate-900/80">
          <summary className="cursor-pointer list-none p-5">
            <span className="text-sm font-bold text-white">Precificador de Receita / Encomenda</span>
            <span className="mt-1 block text-xs text-slate-400">Estime preço, lucro e divisão do resultado.</span>
          </summary>
          <div className="space-y-4 border-t border-slate-800 p-5">
            <label className="block text-xs text-slate-400">
              Produto / encomenda
              <input
                type="text"
                maxLength="80"
                value={produto}
                onChange={(event) => setProduto(event.target.value)}
                placeholder="Ex.: caixa de brigadeiros"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              {[
                ['Ingredientes', custoIngredientes, setCustoIngredientes],
                ['Embalagens', custoEmbalagens, setCustoEmbalagens],
                ['Gás / energia / fixos', custosFixos, setCustosFixos],
                ['Unidades', quantidadeUnidades, setQuantidadeUnidades],
              ].map(([label, valor, setter]) => (
                <label key={label} className="text-[11px] text-slate-400">
                  {label}
                  <input
                    type="number"
                    min={label === 'Unidades' ? '1' : '0'}
                    step={label === 'Unidades' ? '1' : '0.01'}
                    value={valor}
                    onChange={(event) => setter(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white"
                  />
                </label>
              ))}
              <label className="text-[11px] text-slate-400">
                Margem de lucro desejada (%)
                <input
                  type="number"
                  min="0"
                  max="99"
                  step="0.1"
                  value={margemDesejada}
                  onChange={(event) => setMargemDesejada(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white"
                />
              </label>
              <label className="text-[11px] text-slate-400">
                Cofrinho JM Docinhos (%) · Pró-labore no restante
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={percentualReinvestir}
                  onChange={(event) => setPercentualReinvestir(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white"
                />
              </label>
            </div>
            <p className="text-[11px] text-slate-400">
              Divisão do lucro: {percentualReinvestirNumerico}% Cofrinho JM Docinhos · {100 - percentualReinvestirNumerico}% Pró-labore do Casal
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-950/70 p-3">
                <p className="text-slate-500">Custo Total{produto ? ` · ${produto}` : ''}</p>
                <p className="mt-1 font-bold text-white">{formatBRL(custoTotal)}</p>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-3">
                <p className="text-slate-500">Custo por Unidade</p>
                <p className="mt-1 font-bold text-white">{formatBRL(custoPorUnidade)}</p>
              </div>
              <div className="rounded-lg bg-emerald-500/10 p-3">
                <p className="text-emerald-200">Preço de Venda Sugerido · total</p>
                <p className="mt-1 font-bold text-emerald-300">{formatBRL(precoVendaTotal)}</p>
              </div>
              <div className="rounded-lg bg-emerald-500/10 p-3">
                <p className="text-emerald-200">Preço de Venda Sugerido / unidade</p>
                <p className="mt-1 font-bold text-emerald-300">{formatBRL(precoVendaSugerido)}</p>
              </div>
              <div className="rounded-lg bg-sky-500/10 p-3">
                <p className="text-sky-200">Lucro Líquido Total estimado</p>
                <p className="mt-1 font-bold text-sky-300">{formatBRL(lucroTotalPrecificador)}</p>
              </div>
            </div>
            <div className="flex flex-wrap justify-between gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs">
              <span className="text-slate-300">Cofrinho JM Docinhos: {formatBRL(lucroTotalPrecificador * percentualReinvestirNumerico / 100)}</span>
              <span className="text-amber-200">Pró-labore do Casal: {formatBRL(lucroTotalPrecificador * (100 - percentualReinvestirNumerico) / 100)}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={salvarReceita}
                disabled={!produto.trim()}
                className="cursor-pointer rounded-lg border border-emerald-500/40 px-3 py-2.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Salvar ficha precificada
              </button>
              <button
                type="button"
                onClick={confirmarVendaPrecificada}
                disabled={!produto.trim() || precoVendaTotal <= 0}
                className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Registrar esta venda no Caixa da Doceria
              </button>
            </div>
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <h4 className="text-xs font-bold text-slate-200">Receitas Salvas</h4>
              {receitasSalvas.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhuma ficha salva ainda.</p>
              ) : (
                receitasSalvas.map((receita) => (
                  <div key={receita.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-950/70 px-3 py-2">
                    <span className="min-w-0 truncate text-xs text-slate-300">{receita.nome}</span>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => carregarReceita(receita)}
                        className="cursor-pointer text-xs font-semibold text-emerald-300 hover:text-emerald-200"
                      >
                        Carregar
                      </button>
                      <button
                        type="button"
                        onClick={() => onExcluirReceita(receita.id)}
                        aria-label={`Excluir receita ${receita.nome}`}
                        className="cursor-pointer text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </details>
      </div>

      <div className="space-y-6">
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Resultado mensal</h3>
              <p className="mt-1 text-xs text-slate-400">Resumo calculado pelas movimentações registradas no período.</p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-400">
              Mês
              <input
                type="month"
                value={mesSelecionado}
                onChange={(event) => setMesSelecionado(event.target.value || mesAtualISO())}
                aria-label="Mês e ano do resultado da doceria"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Faturamento (Entradas)</p>
              <p className="mt-1 text-base font-bold text-emerald-300">{mostrarSaldo(faturamento)}</p>
            </div>
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Custos/Insumos (Saídas)</p>
              <p className="mt-1 text-base font-bold text-rose-300">{mostrarSaldo(custos)}</p>
            </div>
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Lucro Líquido (R$)</p>
              <p className={`mt-1 text-base font-bold ${lucroLiquido >= 0 ? 'text-sky-300' : 'text-rose-300'}`}>
                {mostrarSaldo(lucroLiquido)}
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Margem (%)</p>
              <p className={`mt-1 text-base font-bold ${margem >= 0 ? 'text-amber-300' : 'text-rose-300'}`}>
                {new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(margem)}%
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-bold text-white">Extrato JM Docinhos</h3>
            <span className="text-xs text-slate-400">{movimentosDoMes.length} lançamentos no mês</span>
          </div>
          {movimentosDoMes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-sm text-slate-500">
              Nenhuma movimentação neste mês.
            </p>
          ) : (
            <div className="space-y-2.5">
              {movimentosDoMes.map((movimento) => {
                const entrada = movimento.tipo === 'entrada';
                const retirada = movimento.tipo === 'retirada';
                return (
                  <div key={movimento.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-slate-200">{movimento.desc}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {movimento.dataISO || 'Data não informada'}
                        {retirada && ' · Pró-labore'}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className={`text-sm font-bold ${entrada ? 'text-emerald-400' : retirada ? 'text-amber-300' : 'text-rose-400'}`}>
                        {entrada ? '+' : '-'} {formatBRL(movimento.valor)}
                      </span>
                      <button
                        onClick={() => onRemoverMovimento(movimento)}
                        title="Excluir lançamento"
                        aria-label={`Excluir ${movimento.desc}`}
                        className="cursor-pointer text-slate-500 transition hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
