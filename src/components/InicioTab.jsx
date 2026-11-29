import { useState } from 'react';
import { AlertTriangle, PiggyBank, ShieldCheck, Sparkles, Store, Wallet } from 'lucide-react';
import { formatBRL } from '../utils/simulacao';

const DIA_DO_MES = new Date().getDate();

export default function InicioTab({
  dados,
  gastoCasaTotal,
  ativosAnalisados,
  onAbrirAba,
  onAtualizarSaldoConta,
  onAtualizarDestinoNubank,
  onTransferirExcedente,
}) {
  const [nubankInput, setNubankInput] = useState(String(dados.nubankSaldo ?? 1100));
  const [mercadoPagoInput, setMercadoPagoInput] = useState(String(dados.mercadoPagoSaldo ?? 0));
  const gastoCartaoCasa = Number(dados.cartoes?.[0]?.gasto) || 0;
  const limiteCartaoCasa = 8000;
  const alertaGastoCasa = gastoCartaoCasa >= limiteCartaoCasa * 0.8;
  const gastoCriticoCasa = gastoCartaoCasa >= limiteCartaoCasa;
  const saldoReserva = Number(dados.reservaPicPay) || 0;
  const excedenteReserva = saldoReserva - 10000;
  const diaDoMes = DIA_DO_MES;
  const lembreteReserva = excedenteReserva > 0 || diaDoMes <= 5;
  const salvarSaldo = (campo, valor, setInput, fallback) => {
    const saldo = Number(String(valor).replace(',', '.'));
    if (Number.isFinite(saldo) && saldo >= 0) onAtualizarSaldoConta(campo, saldo);
    else setInput(String(fallback));
  };

  return (
    <>
      {alertaGastoCasa && (
        <div
          role="alert"
          className={`flex items-start gap-3 rounded-2xl border p-4 ${
            gastoCriticoCasa
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">
              {gastoCriticoCasa ? 'Limite da Casa atingido' : 'Atenção: gastos da Casa em 80% da meta'}
            </p>
            <p className="mt-1 text-xs">
              Cartão 1 • Casa: {formatBRL(gastoCartaoCasa)} de {formatBRL(limiteCartaoCasa)}.
            </p>
          </div>
        </div>
      )}

      {lembreteReserva && (
        <div className={`flex items-start gap-3 rounded-2xl border p-4 text-emerald-100 ${
          diaDoMes <= 5
            ? 'border-amber-400/50 bg-amber-500/10'
            : 'border-emerald-500/30 bg-emerald-500/5'
        }`}>
          <PiggyBank className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
          <div>
            <p className="text-sm font-bold">
              Reserva PicPay 121% • revisão de aportes
              {diaDoMes <= 5 && <span className="ml-2 text-amber-300">Janela do dia 1º ao 5º</span>}
            </p>
            {excedenteReserva > 0 ? (
              <p className="mt-1 text-xs">
                Saldo {formatBRL(saldoReserva)} − reserva-alvo {formatBRL(10000)} ={' '}
                <span className="font-bold text-emerald-300">{formatBRL(excedenteReserva)}</span>
                {' '}disponíveis para transferir aos aportes.
              </p>
            ) : (
              <p className="mt-1 text-xs">
                Saldo {formatBRL(saldoReserva)}; excedente sobre {formatBRL(10000)}:{' '}
                <span className="font-bold">{formatBRL(Math.max(0, excedenteReserva))}</span>.
                Não há valor excedente para transferir agora.
              </p>
            )}
            {excedenteReserva > 0 && (
              <button
                type="button"
                onClick={onTransferirExcedente}
                className="mt-3 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                Somar lucro ao aporte do mês
              </button>
            )}
          </div>
        </div>
      )}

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

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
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

        <div
          onClick={() => onAbrirAba('investir')}
          className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5"
        >
          <Wallet className="mb-3 h-6 w-6 text-violet-300" />
          <label htmlFor="nubank-saldo" className="text-xs text-slate-400">Nubank (Márcio & Joélia)</label>
          <input
            id="nubank-saldo"
            type="number"
            min="0"
            step="0.01"
            value={nubankInput}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => setNubankInput(event.target.value)}
            onBlur={() => salvarSaldo('nubankSaldo', nubankInput, setNubankInput, 1100)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-lg font-bold text-white"
          />
          <label htmlFor="nubank-destino" className="mt-2 block text-[10px] text-slate-500">Destino</label>
          <select
            id="nubank-destino"
            value={dados.nubankDestino || 'folga'}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => onAtualizarDestinoNubank(event.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-200"
          >
            <option value="folga">Folga da Casa / Reserva Curto Prazo</option>
            <option value="aportar">Pronto para Aportar</option>
          </select>
        </div>

        <div
          onClick={() => onAbrirAba('investir')}
          className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5"
        >
          <Wallet className="mb-3 h-6 w-6 text-sky-300" />
          <label htmlFor="mercado-pago-saldo" className="text-xs text-slate-400">Mercado Pago (115% CDI • Gratuito)</label>
          <input
            id="mercado-pago-saldo"
            type="number"
            min="0"
            step="0.01"
            value={mercadoPagoInput}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => setMercadoPagoInput(event.target.value)}
            onBlur={() => salvarSaldo('mercadoPagoSaldo', mercadoPagoInput, setMercadoPagoInput, 0)}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-lg font-bold text-white"
          />
          <p className="mt-2 text-[10px] text-slate-500">Reserva extra: até R$ 5 mil/CPF, sem Meli+.</p>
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
