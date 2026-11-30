import { useEffect, useState } from 'react';
import { AlertTriangle, Check, PiggyBank, Plus, Minus, ShieldCheck, Sparkles, Store, Wallet } from 'lucide-react';
import { formatBRL } from '../utils/simulacao';

const META_CASA = 8000;
const META_RESERVA_PESSOAL = 20000;
const META_NUBANK = 5000;

const mesAtualISO = () => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
};

export default function InicioTab({
  dados,
  gastoCasaTotal,
  saldoBancoInter,
  ativosAnalisados,
  onAbrirAba,
  onAtualizarSaldoConta,
  onAtualizarRegraPicPay121,
  onSalvarAportePadrao,
  onAdicionarExtratoRenda,
  ocultarSaldos = true,
}) {
  const contas = dados.contas || {};
  const saldoPicPay121 = Number(contas.picpayMarcio121?.saldo) || 0;
  const saldoPicPayJoelia = Number(contas.picpayJoelia110?.saldo) || 0;
  const saldoNubankMarcio = Number(contas.nubankMarcio?.saldo) || 0;
  const saldoNubankJoelia = Number(contas.nubankJoelia?.saldo) || 0;
  const saldoDoceria = Number(dados.doceriaSaldo) || 0;
  const saldoMercadoPago = Number(contas.mercadoPago?.saldo) || 0;
  const regra121Cumprida = contas.picpayMarcio121?.regra121CumpridaMes === true &&
    contas.picpayMarcio121?.regra121Mes === mesAtualISO();
  const [saldoInputs, setSaldoInputs] = useState({
    picpayMarcio121: String(saldoPicPay121),
    picpayJoelia110: String(saldoPicPayJoelia),
    nubankMarcio: String(saldoNubankMarcio),
    nubankJoelia: String(saldoNubankJoelia),
    mercadoPago: String(saldoMercadoPago),
  });
  const [ajusteAberto, setAjusteAberto] = useState(null);
  const [valorAjuste, setValorAjuste] = useState('');
  const [aporteInput, setAporteInput] = useState(String(Number(dados.aporteMensalBase) || 2000));
  const mostrarSaldo = (valor) => (ocultarSaldos ? 'R$ •••••' : formatBRL(valor));

  useEffect(() => {
    setSaldoInputs({
      picpayMarcio121: String(saldoPicPay121),
      picpayJoelia110: String(saldoPicPayJoelia),
      nubankMarcio: String(saldoNubankMarcio),
      nubankJoelia: String(saldoNubankJoelia),
      mercadoPago: String(saldoMercadoPago),
    });
  }, [saldoPicPay121, saldoPicPayJoelia, saldoNubankMarcio, saldoNubankJoelia, saldoMercadoPago]);

  useEffect(() => {
    setAporteInput(String(Number(dados.aporteMensalBase) || 2000));
  }, [dados.aporteMensalBase]);

  const percentualCasa = Math.max(0, (Number(gastoCasaTotal) || 0) / META_CASA * 100);
  const alertaCasa = percentualCasa >= 80;
  const gastoCasaCritico = percentualCasa >= 100;
  const totalComprasPicPay = (() => {
    const mesAtual = mesAtualISO();
    const cartoesPicPay = (Array.isArray(dados.cartoes) ? dados.cartoes : [])
      .filter((cartao) => cartao.modelo === 'PicPay' && cartao.ativo !== false);
    const compras = Array.isArray(dados.comprasCartao) ? dados.comprasCartao : [];
    const movimentos = Array.isArray(dados.movimentosCartoes) ? dados.movimentosCartoes : [];
    return cartoesPicPay.reduce((total, cartao) => {
      const registros = compras.filter((compra) => compra.cartaoId === cartao.id);
      const contagemRegistros = registros.filter((compra) => (
        compra.dataISO?.startsWith(`${mesAtual}-`) &&
        Number(compra.id) > (Number(cartao.picpayContagemZeradaAte) || 0)
      )).length;
      const contagemLegada = movimentos.filter((movimento) => (
        movimento.cartaoId === cartao.id &&
        movimento.dataISO?.startsWith(`${mesAtual}-`) &&
        Number(movimento.id) > (Number(cartao.picpayContagemZeradaAte) || 0) &&
        !registros.some((compra) => compra.id === movimento.id)
      )).length;
      const contagemManual = cartao.picpayContagemManualMes === mesAtual
        ? Number(cartao.picpayContagemManual) || 0
        : 0;
      return total + contagemRegistros + contagemLegada + contagemManual;
    }, 0);
  })();
  const comprasPicPayFaltantes = Math.max(0, 10 - totalComprasPicPay);
  const totalReservaPessoal = saldoPicPay121 + saldoNubankMarcio + saldoNubankJoelia;
  const percentualReserva = Math.min(100, totalReservaPessoal / META_RESERVA_PESSOAL * 100);
  const faltanteNubankMarcio = Math.max(0, META_NUBANK - saldoNubankMarcio);
  const faltanteNubankJoelia = Math.max(0, META_NUBANK - saldoNubankJoelia);

  const salvarSaldo = (contaId) => {
    const valor = String(saldoInputs[contaId]).trim();
    const saldo = Number(valor.replace(',', '.'));
    if (valor && Number.isFinite(saldo) && saldo >= 0) {
      onAtualizarSaldoConta(contaId, saldo);
    } else {
      const saldosAtuais = {
        picpayMarcio121: saldoPicPay121,
        picpayJoelia110: saldoPicPayJoelia,
        nubankMarcio: saldoNubankMarcio,
        nubankJoelia: saldoNubankJoelia,
        mercadoPago: saldoMercadoPago,
      };
      setSaldoInputs((atuais) => ({ ...atuais, [contaId]: String(saldosAtuais[contaId]) }));
    }
  };

  const ajustarSaldo = (contaId, direcao) => {
    const valor = Number(String(valorAjuste).replace(',', '.'));
    if (!Number.isFinite(valor) || valor <= 0) return;
    const saldos = { picpayMarcio121: saldoPicPay121, picpayJMDocinhos: saldoDoceria, nubankMarcio: saldoNubankMarcio, nubankJoelia: saldoNubankJoelia, mercadoPago: saldoMercadoPago };
    const novoSaldo = direcao === 'adicionar' ? saldos[contaId] + valor : Math.max(0, saldos[contaId] - valor);
    onAtualizarSaldoConta(contaId, novoSaldo);
    if (contaId !== 'picpayJMDocinhos' && typeof onAdicionarExtratoRenda === 'function') {
      onAdicionarExtratoRenda({
        tipo: direcao === 'adicionar' ? 'aporte' : 'retirada',
        origem: tituloCofrinho(contaId),
        categoria: 'Cofrinhos pessoais',
        valor,
        observacao: `${direcao === 'adicionar' ? 'Aporte em' : 'Retirada de'} ${tituloCofrinho(contaId)}`,
      });
    }
    setValorAjuste('');
    setAjusteAberto(null);
  };

  const tituloCofrinho = (id) => ({
    picpayMarcio121: 'PicPay Márcio',
    picpayJoelia110: 'PicPay Joélia',
    nubankMarcio: 'Nubank Márcio',
    nubankJoelia: 'Nubank Joélia',
    mercadoPago: 'Mercado Pago',
  }[id] || id);

  const cofrinho = (id, titulo, descricao, saldo, Icone, somenteLeitura = false, extra = null) => (
    <div className="rounded-2xl border border-emerald-500/20 bg-slate-900/80 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3"><Icone className="h-6 w-6 shrink-0 text-emerald-300" /><div><p className="text-sm font-bold text-white">{titulo}</p><p className="mt-1 text-[10px] text-slate-400">{descricao}</p></div></div>
        {somenteLeitura && <span className="rounded-full bg-sky-500/10 px-2 py-1 text-[10px] text-sky-300">Somente leitura</span>}
      </div>
      <p className="mt-5 text-2xl font-bold text-white">{mostrarSaldo(saldo)}</p>
      {!somenteLeitura && (<><div className="mt-4 flex gap-2"><button type="button" onClick={() => { setAjusteAberto(`${id}:adicionar`); setValorAjuste(''); }} className="flex-1 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300"><Plus className="mr-1 inline h-3.5 w-3.5" />Colocar</button><button type="button" onClick={() => { setAjusteAberto(`${id}:retirar`); setValorAjuste(''); }} className="flex-1 rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300"><Minus className="mr-1 inline h-3.5 w-3.5" />Retirar</button></div>{ajusteAberto?.startsWith(`${id}:`) && (<form onSubmit={(event) => { event.preventDefault(); ajustarSaldo(id, ajusteAberto.endsWith('adicionar') ? 'adicionar' : 'retirar'); }} className="mt-3 flex gap-2"><input autoFocus type="number" min="0.01" step="0.01" value={valorAjuste} onChange={(event) => setValorAjuste(event.target.value)} placeholder="Valor (R$)" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" /><button type="submit" aria-label="Confirmar ajuste" className="rounded-lg bg-emerald-500 px-3 text-slate-950"><Check className="h-4 w-4" /></button></form>)}</>)}
      {extra}
    </div>
  );

  const campoSaldo = (id, label, descricao, valor, extra = null) => (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
      <Wallet className="mb-3 h-6 w-6 text-emerald-300" />
      <label htmlFor={`saldo-${id}`} className="block text-xs text-slate-300">{label}</label>
      <input
        id={`saldo-${id}`}
        type="number"
        min="0"
        step="0.01"
        value={saldoInputs[id]}
        onChange={(event) => setSaldoInputs((atual) => ({ ...atual, [id]: event.target.value }))}
        onBlur={() => salvarSaldo(id)}
        className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-lg font-bold text-white"
      />
      <p className="mt-2 text-[10px] text-slate-400">{descricao}</p>
      {extra}
    </div>
  );

  return (
    <>
      <section aria-label="Alertas inteligentes" className="space-y-3">
        {alertaCasa && (
          <div
            role="alert"
            className={`flex items-start gap-3 rounded-2xl border p-4 ${
              gastoCasaCritico
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
            }`}
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="text-sm font-bold">
                {gastoCasaCritico ? 'Meta da Casa atingida' : 'Atenção: gastos da Casa em 80% da meta'}
              </p>
              <p className="mt-1 text-xs">
                Gastos mensais nos cartões: {formatBRL(gastoCasaTotal)} de {formatBRL(META_CASA)}.
              </p>
            </div>
          </div>
        )}

        {(comprasPicPayFaltantes > 0 || !regra121Cumprida) && (
          <div className="space-y-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-emerald-100">
            {comprasPicPayFaltantes > 0 && (
              <p className="text-xs text-emerald-200">
                Faltam {comprasPicPayFaltantes} compras no PicPay este mês para manter os 110% CDI.
              </p>
            )}
            {!regra121Cumprida && (
              <p className="text-xs text-emerald-200">
                Lembrete: mantenha o critério do Cofrinho 121% CDI ativo neste mês.
              </p>
            )}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-amber-500/25 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">Reserva Pessoal do Casal</p>
            <h2 className="mt-1 text-2xl font-bold text-white">Meta de {formatBRL(META_RESERVA_PESSOAL)}</h2>
          </div>
          <p className="text-lg font-bold text-emerald-300">{percentualReserva.toFixed(1)}%</p>
        </div>
        <div
          role="progressbar"
          aria-label="Progresso da reserva pessoal"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(percentualReserva)}
          className="mt-4 h-3 w-full overflow-hidden rounded-full bg-slate-800"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
            style={{ width: `${percentualReserva}%` }}
          />
        </div>
        <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs text-slate-400">
          <span>Saldo considerado: {mostrarSaldo(totalReservaPessoal)}</span>
          <span>Faltam {mostrarSaldo(Math.max(0, META_RESERVA_PESSOAL - totalReservaPessoal))}</span>
        </div>
        <p className="mt-3 text-[11px] text-slate-400">
          Inclui PicPay 121% e as duas reservas Nubank; o Cofrinho JM Docinhos fica separado.
        </p>
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <p className="rounded-lg bg-slate-950/70 px-3 py-2 text-slate-300">
            Nubank Márcio: faltam <strong className="text-amber-300">{formatBRL(faltanteNubankMarcio)}</strong> para {formatBRL(META_NUBANK)}.
          </p>
          <p className="rounded-lg bg-slate-950/70 px-3 py-2 text-slate-300">
            Nubank Joélia: faltam <strong className="text-amber-300">{formatBRL(faltanteNubankJoelia)}</strong> para {formatBRL(META_NUBANK)}.
          </p>
        </div>
      </section>

      <section>
        <div className="mb-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Mapa Real de Contas</p>
          <h2 className="mt-1 text-xl font-bold text-white">Saldos e metas por instituição</h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cofrinho('picpayMarcio121', 'PicPay Márcio — Cofrinho 121% CDI', 'Cofrinho turbinado • teto R$ 10.000', saldoPicPay121, ShieldCheck, false, <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2.5 text-xs text-emerald-100"><input type="checkbox" checked={regra121Cumprida} onChange={(event) => onAtualizarRegraPicPay121(event.target.checked)} className="mt-0.5 accent-emerald-400" /><span>Regra 121% cumprida este mês</span></label>)}
          {cofrinho('picpayJMDocinhos', 'PicPay JM Docinhos — 110% CDI', 'Cofrinho da doceria • sincronizado', saldoDoceria, Store, false, <p className="mt-3 rounded-lg bg-amber-500/10 px-2.5 py-2 text-[10px] text-amber-200">Requer 10 compras/mês no cartão PicPay</p>)}
          {cofrinho('nubankMarcio', 'Nubank Márcio', 'Reserva fixa • meta individual R$ 5.000', saldoNubankMarcio, Wallet)}
          {cofrinho('nubankJoelia', 'Nubank Joélia', 'Reserva fixa • meta individual R$ 5.000', saldoNubankJoelia, Wallet)}
          {cofrinho('bancoInter', 'Banco Inter', 'Tesouro + FIIs + Ações', saldoBancoInter, ShieldCheck, true)}
          {cofrinho('mercadoPago', 'Mercado Pago', 'Conta backup • 105% CDI', saldoMercadoPago, Wallet)}
        </div>
      </section>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-500/20 bg-slate-900/80 p-5">
        <div><p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">Planejamento</p><h3 className="mt-1 text-lg font-bold text-white">Aporte Mensal Base</h3><p className="text-xs text-slate-400">Sincronizado com o Firestore.</p></div>
        <form className="flex w-full gap-2 sm:w-auto" onSubmit={(event) => { event.preventDefault(); const valor = Number(String(aporteInput).replace(',', '.')); if (Number.isFinite(valor) && valor >= 0) onSalvarAportePadrao(valor); }}>
          <input type="number" min="0" step="0.01" value={aporteInput} onChange={(event) => setAporteInput(event.target.value)} aria-label="Aporte Mensal Base" className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-lg font-bold text-white sm:w-44" />
          <button type="submit" className="rounded-lg bg-emerald-500 px-3 text-slate-950"><Check className="h-4 w-4" /></button>
        </form>
      </section>

      <section className="sr-only">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {false && campoSaldo(
            'picpayMarcio121',
            'PicPay Márcio — Cofrinho Turbinado 121% CDI',
            `Teto de depósitos: ${formatBRL(10000)}. Compondo juros compostos — NÃO sacar lucro.`,
            saldoPicPay121,
            <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-2.5 text-xs text-emerald-100">
              <input
                type="checkbox"
                checked={regra121Cumprida}
                onChange={(event) => onAtualizarRegraPicPay121(event.target.checked)}
                className="mt-0.5 accent-emerald-400"
              />
              <span>Regra 121% cumprida este mês</span>
            </label>
          )}

          {false && <div className="rounded-2xl border border-amber-500/25 bg-slate-900/80 p-5">
            <Store className="mb-3 h-6 w-6 text-amber-400" />
            <p className="text-xs text-slate-300">PicPay Márcio — Cofrinho JM Docinhos 110% CDI</p>
            <p className="mt-2 text-lg font-bold text-white">{formatBRL(saldoDoceria)}</p>
            <p className="mt-2 text-[10px] text-slate-400">Teto: {formatBRL(50000)} • Sincronizado com o saldo atual da doceria</p>
            <p className="mt-2 rounded-lg bg-amber-500/10 px-2.5 py-2 text-[10px] text-amber-200">
              Requer 10 compras/mês no cartão PicPay
            </p>
          </div>}

          {campoSaldo(
            'picpayJoelia110',
            'PicPay Joélia — Cofrinho 110% CDI',
            `Opcional • Teto de ${formatBRL(50000)}.`,
            saldoPicPayJoelia
          )}

          {campoSaldo(
            'nubankMarcio',
            'Nubank Márcio — Reserva Fixa do Casal',
            `Intocável • Meta individual de ${formatBRL(META_NUBANK)}.`,
            saldoNubankMarcio
          )}

          {campoSaldo(
            'nubankJoelia',
            'Nubank Joélia — Reserva Fixa do Casal',
            `Intocável • Meta individual de ${formatBRL(META_NUBANK)}.`,
            saldoNubankJoelia
          )}

          <div className="rounded-2xl border border-sky-500/20 bg-slate-900/80 p-5">
            <ShieldCheck className="mb-3 h-6 w-6 text-sky-300" />
            <p className="text-xs text-slate-300">Banco Inter — Corretora Oficial (Márcio & Joélia)</p>
            <p className="mt-2 text-lg font-bold text-white">{formatBRL(saldoBancoInter)}</p>
            <p className="mt-2 text-[10px] text-slate-400">Somente leitura • Tesouro + FIIs + Ações</p>
          </div>

          {campoSaldo(
            'mercadoPago',
            'Mercado Pago — Conta Backup',
            'Gratuito • 105% CDI • sem Meli+.',
            saldoMercadoPago
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-6 lg:col-span-2">
          <div className="mb-3 flex items-start justify-between">
            <div>
              <p className="text-xs uppercase tracking-wider text-slate-400">Orçamento da Casa (Cartões 1, 2 e 3)</p>
              <p className="mt-1 text-4xl font-bold text-white">{mostrarSaldo(gastoCasaTotal)}</p>
            </div>
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${
              gastoCasaTotal <= (Number(dados.metaCasa) || META_CASA)
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-amber-500/15 text-amber-400'
            }`}>
              {gastoCasaTotal <= (Number(dados.metaCasa) || META_CASA) ? 'Dentro da meta' : 'Acima da meta'}
            </span>
          </div>
          <div>
            <div className="mt-3 h-3 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
                style={{ width: `${Math.min(100, percentualCasa)}%` }}
              />
            </div>
            <div className="mt-2 flex justify-between text-xs text-slate-400">
              <span>Folga restante: {mostrarSaldo(Math.max(0, (Number(dados.metaCasa) || META_CASA) - gastoCasaTotal))}</span>
              <span>Meta mensal: {formatBRL(Number(dados.metaCasa) || META_CASA)}</span>
            </div>
          </div>
        </div>

        <div
          onClick={() => onAbrirAba('radar')}
          className="flex cursor-pointer flex-col justify-between rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-6 transition hover:border-emerald-400"
        >
          <div>
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" /> Melhor Oportunidade Hoje
            </p>
            <p className="mt-2 text-3xl font-bold text-white">
              {ativosAnalisados[0]?.ticker} • {formatBRL(ativosAnalisados[0]?.preco)}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Nota {ativosAnalisados[0]?.score}/100 • DY {ativosAnalisados[0]?.dyAnual}% a.a.
            </p>
          </div>
          <div className="mt-4 flex justify-between border-t border-slate-800 pt-3 text-xs">
            <span className="text-slate-400">Abrir Radar B3</span>
            <span className="font-bold text-emerald-400">Ver ranking completo →</span>
          </div>
        </div>
      </div>

      <div className="hidden grid-cols-2 gap-4 lg:grid-cols-3">
        <div onClick={() => onAbrirAba('doceria')} className="cursor-pointer rounded-2xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-emerald-500/40">
          <Store className="mb-3 h-6 w-6 text-amber-400" />
          <p className="text-xs text-slate-400">JM Docinhos</p>
          <p className="mt-1 text-xl font-bold text-white">{formatBRL(saldoDoceria)}</p>
          <p className="mt-1 text-xs text-emerald-400">110% CDI • PicPay</p>
        </div>

        <div onClick={() => onAbrirAba('investir')} className="cursor-pointer rounded-2xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-emerald-500/40">
          <ShieldCheck className="mb-3 h-6 w-6 text-emerald-400" />
          <p className="text-xs text-slate-400">Reserva PicPay</p>
          <p className="mt-1 text-xl font-bold text-white">{formatBRL(saldoPicPay121)}</p>
          <p className="mt-1 text-xs text-emerald-400">121% CDI • Teto de depósitos {formatBRL(10000)}</p>
        </div>

        <div onClick={() => onAbrirAba('investir')} className="cursor-pointer rounded-2xl border border-slate-800 bg-slate-900/80 p-5 transition hover:border-emerald-500/40">
          <PiggyBank className="mb-3 h-6 w-6 text-emerald-400" />
          <p className="text-xs text-slate-400">Aporte Mensal</p>
          <p className="mt-1 text-xl font-bold text-emerald-400">{formatBRL(dados.aporteMensalBase)}</p>
          <p className="mt-1 text-xs text-slate-400">100% Reinvestido</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <Wallet className="mb-3 h-6 w-6 text-amber-400" />
          <p className="text-xs text-slate-400">Renda Mensal</p>
          <p className="mt-1 text-xl font-bold text-white">{formatBRL(dados.rendaMensal)}</p>
          <p className="mt-1 text-xs text-slate-400">Base do Casal</p>
        </div>
      </div>
    </>
  );
}
