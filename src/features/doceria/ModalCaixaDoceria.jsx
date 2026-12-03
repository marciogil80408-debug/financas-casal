// MODAL: CAIXA JM DOCINHOS
import { X } from 'lucide-react';

export default function ModalCaixaDoceria({
  lancarMovimentoDoceria, setModalDoceria, tipoDoceria, setTipoDoceria, descInput, setDescInput, valorInput, setValorInput,
}) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <form onSubmit={lancarMovimentoDoceria} className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-white">Caixa JM Docinhos</h3>
          <button type="button" onClick={() => setModalDoceria(false)}><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={() => setTipoDoceria('entrada')} className={`py-2.5 rounded-xl text-sm font-bold cursor-pointer ${tipoDoceria === 'entrada' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>+ Entrada</button>
          <button type="button" onClick={() => setTipoDoceria('saida')} className={`py-2.5 rounded-xl text-sm font-bold cursor-pointer ${tipoDoceria === 'saida' ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-300'}`}>- Insumo/Saída</button>
        </div>
        <input
          type="text" placeholder="Descrição (ex: Encomenda Festa)"
          value={descInput} onChange={(e) => setDescInput(e.target.value)}
          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
        />
        <input
          type="number" step="0.01" required placeholder="Valor (R$)"
          value={valorInput} onChange={(e) => setValorInput(e.target.value)}
          className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
        />
        <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer">
          Salvar no Cofrinho
        </button>
      </form>
    </div>
  );
}
