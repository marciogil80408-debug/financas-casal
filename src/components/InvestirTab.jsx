import { useState } from 'react';
import { Plus, Save, ShoppingCart, Sliders, Sparkles, Target } from 'lucide-react';
import {
  Area, AreaChart, Cell, CartesianGrid, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import { formatBRL } from '../utils/simulacao';

const SimulacaoTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;

  const { ano, patrimonio, totalAportado, jurosAcumulados } = payload[0].payload;
  const itens = [
    { nome: 'Patrimônio Total', valor: patrimonio, cor: 'bg-emerald-400' },
    { nome: 'Total Aportado', valor: totalAportado, cor: 'bg-amber-400' },
    { nome: 'Juros Acumulados', valor: jurosAcumulados, cor: 'bg-sky-400' },
  ];

  return (
    <div className="min-w-52 rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-xl">
      <p className="mb-2 text-xs font-semibold text-slate-300">Ano {ano}</p>
      <div className="space-y-1.5">
        {itens.map((item) => (
          <div key={item.nome} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-2 text-slate-400">
              <span className={`h-2 w-2 rounded-full ${item.cor}`} />
              {item.nome}
            </span>
            <span className="font-semibold text-white">{formatBRL(item.valor)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

function SimulacaoChart({ serieAnual }) {
  const anoFinal = serieAnual[serieAnual.length - 1]?.ano ?? 0;

  return (
    <ResponsiveContainer width="100%" height="100%" debounce={80}>
      <AreaChart data={serieAnual} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
        <defs>
          <linearGradient id="corPatrimonio" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#10B981" stopOpacity={0.45} />
            <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
        <XAxis
          dataKey="ano"
          type="number"
          domain={[0, anoFinal]}
          ticks={serieAnual.map((ponto) => ponto.ano)}
          tickFormatter={(ano) => `${ano}a`}
          interval="preserveStartEnd"
          minTickGap={16}
          stroke="#64748b"
          fontSize={11}
          tickMargin={8}
        />
        <YAxis
          domain={[0, (maximo) => Math.max(maximo * 1.15, 1)]}
          stroke="#64748b"
          fontSize={11}
          tickFormatter={(valor) => `R$${Math.round(valor / 1000)}k`}
          width={52}
        />
        <Tooltip content={<SimulacaoTooltip />} />
        <Legend
          align="right"
          verticalAlign="top"
          height={32}
          iconType="circle"
          wrapperStyle={{ fontSize: '11px' }}
        />
        <Area
          type="monotone"
          dataKey="patrimonio"
          name="Patrimônio Total"
          stroke="#10B981"
          strokeWidth={3}
          fill="url(#corPatrimonio)"
          activeDot={{ r: 4, strokeWidth: 0 }}
          isAnimationActive={false}
        />
        <Area
          type="monotone"
          dataKey="totalAportado"
          name="Total Aportado"
          stroke="#EAB308"
          strokeWidth={2}
          fill="transparent"
          strokeDasharray="6 5"
          activeDot={{ r: 3, strokeWidth: 0 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export default function InvestirTab({ data, actions }) {
  const {
    dados,
    patrimonioPessoal,
    fiisValorMercado,
    acoesValorMercado,
    alocacaoData,
    simulacao,
    aporteSimulador,
    prazoSimulador,
    tipoMeta,
    valorMeta,
    rebalanceamento,
    ativosAnalisados,
  } = data;
  const {
    onAbrirAporte,
    setAporteSimulador,
    setPrazoSimulador,
    setTipoMeta,
    setValorMeta,
    onAporteDiaChange,
    onSalvarAportePadrao,
    onSalvarMetasAlocacao,
    onRegistrarCompras,
  } = actions;
  const [aporteDiaInput, setAporteDiaInput] = useState(String(rebalanceamento.aporteMensal));
  const [modoRebalanceamento, setModoRebalanceamento] = useState('equilibrar');
  const [mensagemRegistro, setMensagemRegistro] = useState('');
  const [metasDraft, setMetasDraft] = useState(rebalanceamento.metas);
  const [erroMetas, setErroMetas] = useState('');
  const [ativosSelecionados, setAtivosSelecionados] = useState(() => new Set([
    rebalanceamento.melhoresOportunidades.fiis[0]?.ticker,
    rebalanceamento.melhoresOportunidades.acoes[0]?.ticker,
  ].filter(Boolean)));
  const forcaDosJuros = simulacao.patrimonioFinal > 0
    ? simulacao.jurosAcumulados / simulacao.patrimonioFinal
    : 0;
  const formatarPercentual = (valor) => (
    `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(valor)}%`
  );
  const aporteDiaNumerico = Number(aporteDiaInput.replace(',', '.'));
  const aporteDiaValido = Number.isFinite(aporteDiaNumerico) && aporteDiaNumerico >= 0;
  const classesRebalanceadas = (() => {
    if (modoRebalanceamento !== 'proporcaoFixa') return rebalanceamento.classes;
    const totalCentavos = Math.round(rebalanceamento.aporteMensal * 100);
    const valoresCentavos = rebalanceamento.classes.map((classe) => (
      Math.round(totalCentavos * classe.metaPercentual / 100)
    ));
    const ultimoIndice = rebalanceamento.classes.length - 1;
    valoresCentavos[ultimoIndice] += totalCentavos - valoresCentavos.reduce((total, valor) => total + valor, 0);
    return rebalanceamento.classes.map((classe, index) => ({
      ...classe,
      aporteSugerido: valoresCentavos[index] / 100,
    }));
  })();
  const classesPorId = Object.fromEntries(classesRebalanceadas.map((classe) => [classe.id, classe]));
  const comprasSugeridas = ['fiis', 'acoes'].flatMap((classeId) => {
    const selecionados = ativosAnalisados.filter(
      (ativo) => ativo.tipo === classeId && ativosSelecionados.has(ativo.ticker)
    );
    if (!selecionados.length) return [];
    const valorPorAtivo = (classesPorId[classeId]?.aporteSugerido || 0) / selecionados.length;
    return selecionados.map((ativo) => {
      const preco = Number(ativo.preco) || 0;
      const quantidade = preco > 0 ? Math.floor(valorPorAtivo / preco) : 0;
      const subtotal = quantidade * preco;
      return {
        id: ativo.ticker,
        classeId,
        ativo,
        preco,
        quantidade,
        subtotal,
        troco: Math.max(0, Number((valorPorAtivo - subtotal).toFixed(2))),
      };
    });
  });
  const valorSemAtivoSelecionado = ['fiis', 'acoes'].reduce((total, classeId) => (
    total + (!ativosAnalisados.some(
      (ativo) => ativo.tipo === classeId && ativosSelecionados.has(ativo.ticker)
    ) ? classesPorId[classeId]?.aporteSugerido || 0 : 0)
  ), 0);
  const tesouroParaRegistro = (classesPorId.tesouro?.aporteSugerido || 0) + valorSemAtivoSelecionado;

  const alterarAporteDia = (valor) => {
    setAporteDiaInput(valor);
    const numero = Number(valor.replace(',', '.'));
    if (valor === '') {
      onAporteDiaChange(0);
    } else if (Number.isFinite(numero) && numero >= 0) {
      onAporteDiaChange(numero);
    }
  };

  const salvarAportePadrao = () => {
    if (!aporteDiaValido) return;
    if (onSalvarAportePadrao(aporteDiaNumerico)) {
      setMensagemRegistro('Aporte padrão atualizado.');
    }
  };

  const salvarMetas = () => {
    const soma = Object.values(metasDraft).reduce((total, valor) => total + Number(valor), 0);
    if (Math.round(soma * 100) !== 10000) {
      setErroMetas('A soma das metas precisa ser exatamente 100%.');
      return;
    }
    if (onSalvarMetasAlocacao(metasDraft)) {
      setErroMetas('');
      setMensagemRegistro('Metas de alocação salvas.');
    } else {
      setErroMetas('Informe percentuais válidos entre 0% e 100%.');
    }
  };

  const alternarAtivo = (ticker) => {
    setAtivosSelecionados((atuais) => {
      const novos = new Set(atuais);
      if (novos.has(ticker)) novos.delete(ticker);
      else novos.add(ticker);
      return novos;
    });
  };

  const registrarComprasSugeridas = () => {
    if (!window.confirm('Registrar estas compras e atualizar Tesouro, cotas e preço médio?')) return;
    onRegistrarCompras({
      tesouro: tesouroParaRegistro,
      compras: comprasSugeridas.map((compra) => ({
        ticker: compra.ativo?.ticker,
        quantidade: compra.quantidade,
        preco: compra.preco,
        troco: compra.troco,
      })),
    });
    setMensagemRegistro('Compras registradas; valores não usados direcionados ao Tesouro.');
  };
  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900/80 border border-emerald-500/30 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider">Patrimônio Total Pessoal</p>
              <p className="text-4xl font-bold text-white mt-1">{formatBRL(patrimonioPessoal)}</p>
            </div>
            <button
              onClick={onAbrirAporte}
              className="text-xs px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Aportar
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-6 pt-4 border-t border-slate-800 text-center">
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">Reserva 121%</p>
              <p className="text-xs font-bold text-white mt-0.5">{formatBRL(dados.reservaPicPay)}</p>
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">FIIs (B3)</p>
              <p className="text-xs font-bold text-emerald-400 mt-0.5">{formatBRL(fiisValorMercado)}</p>
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">Ações (B3)</p>
              <p className="text-xs font-bold text-amber-400 mt-0.5">{formatBRL(acoesValorMercado)}</p>
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">Tesouro</p>
              <p className="text-xs font-bold text-teal-300 mt-0.5">{formatBRL(dados.tesouroSaldo)}</p>
            </div>
          </div>
        </div>



        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
          <div className="flex justify-between items-center mb-3">
            <p className="text-sm font-semibold text-white">Alocação do Aporte Mensal ({formatBRL(dados.aporteMensalBase)})</p>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">100% Reinvestido</span>
          </div>
          <div className="flex items-center gap-6">
            <div className="w-36 h-36 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={alocacaoData} dataKey="value" innerRadius={38} outerRadius={60} paddingAngle={3}>
                    {alocacaoData.map((item, index) => (
                      <Cell key={index} fill={item.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-3 text-sm">
              {alocacaoData.map((item) => (
                <div key={item.name} className="flex justify-between items-center">
                  <span className="flex items-center gap-2 text-slate-300">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.value}% {item.name}
                  </span>
                  <span className="font-bold text-white">{formatBRL(item.valorMes)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <Target className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-white">Rebalanceamento Inteligente do Aporte Mensal</h3>
              <p className="mt-1 text-xs text-slate-400">
                Sugestões com base no valor atual da carteira e no aporte mensal configurado.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
            <label htmlFor="aporte-do-dia" className="text-[10px] uppercase tracking-wide text-emerald-200">
              Aporte do Dia / Mensal
            </label>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-sm text-emerald-300">R$</span>
              <input
                id="aporte-do-dia"
                type="number"
                min="0"
                step="0.01"
                value={aporteDiaInput}
                onChange={(event) => alterarAporteDia(event.target.value)}
                className="w-32 rounded-md border border-emerald-500/30 bg-slate-950 px-2 py-1 text-sm font-bold text-white"
              />
              <button
                type="button"
                disabled={!aporteDiaValido}
                onClick={salvarAportePadrao}
                className="flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-2 text-[10px] font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" /> Salvar como padrão mensal
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'equilibrar', label: 'Equilibrar Carteira' },
              { id: 'proporcaoFixa', label: 'Proporção Fixa' },
            ].map((modo) => (
              <button
                key={modo.id}
                type="button"
                onClick={() => setModoRebalanceamento(modo.id)}
                className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  modoRebalanceamento === modo.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-950 text-slate-300'
                }`}
              >
                {modo.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {[
              { id: 'tesouro', label: 'Tesouro' },
              { id: 'fiis', label: 'FIIs' },
              { id: 'acoes', label: 'Ações' },
            ].map((meta) => (
              <label key={meta.id} className="text-[10px] text-slate-400">
                {meta.label} %
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  value={metasDraft[meta.id]}
                  onChange={(event) => setMetasDraft((atuais) => ({
                    ...atuais,
                    [meta.id]: event.target.value === '' ? '' : Number(event.target.value),
                  }))}
                  className="mt-1 block w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-white"
                />
              </label>
            ))}
            <button
              type="button"
              onClick={salvarMetas}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50"
            >
              <Save className="h-3.5 w-3.5" /> Salvar metas
            </button>
          </div>
        </div>
        {erroMetas && <p role="alert" className="text-xs text-rose-300">{erroMetas}</p>}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {rebalanceamento.classes.map((classe) => (
            <div key={classe.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-white">{classe.nome}</p>
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: classe.cor }} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-500">Meta</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-200">{formatarPercentual(classe.metaPercentual)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-500">Atual real</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-200">{formatarPercentual(classe.percentualAtual)}</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">Posição atual: {formatBRL(classe.valorAtual)}</p>
              <div className="mt-3 border-t border-slate-800 pt-3">
                <p className="text-[10px] uppercase tracking-wide text-slate-500">Direcionar do aporte</p>
                <p className="mt-0.5 text-lg font-bold text-emerald-300">{formatBRL(classe.aporteSugerido)}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[
            { id: 'fiis', title: 'Escolher FIIs para o aporte' },
            { id: 'acoes', title: 'Escolher Ações para o aporte' },
          ].map((grupo) => (
            <div key={grupo.id} className="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5">
              <p className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                <Sparkles className="h-4 w-4 text-amber-400" /> {grupo.title}
              </p>
              {rebalanceamento.melhoresOportunidades[grupo.id].map((ativo) => (
                <label key={ativo.ticker} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-slate-950/60 p-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={ativosSelecionados.has(ativo.ticker)}
                      onChange={() => alternarAtivo(ativo.ticker)}
                      className="accent-emerald-500"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-bold text-white">{ativo.ticker}</span>
                      <span className="block text-[10px] text-slate-500">Nota {ativo.score}/100</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-amber-300">{formatBRL(ativo.preco)}</span>
                </label>
              ))}
            </div>
          ))}
        </div>

        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white">Lista de Compras do Dia (em Cotas Inteiras)</h4>
              <p className="mt-1 text-[11px] text-slate-400">
                Tesouro direcionado: {formatBRL(tesouroParaRegistro)}. Considere dividir entre os CPFs de Márcio e Joélia (isenção B3 até 6 salários mínimos/CPF).
              </p>
            </div>
            <button
              type="button"
              onClick={registrarComprasSugeridas}
              disabled={!aporteDiaValido}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShoppingCart className="h-4 w-4" /> Registrar Compras na Carteira
            </button>
          </div>
          {comprasSugeridas.length === 0 ? (
            <p className="text-xs text-slate-500">Selecione ativos de FIIs ou Ações para gerar a lista; os valores sem ativo irão para o Tesouro.</p>
          ) : (
            <div className="space-y-2">
              {comprasSugeridas.map((compra) => (
                <div key={compra.id} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 p-3 text-xs sm:grid-cols-5">
                  <span className="font-bold text-white">{compra.ativo.ticker}</span>
                  <span className="text-slate-400">Preço: {formatBRL(compra.preco)}</span>
                  <span className="text-slate-400">Quantidade: {compra.quantidade}</span>
                  <span className="text-emerald-300">Subtotal: {formatBRL(compra.subtotal)}</span>
                  <span className="text-amber-300">Troco: {formatBRL(compra.troco)}</span>
                </div>
              ))}
            </div>
          )}
          {mensagemRegistro && <p role="status" className="text-xs text-emerald-300">{mensagemRegistro}</p>}
        </div>
      </section>

      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-5">
          <Sliders className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-bold text-white">Simulador de Renda Futura (Poder de Compra Real)</h3>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
          <div className="space-y-5">
            <div className="space-y-4 text-sm">
              <div>
                <div className="flex justify-between mb-1.5">
                  <label htmlFor="aporte-simulador" className="text-slate-400">Aporte Mensal</label>
                  <span className="font-bold text-emerald-400">{formatBRL(simulacao.aporteMensal)}/mês</span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="0"
                    max="6000"
                    step="1"
                    aria-label="Aporte mensal do simulador"
                    value={aporteSimulador}
                    onChange={(event) => setAporteSimulador(Number(event.target.value))}
                    className="min-w-0 flex-1 accent-emerald-500 cursor-pointer"
                  />
                  <input
                    id="aporte-simulador"
                    type="number"
                    min="0"
                    max="6000"
                    step="1"
                    value={aporteSimulador}
                    onChange={(event) => setAporteSimulador(Math.max(0, Math.min(6000, Number(event.target.value))))}
                    className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-right text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1.5">
                  <label htmlFor="prazo-simulador" className="text-slate-400">Prazo de Acumulação</label>
                  <span className="font-bold text-amber-400">{simulacao.prazoAnos} anos</span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="5"
                    max="30"
                    step="1"
                    aria-label="Prazo de acumulação do simulador"
                    value={prazoSimulador}
                    onChange={(event) => setPrazoSimulador(Number(event.target.value))}
                    className="min-w-0 flex-1 accent-amber-400 cursor-pointer"
                  />
                  <input
                    id="prazo-simulador"
                    type="number"
                    min="5"
                    max="30"
                    step="1"
                    value={prazoSimulador}
                    onChange={(event) => setPrazoSimulador(Math.max(5, Math.min(30, Number(event.target.value))))}
                    className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-right text-sm text-white"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800">
                <p className="text-[11px] text-slate-400">Patrimônio em {simulacao.prazoAnos}a</p>
                <p className="text-lg font-bold text-emerald-400 mt-0.5">{formatBRL(simulacao.patrimonioFinal)}</p>
                <p className="text-[11px] text-slate-500 mt-1">Só juros: {formatBRL(simulacao.jurosAcumulados)}</p>
              </div>
              <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800">
                <p className="text-[11px] text-slate-400">Renda Vitalícia/mês</p>
                <p className="text-lg font-bold text-amber-400 mt-0.5">{formatBRL(simulacao.rendaVitaliciaMensal)}</p>
                <p className="text-[11px] text-slate-500 mt-1">Renda+: ~{formatBRL(simulacao.rendaMaisMensal)}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 h-72 w-full min-w-0">
            <SimulacaoChart serieAnual={simulacao.serieAnual} />
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Contribuição Considerada</p>
            <p className="mt-1 text-sm font-bold text-emerald-300">{formatBRL(simulacao.aporteMensal)}/mês</p>
          </div>
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Prazo Considerado</p>
            <p className="mt-1 text-sm font-bold text-amber-300">{simulacao.prazoAnos} anos</p>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-950/50 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Total do Bolso</p>
            <p className="mt-1 text-sm font-bold text-white">{formatBRL(simulacao.totalAportado)}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">Saldo inicial + aportes</p>
          </div>
          <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Juros Acumulados</p>
            <p className="mt-1 text-sm font-bold text-sky-300">{formatBRL(simulacao.jurosAcumulados)}</p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Patrimônio Final</p>
            <p className="mt-1 text-sm font-bold text-emerald-300">{formatBRL(simulacao.patrimonioFinal)}</p>
          </div>
          <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Força dos Juros</p>
            <p className="mt-1 text-sm font-bold text-violet-300">
              {new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 }).format(forcaDosJuros)}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
        <div className="mb-5">
          <h3 className="text-base font-bold text-white">Calculadora Reversa de Meta</h3>
          <p className="mt-1 text-xs text-slate-400">
            Descubra o aporte necessário no prazo selecionado ou quanto tempo levaria com o aporte atual.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
            <div>
              <label htmlFor="tipo-meta" className="mb-1.5 block text-xs text-slate-400">Tipo de meta</label>
              <select
                id="tipo-meta"
                value={tipoMeta}
                onChange={(event) => setTipoMeta(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                <option value="rendaVitalicia">Renda mensal vitalícia</option>
                <option value="rendaMais">Renda mensal Renda+</option>
                <option value="patrimonio">Patrimônio alvo</option>
              </select>
            </div>
            <div>
              <label htmlFor="valor-meta" className="mb-1.5 block text-xs text-slate-400">
                {tipoMeta === 'patrimonio' ? 'Patrimônio Alvo' : 'Renda Mensal Desejada'}
              </label>
              <input
                id="valor-meta"
                type="number"
                min="0"
                step="100"
                value={valorMeta}
                onChange={(event) => setValorMeta(Math.max(0, Number(event.target.value)))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Patrimônio necessário: {formatBRL(simulacao.meta.patrimonioAlvo)}
            </p>
          </div>

          <div className="flex flex-col justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
            <p className="text-xs text-slate-400">
              Aporte mensal necessário em {simulacao.prazoAnos} anos
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-300">
              {formatBRL(simulacao.meta.aporteNecessario)}
            </p>
          </div>

          <div className="flex flex-col justify-center rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
            <p className="text-xs text-slate-400">
              Prazo com aporte atual de {formatBRL(simulacao.aporteMensal)}/mês
            </p>
            <p className="mt-1 text-lg font-bold text-amber-300">
              {simulacao.meta.prazoComAporteAtual}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
