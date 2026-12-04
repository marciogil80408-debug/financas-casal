// Menu Inferior Fixo (Celular)
import { MENU_ITENS } from '../menu';

export default function MenuInferior({ aba, setAba }) {
  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-[#0B1221]/95 backdrop-blur border-t border-slate-800 px-2 py-2 flex justify-around z-30">
      {MENU_ITENS.map((item) => {
        const Icon = item.icon;
        const ativo = aba === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setAba(item.id)}
            aria-current={ativo ? 'page' : undefined}
            className={`flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 py-1 rounded-xl transition ${ativo ? 'text-emerald-400' : 'text-slate-400'}`}
          >
            <Icon className="w-5 h-5" aria-hidden="true" />
            <span className="text-[10px] font-medium truncate max-w-full">{item.labelCurto || item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
