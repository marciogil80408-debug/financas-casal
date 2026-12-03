import { useEffect, useState } from 'react';
import {
  ArrowRightLeft, Check, ChevronLeft, ChevronRight, CreditCard, Pencil, Plus, RotateCcw, Shield,
  Trash2, Undo2, Wallet, Wifi, X,
} from 'lucide-react';
import { formatBRL } from '../../utils/simulacao';
import { ESTILOS_BANCO, obterTokens } from '../../utils/bancos';
import {
  chaveFatura,
  competenciaAbertaDoCartao,
  competenciaEmFoco,
  datasDaFatura,
  fromCentavos,
  itensDaFatura,
  itensJMPendentes,
  limiteBloqueadoCentavos,
  parcelaCorrenteDaCompra,
  podeConfirmarPagamento,
  resumoDaFatura,
  rotuloFatura,
} from '../../utils/fatura';
import { formatarDiaMes, mesDe, somarMeses } from '../../utils/datas';
import { FLAGS } from '../../config/flags';
import useConfirm from '../../shared/hooks/useConfirm';
import AlertasVencimento from './AlertasVencimento';
import StatusFaturaChip from './StatusFaturaChip';

const ROTULOS_MES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const rotuloMesCurto = (mesISO) => ROTULOS_MES[Number(String(mesISO).slice(5, 7)) - 1] || mesISO;
/** Mês (AAAA-MM) do vencimento da fatura de uma competência — é como o banco chama a fatura. */
const mesDoVencimento = (cartao, competencia) => mesDe(datasDaFatura(cartao, competencia).vencimentoOriginalISO);

const REGEX_HEX = /^#[0-9a-f]{6}$/i;

const CARTAO_VAZIO = {
  modelo: 'PicPay',
  apelido: '',
  titular: 'Márcio',
  funcao: 'Uso geral',
  limiteTotal: '',
  diaFechamento: '1',
  diaVencimento: '10',
  corPersonalizada: '',
};

const COMPRA_VAZIA = {
  descricao: '',
  tipo: 'avista',
  valorParcela: '',
  parcelaAtual: '1',
  totalParcelas: '2',
  categoria: 'Outros',
  centroCusto: 'Casa',
};

const formatarTitular = (nome) => (
  nome === 'Joélia' ? 'JOÉLIA SOARES' : 'MÁRCIO GIL'
);

const nomeCartao = (c) => c?.apelido || c?.nome || `${c?.modelo || 'Cartão'} • ${c?.titular || ''}`;
const somarCentavos = (itens) => itens.reduce((total, item) => total + item.valorCentavos, 0);

export default function CartoesTab({
  dados,
  categorias,
  centrosCusto,
  modelos,
  hojeISO,
  alertas = [],
  pedidoFoco = null,
  onSalvarCartao,
  onRemoverCartao,
  onRegistrarCompra,
  onEditarCompra,
  onRemoverCompra,
  onVirarMes,
  onContarCompraPicPay,
  onFazerAcertoJM,
  onAbrirPagamento,
  onDesfazerPagamento,
  ocultarSaldos = false,
}) {
  const confirmar = useConfirm();
  const [filtroTitular, setFiltroTitular] = useState('todos');
  const [filtroCentroCusto, setFiltroCentroCusto] = useState('todos');
  const [modalCartaoAberto, setModalCartaoAberto] = useState(false);
  const [cartaoEmEdicao, setCartaoEmEdicao] = useState(null);
  const [formCartao, setFormCartao] = useState(CARTAO_VAZIO);
  const [cartaoParaCompra, setCartaoParaCompra] = useState(null);
  const [formCompra, setFormCompra] = useState(COMPRA_VAZIA);
  const [erroFormulario, setErroFormulario] = useState('');
  const [mensagemAcerto, setMensagemAcerto] = useState('');
  const [origemAcerto, setOrigemAcerto] = useState('combinado');
  const [cartaoSelecionadoId, setCartaoSelecionadoId] = useState(null);
  const [competenciasEscolhidas, setCompetenciasEscolhidas] = useState({});
  const [pedidoFocoVisto, setPedidoFocoVisto] = useState(null);
  const valorMonetario = (valor) => (ocultarSaldos ? 'R$ •••••' : formatBRL(valor));

  // Pedido vindo de fora (ex.: "Abrir o Acerto JM" no modal de pagamento): abre o cartão e a fatura.
  if (pedidoFoco && pedidoFoco !== pedidoFocoVisto) {
    setPedidoFocoVisto(pedidoFoco);
    setCartaoSelecionadoId(pedidoFoco.cartaoId);
    if (pedidoFoco.competencia) {
      setCompetenciasEscolhidas((atual) => ({ ...atual, [pedidoFoco.cartaoId]: pedidoFoco.competencia }));
    }
  }
  useEffect(() => {
    if (!pedidoFoco) return;
    document.getElementById(`acerto-jm-${pedidoFoco.cartaoId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [pedidoFoco]);

  const cartoesTodos = Array.isArray(dados.cartoes) ? dados.cartoes : [];
  const cartoesAtivos = cartoesTodos.filter((cartao) => cartao.ativo !== false);
  const compras = Array.isArray(dados.comprasCartao) ? dados.comprasCartao : [];
  const faturas = dados.faturas && typeof dados.faturas === 'object' ? dados.faturas : {};
  const movimentosLegados = Array.isArray(dados.movimentosCartoes) ? dados.movimentosCartoes : [];
  const mesCalendario = mesDe(hojeISO);
  const cartoesFiltrados = cartoesAtivos.filter((cartao) => (
    (filtroTitular === 'todos' || cartao.titular === filtroTitular) &&
    (filtroCentroCusto === 'todos' || compras.some((compra) => compra.cartaoId === cartao.id && compra.centroCusto === filtroCentroCusto))
  ));

  const competenciaFocoDo = (cartao) => competenciaEmFoco({ cartao, compras, faturas, hojeISO });
  const competenciaDo = (cartao) => competenciasEscolhidas[cartao.id] || competenciaFocoDo(cartao);
  const resumoFaturaDo = (cartao, competencia) => resumoDaFatura({
    cartao, competencia, compras, faturaDoc: faturas[chaveFatura(cartao.id, competencia)], hojeISO,
  });

  const resumoCartao = (cartao) => {
    const competencia = competenciaDo(cartao);
    const resumoFatura = resumoFaturaDo(cartao, competencia);
    const aberta = competenciaAbertaDoCartao(cartao, hojeISO);
    // Saldo antigo só existe enquanto o cartão não foi migrado para o ciclo real.
    const legacy = cartao.legadoMigrado ? 0 : Math.max(
      0,
      (Number(cartao.gasto) || 0) - (Number(cartao.gastoComprasNovasMes) || 0)
    );
    const fatura = fromCentavos(resumoFatura.totalCentavos);
    const limiteBloqueado = legacy + fromCentavos(limiteBloqueadoCentavos({ cartao, compras, faturas, hojeISO }));
    const limiteTotal = Number(cartao.limiteTotal ?? cartao.meta) || 0;
    const percentualUso = limiteTotal > 0
      ? (limiteBloqueado / limiteTotal) * 100
      : limiteBloqueado > 0 ? 100 : 0;
    const reembolsoJM = fromCentavos(somarCentavos(itensJMPendentes(compras, cartao.id, competencia)));
    const registros = compras.filter((compra) => compra.cartaoId === cartao.id);
    const comprasPicPay = cartao.modelo === 'PicPay'
      ? registros.filter((compra) => (
          compra.origem !== 'legado' &&
          compra.dataISO?.startsWith(`${mesCalendario}-`) &&
        (Number.isFinite(Number(compra.id)) ? Number(compra.id) > (Number(cartao.picpayContagemZeradaAte) || 0) : true)
      )).length +
        movimentosLegados.filter((movimento) => (
          movimento.cartaoId === cartao.id &&
            movimento.dataISO?.startsWith(`${mesCalendario}-`) &&
          (Number.isFinite(Number(movimento.id)) ? Number(movimento.id) > (Number(cartao.picpayContagemZeradaAte) || 0) : true) &&
          !registros.some((compra) => compra.id === movimento.id)
        )).length +
          (cartao.picpayContagemManualMes === mesCalendario
          ? Number(cartao.picpayContagemManual) || 0
          : 0)
      : 0;
    const projeccao = [0, 1, 2].map((offset) => {
      const comp = somarMeses(aberta, offset);
      return {
        chave: comp,
        rotulo: rotuloMesCurto(mesDoVencimento(cartao, comp)),
        valor: fromCentavos(somarCentavos(itensDaFatura(compras, cartao.id, comp))),
      };
    });

    return {
      competencia,
      resumoFatura,
      itens: resumoFatura.itens,
      pagamentos: faturas[chaveFatura(cartao.id, competencia)]?.pagamentos || [],
      legacy,
      fatura,
      limiteBloqueado,
      limiteDisponivel: Math.max(0, limiteTotal - limiteBloqueado),
      percentualUso,
      reembolsoJM,
      comprasPicPay,
      projeccao,
      cashbackPicPay: fatura * 0.013,
    };
  };

  const mudarCompetencia = (cartao, delta) => {
    setCompetenciasEscolhidas((atual) => ({ ...atual, [cartao.id]: somarMeses(competenciaDo(cartao), delta) }));
  };

  const iniciarNovoCartao = () => {
    setCartaoEmEdicao(null);
    setModalCartaoAberto(true);
    setFormCartao(CARTAO_VAZIO);
    setErroFormulario('');
  };

  const editarCartao = (cartao) => {
    setCartaoEmEdicao(cartao.id);
    setModalCartaoAberto(true);
    setFormCartao({
      id: cartao.id,
      modelo: cartao.modelo || 'PicPay',
      apelido: cartao.apelido || '',
      titular: cartao.titular || 'Márcio',
      funcao: cartao.funcao || cartao.tag || 'Uso geral',
      limiteTotal: String(cartao.limiteTotal ?? cartao.meta ?? 0),
      diaFechamento: String(cartao.diaFechamento ?? 1),
      diaVencimento: String(cartao.diaVencimento ?? 10),
      corPersonalizada: REGEX_HEX.test(cartao.corPersonalizada || '') ? cartao.corPersonalizada : '',
    });
    setErroFormulario('');
  };

  const salvarCartao = (event) => {
    event.preventDefault();
    if (onSalvarCartao(formCartao)) {
      setModalCartaoAberto(false);
      setCartaoEmEdicao(null);
      setErroFormulario('');
    } else {
      setErroFormulario('Confira os campos: limite não negativo e dias entre 1 e 31.');
    }
  };

  const iniciarCompra = (cartao) => {
    setCartaoParaCompra(cartao);
    setFormCompra(COMPRA_VAZIA);
    setErroFormulario('');
  };

  const editarCompra = (compra, cartao) => {
    setCartaoParaCompra(cartao);
    // "Parcela atual" = parcela na fatura aberta de hoje (calculada pelo ciclo real).
    const parcelaHoje = compra.tipo === 'parcelada' ? parcelaCorrenteDaCompra(compra, cartao, hojeISO) : 1;
    setFormCompra({ ...compra, valorParcela: String(compra.valorParcela ?? ''), parcelaAtual: String(parcelaHoje), totalParcelas: String(compra.totalParcelas ?? 1) });
    setErroFormulario('');
  };

  const registrarCompra = (event) => {
    event.preventDefault();
    const valor = Number(formCompra.valorParcela);
    const atual = formCompra.tipo === 'parcelada' ? Number(formCompra.parcelaAtual) : 1;
    const total = formCompra.tipo === 'parcelada' ? Number(formCompra.totalParcelas) : 1;
    if (!formCompra.descricao.trim() || !Number.isFinite(valor) || valor <= 0 ||
      !Number.isInteger(atual) || atual < 1 ||
      !Number.isInteger(total) || total < atual) {
      setErroFormulario('Informe a descrição, o valor e parcelas válidas.');
      return;
    }
    const payload = {
      ...formCompra,
      cartaoId: cartaoParaCompra.id,
      valorParcela: valor,
      parcelaAtual: atual,
      totalParcelas: total,
    };
    const sucesso = payload.id && onEditarCompra ? onEditarCompra(payload) : onRegistrarCompra(payload);
    if (sucesso) {
      setCartaoParaCompra(null);
      setErroFormulario('');
    } else {
      setErroFormulario('Não foi possível registrar a compra. Verifique os dados do cartão.');
    }
  };

  const confirmarAcerto = async (cartao, reembolso, competencia) => {
    const totalCaixa = (Number(dados.picpayDiaADiaDoceria) || 0) + (Number(dados.mercadoPagoDoceria) || 0);
    if (totalCaixa < reembolso) { setMensagemAcerto('Saldo insuficiente no Caixa de Giro Total.'); return; }
    const ok = await confirmar({
      titulo: 'Acerto JM Docinhos',
      mensagem: `Deduzir ${valorMonetario(reembolso)} do Cofrinho Doceria e marcar este cartão como acertado?`,
      confirmarTexto: 'Fazer acerto',
    });
    if (!ok) return;
    if (onFazerAcertoJM(cartao.id, origemAcerto, competencia)) {
      setMensagemAcerto(`Acerto de ${valorMonetario(reembolso)} registrado para ${nomeCartao(cartao)}.`);
    } else {
      setMensagemAcerto('Saldo insuficiente no Cofrinho Doceria para este acerto.');
    }
  };

  // Gastos por categoria: itens da fatura aberta (ciclo atual) de cada cartão + lançamentos antigos do mês.
  const itensAbertos = cartoesAtivos.flatMap((cartao) => itensDaFatura(compras, cartao.id, competenciaAbertaDoCartao(cartao, hojeISO)));
  const gastosPorCategoria = categorias.map((categoria) => {
    const comprasMes = fromCentavos(somarCentavos(itensAbertos.filter((item) => item.compra.categoria === categoria)));
    const idsNovos = new Set(compras.map((compra) => compra.id));
    const movimentos = movimentosLegados
      .filter((movimento) => (
        movimento.categoria === categoria &&
        movimento.dataISO?.startsWith(`${mesCalendario}-`) &&
        !idsNovos.has(movimento.id)
      ))
      .reduce((total, movimento) => total + (Number(movimento.valor) || 0), 0);
    return { categoria, total: comprasMes + movimentos };
  });

  // Projeção geral: soma, por mês de vencimento, das 3 próximas faturas de cada cartão ativo.
  const mesesBase = cartoesAtivos.map((cartao) => mesDoVencimento(cartao, competenciaAbertaDoCartao(cartao, hojeISO))).sort();
  const primeiroMesProjecao = mesesBase[0] || mesCalendario;
  const projecaoGeral = [0, 1, 2].map((offset) => {
    const mesVenc = somarMeses(primeiroMesProjecao, offset);
    const valor = cartoesAtivos.reduce((total, cartao) => {
      const aberta = competenciaAbertaDoCartao(cartao, hojeISO);
      return total + [0, 1, 2, 3]
        .map((delta) => somarMeses(aberta, delta))
        .filter((comp) => mesDoVencimento(cartao, comp) === mesVenc)
        .reduce((soma, comp) => soma + somarCentavos(itensDaFatura(compras, cartao.id, comp)), 0);
    }, 0);
    return { chave: mesVenc, rotulo: rotuloMesCurto(mesVenc), valor: fromCentavos(valor) };
  });

  const renderCartao = (cartao, indice) => {
    const resumo = resumoCartao(cartao);
    const { resumoFatura, competencia } = resumo;
    const selecionado = cartaoSelecionadoId === cartao.id;
    const estilo = ESTILOS_BANCO[cartao.modelo] || ESTILOS_BANCO.Outros;
    const tokens = obterTokens(cartao);
    const critico = resumo.percentualUso >= 90;
    const atencao = resumo.percentualUso >= 70 && !critico;
    const corBarra = critico ? 'bg-rose-500' : atencao ? 'bg-amber-400' : 'bg-emerald-500';
    const corBadge = critico ? 'border-rose-500/30 bg-rose-500/15 text-rose-300'
      : atencao ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
        : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300';
    const limite = Number(cartao.limiteTotal ?? cartao.meta) || 0;
    const comprasPicPay = resumo.comprasPicPay;
    const progressoPicPay = Math.min(100, (resumo.fatura / 5000) * 100);
    const { datas } = resumoFatura;
    const linhaFatura = `${rotuloFatura(datas)} · fecha ${formatarDiaMes(datas.fechamentoISO)} · vence ${formatarDiaMes(datas.vencimentoISO)}`;
    const ehFoco = competencia === competenciaFocoDo(cartao);

    return (
      <article key={cartao.id} style={{ zIndex: selecionado ? 30 : cartoesFiltrados.length - indice }} className={`relative rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-2xl transition-all duration-300 ${indice > 0 && !selecionado ? '-mt-14' : ''} ${selecionado ? 'ring-1 ring-emerald-400/40' : ''}`}>
        <button
          type="button"
          onClick={() => setCartaoSelecionadoId(selecionado ? null : cartao.id)}
          aria-expanded={selecionado}
          style={{
            backgroundImage: `linear-gradient(135deg, ${tokens.gradDe}, ${tokens.gradAte})`,
            color: tokens.texto,
            border: `1px solid ${tokens.borda}`,
          }}
          className={`relative block w-full overflow-hidden rounded-2xl p-5 text-left shadow-xl transition-all duration-300 ${selecionado ? 'aspect-[1.586/1]' : 'h-28 sm:h-32'}`}
        >
          <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full border border-white/10" />
          <div className="absolute -right-3 -top-5 h-32 w-32 rounded-full border border-white/10" />
          <div className="relative flex h-full flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] opacity-80">{estilo.banco}</p>
                <p className="mt-1 truncate text-sm font-semibold">{cartao.apelido || cartao.funcao || 'Cartão'}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <CreditCard className="h-6 w-6 opacity-80" />
                <StatusFaturaChip status={resumoFatura.status} compacto />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className={`relative h-8 w-10 overflow-hidden rounded-md ${estilo.chip}`}>
                <span className="absolute inset-y-0 left-1/3 border-l border-black/20" />
                <span className="absolute inset-y-0 right-1/3 border-l border-black/20" />
                <span className="absolute inset-x-0 top-1/2 border-t border-black/20" />
              </span>
              <Wifi className="h-5 w-5 rotate-90 opacity-75" />
              <span className="ml-auto text-[9px] font-semibold uppercase tracking-widest opacity-70">•••• •••• ••••</span>
            </div>
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[10px] uppercase tracking-[0.16em] opacity-70">{formatarTitular(cartao.titular)}</p>
                <p className="mt-1 truncate text-[11px] font-medium">{cartao.funcao}</p>
              </div>
              <div className="text-right">
                <p className="shrink-0 text-[10px] font-bold uppercase tracking-wider">{rotuloFatura(datas)}</p>
                <p className="mt-1 text-[11px] font-bold">{valorMonetario(resumo.fatura)}</p>
              </div>
            </div>
          </div>
        </button>

        {selecionado && <div className="space-y-4 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">{cartao.apelido || `${cartao.modelo} • ${cartao.titular}`}</h3>
            <p className="mt-0.5 text-[11px] text-slate-400">{cartao.titular} · {cartao.funcao}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FLAGS.virarMesLegado && (
              <button
                type="button"
                onClick={onVirarMes}
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-2 text-[10px] font-semibold text-slate-300 transition hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Virar Mês
              </button>
            )}
            <button
              type="button"
              onClick={() => iniciarCompra(cartao)}
              className="flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-2 text-[10px] font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" /> Compra
            </button>
            {cartao.modelo === 'PicPay' && (
              <button
                type="button"
                onClick={() => onContarCompraPicPay(cartao.id)}
                className="flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-500/30 px-2.5 py-2 text-[10px] font-semibold text-emerald-300 transition hover:bg-emerald-500/10"
              >
                +1 compra
              </button>
            )}
            <button
              type="button"
              onClick={() => editarCartao(cartao)}
              aria-label={`Editar ${cartao.nome}`}
              className="cursor-pointer rounded-lg border border-slate-700 p-2 text-slate-300 transition hover:border-slate-500"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onRemoverCartao(cartao.id)}
              aria-label={`Excluir ${cartao.nome}`}
              className="cursor-pointer rounded-lg border border-rose-500/20 p-2 text-rose-300 transition hover:bg-rose-500/10"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <section aria-label="Fatura" className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
          <div className="flex items-center justify-between gap-2">
            <button type="button" onClick={() => mudarCompetencia(cartao, -1)} aria-label="Fatura anterior" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 text-center">
              <p className="text-xs font-semibold text-white">{linhaFatura}</p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <StatusFaturaChip status={resumoFatura.status} />
                {!ehFoco && (
                  <button type="button" onClick={() => setCompetenciasEscolhidas((atual) => ({ ...atual, [cartao.id]: undefined }))} className="cursor-pointer text-[10px] text-sky-300 underline underline-offset-2">
                    voltar à fatura em foco
                  </button>
                )}
              </div>
            </div>
            <button type="button" onClick={() => mudarCompetencia(cartao, 1)} aria-label="Próxima fatura" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: 'Total', valor: fromCentavos(resumoFatura.totalCentavos) },
              { label: 'Pago', valor: fromCentavos(resumoFatura.pagoCentavos) },
              { label: 'Restante', valor: fromCentavos(resumoFatura.restanteCentavos) },
            ].map((item) => (
              <div key={item.label} className="rounded-lg bg-slate-900 p-2">
                <p className="text-[10px] text-slate-500">{item.label}</p>
                <p className="mt-0.5 text-sm font-bold text-white">{valorMonetario(item.valor)}</p>
              </div>
            ))}
          </div>
          {datas.vencimentoISO !== datas.vencimentoOriginalISO && (
            <p className="text-[10px] text-slate-400">Dia {formatarDiaMes(datas.vencimentoOriginalISO)} não é dia útil — o vencimento passa para {formatarDiaMes(datas.vencimentoISO)}.</p>
          )}
          {resumoFatura.status === 'anterior' && (
            <p className="text-[10px] text-slate-400">Fatura de antes do controle por ciclo (Fase 1): considerada já paga no banco, sem cobrança nem alerta.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {podeConfirmarPagamento(resumoFatura) && (
              <button
                type="button"
                onClick={() => onAbrirPagamento(cartao.id, competencia)}
                className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
              >
                <Wallet className="h-4 w-4" /> Confirmar pagamento
              </button>
            )}
            {resumo.pagamentos.length > 0 && (
              <button
                type="button"
                onClick={() => onDesfazerPagamento(cartao.id, competencia)}
                className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-600 px-4 text-xs font-semibold text-slate-200 transition hover:bg-slate-800"
              >
                <Undo2 className="h-4 w-4" /> Desfazer último pagamento
              </button>
            )}
          </div>
        </section>

        <div className="grid grid-cols-2 gap-2">
          {[
            { label: 'Limite Total', valor: limite },
            { label: 'Total da Fatura', valor: resumo.fatura },
            { label: 'Limite Bloqueado', valor: resumo.limiteBloqueado },
            { label: 'Limite Disponível', valor: resumo.limiteDisponivel },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3">
              <p className="text-[10px] text-slate-500">{item.label}</p>
              <p className="mt-1 text-sm font-bold text-white">{valorMonetario(item.valor)}</p>
            </div>
          ))}
        </div>
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[10px] text-slate-400">Uso do limite bloqueado</span>
            <span className={`rounded-full border px-2 py-1 text-[9px] font-semibold ${corBadge}`}>
              {critico ? 'Limite crítico' : atencao ? 'Atenção' : `${Math.round(resumo.percentualUso)}% usado`}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
            <div className={`h-full rounded-full transition-all ${corBarra}`} style={{
              width: `${Math.min(100, Math.max(0, resumo.percentualUso))}%`,
            }} />
          </div>
          {resumo.legacy > 0 && (
            <p className="mt-1 text-[9px] text-slate-500">
              Saldo legado de fatura sem compras detalhadas: {valorMonetario(resumo.legacy)}
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-slate-800 pt-3 text-[10px] text-slate-400">
          <span>Fecha dia {cartao.diaFechamento}</span>
          <span className="text-right">Vence dia {cartao.diaVencimento}</span>
        </div>

        {resumo.reembolsoJM > 0 && (
          <div id={`acerto-jm-${cartao.id}`} className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-amber-200">Reembolso JM Docinhos nesta fatura</p>
                <p className="mt-1 text-sm font-bold text-white">{valorMonetario(resumo.reembolsoJM)}</p>
              </div>
              <button
                type="button"
                disabled={(Number(dados.picpayDiaADiaDoceria) || 0) + (Number(dados.mercadoPagoDoceria) || 0) < resumo.reembolsoJM}
                onClick={() => confirmarAcerto(cartao, resumo.reembolsoJM, competencia)}
                className="flex cursor-pointer items-center gap-1 rounded-lg bg-amber-400 px-2.5 py-2 text-[10px] font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" /> Fazer Acerto com Cofrinho Doceria
              </button>
              <select value={origemAcerto} onChange={(event) => setOrigemAcerto(event.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-[10px] text-slate-300">
                <option value="combinado">Combinar PicPay + Mercado Pago</option>
                <option value="picpayDiaADiaDoceria">PicPay Dia a Dia</option>
                <option value="mercadoPagoDoceria">Mercado Pago Joélia</option>
              </select>
            </div>
            {(Number(dados.picpayDiaADiaDoceria) || 0) + (Number(dados.mercadoPagoDoceria) || 0) < resumo.reembolsoJM && (
              <p className="mt-2 text-[10px] text-rose-300">Saldo insuficiente no Cofrinho Doceria.</p>
            )}
          </div>
        )}

        {cartao.modelo === 'PicPay' && (
          <div className="space-y-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-emerald-100">Regra 110% CDI</p>
              <span className={`text-xs font-bold ${comprasPicPay >= 10 ? 'text-emerald-300' : 'text-slate-300'}`}>
                {comprasPicPay}/10 compras
              </span>
            </div>
            <div>
              <div className="mb-1 flex justify-between text-[10px] text-slate-400">
                <span>Missão PicPay Epic</span>
                <span>{valorMonetario(resumo.fatura)} / {valorMonetario(5000)}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-lime-300" style={{
                  width: `${progressoPicPay}%`,
                }} />
              </div>
              <p className="mt-1 text-[10px] text-slate-400">
                Meta R$ 5.000/mês para isenção · cashback estimado: {valorMonetario(resumo.cashbackPicPay)} (1,3%)
              </p>
            </div>
          </div>
        )}

        {resumo.itens.length > 0 && (
          <div className="space-y-2 border-t border-slate-800 pt-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Compras nesta fatura</p>
            {resumo.itens.map(({ compra, parcela, totalParcelas }) => (
              <div key={compra.id} className="flex items-start justify-between gap-2 rounded-lg bg-slate-950/60 p-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-200">{compra.descricao}</p>
                  <p className="mt-0.5 text-[9px] text-slate-500">
                    {compra.tipo === 'avista' ? 'À vista' : `${parcela} de ${totalParcelas}`} · {compra.categoria} · {compra.centroCusto}
                    {compra.reembolsadoMes === competencia && ' · JM acertado'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[10px] font-semibold text-white">{valorMonetario(compra.valorParcela)}</span>
                  <button
                    type="button"
                    onClick={() => editarCompra(compra, cartao)}
                    aria-label={`Editar ${compra.descricao}`}
                    className="cursor-pointer text-slate-500 transition hover:text-emerald-300"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoverCompra(compra.id)}
                    aria-label={`Remover ${compra.descricao}`}
                    className="cursor-pointer text-slate-500 transition hover:text-rose-300"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
          <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
            <Shield className="h-3.5 w-3.5 text-sky-300" /> Comprometido nos próximos 3 meses
          </div>
          <div className="grid grid-cols-3 gap-2">
            {resumo.projeccao.map((mes) => (
              <div key={mes.chave} className="text-center">
                <p className="text-[9px] capitalize text-slate-500">{mes.rotulo}</p>
                <p className="mt-0.5 text-xs font-bold text-sky-200">{valorMonetario(mes.valor)}</p>
              </div>
            ))}
          </div>
        </div>
        </div>}
      </article>
    );
  };

  const faturaConsolidada = cartoesFiltrados.reduce(
    (total, cartao) => total + fromCentavos(resumoFaturaDo(cartao, competenciaFocoDo(cartao)).totalCentavos),
    0
  );
  const corFormulario = REGEX_HEX.test(formCartao.corPersonalizada || '') ? formCartao.corPersonalizada : '';
  const tokensFormulario = obterTokens({ modelo: formCartao.modelo, corPersonalizada: corFormulario });

  return (
    <>
      <AlertasVencimento
        alertas={alertas}
        cartoes={cartoesAtivos}
        ocultarSaldos={ocultarSaldos}
        onConfirmarPagamento={onAbrirPagamento}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Meus cartões</h2>
          <p className="mt-1 text-xs text-slate-400">Limites, compras, parcelas e acertos em um só lugar.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {FLAGS.virarMesLegado && (
            <button
              type="button"
              onClick={onVirarMes}
              className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" /> Virar Mês
            </button>
          )}
          <button
            type="button"
            onClick={iniciarNovoCartao}
            className="flex cursor-pointer items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
          >
            <Plus className="h-4 w-4" /> Adicionar cartão
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs text-slate-400">Titular:</span>
        {[
          { id: 'todos', label: 'Todos' },
          { id: 'Márcio', label: 'Márcio' },
          { id: 'Joélia', label: 'Joélia' },
        ].map((filtro) => (
          <button
            key={filtro.id}
            type="button"
            onClick={() => setFiltroTitular(filtro.id)}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              filtroTitular === filtro.id
                ? 'bg-emerald-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700'
            }`}
          >
            {filtro.label}
          </button>
        ))}
        <span className="ml-3 mr-1 text-xs text-slate-400">Centro de custo:</span>
        {['todos', ...(centrosCusto || [])].map((centro) => (
          <button key={centro} type="button" onClick={() => setFiltroCentroCusto(centro)} className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold ${filtroCentroCusto === centro ? 'bg-amber-400 text-slate-950' : 'border border-slate-800 bg-slate-900 text-slate-300'}`}>
            {centro === 'todos' ? 'Todos' : centro}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-500/20 bg-gradient-to-r from-emerald-500/10 to-amber-500/5 p-4">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300">Fatura consolidada (faturas em foco)</p>
          <p className="mt-1 text-2xl font-black text-white">{valorMonetario(faturaConsolidada)}</p>
        </div>
        <p className="text-right text-[11px] text-slate-400">{cartoesFiltrados.length} cartão(ões) no filtro atual</p>
      </div>

      {mensagemAcerto && (
        <p role="status" className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-200">
          {mensagemAcerto}
        </p>
      )}

      {cartoesFiltrados.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 p-8 text-center text-sm text-slate-400">
          Nenhum cartão cadastrado para este filtro.
        </div>
      ) : (
        <div className="mx-auto flex max-w-3xl flex-col px-1 pb-2">
          {cartoesFiltrados.map(renderCartao)}
        </div>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <div className="mb-3">
          <h3 className="text-sm font-bold text-white">Gastos por categoria neste mês</h3>
          <p className="mt-1 text-[10px] text-slate-500">
            Considera as compras da fatura aberta de cada cartão (ciclo atual) e lançamentos antigos do mês com categoria.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {gastosPorCategoria.map(({ categoria, total }) => (
            <div key={categoria} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="truncate text-[10px] text-slate-400">{categoria}</p>
              <p className="mt-1 text-sm font-bold text-white">{valorMonetario(total)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
        <h3 className="text-sm font-bold text-white">Projeção geral de parcelas</h3>
        <div className="grid grid-cols-3 gap-2">
          {projecaoGeral.map((mes) => (
            <div key={mes.chave} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-center">
              <p className="text-[10px] capitalize text-slate-400">{mes.rotulo}</p>
              <p className="mt-1 text-sm font-bold text-sky-200">{valorMonetario(mes.valor)}</p>
            </div>
          ))}
        </div>
      </section>

      {modalCartaoAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={salvarCartao} className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-white">{cartaoEmEdicao ? 'Editar cartão' : 'Cadastrar cartão'}</h3>
              <button type="button" onClick={() => { setModalCartaoAberto(false); setCartaoEmEdicao(null); }} aria-label="Fechar cadastro de cartão">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs text-slate-400">
                Banco / modelo
                <select
                  required
                  value={formCartao.modelo}
                  onChange={(event) => setFormCartao((atual) => ({ ...atual, modelo: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                >
                  {modelos.map((modelo) => <option key={modelo}>{modelo}</option>)}
                </select>
              </label>
              <label className="text-xs text-slate-400">
                Titular
                <select
                  required
                  value={formCartao.titular}
                  onChange={(event) => setFormCartao((atual) => ({ ...atual, titular: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                >
                  <option>Márcio</option>
                  <option>Joélia</option>
                </select>
              </label>
              <label className="text-xs text-slate-400">
                Apelido (opcional)
                <input
                  value={formCartao.apelido}
                  maxLength="40"
                  onChange={(event) => setFormCartao((atual) => ({ ...atual, apelido: event.target.value }))}
                  placeholder="Ex.: Cartão da casa"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                />
              </label>
              <label className="text-xs text-slate-400">
                Função / etiqueta
                <input
                  required
                  value={formCartao.funcao}
                  maxLength="50"
                  onChange={(event) => setFormCartao((atual) => ({ ...atual, funcao: event.target.value }))}
                  placeholder="Ex.: Casa e família"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                />
              </label>
              <label className="text-xs text-slate-400">
                Limite total (R$)
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={formCartao.limiteTotal}
                  onChange={(event) => setFormCartao((atual) => ({ ...atual, limiteTotal: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-slate-400">
                  Fechamento
                  <input
                    required
                    type="number"
                    min="1"
                    max="31"
                    value={formCartao.diaFechamento}
                    onChange={(event) => setFormCartao((atual) => ({ ...atual, diaFechamento: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-slate-400">
                  Vencimento
                  <input
                    required
                    type="number"
                    min="1"
                    max="31"
                    value={formCartao.diaVencimento}
                    onChange={(event) => setFormCartao((atual) => ({ ...atual, diaVencimento: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                  />
                </label>
              </div>
              <div className="text-xs text-slate-400 sm:col-span-2">
                <span>Cor personalizada (opcional)</span>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <input
                    type="color"
                    aria-label="Escolher cor personalizada"
                    value={corFormulario || tokensFormulario.marca}
                    onChange={(event) => setFormCartao((atual) => ({ ...atual, corPersonalizada: event.target.value.toUpperCase() }))}
                    className="h-11 w-14 cursor-pointer rounded-lg border border-slate-700 bg-slate-950"
                  />
                  <span
                    className="flex h-11 flex-1 items-center rounded-lg px-3 text-xs font-bold"
                    style={{ backgroundImage: `linear-gradient(135deg, ${tokensFormulario.gradDe}, ${tokensFormulario.gradAte})`, color: tokensFormulario.texto, border: `1px solid ${tokensFormulario.borda}` }}
                  >
                    {corFormulario ? `Cor própria ${corFormulario}` : `Cor oficial: ${formCartao.modelo}`}
                  </span>
                  {corFormulario && (
                    <button type="button" onClick={() => setFormCartao((atual) => ({ ...atual, corPersonalizada: '' }))} className="min-h-11 cursor-pointer rounded-lg border border-slate-700 px-3 text-xs text-slate-300">
                      Usar cor do banco
                    </button>
                  )}
                </div>
              </div>
            </div>
            {erroFormulario && <p role="alert" className="text-xs text-rose-300">{erroFormulario}</p>}
            <button type="submit" className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400">
              <Check className="h-4 w-4" /> Salvar cartão
            </button>
          </form>
        </div>
      )}

      {cartaoParaCompra && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={registrarCompra} className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-white">{formCompra.id ? 'Editar compra' : 'Nova compra'}</h3>
                <p className="mt-1 text-xs text-slate-400">{cartaoParaCompra.apelido || cartaoParaCompra.nome}</p>
              </div>
              <button type="button" onClick={() => setCartaoParaCompra(null)} aria-label="Fechar compra">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <label className="block text-xs text-slate-400">
              Descrição
              <input
                required
                maxLength="80"
                value={formCompra.descricao}
                onChange={(event) => setFormCompra((atual) => ({ ...atual, descricao: event.target.value }))}
                placeholder="Ex.: Cama"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-400">
                Tipo de compra
                <select
                  value={formCompra.tipo}
                  onChange={(event) => setFormCompra((atual) => ({ ...atual, tipo: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                >
                  <option value="avista">À vista</option>
                  <option value="parcelada">Parcelada</option>
                </select>
              </label>
              <label className="text-xs text-slate-400">
                {formCompra.tipo === 'parcelada' ? 'Valor da parcela (R$)' : 'Valor à vista (R$)'}
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={formCompra.valorParcela}
                  onChange={(event) => setFormCompra((atual) => ({ ...atual, valorParcela: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                />
              </label>
            </div>
            {formCompra.tipo === 'parcelada' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-slate-400">
                  Parcela atual (na fatura aberta)
                  <input
                    required
                    type="number"
                    min="1"
                    max="999"
                    value={formCompra.parcelaAtual}
                    onChange={(event) => setFormCompra((atual) => ({ ...atual, parcelaAtual: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-slate-400">
                  Total de parcelas
                  <input
                    required
                    type="number"
                    min={formCompra.parcelaAtual || 1}
                    max="999"
                    value={formCompra.totalParcelas}
                    onChange={(event) => setFormCompra((atual) => ({ ...atual, totalParcelas: event.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                  />
                </label>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-400">
                Categoria
                <select
                  value={formCompra.categoria}
                  onChange={(event) => setFormCompra((atual) => ({ ...atual, categoria: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                >
                  {categorias.map((categoria) => <option key={categoria}>{categoria}</option>)}
                </select>
              </label>
              <label className="text-xs text-slate-400">
                Centro de custo
                <select
                  value={formCompra.centroCusto}
                  onChange={(event) => setFormCompra((atual) => ({ ...atual, centroCusto: event.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
                >
                  {centrosCusto.map((centro) => <option key={centro}>{centro}</option>)}
                </select>
              </label>
            </div>
            {erroFormulario && <p role="alert" className="text-xs text-rose-300">{erroFormulario}</p>}
            <button type="submit" className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400">
              <Check className="h-4 w-4" /> {formCompra.id ? 'Salvar compra' : 'Registrar compra'}
            </button>
          </form>
        </div>
      )}
    </>
  );
}
