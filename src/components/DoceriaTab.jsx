import { useState } from 'react';
import { Plus, Trash2, Wallet } from 'lucide-react';
import { formatBRL } from '../utils/simulacao';

const mesAtualISO = () => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
};

export default function DoceriaTab({ dados, onAbrirLancamento, onRemoverMovimento, onRetirada }) {
  const [mesSelecionado, setMesSelecionado] = useState(mesAtualISO);
  const [valorRetirada, setValorRetirada] = useState('');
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
  const retiradaNumerica = Number(valorRetirada);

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
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
          <p className="text-xs font-medium text-amber-400">Cofrinho PicPay • 110% CDI</p>
          <p className="mt-1 text-3xl font-bold text-white">{formatBRL(saldoDoceria)}</p>
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-amber-400"
              style={{ width: `${Math.min(100, (saldoDoceria / (dados.doceriaTeto || 1)) * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-400">
            <span>Livre: {formatBRL(dados.doceriaTeto - saldoDoceria)}</span>
            <span>Teto: {formatBRL(dados.doceriaTeto)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div>
            <p className="text-xs text-slate-400">Fundo Obra / Casa</p>
            <p className="mt-0.5 text-xl font-bold text-white">{formatBRL(dados.fundoObra)}</p>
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
                {percentual}% ({formatBRL(saldoDoceria * percentual / 100)})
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
      </div>

      <div className="space-y-6 lg:col-span-2">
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
              <p className="mt-1 text-base font-bold text-emerald-300">{formatBRL(faturamento)}</p>
            </div>
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Custos/Insumos (Saídas)</p>
              <p className="mt-1 text-base font-bold text-rose-300">{formatBRL(custos)}</p>
            </div>
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Lucro Líquido (R$)</p>
              <p className={`mt-1 text-base font-bold ${lucroLiquido >= 0 ? 'text-sky-300' : 'text-rose-300'}`}>
                {formatBRL(lucroLiquido)}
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
