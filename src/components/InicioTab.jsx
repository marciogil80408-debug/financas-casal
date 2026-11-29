import { PiggyBank, ShieldCheck, Sparkles, Store, Wallet } from 'lucide-react';
import { formatBRL } from '../utils/simulacao';

export default function InicioTab({ dados, gastoCasaTotal, ativosAnalisados, onAbrirAba }) {
  return (
    <>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex justify-between items-start mb-3">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider">Orçamento da Casa (Cartões 1, 2 e 3)</p>
              <p className="text-4xl font-bold text-white mt-1">{formatBRL(gastoCasaTotal)}</p>
            </div>
            <span className={`text-xs px-3 py-1 rounded-full font-medium ${gastoCasaTotal <= dados.metaCasa ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>
              {gastoCasaTotal <= dados.metaCasa ? 'Dentro da meta' : 'Acima da meta'}
            </span>
          </div>
          <div>
            <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden mt-3">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 rounded-full transition-all"
                style={{ width: `${Math.min(100, (gastoCasaTotal / dados.metaCasa) * 100)}%` }}
              />
            </div>
            <div className="flex justify-between text-xs text-slate-400 mt-2">
              <span>Folga restante: {formatBRL(Math.max(0, dados.metaCasa - gastoCasaTotal))}</span>
              <span>Meta mensal: {formatBRL(dados.metaCasa)}</span>
            </div>
          </div>
        </div>

        <div
          onClick={() => onAbrirAba('radar')}
          className="cursor-pointer bg-slate-900/80 border border-emerald-500/30 hover:border-emerald-400 rounded-2xl p-6 flex flex-col justify-between transition"
        >
          <div>
            <p className="text-xs text-emerald-400 uppercase tracking-wider font-medium flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> Melhor Oportunidade Hoje
            </p>
            <p className="text-3xl font-bold text-white mt-2">
              {ativosAnalisados[0]?.ticker} • {formatBRL(ativosAnalisados[0]?.preco)}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Nota {ativosAnalisados[0]?.score}/100 • DY {ativosAnalisados[0]?.dyAnual}% a.a.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800 flex justify-between text-xs">
            <span className="text-slate-400">Abrir Radar B3</span>
            <span className="font-bold text-emerald-400">Ver ranking completo →</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div onClick={() => onAbrirAba('doceria')} className="cursor-pointer bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-5 transition">
          <Store className="w-6 h-6 text-amber-400 mb-3" />
          <p className="text-xs text-slate-400">JM Docinhos</p>
          <p className="text-xl font-bold text-white mt-1">{formatBRL(dados.doceriaSaldo)}</p>
          <p className="text-xs text-emerald-400 mt-1">110% CDI • PicPay</p>
        </div>

        <div onClick={() => onAbrirAba('investir')} className="cursor-pointer bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-5 transition">
          <ShieldCheck className="w-6 h-6 text-emerald-400 mb-3" />
          <p className="text-xs text-slate-400">Reserva PicPay</p>
          <p className="text-xl font-bold text-white mt-1">{formatBRL(dados.reservaPicPay)}</p>
          <p className="text-xs text-emerald-400 mt-1">121% CDI • Teto 10k</p>
        </div>

        <div onClick={() => onAbrirAba('investir')} className="cursor-pointer bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-5 transition">
          <PiggyBank className="w-6 h-6 text-emerald-400 mb-3" />
          <p className="text-xs text-slate-400">Aporte Mensal</p>
          <p className="text-xl font-bold text-emerald-400 mt-1">{formatBRL(dados.aporteMensalBase)}</p>
          <p className="text-xs text-slate-400 mt-1">100% Reinvestido</p>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
          <Wallet className="w-6 h-6 text-amber-400 mb-3" />
          <p className="text-xs text-slate-400">Renda Mensal</p>
          <p className="text-xl font-bold text-white mt-1">{formatBRL(dados.rendaMensal)}</p>
          <p className="text-xs text-slate-400 mt-1">Base do Casal</p>
        </div>
      </div>
    </>
  );
}
