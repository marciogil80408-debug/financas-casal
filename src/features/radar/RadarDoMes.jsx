// Card "Radar do mês" (Fase 4): checklist da estratégia + avaliação pela regra do casal (teto e meta do nível).
// Toda a lógica e os textos vêm do view-model puro (motor/viewModel.js). Sem gráfico: HTML/Tailwind.
import { useMemo, useState } from 'react';
import { AlertTriangle, BellRing, CalendarClock, CheckCircle2, CircleSlash, ExternalLink, PlayCircle, Plus, ShoppingCart, Sliders, Target } from 'lucide-react';
import { montarViewModelRadar } from './motor/viewModel';
import { normalizarTickerDigitado } from './motor/tickers';

const ICONES_STATUS = {
  aguardando_video: CalendarClock,
  pendente_confirmacao: BellRing,
  confirmado: CheckCircle2,
  sem_video: CircleSlash,
};

export default function RadarDoMes({
  dados, ativos, classesAlocacao, mes, ocultarSaldos,
  onConfirmar, onSalvarConfig, onLevarParaLista, onDefinirTeto,
}) {
  const base = useMemo(
    () => montarViewModelRadar(dados, { ativos, classesAlocacao, mes, ocultarSaldos }),
    [dados, ativos, classesAlocacao, mes, ocultarSaldos]
  );
  const assinaturaBase = `${mes}|${base.tickersDetectados.join(',')}|${base.tickersConfirmados.join(',')}`;
  const [assinatura, setAssinatura] = useState(assinaturaBase);
  const [adicionados, setAdicionados] = useState([]);
  const [marcados, setMarcados] = useState(() => new Set(base.tickersIniciais));
  // O job (ou o outro celular) mudou os tickers do mês: recomeça a seleção (ajuste no render, sem efeito).
  if (assinatura !== assinaturaBase) {
    setAssinatura(assinaturaBase);
    setAdicionados([]);
    setMarcados(new Set(base.tickersIniciais));
  }
  const [digitado, setDigitado] = useState('');
  const [erroTicker, setErroTicker] = useState('');
  const [mensagem, setMensagem] = useState('');
  const [ajustesAbertos, setAjustesAbertos] = useState(false);
  const [formAjustes, setFormAjustes] = useState(null);
  const [erroAjustes, setErroAjustes] = useState('');

  const listados = useMemo(
    () => [...new Set([...base.tickersDetectados, ...base.tickersConfirmados, ...adicionados])],
    [base.tickersDetectados, base.tickersConfirmados, adicionados]
  );
  const selecionados = useMemo(() => listados.filter((ticker) => marcados.has(ticker)), [listados, marcados]);
  const vm = useMemo(
    () => montarViewModelRadar(dados, { ativos, classesAlocacao, mes, ocultarSaldos, tickers: selecionados }),
    [dados, ativos, classesAlocacao, mes, ocultarSaldos, selecionados]
  );
  const IconeStatus = ICONES_STATUS[vm.status.codigo] || CalendarClock;

  const alternar = (ticker) => setMarcados((atual) => {
    const proximo = new Set(atual);
    if (proximo.has(ticker)) proximo.delete(ticker);
    else proximo.add(ticker);
    return proximo;
  });
  const adicionar = (event) => {
    event.preventDefault();
    const ticker = normalizarTickerDigitado(digitado);
    if (!ticker) {
      setErroTicker('Ticker inválido. Use 4 letras + 3, 4, 5, 6 ou 11 (ex.: ABCD11).');
      return;
    }
    setErroTicker('');
    setDigitado('');
    setAdicionados((atual) => (atual.includes(ticker) ? atual : [...atual, ticker]));
    setMarcados((atual) => new Set([...atual, ticker]));
  };
  const confirmar = () => {
    if (!selecionados.length) return;
    setMensagem(onConfirmar?.(selecionados) ? 'Ativos do mês confirmados.' : 'Não foi possível confirmar agora.');
  };
  const abrirAjustes = () => {
    setFormAjustes({
      canalYoutubeId: vm.config.canalYoutubeId,
      margem: String(Math.round(vm.config.margemAbaixoDoTeto * 1000) / 10).replace('.', ','),
      ativo: vm.config.ativo,
    });
    setErroAjustes('');
    setAjustesAbertos(true);
  };
  const salvarAjustes = (event) => {
    event.preventDefault();
    const margem = Number(String(formAjustes.margem).replace(',', '.'));
    if (!Number.isFinite(margem) || margem < 0 || margem > 90) {
      setErroAjustes('Margem inválida: informe um percentual entre 0 e 90.');
      return;
    }
    const erro = onSalvarConfig?.({ canalYoutubeId: formAjustes.canalYoutubeId.trim(), margemAbaixoDoTeto: margem / 100, ativo: formAjustes.ativo });
    if (erro) {
      setErroAjustes(erro);
      return;
    }
    setAjustesAbertos(false);
  };

  return (
    <section aria-labelledby="radar-do-mes-titulo" className="rounded-2xl border border-emerald-500/30 bg-[#0B1220] p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="radar-do-mes-titulo" className="flex items-center gap-2 text-base font-bold text-white"><Target className="h-5 w-5 shrink-0 text-emerald-400" />{vm.titulo}</h3>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-slate-200"><IconeStatus className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />{vm.status.texto}</p>
          {vm.ultimaVerificacao && <p className="mt-1 text-[11px] text-slate-400">{vm.ultimaVerificacao}</p>}
        </div>
        <button type="button" onClick={() => (ajustesAbertos ? setAjustesAbertos(false) : abrirAjustes())} aria-expanded={ajustesAbertos} className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-slate-700 px-3 text-xs font-semibold text-slate-200 hover:border-emerald-500/50"><Sliders className="h-4 w-4" />Ajustes do Radar</button>
      </header>

      {ajustesAbertos && formAjustes && (
        <form onSubmit={salvarAjustes} className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-700 bg-slate-950/60 p-3 sm:grid-cols-3">
          <label className="text-xs text-slate-300">Canal do YouTube (id UC…)
            <input value={formAjustes.canalYoutubeId} onChange={(e) => setFormAjustes({ ...formAjustes, canalYoutubeId: e.target.value })} placeholder="UC…" autoComplete="off" spellCheck="false" className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
          </label>
          <label className="text-xs text-slate-300">Margem abaixo do teto (%)
            <input value={formAjustes.margem} inputMode="decimal" onChange={(e) => setFormAjustes({ ...formAjustes, margem: e.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white" />
          </label>
          <label className="flex min-h-11 items-center gap-2 self-end text-xs text-slate-300">
            <input type="checkbox" checked={formAjustes.ativo} onChange={(e) => setFormAjustes({ ...formAjustes, ativo: e.target.checked })} className="h-5 w-5" />
            Radar ativo
          </label>
          {erroAjustes && <p role="alert" className="text-xs text-rose-300 sm:col-span-3">{erroAjustes}</p>}
          <button type="submit" className="min-h-11 cursor-pointer rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 sm:col-span-3 sm:justify-self-start">Salvar ajustes</button>
        </form>
      )}

      {vm.avisos.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-100">
          {vm.avisos.map((aviso) => <li key={aviso} className="flex gap-1.5"><AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />{aviso}</li>)}
        </ul>
      )}

      {vm.videos.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold text-slate-300">Vídeos detectados</p>
          <ul className="mt-2 space-y-2">
            {vm.videos.map((video) => (
              <li key={video.videoId || video.titulo} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
                <PlayCircle className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                {video.url
                  ? <a href={video.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-emerald-200 underline-offset-2 hover:underline">{video.titulo}<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only"> (abre o YouTube em nova aba)</span></a>
                  : <span className="font-semibold text-white">{video.titulo}</span>}
                {video.data && <span className="text-slate-400">· {video.data}</span>}
                {video.tickers.length > 0 && <span className="text-slate-400">· {video.tickers.join(', ')}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <p className="text-xs font-semibold text-slate-300">Ativos do mês</p>
        {listados.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-2">
            {listados.map((ticker) => (
              <label key={ticker} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 text-xs font-semibold text-white">
                <input type="checkbox" checked={marcados.has(ticker)} onChange={() => alternar(ticker)} className="h-5 w-5" />
                {ticker}
              </label>
            ))}
          </div>
        ) : <p className="mt-1 text-xs text-slate-400">{vm.resumoChecklist}</p>}
        <form onSubmit={adicionar} className="mt-3 flex flex-wrap items-start gap-2">
          <label className="sr-only" htmlFor="radar-adicionar-ticker">Adicionar ticker</label>
          <input id="radar-adicionar-ticker" value={digitado} onChange={(e) => setDigitado(e.target.value.toUpperCase())} placeholder="Adicionar ticker" maxLength={8} autoComplete="off" spellCheck="false" className="min-h-11 w-40 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm uppercase text-white" />
          <button type="submit" className="flex min-h-11 cursor-pointer items-center gap-1 rounded-xl bg-slate-800 px-3 text-xs font-semibold text-white"><Plus className="h-4 w-4" />Adicionar</button>
          <button type="button" onClick={confirmar} disabled={!selecionados.length} className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-40"><CheckCircle2 className="h-4 w-4" />Confirmar ativos do mês</button>
        </form>
        {erroTicker && <p role="alert" className="mt-1 text-xs text-rose-300">{erroTicker}</p>}
        {mensagem && <p role="status" className="mt-1 text-xs text-emerald-300">{mensagem}</p>}
      </div>

      {vm.linhas.length > 0 && (
        <div className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-300">Pela sua regra <span className="font-normal text-slate-400">· {vm.resumoChecklist}</span></p>
          </div>
          <div className="mt-2 overflow-x-auto rounded-xl border border-slate-800">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-[#111A2E] text-[11px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th scope="col" className="px-3 py-2">#</th>
                  <th scope="col" className="px-3 py-2">Ticker</th>
                  <th scope="col" className="px-3 py-2">Já tenho?</th>
                  <th scope="col" className="px-3 py-2">Preço</th>
                  <th scope="col" className="px-3 py-2">Teto</th>
                  <th scope="col" className="px-3 py-2">Margem</th>
                  <th scope="col" className="px-3 py-2">Pela sua regra</th>
                  <th scope="col" className="px-3 py-2">Motivo</th>
                  <th scope="col" className="px-3 py-2">Posição</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-200">
                {vm.linhas.map((linha) => (
                  <tr key={linha.ticker}>
                    <td className="px-3 py-2 text-slate-400">{linha.posicao}</td>
                    <th scope="row" className="px-3 py-2 font-bold text-white">{linha.ticker}</th>
                    <td className="px-3 py-2">{linha.jaTenhoTexto}</td>
                    <td className="px-3 py-2">
                      {linha.preco}
                      {linha.etiquetaPreco && <span className="block text-[10px] text-slate-400">{linha.etiquetaPreco}</span>}
                    </td>
                    <td className="px-3 py-2">{linha.teto}</td>
                    <td className="px-3 py-2">{linha.margem}</td>
                    <td className="px-3 py-2 font-semibold" style={{ color: linha.rotuloCor }}>
                      <span aria-hidden="true">{linha.rotuloIcone} </span>{linha.rotuloTexto}
                      {linha.podeDefinirTeto && (
                        <button type="button" onClick={() => onDefinirTeto?.(linha.ticker)} className="ml-2 min-h-11 cursor-pointer rounded-lg border border-slate-600 px-2 text-[11px] font-semibold text-slate-200 hover:border-emerald-500/50">Definir teto</button>
                      )}
                    </td>
                    <td className="px-3 py-2 text-slate-300">{linha.motivo}</td>
                    <td className="px-3 py-2">{linha.valorPosicao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button type="button" onClick={() => onLevarParaLista?.(vm.tickersParaLista)} disabled={!vm.tickersParaLista.length} className="mt-3 flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/50 px-4 text-xs font-bold text-emerald-200 hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-40"><ShoppingCart className="h-4 w-4" />Levar para a Lista de Compras</button>
        </div>
      )}

      <div className="mt-4 rounded-xl border border-slate-800 bg-[#111A2E] p-3">
        <p className="text-xs font-semibold text-slate-300">Alocação x meta do seu nível</p>
        <ul className="mt-2 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
          {vm.alocacao.linhas.map((classe) => (
            <li key={classe.id} className="rounded-lg bg-slate-950/60 p-2 text-slate-300">
              <b className="text-white">{classe.nome}</b> · atual {classe.atual} · meta {classe.meta}
              <span className={`block ${classe.abaixoDaMeta ? 'text-amber-300' : 'text-slate-400'}`}>{classe.diferenca} · {classe.total}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs font-semibold text-emerald-200">{vm.alocacao.frase}</p>
      </div>

      <p className="mt-4 border-t border-slate-800 pt-3 text-[11px] text-slate-400">{vm.rodape}</p>
    </section>
  );
}
