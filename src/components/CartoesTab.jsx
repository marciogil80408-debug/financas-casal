import { useState } from 'react';
import { ArrowRightLeft, Check, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { formatBRL } from '../utils/simulacao';

const MES_ATUAL = (() => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
})();

const titularDoCartao = (cartao) => {
  const nome = `${cartao.nome || ''} ${cartao.tag || ''}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (nome.includes('joelia')) return 'joelia';
  if (nome.includes('marcio')) return 'marcio';
  return 'outro';
};

export default function CartoesTab({
  dados,
  onZerarFaturas,
  onAbrirAcerto,
  onSelecionarCartao,
  onAtualizarDiaCartao,
  onAdicionarCompraParcelada,
  onAvancarParcela,
  onRemoverCompraParcelada,
  categorias,
}) {
  const [filtroTitular, setFiltroTitular] = useState('todos');
  const [descricao, setDescricao] = useState('');
  const [cartaoId, setCartaoId] = useState(() => String(dados.cartoes?.[0]?.id ?? ''));
  const [valorParcela, setValorParcela] = useState('');
  const [parcelaAtual, setParcelaAtual] = useState('1');
  const [totalParcelas, setTotalParcelas] = useState('2');
  const [categoriaCompra, setCategoriaCompra] = useState('Outros');
  const cartoes = Array.isArray(dados.cartoes) ? dados.cartoes : [];
  const comprasParceladas = Array.isArray(dados.comprasParceladas) ? dados.comprasParceladas : [];
  const mesAtual = MES_ATUAL;
  const cartoesFiltrados = cartoes.filter((cartao) => (
    filtroTitular === 'todos' || titularDoCartao(cartao) === filtroTitular
  ));
  const totalComprometido = comprasParceladas.reduce((total, compra) => (
    Number(compra.parcelaAtual) <= Number(compra.totalParcelas)
      ? total + (Number(compra.valorParcela) || 0)
      : total
  ), 0);
  const gastosPorCategoria = categorias.map((categoria) => {
    const lancamentos = (dados.movimentosCartoes || [])
      .filter((movimento) => movimento.categoria === categoria && movimento.dataISO?.startsWith(`${mesAtual}-`))
      .reduce((total, movimento) => total + (Number(movimento.valor) || 0), 0);
    const parcelas = comprasParceladas
      .filter((compra) => compra.categoria === categoria &&
        Number(compra.parcelaAtual) <= Number(compra.totalParcelas))
      .reduce((total, compra) => total + (Number(compra.valorParcela) || 0), 0);
    return { categoria, total: lancamentos + parcelas };
  });

  const salvarCompraParcelada = (event) => {
    event.preventDefault();
    onAdicionarCompraParcelada({
      descricao, cartaoId, valorParcela, parcelaAtual, totalParcelas, categoria: categoriaCompra,
    });
    setDescricao('');
    setValorParcela('');
    setParcelaAtual('1');
    setTotalParcelas('2');
    setCategoriaCompra('Outros');
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-400">Clique em qualquer cartão para lançar um novo gasto.</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={onZerarFaturas}
            className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
          >
            <RotateCcw className="h-4 w-4" /> Zerar Faturas (Novo Mês)
          </button>
          <button
            onClick={onAbrirAcerto}
            className="flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
          >
            <ArrowRightLeft className="h-4 w-4" /> Acerto Interno JM Docinhos
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs text-slate-400">Titular:</span>
        {[
          { id: 'todos', label: 'Todos' },
          { id: 'marcio', label: 'Márcio' },
          { id: 'joelia', label: 'Joélia' },
        ].map((filtro) => (
          <button
            key={filtro.id}
            onClick={() => setFiltroTitular(filtro.id)}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filtroTitular === filtro.id
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
            }`}
          >
            {filtro.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {cartoesFiltrados.map((cartao) => {
          const uso = cartao.meta > 0
            ? (cartao.gasto / cartao.meta) * 100
            : cartao.gasto > 0 ? 100 : 0;
          const critico = uso >= 90;
          const atencao = uso >= 70 && !critico;
          const corUso = critico ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
            : atencao ? 'text-amber-300 bg-amber-500/15 border-amber-500/30'
              : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';
          const corBarra = critico ? 'bg-rose-500' : atencao ? 'bg-amber-400' : 'bg-emerald-500';

          return (
            <div
              key={cartao.id}
              onClick={() => onSelecionarCartao(cartao)}
              className="cursor-pointer rounded-2xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-emerald-500/50"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-white">{cartao.nome}</span>
                <span className="rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs text-amber-300">
                  {cartao.tag}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-3xl font-bold text-white">{formatBRL(cartao.gasto)}</p>
                <p className="text-xs text-slate-400">Limite: {formatBRL(cartao.meta)}</p>
              </div>

              <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${corBarra}`}
                  style={{ width: `${Math.min(100, Math.max(0, uso))}%` }}
                />
              </div>
              <div className="mt-2 flex justify-end">
                <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${corUso}`}>
                  {critico ? 'Limite crítico' : atencao ? 'Atenção' : `${Math.round(uso)}% usado`}
                </span>
              </div>

              <div
                className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-800 pt-3"
                onClick={(event) => event.stopPropagation()}
              >
                <label className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  Fecha dia
                  <input
                    type="number"
                    min="1"
                    max="31"
                    aria-label={`Dia de fechamento de ${cartao.nome}`}
                    value={cartao.diaFechamento ?? 1}
                    onChange={(event) => onAtualizarDiaCartao(cartao.id, 'diaFechamento', event.target.value)}
                    className="w-14 rounded-md border border-slate-700 bg-slate-950 px-1.5 py-1 text-center text-xs text-white"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                  Vence dia
                  <input
                    type="number"
                    min="1"
                    max="31"
                    aria-label={`Dia de vencimento de ${cartao.nome}`}
                    value={cartao.diaVencimento ?? 10}
                    onChange={(event) => onAtualizarDiaCartao(cartao.id, 'diaVencimento', event.target.value)}
                    className="w-14 rounded-md border border-slate-700 bg-slate-950 px-1.5 py-1 text-center text-xs text-white"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-white">Gastos por categoria neste mês</h3>
          <p className="mt-1 text-[10px] text-slate-500">
            Soma dos lançamentos categorizados e parcelas ativas; gastos antigos sem detalhamento não são reclassificados.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {gastosPorCategoria.map(({ categoria, total }) => (
            <div key={categoria} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="truncate text-[10px] text-slate-400">{categoria}</p>
              <p className="mt-1 text-sm font-bold text-white">{formatBRL(total)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Compras Parceladas</h3>
            <p className="mt-1 text-xs text-slate-400">Acompanhe as parcelas ainda comprometidas nos cartões.</p>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2">
            <p className="text-[10px] uppercase tracking-wide text-amber-200">Total comprometido no mês</p>
            <p className="mt-0.5 text-lg font-bold text-amber-300">{formatBRL(totalComprometido)}</p>
          </div>
        </div>

        <form onSubmit={salvarCompraParcelada} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-7">
          <input
            type="text"
            required
            maxLength="80"
            value={descricao}
            onChange={(event) => setDescricao(event.target.value)}
            placeholder="Descrição da compra"
            aria-label="Descrição da compra parcelada"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white sm:col-span-2"
          />
          <select
            required
            value={cartaoId}
            onChange={(event) => setCartaoId(event.target.value)}
            aria-label="Cartão da compra parcelada"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            {cartoes.map((cartao) => <option key={cartao.id} value={cartao.id}>{cartao.nome}</option>)}
          </select>
          <select
            required
            value={categoriaCompra}
            onChange={(event) => setCategoriaCompra(event.target.value)}
            aria-label="Categoria da compra parcelada"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          >
            {categorias.map((categoria) => <option key={categoria}>{categoria}</option>)}
          </select>
          <input
            type="number"
            min="0.01"
            step="0.01"
            required
            value={valorParcela}
            onChange={(event) => setValorParcela(event.target.value)}
            placeholder="Valor da parcela"
            aria-label="Valor da parcela"
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
          />
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              max="999"
              required
              value={parcelaAtual}
              onChange={(event) => setParcelaAtual(event.target.value)}
              aria-label="Parcela atual"
              className="w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-center text-sm text-white"
            />
            <span className="text-slate-500">/</span>
            <input
              type="number"
              min={parcelaAtual || 1}
              max="999"
              required
              value={totalParcelas}
              onChange={(event) => setTotalParcelas(event.target.value)}
              aria-label="Total de parcelas"
              className="w-full min-w-0 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-center text-sm text-white"
            />
          </div>
          <button
            type="submit"
            disabled={!cartoes.length}
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" /> Adicionar
          </button>
        </form>

        {comprasParceladas.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-sm text-slate-500">
            Nenhuma compra parcelada cadastrada.
          </p>
        ) : (
          <div className="space-y-2">
            {comprasParceladas.map((compra) => {
              const cartao = cartoes.find((item) => item.id === Number(compra.cartaoId));
              const finalParcela = Number(compra.parcelaAtual) >= Number(compra.totalParcelas);
              return (
                <div key={compra.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{compra.descricao}</p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {cartao?.nome || 'Cartão'} · {compra.categoria || 'Outros'} · Parcela {compra.parcelaAtual}/{compra.totalParcelas}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-amber-300">{formatBRL(Number(compra.valorParcela) || 0)}/mês</p>
                  <div className="flex gap-2">
                    <button
                      onClick={() => onAvancarParcela(compra.id)}
                      title={finalParcela ? 'Concluir compra' : 'Dar baixa e avançar uma parcela'}
                      className="flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500/15 px-2.5 py-2 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
                    >
                      <Check className="h-3.5 w-3.5" /> {finalParcela ? 'Concluir' : 'Baixar parcela'}
                    </button>
                    <button
                      onClick={() => onRemoverCompraParcelada(compra.id)}
                      title="Excluir compra parcelada"
                      className="cursor-pointer rounded-lg p-2 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300"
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
    </>
  );
}
