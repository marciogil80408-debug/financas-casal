import { useEffect, useState } from 'react';
import {
  ArrowRightLeft, Check, CreditCard, Pencil, Plus, RotateCcw, Shield,
  Trash2, Wifi, X,
} from 'lucide-react';
import { formatBRL } from '../utils/simulacao';
import { ESTILOS_BANCO } from '../utils/bancos';

const mesLocalAtual = () => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
};
const MES_ATUAL_INICIAL = mesLocalAtual();
const gerarMesesProjecao = (mesBase) => {
  const [anoBase, mesBaseNumero] = mesBase.split('-').map(Number);
  return [0, 1, 2].map((offset) => {
    const mesTotal = mesBaseNumero - 1 + offset;
    const ano = anoBase + Math.floor(mesTotal / 12);
    const mes = (mesTotal % 12) + 1;
    return {
      chave: `${ano}-${String(mes).padStart(2, '0')}`,
      rotulo: [
        'jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.',
        'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.',
      ][mes - 1],
    };
  });
};

const ESTILOS_CARTAO = {
  PicPay: {
    gradiente: 'from-black via-slate-950 to-emerald-950',
    texto: 'text-white',
    chip: 'bg-emerald-300',
    banco: 'PICPAY',
  },
  Nubank: {
    gradiente: 'from-violet-700 via-purple-800 to-indigo-950',
    texto: 'text-white',
    chip: 'bg-amber-200',
    banco: 'nu',
  },
  'Mercado Pago': {
    gradiente: 'from-slate-950 via-blue-950 to-slate-900',
    texto: 'text-sky-100',
    chip: 'bg-sky-200',
    banco: 'mercado pago',
  },
  InfinitePay: {
    gradiente: 'from-black via-slate-950 to-lime-950',
    texto: 'text-lime-100',
    chip: 'bg-lime-300',
    banco: 'INFINITEPAY',
  },
  'Magazine Luiza / Magalu': {
    gradiente: 'from-sky-200 via-slate-100 to-sky-400',
    texto: 'text-slate-950',
    chip: 'bg-amber-300',
    banco: 'MAGALU',
  },
  'Banco Inter': {
    gradiente: 'from-orange-400 via-orange-600 to-red-700',
    texto: 'text-white',
    chip: 'bg-amber-200',
    banco: 'inter',
  },
  'Banco Inter Black': {
    gradiente: 'from-black via-slate-900 to-orange-950',
    texto: 'text-orange-100',
    chip: 'bg-orange-300',
    banco: 'inter black',
  },
};

const CARTAO_VAZIO = {
  modelo: 'PicPay',
  apelido: '',
  titular: 'Márcio',
  funcao: 'Uso geral',
  limiteTotal: '',
  diaFechamento: '1',
  diaVencimento: '10',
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

const valorCompraMensal = (compra, mesAtual) => {
  if (compra.tipo === 'parcelada') {
    return Number(compra.parcelaAtual) <= Number(compra.totalParcelas)
      ? Number(compra.valorParcela) || 0
      : 0;
  }
  return compra.dataISO?.startsWith(`${mesAtual}-`) ? Number(compra.valorParcela) || 0 : 0;
};

const parcelasRestantes = (compra) => Math.max(
  0,
  Number(compra.totalParcelas) - Number(compra.parcelaAtual) + 1
);
const nomeCartao = (c) => c?.apelido || c?.nome || `${c?.modelo || 'Cartão'} • ${c?.titular || ''}`;

export default function CartoesTab({
  dados,
  categorias,
  centrosCusto,
  modelos,
  onSalvarCartao,
  onRemoverCartao,
  onRegistrarCompra,
  onEditarCompra,
  onRemoverCompra,
  onVirarMes,
  onContarCompraPicPay,
  onFazerAcertoJM,
  ocultarSaldos = false,
}) {
  const [filtroTitular, setFiltroTitular] = useState('todos');
  const [filtroCentroCusto, setFiltroCentroCusto] = useState('todos');
  const [mesAtual, setMesAtual] = useState(MES_ATUAL_INICIAL);
  const [modalCartaoAberto, setModalCartaoAberto] = useState(false);
  const [cartaoEmEdicao, setCartaoEmEdicao] = useState(null);
  const [formCartao, setFormCartao] = useState(CARTAO_VAZIO);
  const [cartaoParaCompra, setCartaoParaCompra] = useState(null);
  const [formCompra, setFormCompra] = useState(COMPRA_VAZIA);
  const [erroFormulario, setErroFormulario] = useState('');
  const [mensagemAcerto, setMensagemAcerto] = useState('');
  const [origemAcerto, setOrigemAcerto] = useState('combinado');
  const [cartaoSelecionadoId, setCartaoSelecionadoId] = useState(null);
  const valorMonetario = (valor) => (ocultarSaldos ? 'R$ •••••' : formatBRL(valor));
  useEffect(() => {
    const timer = window.setInterval(() => {
      const novoMes = mesLocalAtual();
      setMesAtual((anterior) => anterior === novoMes ? anterior : novoMes);
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);
  const cartoesTodos = Array.isArray(dados.cartoes) ? dados.cartoes : [];
  const cartoesAtivos = cartoesTodos.filter((cartao) => cartao.ativo !== false);
  const compras = Array.isArray(dados.comprasCartao) ? dados.comprasCartao : [];
  const movimentosLegados = Array.isArray(dados.movimentosCartoes) ? dados.movimentosCartoes : [];
  const mesesProjecao = gerarMesesProjecao(mesAtual);
  const cartoesFiltrados = cartoesAtivos.filter((cartao) => (
    (filtroTitular === 'todos' || cartao.titular === filtroTitular) &&
    (filtroCentroCusto === 'todos' || compras.some((compra) => compra.cartaoId === cartao.id && compra.centroCusto === filtroCentroCusto))
  ));

  const resumoCartao = (cartao) => {
    const registros = compras.filter((compra) => compra.cartaoId === cartao.id);
    const faturaDetalhada = registros.reduce(
      (total, compra) => total + valorCompraMensal(compra, mesAtual),
      0
    );
    const legacy = Math.max(
      0,
      (Number(cartao.gasto) || 0) - (Number(cartao.gastoComprasNovasMes) || 0)
    );
    const fatura = legacy + faturaDetalhada;
    const limiteBloqueado = legacy + registros.reduce((total, compra) => {
      if (compra.tipo === 'parcelada') {
        return total + parcelasRestantes(compra) * (Number(compra.valorParcela) || 0);
      }
      return total + (
        compra.dataISO?.startsWith(`${mesAtual}-`) ? Number(compra.valorParcela) || 0 : 0
      );
    }, 0);
    const limiteTotal = Number(cartao.limiteTotal ?? cartao.meta) || 0;
    const percentualUso = limiteTotal > 0
      ? (limiteBloqueado / limiteTotal) * 100
      : limiteBloqueado > 0 ? 100 : 0;
    const reembolsoJM = registros.reduce((total, compra) => (
      compra.centroCusto === 'JM Docinhos' &&
        compra.reembolsadoMes !== mesAtual &&
        valorCompraMensal(compra, mesAtual) > 0
          ? total + valorCompraMensal(compra, mesAtual)
        : total
    ), 0);
    const comprasPicPay = cartao.modelo === 'PicPay'
      ? registros.filter((compra) => (
          compra.dataISO?.startsWith(`${mesAtual}-`) &&
        (Number.isFinite(Number(compra.id)) ? Number(compra.id) > (Number(cartao.picpayContagemZeradaAte) || 0) : true)
      )).length +
        movimentosLegados.filter((movimento) => (
          movimento.cartaoId === cartao.id &&
            movimento.dataISO?.startsWith(`${mesAtual}-`) &&
          (Number.isFinite(Number(movimento.id)) ? Number(movimento.id) > (Number(cartao.picpayContagemZeradaAte) || 0) : true) &&
          !registros.some((compra) => compra.id === movimento.id)
        )).length +
          (cartao.picpayContagemManualMes === mesAtual
          ? Number(cartao.picpayContagemManual) || 0
          : 0)
      : 0;
    const projeccao = mesesProjecao.map((mes, indice) => ({
      ...mes,
      valor: registros.reduce((total, compra) => (
        compra.tipo === 'parcelada' && parcelasRestantes(compra) > indice
          ? total + (Number(compra.valorParcela) || 0)
          : total
      ), 0),
    }));

    return {
      registros,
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
    setFormCompra({ ...compra, valorParcela: String(compra.valorParcela ?? ''), parcelaAtual: String(compra.parcelaAtual ?? 1), totalParcelas: String(compra.totalParcelas ?? 1) });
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

  const confirmarAcerto = (cartao, reembolso) => {
    const totalCaixa = (Number(dados.picpayDiaADiaDoceria) || 0) + (Number(dados.mercadoPagoDoceria) || 0);
    if (totalCaixa < reembolso) { setMensagemAcerto('Saldo insuficiente no Caixa de Giro Total.'); return; }
    if (!window.confirm(`Deduzir ${valorMonetario(reembolso)} do Cofrinho Doceria e marcar este cartão como acertado?`)) return;
    if (onFazerAcertoJM(cartao.id, origemAcerto)) {
      setMensagemAcerto(`Acerto de ${valorMonetario(reembolso)} registrado para ${nomeCartao(cartao)}.`);
    } else {
      setMensagemAcerto('Saldo insuficiente no Cofrinho Doceria para este acerto.');
    }
  };

  const gastosPorCategoria = categorias.map((categoria) => {
    const comprasMes = compras
      .filter((compra) => (
        compra.categoria === categoria &&
        valorCompraMensal(compra, mesAtual) > 0
      ))
      .reduce((total, compra) => total + valorCompraMensal(compra, mesAtual), 0);
    const idsNovos = new Set(compras.map((compra) => compra.id));
    const movimentos = movimentosLegados
      .filter((movimento) => (
        movimento.categoria === categoria &&
        movimento.dataISO?.startsWith(`${mesAtual}-`) &&
        !idsNovos.has(movimento.id)
      ))
      .reduce((total, movimento) => total + (Number(movimento.valor) || 0), 0);
    return { categoria, total: comprasMes + movimentos };
  });

  const renderCartao = (cartao, indice) => {
    const resumo = resumoCartao(cartao);
    const selecionado = cartaoSelecionadoId === cartao.id;
    const estilo = ESTILOS_BANCO[cartao.modelo] || ESTILOS_BANCO.Outros;
    const critico = resumo.percentualUso >= 90;
    const atencao = resumo.percentualUso >= 70 && !critico;
    const corBarra = critico ? 'bg-rose-500' : atencao ? 'bg-amber-400' : 'bg-emerald-500';
    const corBadge = critico ? 'border-rose-500/30 bg-rose-500/15 text-rose-300'
      : atencao ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
        : 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300';
    const limite = Number(cartao.limiteTotal ?? cartao.meta) || 0;
    const comprasPicPay = resumo.comprasPicPay;
    const progressoPicPay = Math.min(100, (resumo.fatura / 5000) * 100);

    return (
      <article key={cartao.id} style={{ zIndex: selecionado ? 30 : cartoesFiltrados.length - indice }} className={`relative rounded-2xl border border-slate-800 bg-slate-900/80 p-4 shadow-2xl transition-all duration-300 ${indice > 0 && !selecionado ? '-mt-14' : ''} ${selecionado ? 'ring-1 ring-emerald-400/40' : ''}`}>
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
          onClick={() => setCartaoSelecionadoId(selecionado ? null : cartao.id)}
          aria-expanded={selecionado}
          className={`relative block w-full overflow-hidden rounded-2xl bg-gradient-to-br ${estilo.gradiente} p-5 text-left shadow-xl transition-all duration-300 ${selecionado ? 'aspect-[1.586/1]' : 'h-28 sm:h-32'}`}
        >
          <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full border border-white/10" />
          <div className="absolute -right-3 -top-5 h-32 w-32 rounded-full border border-white/10" />
          <div className={`relative flex h-full flex-col justify-between ${estilo.texto}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] opacity-80">{estilo.banco}</p>
                <p className="mt-1 truncate text-sm font-semibold">{cartao.apelido || cartao.funcao || 'Cartão'}</p>
              </div>
              <CreditCard className="h-6 w-6 opacity-80" />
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
                <p className="shrink-0 text-[10px] font-bold uppercase tracking-wider">{cartao.modelo}</p>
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
            <button
              type="button"
              onClick={onVirarMes}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-2 text-[10px] font-semibold text-slate-300 transition hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Virar Mês
            </button>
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

        <div className="grid grid-cols-2 gap-2">
          {[
            { label: 'Limite Total', valor: limite },
            { label: 'Fatura do Mês', valor: resumo.fatura },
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
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-amber-200">Reembolso JM Docinhos neste cartão</p>
                <p className="mt-1 text-sm font-bold text-white">{valorMonetario(resumo.reembolsoJM)}</p>
              </div>
              <button
                type="button"
                disabled={(Number(dados.picpayDiaADiaDoceria) || 0) + (Number(dados.mercadoPagoDoceria) || 0) < resumo.reembolsoJM}
                onClick={() => confirmarAcerto(cartao, resumo.reembolsoJM)}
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

        {resumo.registros.length > 0 && (
          <div className="space-y-2 border-t border-slate-800 pt-3">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Compras registradas</p>
            {resumo.registros.map((compra) => (
              <div key={compra.id} className="flex items-start justify-between gap-2 rounded-lg bg-slate-950/60 p-2.5">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-200">{compra.descricao}</p>
                  <p className="mt-0.5 text-[9px] text-slate-500">
                    {compra.tipo === 'avista' ? 'À vista' : `${compra.parcelaAtual} de ${compra.totalParcelas}`} · {compra.categoria} · {compra.centroCusto}
                    {compra.reembolsadoMes === mesAtual && ' · JM acertado'}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[10px] font-semibold text-white">{valorMonetario(compra.valorParcela)}</span>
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
    (total, cartao) => total + resumoCartao(cartao).fatura,
    0
  );

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Meus cartões</h2>
          <p className="mt-1 text-xs text-slate-400">Limites, compras, parcelas e acertos em um só lugar.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onVirarMes}
            className="flex cursor-pointer items-center gap-2 rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
          >
            <RotateCcw className="h-4 w-4" /> Virar Mês
          </button>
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
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-emerald-300">Fatura consolidada do mês</p>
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
            Inclui compras registradas neste mês e lançamentos anteriores com categoria; compras antigas sem detalhes continuam no saldo legado do cartão.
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
          {mesesProjecao.map((mes, indice) => {
            const valor = compras
              .filter((compra) => compra.tipo === 'parcelada' && parcelasRestantes(compra) > indice)
              .reduce((total, compra) => total + (Number(compra.valorParcela) || 0), 0);
            return (
              <div key={mes.chave} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-center">
                <p className="text-[10px] capitalize text-slate-400">{mes.rotulo}</p>
                <p className="mt-1 text-sm font-bold text-sky-200">{valorMonetario(valor)}</p>
              </div>
            );
          })}
        </div>
      </section>

      {modalCartaoAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form onSubmit={salvarCartao} className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6">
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
                <h3 className="font-bold text-white">Nova compra</h3>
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
                  Parcela atual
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
              <Check className="h-4 w-4" /> Registrar compra
            </button>
          </form>
        </div>
      )}
    </>
  );
}
