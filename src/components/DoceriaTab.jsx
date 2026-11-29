import { Plus, Trash2 } from 'lucide-react';
import { formatBRL } from '../utils/simulacao';

export default function DoceriaTab({ dados, onAbrirLancamento, onRemoverMovimento }) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="space-y-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
          <p className="text-xs text-amber-400 font-medium">Cofrinho PicPay • 110% CDI</p>
          <p className="text-3xl font-bold text-white mt-1">{formatBRL(dados.doceriaSaldo)}</p>
          <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden mt-4">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 rounded-full"
              style={{ width: `${Math.min(100, (dados.doceriaSaldo / dados.doceriaTeto) * 100)}%` }}
            />
          </div>
          <div className="flex justify-between text-xs text-slate-400 mt-2">
            <span>Livre: {formatBRL(dados.doceriaTeto - dados.doceriaSaldo)}</span>
            <span>Teto: {formatBRL(dados.doceriaTeto)}</span>
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex justify-between items-center">
          <div>
            <p className="text-xs text-slate-400">Fundo Obra / Casa</p>
            <p className="text-xl font-bold text-white mt-0.5">{formatBRL(dados.fundoObra)}</p>
          </div>
          <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400">Protegido</span>
        </div>

        <button
          onClick={onAbrirLancamento}
          className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Lançar Venda ou Insumo
        </button>
      </div>

      <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="text-base font-bold text-white">Extrato JM Docinhos</h3>
          <span className="text-xs text-slate-400">{dados.movimentosDoceria.length} lançamentos</span>
        </div>
        <div className="space-y-2.5">
          {dados.movimentosDoceria.map((movimento) => (
            <div key={movimento.id} className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-4 flex justify-between items-center">
              <span className="text-sm text-slate-200">{movimento.desc}</span>
              <div className="flex items-center gap-4">
                <span className={`text-sm font-bold ${movimento.tipo === 'entrada' ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {movimento.tipo === 'entrada' ? '+' : '-'} {formatBRL(movimento.valor)}
                </span>
                <button
                  onClick={() => onRemoverMovimento(movimento)}
                  title="Excluir lançamento"
                  className="text-slate-500 hover:text-rose-400 transition cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
