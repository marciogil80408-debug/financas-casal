// MODAL: REGISTRAR COMPRA NO RADAR B3 (COM RECÁLCULO DE PM) OU TESOURO
import { CheckCircle2, X } from 'lucide-react';
import { formatBRL } from '../../utils/simulacao';

export default function ModalAporte({
  ativos, confirmarAporteOuCompra, setModalAporte, modoAporte, setModoAporte, tickerCompra, setTickerCompra,
  qtdCompra, setQtdCompra, precoCompra, setPrecoCompra, previaCompra, valorInput, setValorInput,
}) {
  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
      <form onSubmit={confirmarAporteOuCompra} className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-white">Registrar Aporte / Compra</h3>
          <button type="button" onClick={() => setModalAporte(false)}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setModoAporte('ativo')}
            className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer transition ${modoAporte === 'ativo' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
          >
            Ativo B3 (Cotas + PM)
          </button>
          <button
            type="button"
            onClick={() => setModoAporte('tesouro')}
            className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer transition ${modoAporte === 'tesouro' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
          >
            Tesouro Renda+ (R$)
          </button>
        </div>

        {modoAporte === 'ativo' ? (
          <>
            <div className="space-y-1.5">
              <label className="text-xs text-slate-400">Escolha o Ativo</label>
              <select
                value={tickerCompra}
                onChange={(e) => {
                  const novoTicker = e.target.value;
                  setTickerCompra(novoTicker);
                  const encontrado = ativos.find((x) => x.ticker === novoTicker);
                  if (encontrado) setPrecoCompra(encontrado.preco.toFixed(2));
                }}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-white text-sm outline-none focus:border-emerald-500"
              >
                {ativos.map((a) => (
                  <option key={a.ticker} value={a.ticker}>
                    {a.ticker} ({a.setor}) • Atual: {a.cotas} cotas
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Qtd. de Cotas</label>
                <input
                  type="number" min="1" step="1" required placeholder="Ex: 20"
                  value={qtdCompra} onChange={(e) => setQtdCompra(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-white outline-none focus:border-emerald-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs text-slate-400">Preço Pago (R$)</label>
                <input
                  type="number" min="0.01" step="0.01" required placeholder="Ex: 7.95"
                  value={precoCompra} onChange={(e) => setPrecoCompra(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {previaCompra && (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-300">Total desta compra:</span>
                  <span className="font-bold text-white">{formatBRL(previaCompra.totalCompra)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Nova posição:</span>
                  <span className="font-bold text-emerald-400">{previaCompra.novasCotas} cotas</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-300">Novo Preço Médio (PM):</span>
                  <span className="font-bold text-amber-400">{formatBRL(previaCompra.novoPM)}</span>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="space-y-2">
            <p className="text-xs text-slate-400">Informe o valor aplicado no Tesouro Renda+ ou IPCA+ para somar ao seu Patrimônio Total:</p>
            <input
              type="number" step="0.01" required placeholder="Valor aplicado (ex: 1275.00)"
              value={valorInput} onChange={(e) => setValorInput(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
            />
          </div>
        )}

        <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center justify-center gap-2 cursor-pointer">
          <CheckCircle2 className="w-4 h-4" /> Confirmar e Atualizar Carteira
        </button>
      </form>
    </div>
  );
}
