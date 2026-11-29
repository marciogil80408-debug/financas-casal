import { ExternalLink, KeyRound, RefreshCw, ShoppingCart, Sparkles } from 'lucide-react';
import { formatBRL } from '../utils/simulacao';

export default function RadarB3Tab({ data, actions }) {
  const {
    ativosFiltrados,
    brapiToken,
    carregandoB3,
    erroB3,
    filtroRadar,
    resumoCarteiraB3,
  } = data;
  const {
    onAbrirToken,
    onAtualizarCotacoes,
    onConfigurarToken,
    onFiltrar,
    onComprarAtivo,
  } = actions;

  return (
    <>
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-400" />
            Radar Inteligente B3 — O que vale a pena comprar hoje
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            Registre suas compras direto no ativo para recalcular automaticamente o Preço Médio (PM) e o Patrimônio Total.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onAbrirToken}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-amber-400" />
            {brapiToken ? 'Token B3 Ativo' : 'Ativar Cotações Ao Vivo (Grátis)'}
          </button>
          <button
            onClick={onAtualizarCotacoes}
            disabled={carregandoB3}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${carregandoB3 ? 'animate-spin' : ''}`} />
            {carregandoB3 ? 'Buscando B3...' : 'Atualizar Preços'}
          </button>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Patrimônio em B3</p>
          <p className="mt-1 text-base font-bold text-emerald-300">{formatBRL(resumoCarteiraB3.patrimonioB3)}</p>
        </div>
        <div className="rounded-xl border border-slate-700 bg-slate-900/80 p-3.5">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Custo Total (PM)</p>
          <p className="mt-1 text-base font-bold text-white">{formatBRL(resumoCarteiraB3.custoTotalPM)}</p>
        </div>
        <div className={`rounded-xl border p-3.5 ${resumoCarteiraB3.resultadoReais >= 0 ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-rose-500/20 bg-rose-500/5'}`}>
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Resultado</p>
          <p className={`mt-1 text-base font-bold ${resumoCarteiraB3.resultadoReais >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {formatBRL(resumoCarteiraB3.resultadoReais)}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-400">
            {resumoCarteiraB3.resultadoPercent >= 0 ? '+' : ''}
            {resumoCarteiraB3.resultadoPercent.toFixed(2)}% sobre posições com PM
          </p>
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Renda Passiva Estimada/mês</p>
          <p className="mt-1 text-base font-bold text-amber-300">{formatBRL(resumoCarteiraB3.rendaPassivaMensal)}</p>
        </div>
        <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3.5">
          <p className="text-[10px] uppercase tracking-wide text-slate-400">Estimativa Anual</p>
          <p className="mt-1 text-base font-bold text-sky-300">{formatBRL(resumoCarteiraB3.rendaPassivaAnual)}</p>
        </div>
      </section>

      {erroB3 && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs rounded-xl px-4 py-3 flex justify-between items-center">
          <span>{erroB3}</span>
          <button onClick={onConfigurarToken} className="underline font-bold cursor-pointer">Configurar agora</button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { id: 'todos', label: 'Todos os Ativos' },
          { id: 'fiis', label: 'Fundos Imobiliários (25%)' },
          { id: 'acoes', label: 'Ações Perenes (15%)' },
        ].map((filtro) => (
          <button
            key={filtro.id}
            onClick={() => onFiltrar(filtro.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              filtroRadar === filtro.id
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-700'
            }`}
          >
            {filtro.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {ativosFiltrados.map((ativo) => (
          <div key={ativo.ticker} className="bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-5 flex flex-col justify-between gap-4 transition">
            <div>
              <div className="flex justify-between items-start">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-bold text-white">{ativo.ticker}</span>
                    <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300">{ativo.setor}</span>
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-bold text-white">{formatBRL(ativo.preco)}</span>
                    <span className={`text-xs font-semibold ${ativo.variacao >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                      {ativo.variacao >= 0 ? '+' : ''}{ativo.variacao.toFixed(2)}%
                    </span>
                  </div>
                </div>
                <span className={`text-[10px] px-2.5 py-1 rounded-full border font-bold ${ativo.veredito.cor}`}>
                  {ativo.veredito.label}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-4 text-center sm:grid-cols-4">
                <div className="bg-slate-950/70 rounded-xl p-2 border border-slate-800/80">
                  <p className="text-[10px] text-slate-400">{ativo.tipo === 'fiis' ? 'P/VP' : 'Preço Teto'}</p>
                  <p className="text-xs font-bold text-white mt-0.5">
                    {ativo.tipo === 'fiis' && ativo.pvp ? ativo.pvp.toFixed(2) : formatBRL(ativo.teto)}
                  </p>
                </div>
                <div className="bg-slate-950/70 rounded-xl p-2 border border-slate-800/80">
                  <p className="text-[10px] text-slate-400">DY (12m)</p>
                  <p className="text-xs font-bold text-emerald-400 mt-0.5">{ativo.dyAnual}%</p>
                </div>
                <div className="bg-slate-950/70 rounded-xl p-2 border border-slate-800/80">
                  <p className="text-[10px] text-slate-400">Nota Radar</p>
                  <p className="text-xs font-bold text-amber-400 mt-0.5">{ativo.score}/100</p>
                </div>
                <div className="bg-slate-950/70 rounded-xl p-2 border border-slate-800/80">
                  <p className="text-[10px] text-slate-400">Margem de Segurança (%)</p>
                  <p className={`text-xs font-bold mt-0.5 ${ativo.margemSeguranca >= 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {ativo.margemSeguranca >= 0 ? '+' : ''}{ativo.margemSeguranca.toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="mt-3 space-y-1 text-xs text-slate-400">
                {ativo.pm > 0 && (
                  <p>
                    Yield on Cost (YoC):{' '}
                    <span className="font-semibold text-sky-300">{ativo.yieldOnCost.toFixed(2)}%</span>
                  </p>
                )}
                {ativo.cotas > 0 ? (
                  <>
                    <p>
                      Carteira: <span className="text-white font-medium">{ativo.cotas} cotas</span> • PM {formatBRL(ativo.pm)} ({formatBRL(ativo.valorPosicao)})
                      {ativo.abaixoDoPM && <span className="text-emerald-400 font-semibold"> • Abaixa PM!</span>}
                    </p>
                    <p>
                      Dividendo mensal estimado:{' '}
                      <span className="font-semibold text-emerald-300">{formatBRL(ativo.dividendoMensalEstimado)}</span>
                    </p>
                  </>
                ) : (
                  <p>Carteira: <span className="text-slate-500">Sem posição ainda</span></p>
                )}
                <p>
                  Aporte do mês compra: <span className="text-white font-semibold">~{ativo.cotasComAporte} cotas</span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onComprarAtivo(ativo)}
                className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <ShoppingCart className="w-3.5 h-3.5" /> + Comprar
              </button>
              <a
                href={ativo.linkInvestidor10}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
              >
                Investidor10 <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
