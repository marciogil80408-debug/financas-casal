import { useState } from 'react';
import { AlertTriangle, Check, Minus, Pencil, Plus, ShieldCheck, Sparkles, Store, Trash2, Wallet, X } from 'lucide-react';
import { arredondarBRL, calcularTaxaDiariaCDI, formatBRL, formatarPercentualBR } from '../../utils/simulacao';
import { ESTILOS_BANCO, LISTA_BANCOS } from '../../utils/bancos';
import { hojeISO as hojeLocalISO } from '../../utils/datas';
import { FLAGS } from '../../config/flags';
import useConfirm from '../../shared/hooks/useConfirm';
import { fromCentavos } from '../../utils/fatura';
import AlertasVencimento from '../cartoes/AlertasVencimento';
import { META_RESERVA_PESSOAL, progressoReserva } from '../painel/calculos/reserva';
import ResumoComoEstou from '../painel/ResumoComoEstou';

const META_CASA = 8000;
const nomeCofrinho = (id) => ({ picpayMarcio121: 'PicPay Márcio 121%', picpayJoelia110: 'Cofrinho 110% CDI', nubankMarcio: 'Nubank Márcio', nubankJoelia: 'Nubank Joélia', mercadoPago: 'Mercado Pago' }[id] || id);
const BANCO_POR_CONTA = {
  picpayMarcio121: 'PicPay',
  picpayJoelia110: 'PicPay',
  nubankMarcio: 'Nubank',
  nubankJoelia: 'Nubank',
  bancoInter: 'Banco Inter',
  mercadoPago: 'Mercado Pago',
  picpayJMDocinhos: 'PicPay',
};
const EXTRA_VAZIO = { banco: 'PicPay', apelido: '', titular: 'Márcio', categoria: 'pessoal', percentualCDI: '100', tetoAporte: '', saldo: '0' };

export default function InicioTab({
  dados,
  gastoCasaTotal,
  saldoBancoInter,
  ativosAnalisados = [],
  patrimonioPessoal = 0,
  resumoCarteiraB3 = {},
  nivelRiqueza = {},
  modoOportunidadeExtrema = false,
  onAbrirAba,
  onAtualizarSaldoConta,
  onAtualizarRegraPicPay121,
  onSalvarAportePadrao,
  onAdicionarExtratoRenda,
  onConciliarSaldoConta,
  onSalvarCofrinhoExtra,
  onRemoverCofrinhoExtra,
  onAtualizarSaldoCofrinhoExtra,
  onConciliarCofrinhoExtra,
  hojeISO = hojeLocalISO(),
  alertasFatura = [],
  onAbrirPagamento,
  ocultarSaldos = true,
}) {
  const confirmar = useConfirm();
  const mesAtualISO = () => hojeISO.slice(0, 7);
  const contas = dados.contas || {};
  const saldos = {
    picpayMarcio121: Number(contas.picpayMarcio121?.saldo) || 0,
    picpayJoelia110: Number(contas.picpayJoelia110?.saldo) || 0,
    nubankMarcio: Number(contas.nubankMarcio?.saldo) || 0,
    nubankJoelia: Number(contas.nubankJoelia?.saldo) || 0,
    mercadoPago: Number(contas.mercadoPago?.saldo) || 0,
    bancoInter: Number(saldoBancoInter) || 0,
    picpayJMDocinhos: Number(dados.doceriaSaldo) || 0,
  };
  const extras = (Array.isArray(dados.cofrinhosExtras) ? dados.cofrinhosExtras : []).filter((item) => item?.ativo !== false);
  const extrasPessoais = extras.filter((item) => item.categoria !== 'doceria');
  const extrasDoceria = extras.filter((item) => item.categoria === 'doceria');
  const totalExtrasDoceria = extrasDoceria.reduce((total, item) => total + (Number(item.saldo) || 0), 0);

  const metaCasa = Number(dados.metaCasa) || META_CASA;
  const tetoDoceria = Number(dados.doceriaTeto) || 50000;
  const [ajusteAberto, setAjusteAberto] = useState(null);
  const [valorAjuste, setValorAjuste] = useState('');
  const [conciliacaoAberta, setConciliacaoAberta] = useState(null);
  const [conciliacao, setConciliacao] = useState('');
  const [aporteAberto, setAporteAberto] = useState(false);
  const [aporteInput, setAporteInput] = useState(String(Number(dados.aporteMensalBase) || 2000));
  const [modalExtra, setModalExtra] = useState(false);
  const [extraEditandoId, setExtraEditandoId] = useState(null);
  const [extraForm, setExtraForm] = useState(EXTRA_VAZIO);

  const mostrarSaldo = (valor) => (ocultarSaldos ? 'R$ •••••' : formatBRL(valor));
  const percentualCasa = Math.max(0, (Number(gastoCasaTotal) || 0) / metaCasa * 100);
  // Reserva pessoal extraída para painel/calculos/reserva.js (mesma conta, usada também no painel).
  const reserva = progressoReserva({ dados });
  const totalReserva = fromCentavos(reserva.totalCentavos);
  const percentualReserva = reserva.percentual;
  const regra121Cumprida = contas.picpayMarcio121?.regra121CumpridaMes === true && contas.picpayMarcio121?.regra121Mes === mesAtualISO();
  const totalComprasPicPay = (dados.cartoes || []).filter((c) => c.modelo === 'PicPay' && c.ativo !== false).reduce((total, cartao) => {
    const limite = Number(cartao.picpayContagemZeradaAte) || 0;
    const valido = (id) => (Number.isFinite(Number(id)) ? Number(id) > limite : true);
    const compras = (dados.comprasCartao || []).filter((c) => c.cartaoId === cartao.id && c.dataISO?.startsWith(`${mesAtualISO()}-`) && valido(c.id)).length;
    const movimentos = (dados.movimentosCartoes || []).filter((m) => m.cartaoId === cartao.id && m.dataISO?.startsWith(`${mesAtualISO()}-`) && valido(m.id) && !(dados.comprasCartao || []).some((c) => c.id === m.id)).length;
    return total + compras + movimentos + (cartao.picpayContagemManualMes === mesAtualISO() ? Number(cartao.picpayContagemManual) || 0 : 0);
  }, 0);
  // Aviso antigo (substituído por AlertasVencimento); só roda com FLAGS.alertaFaturasLegado.
  const faturasVencendo = !FLAGS.alertaFaturasLegado ? [] : (dados.cartoes || []).filter((cartao) => {
    if (cartao.ativo === false || !(Number(cartao.gasto) > 0)) return false;
    const hoje = new Date();
    const dia = hoje.getDate();
    const venc = Number(cartao.diaVencimento) || 0;
    const ultimo = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate();
    const dias = venc >= dia ? venc - dia : venc + ultimo - dia;
    return dias <= 7;
  });
  const melhorAtivo = ativosAnalisados.find((ativo) => modoOportunidadeExtrema || (Number(nivelRiqueza.nivel || nivelRiqueza) >= 1 && ['tesouro', 'fiis', 'acoes', 'exterior', 'cripto'].includes(String(ativo.classe || ativo.tipo || '').toLowerCase()))) || ativosAnalisados[0];
  const rendaExtrasPessoais = extrasPessoais.reduce((soma, item) => soma + (Number(item.saldo) || 0) * calcularTaxaDiariaCDI(dados.selicAtual, Number(item.percentualCDI) || 100), 0);
  const rendaCofrinhos = arredondarBRL((saldos.picpayMarcio121 * calcularTaxaDiariaCDI(dados.selicAtual, 121) + saldos.picpayJoelia110 * calcularTaxaDiariaCDI(dados.selicAtual, 110) + (saldos.nubankMarcio + saldos.nubankJoelia) * calcularTaxaDiariaCDI(dados.selicAtual, 100) + saldos.mercadoPago * calcularTaxaDiariaCDI(dados.selicAtual, 105) + rendaExtrasPessoais) * 21);
  const rendaPassiva = arredondarBRL(rendaCofrinhos + (Number(resumoCarteiraB3.rendaPassivaMensal) || 0));
  const caixaGiro = (Number(dados.picpayDiaADiaDoceria) || 0) + (Number(dados.mercadoPagoDoceria) || 0);

  const ajustarSaldo = (id, direcao) => {
    const valor = arredondarBRL(Number(String(valorAjuste).replace(',', '.')));
    if (!Number.isFinite(valor) || valor <= 0) return;
    const atual = saldos[id] || 0;
    const efetivo = direcao === 'retirar' ? arredondarBRL(Math.min(valor, atual)) : valor;
    onAtualizarSaldoConta(id, arredondarBRL(direcao === 'retirar' ? atual - efetivo : atual + efetivo));
    if (id !== 'picpayJMDocinhos' && efetivo > 0) {
      onAdicionarExtratoRenda?.({ tipo: direcao === 'adicionar' ? 'aporte' : 'retirada', origem: nomeCofrinho(id), categoria: 'Cofrinhos pessoais', valor: efetivo, observacao: `${direcao === 'adicionar' ? 'Aporte em' : 'Retirada de'} ${nomeCofrinho(id)}` });
    }
    setValorAjuste('');
    setAjusteAberto(null);
  };

  const ajustarSaldoExtra = (item, direcao) => {
    const valor = arredondarBRL(Number(String(valorAjuste).replace(',', '.')));
    if (!Number.isFinite(valor) || valor <= 0) return;
    const atual = Number(item.saldo) || 0;
    const efetivo = direcao === 'retirar' ? arredondarBRL(Math.min(valor, atual)) : valor;
    onAtualizarSaldoCofrinhoExtra?.(item.id, arredondarBRL(direcao === 'retirar' ? atual - efetivo : atual + efetivo));
    if (item.categoria !== 'doceria' && efetivo > 0) {
      onAdicionarExtratoRenda?.({ tipo: direcao === 'adicionar' ? 'aporte' : 'retirada', origem: item.apelido, categoria: 'Cofrinhos pessoais', valor: efetivo, observacao: `${direcao === 'adicionar' ? 'Aporte em' : 'Retirada de'} ${item.apelido}` });
    }
    setValorAjuste('');
    setAjusteAberto(null);
  };

  const abrirNovoExtra = () => {
    setExtraEditandoId(null);
    setExtraForm(EXTRA_VAZIO);
    setModalExtra(true);
  };

  const abrirEditarExtra = (item) => {
    setExtraEditandoId(item.id);
    setExtraForm({
      banco: item.banco || 'Outros',
      apelido: item.apelido || '',
      titular: item.titular || 'Márcio',
      categoria: item.categoria === 'doceria' ? 'doceria' : 'pessoal',
      percentualCDI: String(item.percentualCDI ?? 100),
      tetoAporte: item.tetoAporte == null ? '' : String(item.tetoAporte),
      saldo: String(item.saldo ?? 0),
    });
    setModalExtra(true);
  };

  const salvarExtra = (e) => {
    e.preventDefault();
    const apelido = extraForm.apelido.trim();
    if (!apelido) return;
    const tetoNum = extraForm.tetoAporte === '' ? null : Math.max(0, Number(String(extraForm.tetoAporte).replace(',', '.')) || 0);
    const ok = onSalvarCofrinhoExtra?.({
      id: extraEditandoId || undefined,
      banco: extraForm.banco || 'Outros',
      apelido,
      titular: extraForm.titular.trim() || 'Márcio',
      categoria: extraForm.categoria === 'doceria' ? 'doceria' : 'pessoal',
      percentualCDI: Math.max(0, Number(String(extraForm.percentualCDI).replace(',', '.')) || 100),
      tetoAporte: tetoNum,
      saldo: Math.max(0, Number(String(extraForm.saldo).replace(',', '.')) || 0),
      ativo: true,
    });
    if (ok !== false) {
      setModalExtra(false);
      setExtraEditandoId(null);
      setExtraForm(EXTRA_VAZIO);
    }
  };

  const cofrinho = (id, titulo, descricao, Icone, somenteLeitura = false, extra = null) => {
    const estilo = ESTILOS_BANCO[BANCO_POR_CONTA[id]] || ESTILOS_BANCO.Outros;
    return (
      <div className={`relative overflow-hidden rounded-2xl border ${estilo.borda} bg-gradient-to-br ${estilo.gradiente} p-5 shadow-lg`}>
        <div className="pointer-events-none absolute inset-0 bg-slate-950/55" />
        <div className="relative z-10">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <Icone className={`h-6 w-6 shrink-0 ${estilo.destaque}`} />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-white">{titulo}</p>
                  <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${estilo.badge}`}>{estilo.banco}</span>
                </div>
                <p className="mt-0.5 text-[10px] text-slate-300">{descricao}</p>
              </div>
            </div>
            {somenteLeitura && <span className="shrink-0 text-[10px] text-sky-300">Somente leitura</span>}
          </div>
          <p className="mt-5 text-2xl font-bold text-white">{mostrarSaldo(saldos[id])}</p>
          {!somenteLeitura && (
            <>
              <div className="mt-4 flex gap-2">
                <button type="button" disabled={id === 'picpayMarcio121' && saldos[id] >= 10000} onClick={() => { setAjusteAberto(`${id}:adicionar`); setValorAjuste(''); }} className="flex-1 cursor-pointer rounded-lg bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200 disabled:opacity-40"><Plus className="mr-1 inline h-3.5 w-3.5" />Colocar</button>
                <button type="button" onClick={() => { setAjusteAberto(`${id}:retirar`); setValorAjuste(''); }} className="flex-1 cursor-pointer rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200"><Minus className="mr-1 inline h-3.5 w-3.5" />Retirar</button>
                <button type="button" onClick={() => { setConciliacaoAberta(id); setConciliacao(''); }} className="cursor-pointer rounded-lg border border-slate-600/80 bg-slate-950/50 px-2 text-[10px] text-slate-200">Conciliar</button>
              </div>
              {id === 'picpayMarcio121' && saldos[id] >= 10000 && <p className="mt-2 rounded-lg bg-emerald-500/15 p-2 text-[10px] text-emerald-200">Teto de aporte 100% completo • Juros compostos a 121% livres. Novos aportes devem ir para os Nubanks.</p>}
              {ajusteAberto?.startsWith(`${id}:`) && (
                <form onSubmit={(e) => { e.preventDefault(); ajustarSaldo(id, ajusteAberto.endsWith('adicionar') ? 'adicionar' : 'retirar'); }} className="mt-3 flex gap-2">
                  <input autoFocus type="number" min="0.01" step="0.01" value={valorAjuste} onChange={(e) => setValorAjuste(e.target.value)} placeholder="Valor (R$)" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
                  <button type="submit" className="cursor-pointer rounded-lg bg-emerald-500 px-3 text-slate-950"><Check className="h-4 w-4" /></button>
                </form>
              )}
              {conciliacaoAberta === id && (
                <form onSubmit={(e) => { e.preventDefault(); const valor = Number(String(conciliacao).replace(',', '.')); if (Number.isFinite(valor) && valor >= 0) { onConciliarSaldoConta?.(id, valor); setConciliacaoAberta(null); } }} className="mt-3 flex gap-2">
                  <input autoFocus type="number" min="0" step="0.01" value={conciliacao} onChange={(e) => setConciliacao(e.target.value)} placeholder="Saldo real no app do banco (R$)" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
                  <button type="submit" className="cursor-pointer rounded-lg bg-sky-500 px-3 text-slate-950">OK</button>
                </form>
              )}
            </>
          )}
          {extra}
        </div>
      </div>
    );
  };

  const renderCofrinhoExtra = (item) => {
    const estilo = ESTILOS_BANCO[item.banco] || ESTILOS_BANCO.Outros;
    const chave = `extra-${item.id}`;
    const saldo = Number(item.saldo) || 0;
    const tetoAtingido = item.tetoAporte > 0 && saldo >= item.tetoAporte;
    return (
      <div key={item.id} className={`relative overflow-hidden rounded-2xl border ${estilo.borda} bg-gradient-to-br ${estilo.gradiente} p-5 shadow-lg`}>
        <div className="pointer-events-none absolute inset-0 bg-slate-950/55" />
        <div className="relative z-10">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate text-sm font-bold text-white">{item.apelido}</p>
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase ${estilo.badge}`}>{estilo.banco}</span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-300">
                {item.titular} • {item.percentualCDI}% CDI{item.tetoAporte > 0 ? ` • teto ${mostrarSaldo(item.tetoAporte)}` : ''}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button type="button" onClick={() => abrirEditarExtra(item)} aria-label={`Editar ${item.apelido}`} className="cursor-pointer rounded-lg border border-slate-600/70 bg-slate-950/60 p-1.5 text-slate-300 hover:text-emerald-300"><Pencil className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={async () => { if (await confirmar({ titulo: 'Excluir cofrinho', mensagem: `Excluir o cofrinho "${item.apelido}"?`, confirmarTexto: 'Excluir', perigo: true })) onRemoverCofrinhoExtra?.(item.id); }} aria-label={`Excluir ${item.apelido}`} className="cursor-pointer rounded-lg border border-slate-600/70 bg-slate-950/60 p-1.5 text-slate-300 hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          </div>
          <p className="mt-5 text-2xl font-bold text-white">{mostrarSaldo(saldo)}</p>
          <div className="mt-4 flex gap-2">
            <button type="button" disabled={tetoAtingido} onClick={() => { setAjusteAberto(`${chave}:adicionar`); setValorAjuste(''); }} className="flex-1 cursor-pointer rounded-lg bg-emerald-500/20 px-3 py-2 text-xs font-bold text-emerald-200 disabled:opacity-40"><Plus className="mr-1 inline h-3.5 w-3.5" />Colocar</button>
            <button type="button" onClick={() => { setAjusteAberto(`${chave}:retirar`); setValorAjuste(''); }} className="flex-1 cursor-pointer rounded-lg bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-200"><Minus className="mr-1 inline h-3.5 w-3.5" />Retirar</button>
            <button type="button" onClick={() => { setConciliacaoAberta(chave); setConciliacao(''); }} className="cursor-pointer rounded-lg border border-slate-600/80 bg-slate-950/50 px-2 text-[10px] text-slate-200">Conciliar</button>
          </div>
          {tetoAtingido && <p className="mt-2 rounded-lg bg-emerald-500/15 p-2 text-[10px] text-emerald-200">Teto de aporte atingido • Rendimento continua livre.</p>}
          {ajusteAberto?.startsWith(`${chave}:`) && (
            <form onSubmit={(e) => { e.preventDefault(); ajustarSaldoExtra(item, ajusteAberto.endsWith('adicionar') ? 'adicionar' : 'retirar'); }} className="mt-3 flex gap-2">
              <input autoFocus type="number" min="0.01" step="0.01" value={valorAjuste} onChange={(e) => setValorAjuste(e.target.value)} placeholder="Valor (R$)" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
              <button type="submit" className="cursor-pointer rounded-lg bg-emerald-500 px-3 text-slate-950"><Check className="h-4 w-4" /></button>
            </form>
          )}
          {conciliacaoAberta === chave && (
            <form onSubmit={(e) => { e.preventDefault(); const valor = Number(String(conciliacao).replace(',', '.')); if (Number.isFinite(valor) && valor >= 0) { onConciliarCofrinhoExtra?.(item.id, valor); setConciliacaoAberta(null); } }} className="mt-3 flex gap-2">
              <input autoFocus type="number" min="0" step="0.01" value={conciliacao} onChange={(e) => setConciliacao(e.target.value)} placeholder="Saldo real no app do banco (R$)" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              <button type="submit" className="cursor-pointer rounded-lg bg-sky-500 px-3 text-slate-950">OK</button>
            </form>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <AlertasVencimento
        alertas={alertasFatura}
        cartoes={dados.cartoes || []}
        ocultarSaldos={ocultarSaldos}
        onConfirmarPagamento={onAbrirPagamento}
      />

      <ResumoComoEstou dados={dados} hojeISO={hojeISO} ocultarSaldos={ocultarSaldos} onAbrirAba={onAbrirAba} />

      <div className="flex justify-end">
        <button type="button" onClick={abrirNovoExtra} className="cursor-pointer rounded-xl bg-sky-400 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-sky-300">+ Novo Cofrinho</button>
      </div>

      <section className="grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 md:col-span-2">
          <p className="text-xs uppercase text-emerald-300">Patrimônio Pessoal Total</p>
          <p className="mt-1 text-3xl font-black text-white">{mostrarSaldo(patrimonioPessoal)}</p>
          <p className="mt-3 text-xs text-slate-400">Renda Passiva Mensal Estimada: <strong className="text-emerald-300">{mostrarSaldo(rendaPassiva)}</strong></p>
        </div>
        <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-5">
          <p className="text-xs text-amber-300">JM Docinhos (PJ Separado)</p>
          <p className="mt-1 text-xl font-bold text-white">{mostrarSaldo(saldos.picpayJMDocinhos + caixaGiro + totalExtrasDoceria)}</p>
          <p className="text-[10px] text-slate-400">Cofrinho 110% + Caixa de Giro{totalExtrasDoceria > 0 ? ' + Extras PJ' : ''}</p>
        </div>
      </section>

      <section className="space-y-2">
        {percentualCasa >= 80 && <div role="alert" className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200"><AlertTriangle className="mr-2 inline h-4 w-4" />{percentualCasa >= 100 ? 'Meta da Casa atingida' : 'Atenção: gastos da Casa em 80% da meta'} — {mostrarSaldo(gastoCasaTotal)} de {mostrarSaldo(metaCasa)}.</div>}
        {(totalComprasPicPay < 10 || !regra121Cumprida) && <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs text-emerald-200">{totalComprasPicPay < 10 && `Faltam ${10 - totalComprasPicPay} compras no PicPay este mês.`} {!regra121Cumprida && ' Mantenha o critério do Cofrinho 121% CDI ativo.'}</div>}
        {faturasVencendo.length > 0 && <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">Faturas vencendo nos próximos 7 dias: {faturasVencendo.map((c) => c.apelido || c.nome || c.modelo).join(', ')}.</div>}
      </section>

      <section>
        <p className="text-xs uppercase tracking-wider text-emerald-400">Mapa real de contas</p>
        <h2 className="mt-1 mb-3 text-xl font-bold text-white">Contas Pessoais (Casal)</h2>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {cofrinho('picpayMarcio121', 'PicPay Márcio 121%', 'Cofrinho turbinado • teto de R$ 10.000', ShieldCheck, false, <label className="mt-3 flex gap-2 text-xs text-emerald-100"><input type="checkbox" checked={regra121Cumprida} onChange={(e) => onAtualizarRegraPicPay121(e.target.checked)} />Regra 121% cumprida este mês</label>)}
          {cofrinho('nubankMarcio', 'Nubank Márcio', 'Reserva fixa • meta individual R$ 5.000', Wallet)}
          {cofrinho('nubankJoelia', 'Nubank Joélia', 'Reserva fixa • meta individual R$ 5.000', Wallet)}
          {cofrinho('bancoInter', 'Banco Inter', 'Tesouro + FIIs + Ações + Exterior + Cripto', ShieldCheck, true)}
          {cofrinho('mercadoPago', 'Mercado Pago', '105% CDI até R$ 20k • 100% excedente', Wallet)}
          {extrasPessoais.map(renderCofrinhoExtra)}
        </div>
      </section>

      <section>
        <p className="text-xs uppercase tracking-wider text-amber-400">Caixa JM Docinhos (PJ Separado)</p>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          {cofrinho('picpayJMDocinhos', 'Cofrinho 110% CDI', 'Caixa da doceria • sincronizado', Store, true, <p className="mt-3 text-[10px] text-amber-200">Teto: {mostrarSaldo(tetoDoceria)}</p>)}
          <div className="rounded-2xl border border-amber-500/20 bg-slate-900/80 p-5">
            <p className="text-sm font-bold text-white">Caixa de Giro</p>
            <p className="mt-2 text-2xl font-bold text-white">{mostrarSaldo(caixaGiro)}</p>
            <button type="button" onClick={() => onAbrirAba('doceria')} className="mt-4 cursor-pointer rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950">Abrir Doceria</button>
          </div>
          {extrasDoceria.map(renderCofrinhoExtra)}
        </div>
      </section>

      <section className="rounded-2xl border border-amber-500/25 bg-slate-900/80 p-5">
        <div className="flex justify-between">
          <div>
            <p className="text-xs uppercase text-amber-300">Reserva Pessoal do Casal</p>
            <p className="mt-1 text-2xl font-bold text-white">Meta de {formatBRL(META_RESERVA_PESSOAL)}</p>
          </div>
          <p className="text-lg font-bold text-emerald-300">{formatarPercentualBR(percentualReserva)}</p>
        </div>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-800"><div className="h-full bg-gradient-to-r from-emerald-500 to-amber-400" style={{ width: `${percentualReserva}%` }} /></div>
        <div className="mt-2 flex justify-between text-xs text-slate-400"><span>Saldo considerado: {mostrarSaldo(totalReserva)}</span><span>Faltam {mostrarSaldo(fromCentavos(reserva.faltamCentavos))}</span></div>
        <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <p className="rounded-lg bg-slate-950/70 p-2 text-slate-300">Nubank Márcio: faltam <strong className="text-amber-300">{mostrarSaldo(fromCentavos(reserva.nubankMarcio.faltamCentavos))}</strong>.</p>
          <p className="rounded-lg bg-slate-950/70 p-2 text-slate-300">Nubank Joélia: faltam <strong className="text-amber-300">{mostrarSaldo(fromCentavos(reserva.nubankJoelia.faltamCentavos))}</strong>.</p>
        </div>
      </section>

      <section className="rounded-2xl border border-emerald-500/20 bg-slate-900/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase text-emerald-400">Planejamento</p>
            <h3 className="mt-1 text-lg font-bold text-white">Aporte Mensal Base</h3>
          </div>
          {aporteAberto ? (
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const valor = Number(String(aporteInput).replace(',', '.')); if (Number.isFinite(valor) && valor >= 0) { onSalvarAportePadrao(valor); setAporteAberto(false); } }}>
              <input autoFocus type="number" min="0" step="0.01" value={aporteInput} onChange={(e) => setAporteInput(e.target.value)} className="w-40 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
              <button type="submit" className="cursor-pointer rounded-lg bg-emerald-500 px-3 text-slate-950"><Check className="h-4 w-4" /></button>
            </form>
          ) : (
            <button type="button" onClick={() => setAporteAberto(true)} className="cursor-pointer rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300">{ocultarSaldos ? 'R$ •••••' : formatBRL(dados.aporteMensalBase)} · Editar</button>
          )}
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5 lg:col-span-2">
          <p className="text-xs uppercase text-slate-400">Orçamento da Casa (Cartões Pessoais)</p>
          <p className="mt-1 text-4xl font-bold text-white">{mostrarSaldo(gastoCasaTotal)}</p>
          <span className={`mt-2 inline-block rounded-full px-3 py-1 text-xs ${gastoCasaTotal <= metaCasa ? 'bg-emerald-500/15 text-emerald-400' : 'bg-amber-500/15 text-amber-400'}`}>{gastoCasaTotal <= metaCasa ? 'Dentro da meta' : 'Acima da meta'}</span>
          <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-800"><div className="h-full bg-gradient-to-r from-emerald-500 to-amber-400" style={{ width: `${Math.min(100, percentualCasa)}%` }} /></div>
          <div className="mt-2 flex justify-between text-xs text-slate-400"><span>Folga restante: {mostrarSaldo(Math.max(0, metaCasa - gastoCasaTotal))}</span><span>Meta mensal: {mostrarSaldo(metaCasa)}</span></div>
        </div>
        <div onClick={() => onAbrirAba('radar')} className="cursor-pointer rounded-2xl border border-emerald-500/30 bg-slate-900/80 p-5">
          <p className="flex items-center gap-1.5 text-xs uppercase text-emerald-400"><Sparkles className="h-3.5 w-3.5" /> Melhor Oportunidade Hoje</p>
          {melhorAtivo ? (
            <>
              <p className="mt-2 text-2xl font-bold text-white">{melhorAtivo.ticker} • {mostrarSaldo(melhorAtivo.preco)}</p>
              <p className="mt-1 text-xs text-slate-400">Nota {melhorAtivo.score ?? '—'}/100 • DY {formatarPercentualBR(melhorAtivo.dyAnual || 0)}</p>
            </>
          ) : (
            <p className="mt-3 text-sm text-slate-400">Nenhum ativo analisado no momento.</p>
          )}
        </div>
      </section>

      {modalExtra && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form onSubmit={salvarExtra} className="w-full max-w-md space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">{extraEditandoId ? 'Editar Cofrinho' : 'Novo Cofrinho'}</h3>
              <button type="button" onClick={() => setModalExtra(false)} aria-label="Fechar modal cofrinho" className="cursor-pointer text-slate-400 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-400">Banco
                <select value={extraForm.banco} onChange={(e) => setExtraForm((f) => ({ ...f, banco: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  {LISTA_BANCOS.map((b) => <option key={b} value={b}>{b}</option>)}
                </select>
              </label>
              <label className="text-xs text-slate-400">Categoria
                <select value={extraForm.categoria} onChange={(e) => setExtraForm((f) => ({ ...f, categoria: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white">
                  <option value="pessoal">Pessoal (Casal)</option>
                  <option value="doceria">JM Docinhos (PJ)</option>
                </select>
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-400">Apelido
                <input required value={extraForm.apelido} onChange={(e) => setExtraForm((f) => ({ ...f, apelido: e.target.value }))} placeholder="Ex: Reserva Viagem" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              </label>
              <label className="text-xs text-slate-400">Titular
                <input value={extraForm.titular} onChange={(e) => setExtraForm((f) => ({ ...f, titular: e.target.value }))} placeholder="Márcio ou Joélia" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              </label>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-xs text-slate-400">% do CDI
                <input type="number" min="0" step="0.1" value={extraForm.percentualCDI} onChange={(e) => setExtraForm((f) => ({ ...f, percentualCDI: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              </label>
              <label className="text-xs text-slate-400">Teto (opcional)
                <input type="number" min="0" step="0.01" value={extraForm.tetoAporte} onChange={(e) => setExtraForm((f) => ({ ...f, tetoAporte: e.target.value }))} placeholder="Sem teto" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              </label>
              <label className="text-xs text-slate-400">Saldo atual (R$)
                <input type="number" min="0" step="0.01" value={extraForm.saldo} onChange={(e) => setExtraForm((f) => ({ ...f, saldo: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
              </label>
            </div>
            <button type="submit" className="w-full cursor-pointer rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400">Salvar Cofrinho</button>
          </form>
        </div>
      )}
    </>
  );
}