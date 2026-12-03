// MENU LATERAL (COMPUTADOR - TELA CHEIA)
import { Cloud } from 'lucide-react';
import { formatBRL } from '../../utils/simulacao';
import { MENU_ITENS } from '../menu';

export default function MenuLateral({ aba, setAba, firebaseConectado, ocultarSaldos, patrimonioPessoal, dados }) {
  return (
    <aside className="hidden lg:flex flex-col w-64 bg-[#0B1221] border-r border-slate-800/80 p-5 shrink-0 sticky top-0 h-screen">
      <div className="flex items-center gap-3 pb-6 border-b border-slate-800/80">
        <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold">
          MJ
        </div>
        <div>
          <h1 className="text-base font-bold text-white leading-tight">Márcio & Joélia</h1>
          <p className="text-xs text-slate-400">Banco de Negócios & Finanças</p>
        </div>
      </div>

      <nav className="flex-1 py-6 space-y-2">
        {MENU_ITENS.map((item) => {
          const Icon = item.icon;
          const ativo = aba === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setAba(item.id)}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition cursor-pointer ${
                ativo
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                  : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
              }`}
            >
              <Icon className="w-5 h-5" />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-1.5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] text-slate-400 uppercase tracking-wider">Patrimônio Pessoal</p>
          <Cloud className={`w-3.5 h-3.5 ${firebaseConectado ? 'text-emerald-400' : 'text-amber-400'}`} />
        </div>
        <p className="text-lg font-bold text-emerald-400">{ocultarSaldos ? 'R$ •••••' : formatBRL(patrimonioPessoal)}</p>
        <p className="mt-1 border-t border-slate-800 pt-1 text-[11px] text-slate-500">JM Docinhos: {ocultarSaldos ? 'R$ •••••' : formatBRL(dados.doceriaSaldo)}</p>
      </div>
    </aside>
  );
}
