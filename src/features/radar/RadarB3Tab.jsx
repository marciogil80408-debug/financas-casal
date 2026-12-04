import { useMemo, useRef, useState } from 'react';
import { Edit3, ExternalLink, KeyRound, Plus, RefreshCw, Sparkles } from 'lucide-react';
import { arredondarBRL, formatBRL, formatarPercentualBR } from '../../utils/simulacao';
import { formatarInputBRL, mascaraMoedaDigitacao, parseInputBRL } from '../../utils/bancos';
import RadarDoMes from './RadarDoMes';
import { etiquetaPrecoFechamento } from './motor/precos';

const FILTROS = [
  { id: 'todos', label: 'Todos os Ativos' },
  { id: 'fiis', label: 'FIIs' },
  { id: 'acoes', label: 'Ações' },
  { id: 'exterior', label: 'Exterior / ETFs' },
];
const VAZIO = { ticker: '', tipo: 'fiis', setor: '', preco: '', teto: '', dyAnual: '', vp: '', cotas: '', pm: '' };
const NIVEL_MINIMO_TIPO = { fiis: 1, acoes: 2, exterior: 3 };

export default function RadarB3Tab({ data = {}, actions = {} }) {
  const ativos = useMemo(() => (Array.isArray(data.ativosFiltrados) ? data.ativosFiltrados : []), [data.ativosFiltrados]);
  const ocultar = data.ocultarSaldos !== false;
  const mostrar = (valor) => (ocultar ? 'R$ •••••' : formatBRL(valor));
  const modoExtremo = Boolean(data.modoOportunidadeExtrema);
  const nivelAtual = Number(data.nivelAtual) || 1;
  const estaBloqueado = (tipo) => !modoExtremo && nivelAtual < (NIVEL_MINIMO_TIPO[tipo] || 1);

  const [orcamentoDigitado, setOrcamentoDigitado] = useState(null);
  const orcamento = orcamentoDigitado ?? formatarInputBRL(Number(data.aporteDisponivel) || 0);
  const valorOrcamento = parseInputBRL(orcamento);

  const [selecionados, setSelecionados] = useState(() => new Set());
  const [ordem, setOrdem] = useState('melhor');
  const [form, setForm] = useState(VAZIO);
  const [editando, setEditando] = useState(null);
  const [mostrarNovo, setMostrarNovo] = useState(false);
  const [mostrarProvento, setMostrarProvento] = useState(false);
  const [provento, setProvento] = useState({ valor: '', origem: '', observacao: '' });
  const ordemRef = useRef(null);
  const radarDoMes = data.radarDoMes;

  // "Levar para a Lista de Compras": pré-seleciona na Ordem Pronta do Dia (calcularOrdemEquilibrada, sem conta nova).
  const levarParaLista = (tickers) => {
    actions.onFiltrar?.('todos');
    setSelecionados(new Set(tickers));
    ordemRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };
  // "Definir teto": abre a edição de ativo que já existe; ticker fora da carteira abre o "Novo Ativo".
  const definirTeto = (ticker) => {
    const ativo = (radarDoMes?.ativos || []).find((item) => item.ticker === ticker);
    if (ativo) {
      setEditando({ ...ativo });
      return;
    }
    setForm({ ...VAZIO, ticker });
    setMostrarNovo(true);
  };

  const ordenados = useMemo(
    () => [...ativos].sort((a, b) => (
      ordem === 'dy' ? (b.dyAnual || 0) - (a.dyAnual || 0)
        : ordem === 'peso' ? (a.pesoClasse || 0) - (b.pesoClasse || 0)
          : (b.score || 0) - (a.score || 0)
    )),
    [ativos, ordem]
  );
  const escolhidos = useMemo(
    () => ativos.filter((a) => selecionados.has(a.ticker) && (modoExtremo || nivelAtual >= (NIVEL_MINIMO_TIPO[a.tipo] || 1))),
    [ativos, selecionados, modoExtremo, nivelAtual]
  );
  const plano = useMemo(
    () => actions.calcularOrdemEquilibrada?.(escolhidos, valorOrcamento) || { lista: [], totalInvestido: 0, trocoRestante: valorOrcamento },
    [actions, escolhidos, valorOrcamento]
  );

  const alternar = (ticker) => setSelecionados((atual) => {
    const proximo = new Set(atual);
    if (proximo.has(ticker)) proximo.delete(ticker);
    else proximo.add(ticker);
    return proximo;
  });
  const salvarNovo = (event) => {
    event.preventDefault();
    if (actions.onSalvarAtivo?.(form)) {
      setForm(VAZIO);
      setMostrarNovo(false);
    }
  };
  const salvarEdicao = (event) => {
    event.preventDefault();
    actions.onSalvarAtivo?.(editando);
    setEditando(null);
  };
  const salvarProvento = (event) => {
    event.preventDefault();
    const valor = Number(String(provento.valor).replace(',', '.'));
    if (valor > 0 && actions.onRegistrarProvento?.({ valor, origem: provento.origem || 'Radar B3', observacao: provento.observacao })) {
      setProvento({ valor: '', origem: '', observacao: '' });
      setMostrarProvento(false);
    }
  };
  const analise = (a) => {
    const preco = Number(a.preco) || 0;
    const dividendoPorCota = preco * (Number(a.dyAnual) || 0) / 100 / 12;
    const numeroMagico = dividendoPorCota > 0 ? Math.ceil(preco / dividendoPorCota) : null;
    return { dividendoPorCota, numeroMagico, progresso: numeroMagico ? Math.min(100, (Number(a.cotas) || 0) / numeroMagico * 100) : 0 };
  };
  const campo = (nome, rotulo) => (
    <label className="block text-xs text-slate-400">
      {rotulo}
      <input
        type="number"
        step="0.01"
        value={editando?.[nome] ?? ''}
        onChange={(e) => setEditando({ ...editando, [nome]: e.target.value })}
        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
      />
    </label>
  );

  return (
    <>
      {radarDoMes && (
        <div className="mb-4">
          <RadarDoMes
            dados={radarDoMes.dados}
            ativos={radarDoMes.ativos}
            classesAlocacao={radarDoMes.classesAlocacao}
            mes={radarDoMes.mes}
            ocultarSaldos={ocultar}
            onConfirmar={actions.onConfirmarRadar}
            onSalvarConfig={actions.onSalvarRadarConfig}
            onLevarParaLista={levarParaLista}
            onDefinirTeto={definirTeto}
          />
        </div>
      )}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-white"><Sparkles className="h-5 w-5 text-emerald-400" />Radar B3 Inteligente</h3>
            <p className="mt-1 text-xs text-slate-400">Cotações, carteira e metas em um só lugar.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setMostrarProvento((v) => !v)} className="flex cursor-pointer items-center gap-1 rounded-xl bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950"><Plus className="h-4 w-4" /> Provento</button>
            <button type="button" onClick={() => setMostrarNovo((v) => !v)} className="flex cursor-pointer items-center gap-1 rounded-xl bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950"><Plus className="h-4 w-4" /> Novo Ativo</button>
            <button type="button" onClick={actions.onAbrirToken} className="flex cursor-pointer items-center gap-1 rounded-xl bg-slate-800 px-3 py-2 text-xs text-white"><KeyRound className="h-4 w-4 text-amber-400" />{data.brapiToken ? 'Token B3 Ativo' : 'Ativar Cotações'}</button>
            <button type="button" onClick={actions.onAtualizarCotacoes} disabled={data.carregandoB3} className="flex cursor-pointer items-center gap-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-50"><RefreshCw className="h-4 w-4" />Atualizar Preços</button>
          </div>
        </div>
      </div>

      {mostrarProvento && (
        <form onSubmit={salvarProvento} className="mt-4 grid grid-cols-1 gap-2 rounded-2xl border border-amber-500/30 bg-slate-900 p-4 md:grid-cols-4">
          <label className="text-xs text-slate-400">Valor (R$)<input required type="number" min="0.01" step="0.01" value={provento.valor} onChange={(e) => setProvento({ ...provento, valor: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" /></label>
          <label className="text-xs text-slate-400">Ativo/Origem<input required value={provento.origem} onChange={(e) => setProvento({ ...provento, origem: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" /></label>
          <label className="text-xs text-slate-400">Observação<input value={provento.observacao} onChange={(e) => setProvento({ ...provento, observacao: e.target.value })} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" /></label>
          <button type="submit" className="cursor-pointer self-end rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950">Registrar provento</button>
        </form>
      )}

      {mostrarNovo && (
        <form onSubmit={salvarNovo} className="mt-4 grid grid-cols-2 gap-2 rounded-2xl border border-sky-500/30 bg-slate-900 p-4 md:grid-cols-4">
          {['ticker', 'setor', 'preco', 'teto', 'dyAnual'].map((nome) => (
            <input key={nome} required={nome === 'ticker' || nome === 'preco'} placeholder={nome} value={form[nome]} onChange={(e) => setForm({ ...form, [nome]: e.target.value })} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
          ))}
          <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
            <option value="fiis">FII</option>
            <option value="acoes">Ação</option>
            <option value="exterior">ETF Exterior</option>
          </select>
          <button type="submit" className="cursor-pointer rounded-lg bg-sky-500 px-3 py-2 text-xs font-bold text-slate-950">Salvar ativo</button>
        </form>
      )}

      <section ref={ordemRef} className="mt-4 scroll-mt-24 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-white">⚡ Ordem Pronta do Dia</h3>
            <p className="text-xs text-slate-400">Menor saldo primeiro; empate prioriza a maior cota.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              inputMode="decimal"
              aria-label="Orçamento do dia no Radar B3"
              value={orcamento}
              onChange={(e) => setOrcamentoDigitado(mascaraMoedaDigitacao(e.target.value))}
              className="w-36 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-right text-xs text-white"
            />
            <button type="button" onClick={() => setOrcamentoDigitado(null)} className="cursor-pointer rounded-lg border border-amber-400 px-3 py-2 text-xs font-bold text-amber-200">Usar Aporte do Dia</button>
            <button type="button" onClick={() => actions.onExecutarCompras?.(plano.lista)} disabled={!plano.lista.some((i) => i.cotasComprar > 0)} className="cursor-pointer rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950 disabled:opacity-40">Registrar compras</button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {ativos.filter((a) => a.tipo !== 'tesouro').map((a) => {
            const bloq = estaBloqueado(a.tipo);
            return (
              <label key={a.ticker} className={`flex items-center gap-1 rounded bg-slate-950 px-2 py-1 text-xs ${bloq ? 'cursor-not-allowed text-slate-600 opacity-60' : 'cursor-pointer text-slate-300'}`}>
                <input type="checkbox" disabled={bloq} checked={!bloq && selecionados.has(a.ticker)} onChange={() => !bloq && alternar(a.ticker)} />
                {a.ticker}{bloq ? ' 🔒' : ''}
              </label>
            );
          })}
        </div>
        <div className="mt-3 text-xs text-slate-300">
          {plano.lista.filter((i) => i.cotasComprar > 0).map((i) => <p key={i.ticker}>{i.ticker}: <b>{i.cotasComprar} cotas</b> • {mostrar(i.totalGasto)}</p>)}
          <p className="font-bold text-amber-300">Total: {mostrar(plano.totalInvestido)} • Sobra: {mostrar(plano.trocoRestante)}</p>
        </div>
      </section>

      <div className="mt-4 flex flex-wrap gap-2">
        {FILTROS.map((f) => (
          <button key={f.id} type="button" onClick={() => actions.onFiltrar?.(f.id)} className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold ${data.filtroRadar === f.id ? 'bg-emerald-500 text-slate-950' : 'border border-slate-800 bg-slate-900 text-slate-300'}`}>{f.label}</button>
        ))}
        <select value={ordem} onChange={(e) => setOrdem(e.target.value)} className="rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-300">
          <option value="melhor">Melhor Oportunidade</option>
          <option value="peso">Menor Peso</option>
          <option value="dy">Maior DY</option>
        </select>
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {ordenados.map((a) => {
          const x = analise(a);
          const bloq = estaBloqueado(a.tipo);
          return (
            <article key={a.ticker} className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
              <div>
                <div className="flex justify-between">
                  <div>
                    <b className="text-lg text-white">{a.ticker}</b>
                    <span className="ml-2 rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">{a.setor}</span>
                    <p className="text-2xl font-bold text-white">{mostrar(a.preco)}</p>
                    {etiquetaPrecoFechamento(a) && <p className="text-[11px] text-slate-400">{etiquetaPrecoFechamento(a)}</p>}
                  </div>
                  <span className="text-xs font-bold text-amber-300">{a.score}/100</span>
                </div>
                {a.veredito && <span className="mt-2 inline-block rounded-full px-2 py-1 text-[10px] font-bold" style={{ color: a.veredito.cor }}>{a.veredito.label}</span>}
                {bloq && <p className="mt-2 text-[11px] text-slate-500">🔒 Bloqueada no Nível Atual</p>}
                <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-400">
                  <span className="rounded bg-slate-950 p-2">Margem vs. Teto <b className="text-emerald-300">{formatarPercentualBR(a.margemSeguranca)}</b></span>
                  <span className="rounded bg-slate-950 p-2">DY <b className="text-emerald-300">{formatarPercentualBR(a.dyAnual)}</b></span>
                  <span className="rounded bg-slate-950 p-2">Teto <b className="text-white">{mostrar(a.teto)}</b></span>
                  <span className="rounded bg-slate-950 p-2">PM <b className="text-sky-300">{a.pm > 0 ? mostrar(a.pm) : '—'}</b></span>
                  {a.tipo === 'fiis' && a.pvp != null && <span className="rounded bg-slate-950 p-2">P/VP <b className="text-white">{Number(a.pvp).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}</b></span>}
                  {a.pm > 0 && <span className="rounded bg-slate-950 p-2">YoC <b className="text-white">{formatarPercentualBR(a.yieldOnCost || 0)}</b></span>}
                </div>
                <p className="mt-3 text-xs text-slate-400">{a.cotas || 0} cotas • Dividendo mensal/cota {mostrar(x.dividendoPorCota)}</p>
                <div className="mt-2">
                  <div className="flex justify-between text-[10px] text-slate-500">
                    <span>Número Mágico</span>
                    <span>{x.numeroMagico ? `${a.cotas || 0} / ${x.numeroMagico} cotas` : '—'}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-800">
                    <div className="h-full rounded-full bg-gradient-to-r from-violet-500 to-amber-400" style={{ width: `${x.progresso}%` }} />
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={bloq}
                  onClick={() => !bloq && alternar(a.ticker)}
                  className={`rounded-lg py-2 text-xs font-bold ${bloq ? 'cursor-not-allowed bg-slate-800 text-slate-500' : 'cursor-pointer bg-amber-400 text-slate-950'}`}
                >
                  {bloq ? 'Bloqueado' : selecionados.has(a.ticker) ? '✓ Na lista' : 'Pôr na lista'}
                </button>
                <button type="button" onClick={() => setEditando({ ...a })} className="cursor-pointer rounded-lg bg-slate-800 py-2 text-white"><Edit3 className="mx-auto h-4 w-4" /></button>
                <a href={a.linkInvestidor10} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-slate-800 py-2 text-center text-white"><ExternalLink className="mx-auto h-4 w-4" /></a>
              </div>
            </article>
          );
        })}
      </div>

      {editando && (
        <form onSubmit={salvarEdicao} className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-slate-700 bg-slate-900 p-5">
            <h3 className="font-bold text-white">Editar {editando.ticker}</h3>
            {campo('teto', 'Preço Teto (R$)')}
            {campo('dyAnual', 'DY Anual (%)')}
            {campo('vp', 'Valor Patrimonial / VP (R$)')}
            {campo('cotas', 'Cotas')}
            {campo('pm', 'Preço Médio / PM (R$)')}
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setEditando({ ...editando, teto: arredondarBRL(Number(editando.preco) * (Number(editando.dyAnual) / 100) / 0.06) })} className="cursor-pointer rounded-lg border border-amber-400 px-3 py-2 text-xs text-amber-200">Calcular Teto Bazin (6%)</button>
              {editando.tipo === 'fiis' && Number(editando.vp) > 0 && <button type="button" onClick={() => setEditando({ ...editando, teto: arredondarBRL(Number(editando.vp)) })} className="cursor-pointer rounded-lg border border-sky-400 px-3 py-2 text-xs text-sky-200">Usar VP como Teto</button>}
            </div>
            <div className="flex gap-2">
              <button type="submit" className="flex-1 cursor-pointer rounded-lg bg-emerald-500 py-2 font-bold text-slate-950">Salvar</button>
              <button type="button" onClick={() => setEditando(null)} className="flex-1 cursor-pointer rounded-lg bg-slate-800 py-2 text-white">Cancelar</button>
            </div>
          </div>
        </form>
      )}
    </>
  );
}