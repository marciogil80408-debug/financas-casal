import { ArrowRightLeft, RotateCcw } from 'lucide-react';
import { formatBRL } from '../utils/simulacao';

export default function CartoesTab({ dados, onZerarFaturas, onAbrirAcerto, onSelecionarCartao }) {
  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-3">
        <p className="text-sm text-slate-400">Clique em qualquer cartão para lançar um novo gasto.</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={onZerarFaturas}
            className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs flex items-center gap-2 transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Zerar Faturas (Novo Mês)
          </button>
          <button
            onClick={onAbrirAcerto}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-2 transition shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            <ArrowRightLeft className="w-4 h-4" /> Acerto Interno JM Docinhos
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {dados.cartoes.map((cartao) => (
          <div
            key={cartao.id}
            onClick={() => onSelecionarCartao(cartao)}
            className="cursor-pointer bg-slate-900/80 border border-slate-800 hover:border-emerald-500/50 rounded-2xl p-5 transition"
          >
            <div className="flex justify-between items-center mb-2">
              <span className="font-semibold text-base text-white">{cartao.nome}</span>
              <span className="text-xs px-3 py-1 rounded-full bg-slate-800 text-amber-300 border border-slate-700">
                {cartao.tag}
              </span>
            </div>
            <div className="flex justify-between items-baseline mt-3">
              <p className="text-3xl font-bold text-white">{formatBRL(cartao.gasto)}</p>
              <p className="text-xs text-slate-400">Meta: {formatBRL(cartao.meta)}</p>
            </div>
            <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden mt-3">
              <div
                className={`h-full bg-gradient-to-r ${cartao.cor} rounded-full transition-all`}
                style={{ width: `${Math.min(100, (cartao.gasto / cartao.meta) * 100)}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
