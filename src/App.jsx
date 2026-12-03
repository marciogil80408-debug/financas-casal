import { Component, lazy, Suspense, useCallback, useState, useEffect, useMemo, useRef } from 'react';
import {
  Home, CreditCard, Store, TrendingUp, Sparkles, Plus, Download, X, CheckCircle2,
  Cloud, LogOut, LoaderCircle, Eye, EyeOff
} from 'lucide-react';
import { doc, onSnapshot, runTransaction } from 'firebase/firestore';
import {
  getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut
} from 'firebase/auth';
import { auth, db, googleProvider } from './firebase';
import {
  arredondarBRL,
  calcularTaxaDiariaCDI,
  calcularMetaReversa,
  calcularNivelRiqueza as calcularNivelRiquezaBase,
  calcularSimulacao,
  contarDiasUteisEntre,
  formatBRL,
  obterMetasAlocacaoNivel,
} from './utils/simulacao';
import { calcularOrdemEquilibrada } from './utils/bancos';
import { competenciaInicialParaCompra, migrarDadosV2 } from './utils/migracaoFaturas';
import {
  adicionarPagamento,
  chaveFatura,
  competenciaAbertaDoCartao,
  alertasDeVencimento,
  competenciaEmFoco,
  formatarCentavos,
  fromCentavos,
  idPagamento,
  itensDaFatura,
  itensJMPendentes,
  parcelaCorrenteDaCompra,
  removerUltimoPagamento,
  resumoDaFatura,
  toCentavos,
} from './utils/fatura';
import useHoje from './hooks/useHoje';
import {
  automaticaBloqueadaPorCota,
  formatarUsoBrapi,
  lerUsoBrapi,
  marcarBuscaAutomatica,
  podeBuscarAutomaticamente,
  registrarUsoBrapi,
} from './utils/brapiCota';
import useConfirm from './hooks/useConfirm';
import ConfirmarPagamentoModal from './components/ConfirmarPagamentoModal';
import InicioTab from './components/InicioTab';
const CartoesTab = lazy(() => import('./components/CartoesTab'));
const DoceriaTab = lazy(() => import('./components/DoceriaTab'));
const InvestirTab = lazy(() => import('./components/InvestirTab'));
const RadarB3Tab = lazy(() => import('./components/RadarB3Tab'));

class TabErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error('Falha ao carregar aba.', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="rounded-2xl border border-rose-500/30 bg-slate-900 p-8 text-center"><p className="text-sm font-bold text-rose-300">Não foi possível carregar esta aba.</p><p className="mt-2 text-xs text-slate-400">{this.state.error?.message || 'Erro inesperado.'}</p><button type="button" onClick={() => this.setState({ error: null })} className="mt-5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950">Recarregar aba</button></div>;
  }
}

const COUPLE_DOC_ID = 'marcio_joelia_v2';
// Taxa real anual (% a.a.) usada no Simulador Renda Futura.
const TAXA_REAL_SIMULADOR = 6.8;
const ALLOWED_EMAILS = ['marciogil80408@gmail.com', 'joeliasoares16@gmail.com'];
const LOCAL_DATA_KEY = `${COUPLE_DOC_ID}_dados`;
const LOCAL_ASSETS_KEY = `${COUPLE_DOC_ID}_ativos`;
const INITIAL_CRIPTOS = [
  { id: 'solana', ticker: 'SOL', nome: 'Solana', quantidade: 0.03823, precoMedio: 466.13, totalInvestido: 17.82, precoAtual: 404.24, corretora: 'Banco Inter' },
  { id: 'ethereum', ticker: 'ETH', nome: 'Ethereum', quantidade: 0.00132243, precoMedio: 14934.63, totalInvestido: 19.75, precoAtual: 9385.97, corretora: 'Banco Inter' },
  { id: 'bitcoin', ticker: 'BTC', nome: 'Bitcoin', quantidade: 0.00002742, precoMedio: 331564.55, totalInvestido: 9.09, precoAtual: 339074.19, corretora: 'Banco Inter' },
  { id: 'ripple', ticker: 'XRP', nome: 'Ripple', quantidade: 1.062041, precoMedio: 18.55, totalInvestido: 19.70, precoAtual: 5.29, corretora: 'Banco Inter' },
];
const loadLocalState = () => {
  const load = (key, fallback) => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : fallback;
    } catch (error) {
      console.error(`Não foi possível carregar ${key} do armazenamento local.`, error);
      return fallback;
    }
  };

  const dadosSalvos = load(LOCAL_DATA_KEY, null);
  const { dados, migrou } = normalizarDadosComMigracao(dadosSalvos || INITIAL_DATA);
  if (migrou && dadosSalvos) {
    salvarBackupPreV2Local({ dados: dadosSalvos, ativos: load(LOCAL_ASSETS_KEY, null) });
  }
  const estado = {
    dados,
    ativos: normalizarAtivos(load(LOCAL_ASSETS_KEY, INITIAL_ATIVOS)),
  };
  // Propriedade não enumerável: não entra no JSON comparado com o estado sincronizado.
  Object.defineProperty(estado, 'migrou', { value: migrou, enumerable: false });
  return estado;
};

const BACKUP_PRE_V2_KEY = 'financas_backup_pre_v2';
// Cópia do estado ANTES da primeira migração para o schema v2 (grava só uma vez).
const salvarBackupPreV2Local = (estadoAntigo) => {
  try {
    if (localStorage.getItem(BACKUP_PRE_V2_KEY) !== null) return;
    localStorage.setItem(BACKUP_PRE_V2_KEY, JSON.stringify({ salvoEm: new Date().toISOString(), ...estadoAntigo }));
  } catch (error) {
    console.error('Não foi possível salvar o backup pré-v2 local.', error);
  }
};
const salvarBackupPreV2Nuvem = (estadoAntigo, email) => runTransaction(db, async (transacao) => {
  const referencia = doc(db, 'casal', 'backup_pre_v2');
  const existente = await transacao.get(referencia);
  if (existente.exists()) return;
  transacao.set(referencia, { ...estadoAntigo, salvoEm: new Date().toISOString(), salvoPor: email || '' });
}).catch((error) => console.error('Não foi possível salvar o backup pré-v2 na nuvem.', error));

const saveLocalState = ({ dados, ativos }) => {
  try {
    localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify(dados));
    localStorage.setItem(LOCAL_ASSETS_KEY, JSON.stringify(ativos));
    return true;
  } catch (error) {
    console.error('Não foi possível salvar os dados no armazenamento local.', error);
    return false;
  }
};

const INITIAL_DATA = {
  rendaMensal: 14000,
  metaCasa: 8000,
  reservaPicPay: 10010.09,
  tesouroSaldo: 0,
  exteriorSaldo: 0,
  criptoSaldo: 0,
  ultimaAtualizacaoCDI: '',
  aporteMensalBase: 2000,
  metasAlocacao: { tesouro: 60, fiis: 25, acoes: 15, exterior: 0, cripto: 0 },
  metasAlocacaoCustomizadas: false,
  metasAlocacaoClasses: null,
  modoLivreInvestimentos: false,
  modoOportunidadeExtrema: false,
  criptos: INITIAL_CRIPTOS,
  extratoRendas: [],
  selicAtual: 13.75,
  ipca12m: 4.8,
  nubankSaldo: 1100,
  nubankDestino: 'folga',
  mercadoPagoSaldo: 0,
  doceriaSaldo: 3908.53,
  picpayDiaADiaDoceria: 0,
  mercadoPagoDoceria: 0,
  doceriaTeto: 50000,
  contas: {
    picpayMarcio121: { saldo: 10010.09, regra121CumpridaMes: false },
    picpayJMDocinhos: { saldo: 3908.53 },
    picpayJoelia110: { saldo: 0 },
    nubankMarcio: { saldo: 0 },
    nubankJoelia: { saldo: 1100 },
    bancoInter: { somenteLeitura: true },
    mercadoPago: { saldo: 0 },
  },
  fundoObra: 1200,
  receitasSalvas: [],
  cartoes: [
    { id: 1, nome: 'Cartão 1 • Márcio', tag: 'Casa & Família', gasto: 5200, meta: 8000, diaFechamento: 1, diaVencimento: 10, cor: 'from-emerald-500 to-amber-400' },
    { id: 2, nome: 'Cartão 2 • Márcio', tag: 'Pessoal Márcio', gasto: 320, meta: 500, diaFechamento: 1, diaVencimento: 10, cor: 'from-emerald-500 to-teal-400' },
    { id: 3, nome: 'Cartão 3 • Joélia', tag: 'Pessoal Joélia', gasto: 280, meta: 500, diaFechamento: 1, diaVencimento: 10, cor: 'from-emerald-500 to-teal-400' },
    { id: 4, nome: 'Cartão 4 • Joélia', tag: 'Exclusivo JM Docinhos', gasto: 1450, meta: 3000, diaFechamento: 1, diaVencimento: 10, cor: 'from-amber-400 to-emerald-500' },
  ],
  movimentosDoceria: [
    { id: 1, tipo: 'entrada', desc: 'Entradas da Doceria (Semana)', valor: 2850 },
    { id: 2, tipo: 'saida', desc: 'Insumos e Embalagens', valor: 980 },
  ],
  movimentosCartoes: [],
  comprasCartao: [],
  comprasParceladas: [],
  cofrinhosExtras: [],
};

const dataAtualISO = () => {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  const dia = String(hoje.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};

const mesAtualCartoes = () => dataAtualISO().slice(0, 7);

const dataIsoValida = (valor) => {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [ano, mes, dia] = valor.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
};

const CATEGORIAS_CARTAO = [
  'Mercado',
  'Obra/Casa',
  'Insumo Doceria',
  'Casa/Fixos',
  'Lazer',
  'Pessoal',
  'Outros',
];
const MODELOS_CARTAO = [
  'PicPay',
  'Nubank',
  'Mercado Pago',
  'InfinitePay',
  'Magazine Luiza / Magalu',
  'Banco Inter',
  'Banco Inter Black',
];
const CENTROS_CUSTO_CARTAO = ['Casa', 'Márcio', 'Joélia', 'JM Docinhos'];
const normalizarCategoriaCartao = (categoria) => (
  categoria === 'Contas Fixas' ? 'Casa/Fixos'
    : CATEGORIAS_CARTAO.includes(categoria) ? categoria : 'Outros'
);

const normalizarDadosBase = (dados) => {
  const dadosComPadrao = { ...INITIAL_DATA, ...(dados || {}) };
  const contasSalvas = dados?.contas && typeof dados.contas === 'object' &&
    !Array.isArray(dados.contas) ? dados.contas : null;
  const saldoSeguro = (valor, fallback) => (
    valor !== null && valor !== '' && Number.isFinite(Number(valor)) && Number(valor) >= 0
      ? Number(valor)
      : fallback
  );
  const mesAtual = mesAtualCartoes();
  const reservaLegada = saldoSeguro(dadosComPadrao.reservaPicPay, INITIAL_DATA.reservaPicPay);
  const nubankLegado = saldoSeguro(dadosComPadrao.nubankSaldo, INITIAL_DATA.nubankSaldo);
  const mercadoPagoLegado = saldoSeguro(dadosComPadrao.mercadoPagoSaldo, INITIAL_DATA.mercadoPagoSaldo);
  const doceriaSaldo = saldoSeguro(dadosComPadrao.doceriaSaldo, INITIAL_DATA.doceriaSaldo);
  const picpayDiaADiaDoceria = saldoSeguro(dadosComPadrao.picpayDiaADiaDoceria, 0);
  const mercadoPagoDoceria = saldoSeguro(dadosComPadrao.mercadoPagoDoceria, 0);
  const saldoPicPay121 = contasSalvas
    ? saldoSeguro(contasSalvas.picpayMarcio121?.saldo, reservaLegada)
    : reservaLegada;
  const saldoNubankMarcio = contasSalvas
    ? saldoSeguro(contasSalvas.nubankMarcio?.saldo, 0)
    : 0;
  const saldoNubankJoelia = contasSalvas
    ? saldoSeguro(contasSalvas.nubankJoelia?.saldo, nubankLegado)
    : nubankLegado;
  const saldoPicPayJoelia = saldoSeguro(contasSalvas?.picpayJoelia110?.saldo, 0);
  const saldoMercadoPago = contasSalvas
    ? saldoSeguro(contasSalvas.mercadoPago?.saldo, mercadoPagoLegado)
    : mercadoPagoLegado;
  const contaSalva = (chave) => (
    contasSalvas?.[chave] && typeof contasSalvas[chave] === 'object' &&
    !Array.isArray(contasSalvas[chave]) ? contasSalvas[chave] : {}
  );
  const contas = {
    ...INITIAL_DATA.contas,
    picpayMarcio121: {
      ...INITIAL_DATA.contas.picpayMarcio121,
      ...contaSalva('picpayMarcio121'),
      saldo: saldoPicPay121,
      regra121CumpridaMes: contaSalva('picpayMarcio121').regra121Mes === mesAtual &&
        contaSalva('picpayMarcio121').regra121CumpridaMes === true,
      regra121Mes: contaSalva('picpayMarcio121').regra121Mes || '',
    },
    picpayJMDocinhos: { ...contaSalva('picpayJMDocinhos'), saldo: doceriaSaldo },
    picpayJoelia110: { ...contaSalva('picpayJoelia110'), saldo: saldoPicPayJoelia },
    nubankMarcio: { ...contaSalva('nubankMarcio'), saldo: saldoNubankMarcio },
    nubankJoelia: { ...contaSalva('nubankJoelia'), saldo: saldoNubankJoelia },
    bancoInter: { ...contaSalva('bancoInter'), somenteLeitura: true },
    mercadoPago: { ...contaSalva('mercadoPago'), saldo: saldoMercadoPago },
  };
  const cartoes = Array.isArray(dadosComPadrao.cartoes) ? dadosComPadrao.cartoes : INITIAL_DATA.cartoes;
  const cofrinhosExtras = (Array.isArray(dadosComPadrao.cofrinhosExtras) ? dadosComPadrao.cofrinhosExtras : [])
    .filter((item) => item && typeof item === 'object' && !Array.isArray(item))
    .map((item, indice) => ({
      ...item,
      id: String(item.id || `cofrinho-${indice}`),
      banco: String(item.banco || 'Outros'),
      apelido: String(item.apelido || 'Cofrinho extra'),
      titular: String(item.titular || 'Márcio'),
      categoria: item.categoria === 'doceria' ? 'doceria' : 'pessoal',
      percentualCDI: Math.max(0, Number(item.percentualCDI) || 100),
      tetoAporte: item.tetoAporte === '' || item.tetoAporte == null ? null : Math.max(0, Number(item.tetoAporte) || 0),
      saldo: Math.max(0, Number(item.saldo) || 0),
      ativo: item.ativo !== false,
    }));
  const movimentos = Array.isArray(dadosComPadrao.movimentosDoceria) ? dadosComPadrao.movimentosDoceria : [];
  const hoje = dataAtualISO();
  const comprasCartaoSalvas = Array.isArray(dadosComPadrao.comprasCartao)
    ? dadosComPadrao.comprasCartao
    : [];
  const comprasParceladasLegadas = Array.isArray(dadosComPadrao.comprasParceladas)
    ? dadosComPadrao.comprasParceladas
    : [];
  const metasAlocacao = {
    ...INITIAL_DATA.metasAlocacao,
    ...(dadosComPadrao.metasAlocacao || {}),
  };
  const classesMetas = ['tesouro', 'fiis', 'acoes', 'exterior', 'cripto'];
  const metasValidas = classesMetas.every((chave) => (
    Number.isFinite(Number(metasAlocacao[chave])) &&
    Number(metasAlocacao[chave]) >= 0 &&
    Number(metasAlocacao[chave]) <= 100
  )) && Math.round(
    classesMetas.reduce((total, chave) => total + Number(metasAlocacao[chave]), 0) * 100
  ) === 10000;
  const metasAlocacaoCustomizadas = typeof dados?.metasAlocacaoCustomizadas === 'boolean'
    ? dados.metasAlocacaoCustomizadas
    : metasValidas && (
      Number(metasAlocacao.tesouro) !== 60 ||
      Number(metasAlocacao.fiis) !== 25 ||
      Number(metasAlocacao.acoes) !== 15 ||
      Number(metasAlocacao.exterior) !== 0 ||
      Number(metasAlocacao.cripto) !== 0
    );
  const metasAlocacaoClasses = Array.isArray(dados?.metasAlocacaoClasses)
    ? dados.metasAlocacaoClasses.filter((classe) => (
      ['tesouro', 'fiis', 'acoes', 'exterior', 'cripto'].includes(classe)
    ))
    : null;
  const saldoInvestimentoSeguro = (valor, fallback = 0) => (
    valor !== null && valor !== '' && Number.isFinite(Number(valor)) && Number(valor) >= 0
      ? Number(valor)
      : fallback
  );
  const selicAtual = saldoInvestimentoSeguro(dadosComPadrao.selicAtual, INITIAL_DATA.selicAtual);
  const ipca12m = saldoInvestimentoSeguro(dadosComPadrao.ipca12m, INITIAL_DATA.ipca12m);
  const criptos = (Array.isArray(dadosComPadrao.criptos) ? dadosComPadrao.criptos : INITIAL_CRIPTOS)
    .filter((cripto) => cripto && typeof cripto === 'object')
    .map((cripto, indice) => ({
      ...cripto,
      id: String(cripto.id || `cripto-${indice}`),
      ticker: String(cripto.ticker || '').toUpperCase(),
      nome: String(cripto.nome || cripto.ticker || 'Cripto'),
      quantidade: Math.max(0, Number(cripto.quantidade) || 0),
      precoMedio: Math.max(0, Number(cripto.precoMedio) || 0),
      totalInvestido: Math.max(0, Number(cripto.totalInvestido) || 0),
      precoAtual: Math.max(0, Number(cripto.precoAtual) || 0),
      corretora: String(cripto.corretora || 'Banco Inter'),
    }));
  const extratoRendas = (Array.isArray(dadosComPadrao.extratoRendas) ? dadosComPadrao.extratoRendas : [])
    .filter((item) => item && typeof item === 'object')
    .map((item, indice) => ({
      ...item,
      id: item.id ?? `extrato-${indice}`,
      data: dataIsoValida(item.data) ? item.data : dataAtualISO(),
      tipo: ['aporte', 'retirada', 'rendimento', 'dividendo'].includes(item.tipo) ? item.tipo : 'aporte',
      origem: String(item.origem || 'Carteira'),
      categoria: String(item.categoria || 'Investimentos'),
      valor: Math.max(0, Number(item.valor) || 0),
      observacao: String(item.observacao || ''),
    }));

  return {
    ...dadosComPadrao,
    doceriaSaldo,
    picpayDiaADiaDoceria,
    mercadoPagoDoceria,
    reservaPicPay: saldoPicPay121,
    aporteMensalBase: saldoInvestimentoSeguro(
      dadosComPadrao.aporteMensalBase,
      INITIAL_DATA.aporteMensalBase
    ),
    tesouroSaldo: saldoInvestimentoSeguro(dadosComPadrao.tesouroSaldo),
    exteriorSaldo: saldoInvestimentoSeguro(dadosComPadrao.exteriorSaldo),
    criptoSaldo: arredondarBRL(criptos.reduce((total, cripto) => total + cripto.quantidade * cripto.precoAtual, 0) || saldoInvestimentoSeguro(dadosComPadrao.criptoSaldo)),
    ultimaAtualizacaoCDI: dataIsoValida(dadosComPadrao.ultimaAtualizacaoCDI)
      ? dadosComPadrao.ultimaAtualizacaoCDI
      : '',
    selicAtual,
    ipca12m,
    modoLivreInvestimentos: dadosComPadrao.modoLivreInvestimentos === true,
    modoOportunidadeExtrema: dadosComPadrao.modoOportunidadeExtrema === true,
    criptos,
    extratoRendas,
    contas,
    cartoes: cartoes.map((cartao, indice) => {
      const padrao = INITIAL_DATA.cartoes[indice] || {};
      const cartaoSeguro = cartao && typeof cartao === 'object' ? cartao : {};
      const modelo = MODELOS_CARTAO.includes(cartaoSeguro.modelo) ? cartaoSeguro.modelo : 'PicPay';
      const nomeAntigo = String(cartaoSeguro.nome || '').trim();
      const titularInferido = /jo[eé]lia/i.test(`${nomeAntigo} ${cartaoSeguro.tag || ''}`)
        ? 'Joélia'
        : /márcio|marcio/i.test(`${nomeAntigo} ${cartaoSeguro.tag || ''}`)
          ? 'Márcio'
          : 'Márcio';
      const titular = ['Márcio', 'Joélia'].includes(cartaoSeguro.titular)
        ? cartaoSeguro.titular
        : titularInferido;
      const funcao = String(cartaoSeguro.funcao || cartaoSeguro.tag || '').trim() || 'Uso geral';
      const apelido = String(cartaoSeguro.apelido || nomeAntigo || '').trim();
      const limiteTotal = Number.isFinite(Number(cartaoSeguro.limiteTotal))
        ? Math.max(0, Number(cartaoSeguro.limiteTotal))
        : Number.isFinite(Number(cartaoSeguro.meta))
          ? Math.max(0, Number(cartaoSeguro.meta))
          : Number(padrao.meta) || 0;
      const manualMes = cartaoSeguro.picpayContagemManualMes === mesAtual
        ? Math.max(0, Math.trunc(Number(cartaoSeguro.picpayContagemManual) || 0))
        : 0;
      const diaSeguro = (valor, fallback) => (
        Number.isInteger(Number(valor)) && Number(valor) >= 1 && Number(valor) <= 31
          ? Number(valor)
          : fallback
      );
      return {
        ...padrao,
        ...cartaoSeguro,
        modelo,
        apelido,
        titular,
        funcao,
        nome: apelido || `${modelo} • ${titular}`,
        tag: funcao,
        limiteTotal,
        meta: limiteTotal,
        gasto: Math.max(0, Number(cartaoSeguro.gasto ?? padrao.gasto) || 0),
        gastoComprasNovasMes: Math.max(0, Number(cartaoSeguro.gastoComprasNovasMes) || 0),
        ativo: cartaoSeguro.ativo !== false,
        diaFechamento: diaSeguro(cartaoSeguro.diaFechamento, padrao.diaFechamento || 1),
        diaVencimento: diaSeguro(cartaoSeguro.diaVencimento, padrao.diaVencimento || 10),
        picpayContagemManual: manualMes,
        picpayContagemManualMes: mesAtual,
        picpayContagemZeradaAte: Math.max(0, Number(cartaoSeguro.picpayContagemZeradaAte) || 0),
      };
    }),
    movimentosDoceria: movimentos.map((movimento) => {
      const movimentoSeguro = movimento && typeof movimento === 'object' ? movimento : {};
      return {
        ...movimentoSeguro,
        dataISO: dataIsoValida(movimentoSeguro.dataISO) ? movimentoSeguro.dataISO : hoje,
      };
    }),
    receitasSalvas: Array.isArray(dadosComPadrao.receitasSalvas)
      ? dadosComPadrao.receitasSalvas.filter((receita) => (
        receita && typeof receita === 'object' && !Array.isArray(receita)
      )).map((receita, indice) => {
        const numeroSeguro = (valor, fallback) => (
          Number.isFinite(Number(valor)) && Number(valor) >= 0 ? Number(valor) : fallback
        );
        return {
          ...receita,
          id: receita.id ?? `receita-${indice}`,
          nome: typeof receita.nome === 'string' ? receita.nome : '',
          custoIngredientes: numeroSeguro(receita.custoIngredientes, 0),
          custoEmbalagens: numeroSeguro(receita.custoEmbalagens, 0),
          custosFixos: numeroSeguro(receita.custosFixos, 0),
          quantidadeUnidades: Math.max(1, Math.floor(numeroSeguro(receita.quantidadeUnidades, 1))),
          margemDesejada: Math.min(99, numeroSeguro(receita.margemDesejada, 50)),
          percentualReinvestir: Math.min(100, numeroSeguro(receita.percentualReinvestir, 50)),
        };
      })
      : [],
    movimentosCartoes: Array.isArray(dadosComPadrao.movimentosCartoes)
      ? dadosComPadrao.movimentosCartoes.map((movimento) => {
        const movimentoSeguro = movimento && typeof movimento === 'object' ? movimento : {};
        return {
          ...movimentoSeguro,
          cartaoId: Number.isFinite(Number(movimentoSeguro.cartaoId))
            ? Number(movimentoSeguro.cartaoId)
            : cartoes[0]?.id ?? 1,
          categoria: normalizarCategoriaCartao(movimentoSeguro.categoria),
          centroCusto: CENTROS_CUSTO_CARTAO.includes(movimentoSeguro.centroCusto)
            ? movimentoSeguro.centroCusto
            : 'Casa',
          dataISO: dataIsoValida(movimentoSeguro.dataISO) ? movimentoSeguro.dataISO : hoje,
        };
      })
      : [],
    comprasCartao: [
      ...comprasCartaoSalvas.map((compra, indice) => {
        const compraSegura = compra && typeof compra === 'object' ? compra : {};
        const tipo = compraSegura.tipo === 'parcelada' ? 'parcelada' : 'avista';
        const parcelaAtual = Math.max(1, Math.trunc(Number(compraSegura.parcelaAtual) || 1));
        const totalParcelas = tipo === 'parcelada'
          ? Math.max(parcelaAtual, Math.trunc(Number(compraSegura.totalParcelas) || parcelaAtual))
          : 1;
        return {
          ...compraSegura,
          id: compraSegura.id ?? `compra-${indice}`,
          cartaoId: Number.isFinite(Number(compraSegura.cartaoId))
            ? Number(compraSegura.cartaoId)
            : cartoes[0]?.id ?? 1,
          descricao: String(compraSegura.descricao || 'Compra no cartão'),
          tipo,
          valorParcela: Math.max(0, Number(compraSegura.valorParcela ?? compraSegura.valor) || 0),
          parcelaAtual,
          totalParcelas,
          categoria: normalizarCategoriaCartao(compraSegura.categoria),
          centroCusto: CENTROS_CUSTO_CARTAO.includes(compraSegura.centroCusto)
            ? compraSegura.centroCusto
            : 'Casa',
          dataISO: dataIsoValida(compraSegura.dataISO) ? compraSegura.dataISO : hoje,
          reembolsadoMes: typeof compraSegura.reembolsadoMes === 'string'
            ? compraSegura.reembolsadoMes
            : '',
        };
      }),
      ...comprasParceladasLegadas
        .filter((compra) => !comprasCartaoSalvas.some((salva) => salva?.id === compra?.id))
        .map((compra, indice) => {
          const compraSegura = compra && typeof compra === 'object' ? compra : {};
          const parcelaAtual = Math.max(1, Math.trunc(Number(compraSegura.parcelaAtual) || 1));
          const totalParcelas = Math.max(parcelaAtual, Math.trunc(Number(compraSegura.totalParcelas) || parcelaAtual));
          return {
            id: compraSegura.id ?? `parcela-legada-${indice}`,
            cartaoId: Number.isFinite(Number(compraSegura.cartaoId))
              ? Number(compraSegura.cartaoId)
              : cartoes[0]?.id ?? 1,
            descricao: String(compraSegura.descricao || 'Compra parcelada'),
            tipo: 'parcelada',
            valorParcela: Math.max(0, Number(compraSegura.valorParcela) || 0),
            parcelaAtual,
            totalParcelas,
            categoria: normalizarCategoriaCartao(compraSegura.categoria),
            centroCusto: 'Casa',
            dataISO: dataIsoValida(compraSegura.dataISO) ? compraSegura.dataISO : hoje,
            reembolsadoMes: '',
          };
        }),
    ],
    comprasParceladas: [],
    metasAlocacao: metasValidas
      ? {
        tesouro: Number(metasAlocacao.tesouro),
        fiis: Number(metasAlocacao.fiis),
        acoes: Number(metasAlocacao.acoes),
        exterior: Number(metasAlocacao.exterior),
        cripto: Number(metasAlocacao.cripto),
      }
      : INITIAL_DATA.metasAlocacao,
    metasAlocacaoCustomizadas,
    metasAlocacaoClasses,
    nubankSaldo: arredondarBRL(saldoNubankMarcio + saldoNubankJoelia),
    nubankDestino: ['folga', 'aportar'].includes(dadosComPadrao.nubankDestino)
      ? dadosComPadrao.nubankDestino
      : INITIAL_DATA.nubankDestino,
    mercadoPagoSaldo: saldoMercadoPago,
    cofrinhosExtras,
  };
};

// Normaliza e aplica a migração idempotente para o schema v2 (ciclo real da fatura).
const normalizarDadosComMigracao = (dados) => {
  const { dados: migrados, mudou } = migrarDadosV2(normalizarDadosBase(dados), dataAtualISO());
  return { dados: migrados, migrou: mudou };
};
const normalizarDados = (dados) => normalizarDadosComMigracao(dados).dados;

// Carteira monitorada no Radar B3 (posição inicial real + ativos-alvo da estratégia)
const INITIAL_ATIVOS = [
  { ticker: 'VGIR11', tipo: 'fiis', setor: 'Papel (CDI)', cotas: 43, pm: 8.70, preco: 7.95, variacao: -0.45, vp: 9.65, dyAnual: 13.8, teto: 9.65 },
  { ticker: 'MXRF11', tipo: 'fiis', setor: 'Híbrido', cotas: 29, pm: 9.12, preco: 8.32, variacao: 0.24, vp: 9.75, dyAnual: 12.1, teto: 9.75 },
  { ticker: 'GARE11', tipo: 'fiis', setor: 'Logística/Renda', cotas: 25, pm: 8.28, preco: 7.84, variacao: 0.62, vp: 9.15, dyAnual: 11.4, teto: 9.15 },
  { ticker: 'BTLG11', tipo: 'fiis', setor: 'Logística', cotas: 0, pm: 0, preco: 96.40, variacao: -0.30, vp: 103.20, dyAnual: 9.6, teto: 103.00 },
  { ticker: 'HGLG11', tipo: 'fiis', setor: 'Logística', cotas: 0, pm: 0, preco: 154.80, variacao: 0.15, vp: 158.50, dyAnual: 8.7, teto: 158.00 },
  { ticker: 'BBSE3', tipo: 'acoes', setor: 'Seguros', cotas: 0, pm: 0, preco: 35.20, variacao: 0.85, vp: 0, dyAnual: 9.8, teto: 40.00 },
  { ticker: 'EGIE3', tipo: 'acoes', setor: 'Energia', cotas: 0, pm: 0, preco: 38.90, variacao: -0.40, vp: 0, dyAnual: 7.4, teto: 43.00 },
  { ticker: 'ITSA3', tipo: 'acoes', setor: 'Bancos', cotas: 0, pm: 0, preco: 9.45, variacao: 0.53, vp: 0, dyAnual: 8.9, teto: 10.80 },
  { ticker: 'SAPR3', tipo: 'acoes', setor: 'Saneamento', cotas: 0, pm: 0, preco: 5.80, variacao: 0.18, vp: 0, dyAnual: 7.8, teto: 6.50 },
  { ticker: 'IVVB11', tipo: 'exterior', setor: 'ETF S&P 500 (EUA)', cotas: 0, pm: 0, preco: 350, variacao: 0, vp: 0, dyAnual: 0, teto: 390 },
  { ticker: 'WRLD11', tipo: 'exterior', setor: 'ETF Global (Mundo)', cotas: 0, pm: 0, preco: 120, variacao: 0, vp: 0, dyAnual: 0, teto: 135 },
];

const normalizarAtivos = (valor) => {
  const lista = (Array.isArray(valor) ? valor : INITIAL_ATIVOS)
    .filter((ativo) => ativo && typeof ativo === 'object')
    .map((ativo) => ({
      ...ativo,
      ticker: String(ativo.ticker || ''),
      tipo: ['fiis', 'acoes', 'exterior'].includes(ativo.tipo) ? ativo.tipo : 'fiis',
      cotas: Math.max(0, Number(ativo.cotas) || 0),
      pm: Math.max(0, Number(ativo.pm) || 0),
      preco: Math.max(0, Number(ativo.preco) || 0),
    }));
  if (!lista.some((ativo) => ativo.tipo === 'exterior')) {
    lista.push(...INITIAL_ATIVOS.filter((ativo) => ativo.tipo === 'exterior'));
  }
  return lista;
};


const MENU_ITENS = [
  { id: 'inicio', label: 'Início', titulo: 'Visão Geral', icon: Home },
  { id: 'cartoes', label: 'Cartões', titulo: 'Meus 4 Cartões', icon: CreditCard },
  { id: 'doceria', label: 'Doceria', titulo: 'JM Docinhos & Obra', icon: Store },
  { id: 'investir', label: 'Investir', titulo: 'Renda Futura e Simulador', icon: TrendingUp },
  { id: 'radar', label: 'Radar B3', titulo: 'Radar de Oportunidades (B3)', icon: Sparkles },
];

const CLASSES_INVESTIMENTO = ['tesouro', 'fiis', 'acoes', 'exterior', 'cripto'];
const CORES_CLASSES_INVESTIMENTO = {
  tesouro: '#10B981',
  fiis: '#34D399',
  acoes: '#EAB308',
  exterior: '#38BDF8',
  cripto: '#A78BFA',
};
const NOMES_CLASSES_INVESTIMENTO = {
  tesouro: 'Tesouro / Reserva de Oportunidade',
  fiis: 'FIIs (B3)',
  acoes: 'Ações (B3)',
  exterior: 'Exterior (ETFs + Stocks)',
  cripto: 'Criptomoedas (Inter)',
};

/* const calcularNivelRiquezaAppLegacy = (valorPatrimonio) => {
  const patrimonio = Math.max(0, Number(valorPatrimonio) || 0);
  const nivel = patrimonio >= 35000 ? 4 : patrimonio >= 20000 ? 3 : patrimonio >= 10000 ? 2 : 1;
  const inicio = [0, 0, 10000, 20000, 35000][nivel];
  const proximo = [10000, 10000, 20000, 35000, 1000000][nivel];
  return {
    ...calcularNivelRiquezaBase(patrimonio),
    nivel,
    nome: ['Construção', 'Construção', 'Aceleração', 'Expansão', 'Liberdade'][nivel],
    marco: `Patrimônio pessoal a partir de ${formatBRL(inicio)}`,
    proximoDesbloqueio: nivel < 4 ? `Nível ${nivel + 1} em ${formatBRL(proximo)}` : 'Rumo a R$ 1 Milhão',
    metaProxima: proximo,
    faltante: Math.max(0, proximo - patrimonio),
    percentualProgresso: nivel === 4 ? Math.min(100, patrimonio / proximo * 100) : Math.min(100, (patrimonio - inicio) / Math.max(1, proximo - inicio) * 100),
  };
}; */

// Ajuste de saldo das contas do casal (mesma regra dos botões Colocar/Retirar do Início).
const aplicarSaldoConta = (prev, campo, saldo) => {
  const contas = prev.contas || INITIAL_DATA.contas;
  if (campo === 'picpayMarcio121') {
    return {
      ...prev,
      reservaPicPay: saldo,
      contas: {
        ...contas,
        picpayMarcio121: { ...contas.picpayMarcio121, saldo },
      },
    };
  }
  if (campo === 'nubankMarcio' || campo === 'nubankJoelia') {
    const nubank = { ...contas[campo], saldo };
    const nubankMarcio = campo === 'nubankMarcio' ? nubank : contas.nubankMarcio;
    const nubankJoelia = campo === 'nubankJoelia' ? nubank : contas.nubankJoelia;
    return {
      ...prev,
      nubankSaldo: Number(nubankMarcio.saldo) + Number(nubankJoelia.saldo),
      contas: { ...contas, nubankMarcio, nubankJoelia },
    };
  }
  if (campo === 'mercadoPago') {
    return {
      ...prev,
      mercadoPagoSaldo: saldo,
      contas: { ...contas, mercadoPago: { ...contas.mercadoPago, saldo } },
    };
  }
  if (campo === 'picpayJoelia110') {
    return {
      ...prev,
      contas: { ...contas, picpayJoelia110: { ...contas.picpayJoelia110, saldo } },
    };
  }
  if (campo === 'picpayJMDocinhos') {
    return {
      ...prev,
      doceriaSaldo: saldo,
      contas: { ...contas, picpayJMDocinhos: { ...contas.picpayJMDocinhos, saldo } },
    };
  }
  return prev;
};

const CONTAS_CAIXA_GIRO = ['picpayDiaADiaDoceria', 'mercadoPagoDoceria'];
const PREFIXO_COFRINHO_EXTRA = 'extra:';
// Contas e cofrinhos que podem pagar uma fatura (id, nome, saldo em reais).
const listarContasOrigem = (dados) => [
  { id: 'nubankMarcio', nome: 'Nubank Márcio', saldo: dados?.contas?.nubankMarcio?.saldo },
  { id: 'nubankJoelia', nome: 'Nubank Joélia', saldo: dados?.contas?.nubankJoelia?.saldo },
  { id: 'picpayMarcio121', nome: 'PicPay Márcio 121%', saldo: dados?.contas?.picpayMarcio121?.saldo },
  { id: 'picpayJoelia110', nome: 'Cofrinho 110% CDI (Joélia)', saldo: dados?.contas?.picpayJoelia110?.saldo },
  { id: 'mercadoPago', nome: 'Mercado Pago', saldo: dados?.contas?.mercadoPago?.saldo },
  { id: 'picpayJMDocinhos', nome: 'PicPay JM Docinhos', saldo: dados?.doceriaSaldo },
  { id: 'picpayDiaADiaDoceria', nome: 'Caixa de Giro — PicPay Dia a Dia', saldo: dados?.picpayDiaADiaDoceria },
  { id: 'mercadoPagoDoceria', nome: 'Caixa de Giro — Mercado Pago Joélia', saldo: dados?.mercadoPagoDoceria },
  ...(Array.isArray(dados?.cofrinhosExtras) ? dados.cofrinhosExtras : [])
    .filter((item) => item && item.ativo !== false)
    .map((item) => ({ id: `${PREFIXO_COFRINHO_EXTRA}${item.id}`, nome: `${item.apelido} (${item.banco})`, saldo: item.saldo })),
].map((conta) => ({ ...conta, saldo: Number(conta.saldo) || 0 }));
const lerSaldoOrigem = (dados, origem) => listarContasOrigem(dados).find((conta) => conta.id === origem)?.saldo ?? null;
const aplicarSaldoOrigem = (prev, origem, saldo) => {
  const valor = Math.max(0, arredondarBRL(saldo));
  if (String(origem).startsWith(PREFIXO_COFRINHO_EXTRA)) {
    const id = String(origem).slice(PREFIXO_COFRINHO_EXTRA.length);
    return { ...prev, cofrinhosExtras: (prev.cofrinhosExtras || []).map((item) => String(item.id) === id ? { ...item, saldo: valor } : item) };
  }
  if (CONTAS_CAIXA_GIRO.includes(origem)) return { ...prev, [origem]: valor };
  return aplicarSaldoConta(prev, origem, valor);
};

// Rendimento do CDI acumulado desde a última atualização (dias úteis). Puro: lê tudo de `prev`.
const aplicarRendimentoCDI = (prev, hoje) => {
  if (!prev.ultimaAtualizacaoCDI) return { ...prev, ultimaAtualizacaoCDI: hoje };
  const diasUteis = contarDiasUteisEntre(prev.ultimaAtualizacaoCDI, hoje);
  if (diasUteis <= 0) return prev;
  const selicAtual = Number(prev.selicAtual) || 0;
  const comprasPicPayMes = (prev.comprasCartao || []).filter((compra) => compra.dataISO?.startsWith(`${hoje.slice(0, 7)}-`) && compra.centroCusto !== 'JM Docinhos').length;
  const taxa = (saldo, percentual) => arredondarBRL((Number(saldo) || 0) * (Math.pow(1 + calcularTaxaDiariaCDI(selicAtual, percentual), diasUteis) - 1));
  const rendimentoFaixa = (saldo, limite, percentualLimite, percentualExcedente) => taxa(Math.min(Number(saldo) || 0, limite), percentualLimite) + taxa(Math.max(0, (Number(saldo) || 0) - limite), percentualExcedente);
  const contas = prev.contas || INITIAL_DATA.contas;
  const percentPicPay = contas.picpayMarcio121?.regra121CumpridaMes ? 121 : 102;
  const percentJM = comprasPicPayMes >= 10 ? 110 : 102;
  const ganhos = {
    picpayMarcio121: taxa(contas.picpayMarcio121?.saldo, percentPicPay),
    picpayJMDocinhos: taxa(contas.picpayJMDocinhos?.saldo, percentJM),
    picpayJoelia110: taxa(contas.picpayJoelia110?.saldo, 110),
    nubankMarcio: taxa(contas.nubankMarcio?.saldo, 100),
    nubankJoelia: taxa(contas.nubankJoelia?.saldo, 100),
    mercadoPago: rendimentoFaixa(contas.mercadoPago?.saldo, 20000, 105, 100),
    picpayDiaADiaDoceria: taxa(prev.picpayDiaADiaDoceria, 100),
    mercadoPagoDoceria: rendimentoFaixa(prev.mercadoPagoDoceria, 20000, 105, 100),
  };
  const extras = Array.isArray(prev.cofrinhosExtras) ? prev.cofrinhosExtras : [];
  const ganhosExtras = Object.fromEntries(extras.map((item) => [item.id, taxa(item.saldo, item.percentualCDI)]));
  const contasAtualizadas = Object.fromEntries(Object.entries(contas).map(([id, conta]) => [
    id,
    conta && typeof conta === 'object' && 'saldo' in conta ? { ...conta, saldo: arredondarBRL((Number(conta.saldo) || 0) + (ganhos[id] || 0)) } : conta,
  ]));
  const ganhoPessoalTotal = arredondarBRL(ganhos.picpayMarcio121 + ganhos.picpayJoelia110 + ganhos.nubankMarcio + ganhos.nubankJoelia + ganhos.mercadoPago + extras.filter((item) => item.categoria === 'pessoal' && item.ativo !== false).reduce((total, item) => total + (ganhosExtras[item.id] || 0), 0));
  const id = `cdi-${hoje}`;
  const jaLancado = (prev.extratoRendas || []).some((item) => item.id === id);
  return {
    ...prev,
    reservaPicPay: contasAtualizadas.picpayMarcio121.saldo,
    doceriaSaldo: contasAtualizadas.picpayJMDocinhos.saldo,
    mercadoPagoSaldo: contasAtualizadas.mercadoPago.saldo,
    nubankSaldo: arredondarBRL(contasAtualizadas.nubankMarcio.saldo + contasAtualizadas.nubankJoelia.saldo),
    picpayDiaADiaDoceria: arredondarBRL((Number(prev.picpayDiaADiaDoceria) || 0) + ganhos.picpayDiaADiaDoceria),
    mercadoPagoDoceria: arredondarBRL((Number(prev.mercadoPagoDoceria) || 0) + ganhos.mercadoPagoDoceria),
    contas: contasAtualizadas,
    cofrinhosExtras: extras.map((item) => ({ ...item, saldo: arredondarBRL((Number(item.saldo) || 0) + (ganhosExtras[item.id] || 0)) })),
    ultimaAtualizacaoCDI: hoje,
    extratoRendas: ganhoPessoalTotal > 0.01 && !jaLancado
      ? [{ id, data: hoje, tipo: 'rendimento', origem: 'Cofrinhos CDI (Automático)', categoria: 'Cofrinhos pessoais', valor: ganhoPessoalTotal, observacao: `${diasUteis} dia(s) útil(eis) • Selic ${selicAtual}%` }, ...(prev.extratoRendas || [])]
      : prev.extratoRendas || [],
  };
};

const nomeDoAutor = (email) => {
  const texto = String(email || '').toLowerCase();
  if (texto.startsWith('marcio')) return 'Márcio';
  if (texto.startsWith('joelia')) return 'Joélia';
  return texto || 'Outra pessoa';
};
const mensagemConflito = (remoto) => (
  `${nomeDoAutor(remoto?.dados?.atualizadoPor)} acabou de atualizar — sua última ação não foi salva, refaça.`
);

/**
 * Grava { dados, ativos } só se a rev remota ainda for revBase (ninguém gravou no meio).
 * Grava rev = revBase + 1, atualizadoPor e idGravacao (para reconhecer o próprio eco no onSnapshot).
 */
const gravarComGuardaRev = (estado, revBase, email, idGravacao) => runTransaction(db, async (transacao) => {
  const referencia = doc(db, 'casal', 'financas_principais');
  const atual = await transacao.get(referencia);
  const remoto = atual.exists() ? atual.data() : null;
  const revRemoto = Number(remoto?.dados?.rev) || 0;
  if (remoto && revRemoto !== revBase) return { conflito: true, remoto };
  const rev = revBase + 1;
  transacao.set(referencia, { ...estado, dados: { ...estado.dados, rev, atualizadoPor: email, idGravacao } });
  return { conflito: false, rev };
});

export default function App() {
  const [aba, setAba] = useState('inicio');
  const [usuario, setUsuario] = useState(null);
  const [authCarregando, setAuthCarregando] = useState(true);
  const [entrando, setEntrando] = useState(false);
  const [erroAuth, setErroAuth] = useState('');
  const [hidratado, setHidratado] = useState(false);
  const [uidDadosCarregados, setUidDadosCarregados] = useState(null);
  const [firebaseConectado, setFirebaseConectado] = useState(false);
  const [salvandoNuvem, setSalvandoNuvem] = useState(false);
  const [ocultarSaldos, setOcultarSaldos] = useState(true);
  const [dados, setDados] = useState(INITIAL_DATA);
  const [ativos, setAtivos] = useState(INITIAL_ATIVOS);
  const [aporteDoDia, setAporteDoDia] = useState(null);
  const [modalBackup, setModalBackup] = useState(false);
  const [erroBackup, setErroBackup] = useState('');
  const backupInputRef = useRef(null);
  const estadoSincronizado = useRef(null);
  const cdiProcessadoRef = useRef(false);
  const hoje = useHoje();
  const confirmar = useConfirm();
  const [pagamentoAberto, setPagamentoAberto] = useState(null);
  const [pedidoFocoCartao, setPedidoFocoCartao] = useState(null);
  const [avisoConflito, setAvisoConflito] = useState('');
  // Guarda de revisão do documento casal/financas_principais (ver gravarComGuardaRev).
  const revBaseRef = useRef(0);
  const filaGravacaoRef = useRef(null);
  const gravandoRef = useRef(false);
  const minhasGravacoesRef = useRef([]);

  // Radar B3 & API Brapi
  const [brapiToken, setBrapiToken] = useState(() => localStorage.getItem('brapi_token_v1') || '');
  const atualizarCotacoesB3Ref = useRef(null);
  const brapiTokenAtualRef = useRef(brapiToken);
  const brapiRequestInFlightRef = useRef(false);
  const brapiAutoFetchRef = useRef(false);
  const [filtroRadar, setFiltroRadar] = useState('todos');
  const [carregandoB3, setCarregandoB3] = useState(false);
  const [ultimaSync, setUltimaSync] = useState(null);
  const [erroB3, setErroB3] = useState('');
  const [modalToken, setModalToken] = useState(false);
  const [tokenInput, setTokenInput] = useState('');

  // Modais gerais
  const [modalDoceria, setModalDoceria] = useState(false);
  const [modalAporte, setModalAporte] = useState(false);

  // Formulário do Modal de Aporte / Compra no Radar B3
  const [modoAporte, setModoAporte] = useState('ativo'); // 'ativo' | 'tesouro'
  const [tickerCompra, setTickerCompra] = useState('VGIR11');
  const [qtdCompra, setQtdCompra] = useState('');
  const [precoCompra, setPrecoCompra] = useState('');

  // Formulários gerais
  const [valorInput, setValorInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [tipoDoceria, setTipoDoceria] = useState('entrada');

  // Simulador Renda Futura
  const [aporteSimulador, setAporteSimulador] = useState(INITIAL_DATA.aporteMensalBase);
  const [prazoSimulador, setPrazoSimulador] = useState(20);
  const [tipoMeta, setTipoMeta] = useState('rendaVitalicia');
  const [valorMeta, setValorMeta] = useState(10000);
  const usuarioAutorizado = Boolean(
    usuario?.email && ALLOWED_EMAILS.includes(usuario.email.toLowerCase())
  );
  const usuarioUid = usuario?.uid ?? null;

  // O simulador acompanha o aporte padrão salvo sempre que ele muda (ajuste no render, sem efeito).
  const [aporteBaseAcompanhado, setAporteBaseAcompanhado] = useState(dados.aporteMensalBase);
  if (dados.aporteMensalBase !== aporteBaseAcompanhado) {
    setAporteBaseAcompanhado(dados.aporteMensalBase);
    const aportePadrao = Number(dados.aporteMensalBase);
    if (Number.isFinite(aportePadrao) && aportePadrao >= 0) setAporteSimulador(aportePadrao);
  }

  useEffect(() => {
    let ativo = true;
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        if (!ativo) return;
        setUsuario(user);
        setAuthCarregando(false);
        if (user) setErroAuth('');
      },
      (error) => {
        console.error('Não foi possível validar a sessão do Firebase.', error);
        if (!ativo) return;
        setErroAuth('Não foi possível validar sua sessão. Tente novamente.');
        setAuthCarregando(false);
      }
    );

    getRedirectResult(auth).catch((error) => {
      console.error('Não foi possível concluir o login com redirecionamento.', error);
      if (ativo) setErroAuth('Não foi possível concluir o login com Google. Tente novamente.');
    });

    return () => {
      ativo = false;
      unsubscribe();
    };
  }, []);

  const entrarComGoogle = async () => {
    setEntrando(true);
    setErroAuth('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      if (error.code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectError) {
          console.error('Não foi possível iniciar o login com redirecionamento.', redirectError);
          setErroAuth('Não foi possível abrir o login do Google. Verifique a conexão e tente novamente.');
        }
      } else {
        console.error('Não foi possível entrar com Google.', error);
        setErroAuth('Não foi possível entrar com Google. Tente novamente.');
      }
    } finally {
      setEntrando(false);
    }
  };

  const encerrarSessao = () => {
    signOut(auth).catch((error) => {
      console.error('Não foi possível encerrar a sessão do Firebase.', error);
      setErroAuth('Não foi possível sair da conta. Tente novamente.');
    });
  };

  const exportarBackupJSON = () => {
    const backup = new Blob([JSON.stringify({ dados, ativos }, null, 2)], {
      type: 'application/json',
    });
    const url = window.URL.createObjectURL(backup);
    const link = document.createElement('a');
    link.href = url;
    link.download = `financas-casal-backup-${dataAtualISO()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };
  const copiarResumoWhatsApp = async () => {
    if (ocultarSaldos) { setErroBackup('Abra o olho dos saldos antes de copiar o resumo.'); return; }
    const texto = `Resumo Finanças MJ — ${dataAtualISO()}\nPatrimônio pessoal: ${formatBRL(patrimonioPessoal)}\nCaixa JM Docinhos: ${formatBRL(Number(dados.doceriaSaldo) || 0)}`;
    try { await navigator.clipboard.writeText(texto); setErroBackup('Resumo copiado para o WhatsApp.'); } catch { setErroBackup('Não foi possível copiar o resumo.'); }
  };

  const restaurarBackupJSON = async (event) => {
    const arquivo = event.target.files?.[0];
    event.target.value = '';
    if (!arquivo) return;
    setErroBackup('');

    try {
      const backup = JSON.parse(await arquivo.text());
      if (
        !backup ||
        typeof backup !== 'object' ||
        !backup.dados ||
        typeof backup.dados !== 'object' ||
        Array.isArray(backup.dados) ||
        !Array.isArray(backup.ativos) ||
        backup.ativos.some((ativo) => !ativo || typeof ativo.ticker !== 'string')
      ) {
        throw new Error('O arquivo não contém dados e ativos em um formato válido.');
      }

      if (!(await confirmar({
        titulo: 'Restaurar backup',
        mensagem: 'Restaurar este backup substituirá os dados atuais do casal. Deseja continuar?',
        confirmarTexto: 'Restaurar',
        perigo: true,
      }))) return;
      const estado = {
        dados: normalizarDados(backup.dados),
        ativos: backup.ativos,
      };
      const localSalvo = saveLocalState(estado);
      setDados(estado.dados);
      setAtivos(normalizarAtivos(estado.ativos));
      estadoSincronizado.current = null;
      if (localSalvo) {
        setErroBackup('');
        setModalBackup(false);
      } else {
        setErroBackup('Backup aplicado; não foi possível salvar a cópia local. A sincronização com a nuvem será tentada.');
      }
    } catch (error) {
      console.error('Não foi possível restaurar o backup JSON.', error);
      setErroBackup(error instanceof SyntaxError
        ? 'Arquivo JSON inválido.'
        : error.message || 'Não foi possível restaurar este backup.');
    }
  };

  // Aplica um documento remoto (normalizado + migrado) ao estado local e guarda a rev conhecida.
  const aplicarEstadoRemoto = useCallback((remoto) => {
    const { dados: dadosRemotos, migrou } = normalizarDadosComMigracao(remoto?.dados);
    if (migrou) {
      salvarBackupPreV2Local(remoto);
      salvarBackupPreV2Nuvem(remoto, auth.currentUser?.email);
    }
    const estado = {
      dados: dadosRemotos,
      ativos: normalizarAtivos(remoto?.ativos),
    };
    revBaseRef.current = Number(remoto?.dados?.rev) || 0;
    // Se acabou de migrar, deixa o efeito de gravação salvar a versão migrada na nuvem.
    estadoSincronizado.current = migrou ? null : JSON.stringify(estado);
    saveLocalState(estado);
    setDados(estado.dados);
    setAtivos(normalizarAtivos(estado.ativos));
  }, []);

  // Grava na nuvem, uma gravação por vez, sempre a versão local mais recente da fila.
  // Guarda de revisão: se outro celular gravou antes, não sobrescreve — aplica o remoto e avisa.
  const processarFilaGravacao = useCallback(async () => {
    if (gravandoRef.current) return;
    gravandoRef.current = true;
    const timerIndicador = window.setTimeout(() => setSalvandoNuvem(true), 0);
    try {
      while (filaGravacaoRef.current) {
        const estado = filaGravacaoRef.current;
        filaGravacaoRef.current = null;
        const idGravacao = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        minhasGravacoesRef.current = [...minhasGravacoesRef.current.slice(-19), idGravacao];
        let resultado;
        try {
          resultado = await gravarComGuardaRev(estado, revBaseRef.current, auth.currentUser?.email || '', idGravacao);
        } catch (error) {
          console.error('Não foi possível salvar no Firestore; os dados locais foram mantidos.', error);
          // Mantém a pendência (sem perder uma versão mais nova que chegou durante a tentativa).
          if (!filaGravacaoRef.current) filaGravacaoRef.current = estado;
          setFirebaseConectado(false);
          break;
        }
        if (resultado.conflito) {
          filaGravacaoRef.current = null;
          aplicarEstadoRemoto(resultado.remoto);
          setAvisoConflito(mensagemConflito(resultado.remoto));
          break;
        }
        revBaseRef.current = resultado.rev;
        setFirebaseConectado(true);
      }
    } finally {
      window.clearTimeout(timerIndicador);
      gravandoRef.current = false;
      setSalvandoNuvem(false);
    }
  }, [aplicarEstadoRemoto]);

  // Carregamento inicial e sincronização em tempo real com fallback local.
  useEffect(() => {
    if (!usuarioAutorizado || !usuarioUid) {
      return undefined;
    }

    const referencia = doc(db, 'casal', 'financas_principais');
    let ativo = true;
    revBaseRef.current = 0;
    filaGravacaoRef.current = null;

    const aplicarEstadoLocal = () => {
      const local = loadLocalState();
      // Se acabou de migrar, deixa o efeito de gravação salvar a versão migrada.
      estadoSincronizado.current = local.migrou ? null : JSON.stringify(local);
      setDados(local.dados);
      setAtivos(normalizarAtivos(local.ativos));
      setFirebaseConectado(false);
      setUidDadosCarregados(usuarioUid);
      setHidratado(true);
    };

    const unsubscribe = onSnapshot(
      referencia,
      (snapshot) => {
        if (!ativo) return;
        if (snapshot.exists()) {
          const remoto = snapshot.data();
          const revRemoto = Number(remoto?.dados?.rev) || 0;
          const ehMinha = minhasGravacoesRef.current.includes(remoto?.dados?.idGravacao);
          const temPendencia = gravandoRef.current || Boolean(filaGravacaoRef.current);
          if (temPendencia) {
            if (ehMinha || revRemoto === revBaseRef.current) {
              // Eco da nossa gravação (ou versão já conhecida): mantém o que está na tela.
              if (ehMinha) revBaseRef.current = Math.max(revBaseRef.current, revRemoto);
              setFirebaseConectado(true);
              if (!gravandoRef.current) processarFilaGravacao();
              return;
            }
            // Outro celular gravou enquanto havia alteração local não salva: o remoto vence e avisamos.
            filaGravacaoRef.current = null;
            setAvisoConflito(mensagemConflito(remoto));
          }
          aplicarEstadoRemoto(remoto);
          setFirebaseConectado(true);
          setUidDadosCarregados(usuarioUid);
          setHidratado(true);
          return;
        }

        const local = loadLocalState();
        estadoSincronizado.current = null;
        setDados(local.dados);
        setAtivos(normalizarAtivos(local.ativos));
        setFirebaseConectado(true);
        setUidDadosCarregados(usuarioUid);
        setHidratado(true);
      },
      (error) => {
        console.error('Não foi possível sincronizar com o Firestore; usando dados locais.', error);
        if (ativo) aplicarEstadoLocal();
      }
    );

    const listenerLocal = (event) => {
      if (event.key !== LOCAL_DATA_KEY && event.key !== LOCAL_ASSETS_KEY) return;
      const local = loadLocalState();
      estadoSincronizado.current = local.migrou ? null : JSON.stringify(local);
      setDados(local.dados);
      setAtivos(normalizarAtivos(local.ativos));
    };
    // Voltou a internet com alteração pendente: tenta gravar de novo.
    const aoVoltarOnline = () => {
      if (filaGravacaoRef.current) processarFilaGravacao();
    };
    window.addEventListener('storage', listenerLocal);
    window.addEventListener('online', aoVoltarOnline);

    return () => {
      ativo = false;
      unsubscribe();
      window.removeEventListener('storage', listenerLocal);
      window.removeEventListener('online', aoVoltarOnline);
    };
  }, [usuarioAutorizado, usuarioUid, aplicarEstadoRemoto, processarFilaGravacao]);

  // Persiste alterações: cópia local sempre; nuvem pela fila com guarda de revisão.
  useEffect(() => {
    if (!usuarioAutorizado || !usuarioUid || uidDadosCarregados !== usuarioUid || !hidratado) return;
    const estado = { dados, ativos };
    const serializado = JSON.stringify(estado);
    if (estadoSincronizado.current === serializado) return;

    estadoSincronizado.current = serializado;
    saveLocalState(estado);
    filaGravacaoRef.current = estado;
    if (!firebaseConectado) return;
    // Gravação na nuvem é assíncrona (sistema externo); a fila roda fora do corpo do efeito.
    queueMicrotask(processarFilaGravacao);
  }, [dados, ativos, hidratado, firebaseConectado, usuarioAutorizado, usuarioUid, uidDadosCarregados, processarFilaGravacao]);

  // Atualiza o rendimento do CDI uma única vez por sessão, depois que os dados são hidratados.
  useEffect(() => {
    if (!hidratado || cdiProcessadoRef.current) return;
    cdiProcessadoRef.current = true;
    setDados((prev) => aplicarRendimentoCDI(prev, dataAtualISO()));
  }, [hidratado]);

  // Busca cotações ao vivo na Brapi.dev
  // automatica = true: chamada ao abrir o app (no máximo 1x/dia e desligada a partir de 900 req/mês).
  const atualizarCotacoesB3 = async (tokenUsar = brapiToken, forcar = false, automatica = false) => {
    if (!tokenUsar) {
      setErroB3('Cole seu token gratuito da Brapi.dev para puxar preços ao vivo da B3.');
      return;
    }
    if (brapiRequestInFlightRef.current) return;
    const cacheKey = `brapi_cotacoes_map_v2_${tokenUsar}`;
    try {
      const cache = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (!forcar && cache && cache.precos && Number.isFinite(Number(cache.timestamp)) && Date.now() - Number(cache.timestamp) < 30 * 60 * 1000) {
        setAtivos((atuais) => atuais.map((ativo) => cache.precos[ativo.ticker]
          ? { ...ativo, preco: Number(cache.precos[ativo.ticker].preco) || ativo.preco, variacao: Number(cache.precos[ativo.ticker].variacao) || 0 }
          : ativo));
        setUltimaSync(cache.horario || new Date(Number(cache.timestamp)).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
        setErroB3('');
        return;
      }
    } catch {
      // Cache indisponível: usa os preços já salvos.
    }
    const mesUso = hoje.slice(0, 7);
    if (automatica) {
      if (!podeBuscarAutomaticamente(hoje)) {
        if (automaticaBloqueadaPorCota(lerUsoBrapi(mesUso))) {
          setErroB3(`Uso da Brapi este mês: ${formatarUsoBrapi(lerUsoBrapi(mesUso))}. A busca automática foi desligada para não estourar a cota — use o botão de atualizar.`);
        }
        return;
      }
      marcarBuscaAutomatica(hoje);
    }
    brapiRequestInFlightRef.current = true;
    setCarregandoB3(true);
    setErroB3('');
    try {
      const precos = {};
      for (const ativo of ativos) {
        if (Object.keys(precos).length > 0) await new Promise((resolve) => window.setTimeout(resolve, 350));
        const atualizado = await (async () => {
          try {
            registrarUsoBrapi(mesUso);
            const resp = await fetch(
              `https://brapi.dev/api/quote/${ativo.ticker}?token=${encodeURIComponent(tokenUsar)}`
            );
            if (!resp.ok) return ativo;
            const json = await resp.json();
            const q = json?.results?.[0];
            if (!q || !q.regularMarketPrice) return ativo;
            return {
              ...ativo,
              preco: Number(q.regularMarketPrice),
              variacao: Number(q.regularMarketChangePercent || 0),
            };
          } catch {
            return ativo;
          }
        })();
        precos[ativo.ticker] = { preco: atualizado.preco, variacao: atualizado.variacao };
      }
      const horario = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      setAtivos((atuais) => atuais.map((ativo) => precos[ativo.ticker] ? { ...ativo, ...precos[ativo.ticker] } : ativo));
      setUltimaSync(horario);
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ precos, timestamp: Date.now(), horario }));
      } catch {
        // Persistência do cache é opcional.
      }
    } catch {
      setErroB3('Não foi possível conectar na API agora. Verifique seu token ou internet.');
    } finally {
      brapiRequestInFlightRef.current = false;
      setCarregandoB3(false);
    }
  };

  useEffect(() => {
    atualizarCotacoesB3Ref.current = atualizarCotacoesB3;
    brapiTokenAtualRef.current = brapiToken;
  });

  useEffect(() => {
    if (!hidratado || !brapiTokenAtualRef.current) return undefined;
    if (brapiAutoFetchRef.current) return undefined;
    brapiAutoFetchRef.current = true;
    let ativo = true;
    const timer = window.setTimeout(() => {
      if (ativo) atualizarCotacoesB3Ref.current(brapiTokenAtualRef.current, false, true);
    }, 0);
    return () => {
      ativo = false;
      window.clearTimeout(timer);
    };
  }, [hidratado]);

  // Abre modal de aporte já preenchido com o ativo escolhido no Radar B3
  const abrirCompraAtivo = (ativo) => {
    setModoAporte('ativo');
    setTickerCompra(ativo.ticker);
    setPrecoCompra(ativo.preco.toFixed(2));
    setQtdCompra('');
    setModalAporte(true);
  };

  const abrirModalAporteGeral = () => {
    const primeiro = ativos.find((a) => a.ticker === tickerCompra) || ativos[0];
    setModoAporte('ativo');
    setTickerCompra(primeiro.ticker);
    setPrecoCompra(primeiro.preco.toFixed(2));
    setQtdCompra('');
    setValorInput('');
    setModalAporte(true);
  };

  // Prévia em tempo real do novo Preço Médio (PM) no modal de compra
  const ativoSelecionado = useMemo(
    () => ativos.find((a) => a.ticker === tickerCompra) || ativos[0],
    [ativos, tickerCompra]
  );

  const previaCompra = useMemo(() => {
    const qtd = parseInt(qtdCompra, 10);
    const preco = parseFloat(String(precoCompra).replace(',', '.'));
    if (!ativoSelecionado || !qtd || qtd <= 0 || !preco || preco <= 0) return null;
    const totalCompra = qtd * preco;
    const novasCotas = ativoSelecionado.cotas + qtd;
    const novoPM =
      (ativoSelecionado.cotas * ativoSelecionado.pm + totalCompra) / novasCotas;
    return { totalCompra, novasCotas, novoPM };
  }, [ativoSelecionado, qtdCompra, precoCompra]);

  // Motor de Análise (Estilo Investidor10)
  const patrimonioPessoalParaMetas = arredondarBRL(
    (Number(dados.reservaPicPay) || 0) +
    (Number(dados.contas?.nubankMarcio?.saldo) || 0) +
    (Number(dados.contas?.nubankJoelia?.saldo) || 0) +
    (Number(dados.contas?.picpayJoelia110?.saldo) || 0) +
    (Number(dados.contas?.mercadoPago?.saldo) || 0) +
    (Number(dados.tesouroSaldo) || 0) +
    ativos.filter((ativo) => ativo.tipo === 'fiis' || ativo.tipo === 'acoes' || ativo.tipo === 'exterior')
      .reduce((total, ativo) => total + (Number(ativo.cotas) || 0) * (Number(ativo.preco) || 0), 0) +
    (Number(dados.exteriorSaldo) || 0) +
    (Array.isArray(dados.criptos) ? dados.criptos : []).reduce((total, cripto) => total + (Number(cripto.quantidade) || 0) * (Number(cripto.precoAtual) || 0), 0)
  );
  const metasNivelOficial = obterMetasAlocacaoNivel(calcularNivelRiquezaBase(patrimonioPessoalParaMetas).nivel);
  const ativosAnalisados = useMemo(() => {
    return ativos
      .map((a) => {
        const pvp = a.tipo === 'fiis' && a.vp > 0 ? a.preco / a.vp : null;
        const margemSeguranca = a.teto > 0 ? ((a.teto - a.preco) / a.teto) * 100 : 0;
        const abaixoDoPM = a.pm > 0 && a.preco < a.pm;

        let score = 50;
        if (margemSeguranca >= 12) score += 30;
        else if (margemSeguranca >= 5) score += 18;
        else if (margemSeguranca < 0) score -= 25;

        if (a.dyAnual >= 11) score += 15;
        else if (a.dyAnual >= 8) score += 10;

        if (abaixoDoPM) score += 10;
        score = Math.max(10, Math.min(99, Math.round(score)));

        let veredito = { label: 'PREÇO JUSTO', cor: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
        if (score >= 78) {
          veredito = { label: 'COMPRA FORTE', cor: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40' };
        } else if (score < 50) {
          veredito = { label: 'AGUARDAR (CARO)', cor: 'bg-rose-500/15 text-rose-400 border-rose-500/30' };
        }

        const percentualClasse = Number(metasNivelOficial?.[a.tipo]) || 0;
        const valorAporteCategoria = Math.max(0, Number(aporteDoDia ?? dados.aporteMensalBase) || 0) * percentualClasse / 100;
        const cotasComAporte = a.preco > 0 ? Math.floor(valorAporteCategoria / a.preco) : 0;
        const proventoAnualPorCota = (Number(a.preco) || 0) * (Number(a.dyAnual) || 0) / 100;
        const proventoAnualEstimado = Math.max(0, Number(a.cotas) || 0) * proventoAnualPorCota;

        return {
          ...a,
          pvp,
          margemSeguranca,
          abaixoDoPM,
          score,
          veredito,
          cotasComAporte,
          valorPosicao: (Number(a.cotas) || 0) * (Number(a.preco) || 0),
          yieldOnCost: a.pm > 0 ? (proventoAnualPorCota / a.pm) * 100 : null,
          dividendoMensalEstimado: proventoAnualEstimado / 12,
          pesoClasse: (() => {
            const totalClasse = ativos.filter((item) => item.tipo === a.tipo).reduce((total, item) => total + (Number(item.cotas) || 0) * (Number(item.preco) || 0), 0);
            return totalClasse > 0 ? ((Number(a.cotas) || 0) * (Number(a.preco) || 0) / totalClasse) * 100 : 0;
          })(),
          linkInvestidor10: `https://investidor10.com.br/${a.tipo}/${a.ticker.toLowerCase()}/`,
        };
      })
      .sort((x, y) => y.score - x.score);
  }, [ativos, dados.aporteMensalBase, aporteDoDia, metasNivelOficial]);

  const ativosFiltrados = ativosAnalisados.filter((a) =>
    filtroRadar === 'todos' ? true : a.tipo === filtroRadar
  );

  const resumoCarteiraB3 = useMemo(() => {
    const posicoes = ativos.filter((ativo) => Number(ativo.cotas) > 0);
    const posicoesComPM = posicoes.filter((ativo) => Number(ativo.pm) > 0);
    const patrimonioB3 = posicoes.reduce(
      (total, ativo) => total + Number(ativo.cotas) * (Number(ativo.preco) || 0),
      0
    );
    const custoTotalPM = posicoesComPM.reduce(
      (total, ativo) => total + Number(ativo.cotas) * Number(ativo.pm),
      0
    );
    const patrimonioComPM = posicoesComPM.reduce(
      (total, ativo) => total + Number(ativo.cotas) * (Number(ativo.preco) || 0),
      0
    );
    const rendaPassivaAnual = posicoes.reduce(
      (total, ativo) => total + (
        Number(ativo.cotas) * (Number(ativo.preco) || 0) * (Number(ativo.dyAnual) || 0) / 100
      ),
      0
    );
    const resultadoReais = patrimonioComPM - custoTotalPM;

    return {
      patrimonioB3,
      custoTotalPM,
      resultadoReais,
      resultadoPercent: custoTotalPM > 0 ? (resultadoReais / custoTotalPM) * 100 : 0,
      rendaPassivaAnual,
      rendaPassivaMensal: rendaPassivaAnual / 12,
    };
  }, [ativos]);

  // Patrimônio calculado em tempo real com base nas cotas + cotações atuais
  const fiisValorMercado = useMemo(
    () => ativos.filter((a) => a.tipo === 'fiis' && a.cotas > 0).reduce((acc, a) => acc + a.cotas * a.preco, 0),
    [ativos]
  );

  const acoesValorMercado = useMemo(
    () => ativos.filter((a) => a.tipo === 'acoes' && a.cotas > 0).reduce((acc, a) => acc + a.cotas * a.preco, 0),
    [ativos]
  );
  const criptoValorMercado = useMemo(
    () => (Array.isArray(dados.criptos) ? dados.criptos : []).reduce(
      (total, cripto) => total + (Number(cripto.quantidade) || 0) * (Number(cripto.precoAtual) || 0), 0
    ),
    [dados.criptos]
  );

  const exteriorValorMercado = useMemo(
    () => ativos.filter((ativo) => ativo.tipo === 'exterior').reduce((total, ativo) => arredondarBRL(total + (Number(ativo.cotas) || 0) * (Number(ativo.preco) || 0)), 0),
    [ativos]
  );
  const exteriorSaldoTotal = arredondarBRL((Number(dados.exteriorSaldo) || 0) + exteriorValorMercado);
  const gastoCasaTotal = arredondarBRL((dados.cartoes || []).filter((cartao) => cartao.ativo !== false).reduce((total, cartao) => {
    // Ciclo real: itens da fatura aberta do cartão (sem a parte da JM).
    const comprasMes = fromCentavos(itensDaFatura(dados.comprasCartao, cartao.id, competenciaAbertaDoCartao(cartao, hoje))
      .filter((item) => item.centroCusto !== 'JM Docinhos')
      .reduce((soma, item) => soma + item.valorCentavos, 0));
    const legado = cartao.legadoMigrado ? 0 : Math.max(0, (Number(cartao.gasto) || 0) - (Number(cartao.gastoComprasNovasMes) || 0));
    const textoCartao = `${cartao.nome || ''} ${cartao.funcao || ''} ${cartao.tag || ''}`;
    return arredondarBRL(total + comprasMes + (/JM Docinhos|Doceria/i.test(textoCartao) ? 0 : legado));
  }, 0));
  const alertasFatura = alertasDeVencimento({ cartoes: dados.cartoes, compras: dados.comprasCartao, faturas: dados.faturas, hojeISO: hoje });
  const cartaoPagamento = pagamentoAberto ? (dados.cartoes || []).find((item) => item.id === pagamentoAberto.cartaoId) : null;
  const pagamentoEmEdicao = cartaoPagamento ? {
    cartao: cartaoPagamento,
    competencia: pagamentoAberto.competencia,
    resumo: resumoDaFatura({
      cartao: cartaoPagamento,
      competencia: pagamentoAberto.competencia,
      compras: dados.comprasCartao,
      faturaDoc: dados.faturas?.[chaveFatura(cartaoPagamento.id, pagamentoAberto.competencia)],
      hojeISO: hoje,
    }),
  } : null;
  const contasOrigemPagamento = pagamentoEmEdicao ? listarContasOrigem(dados) : [];
  const fecharPagamento = () => setPagamentoAberto(null);
  const saldoNubankMarcio = Number(dados.contas?.nubankMarcio?.saldo) || 0;
  const saldoNubankJoelia = Number(dados.contas?.nubankJoelia?.saldo) || 0;
  const criptoSaldo = arredondarBRL(criptoValorMercado || Number(dados.criptoSaldo) || 0);
  const saldoBancoInter = arredondarBRL((Number(dados.tesouroSaldo) || 0) + fiisValorMercado + acoesValorMercado + exteriorValorMercado + criptoSaldo);
  const extrasPessoais = (Array.isArray(dados.cofrinhosExtras) ? dados.cofrinhosExtras : []).filter((item) => item.categoria === 'pessoal' && item.ativo !== false);
  const patrimonioPessoal = arredondarBRL((Number(dados.reservaPicPay) || 0) + saldoNubankMarcio + saldoNubankJoelia + (Number(dados.contas?.picpayJoelia110?.saldo) || 0) + (Number(dados.contas?.mercadoPago?.saldo) || 0) + extrasPessoais.reduce((total, item) => total + (Number(item.saldo) || 0), 0) + (Number(dados.tesouroSaldo) || 0) + fiisValorMercado + acoesValorMercado + exteriorSaldoTotal + criptoSaldo);
  const saldoExterior = exteriorSaldoTotal;
  const exteriorSaldo = saldoExterior;
  const nivelRiqueza = calcularNivelRiquezaBase(patrimonioPessoal);
  const modoLivreInvestimentos = dados.modoLivreInvestimentos === true;
  const classesInvestimento = CLASSES_INVESTIMENTO;
  const modoOportunidadeExtrema = dados.modoOportunidadeExtrema === true;
  const metasPadraoNivel = obterMetasAlocacaoNivel(nivelRiqueza.nivel);
  const nivelDesbloqueio = { tesouro: 1, fiis: 1, acoes: 2, exterior: 3, cripto: 4 };
  const classesAtivas = classesInvestimento.filter((classe) => (
    modoOportunidadeExtrema || modoLivreInvestimentos || nivelRiqueza.nivel >= nivelDesbloqueio[classe]
  ));
  const metasSalvas = dados.metasAlocacao || INITIAL_DATA.metasAlocacao;
  const valoresMetaAtivos = classesAtivas.map((classe) => Number(metasSalvas[classe]));
  const classesMetaSalvas = Array.isArray(dados.metasAlocacaoClasses)
    ? dados.metasAlocacaoClasses
    : classesAtivas;
  const assinaturaMetasCorresponde = classesMetaSalvas.length === classesAtivas.length &&
    classesAtivas.every((classe, index) => classesMetaSalvas[index] === classe);
  const metasSalvasValidas = dados.metasAlocacaoCustomizadas === true &&
    assinaturaMetasCorresponde &&
    valoresMetaAtivos.every((valor) => Number.isFinite(valor) && valor >= 0 && valor <= 100) &&
    Math.round(valoresMetaAtivos.reduce((total, valor) => total + valor, 0) * 100) === 10000 &&
    (!modoLivreInvestimentos || (
      Number(metasSalvas.exterior) > 0 && Number(metasSalvas.cripto) > 0
    ));
  const metasNivel = Object.fromEntries(classesInvestimento.map((classe) => [
    classe,
    classesAtivas.includes(classe)
      ? metasSalvasValidas ? Number(metasSalvas[classe]) : metasPadraoNivel[classe]
      : 0,
  ]));
  const abaAtual = MENU_ITENS.find((m) => m.id === aba);

  // Cards, gráfico e meta reversa compartilham um único resultado (cálculo leve: no máx. ~600 meses).
  const simulacao = (() => {
    const resultado = calcularSimulacao({
      patrimonioInicial: patrimonioPessoal,
      aporteMensal: aporteSimulador,
      prazoAnos: prazoSimulador,
      taxaReal: TAXA_REAL_SIMULADOR,
    });
    const meta = calcularMetaReversa({
      patrimonioInicial: resultado.patrimonioInicial,
      aporteMensal: resultado.aporteMensal,
      prazoAnos: resultado.prazoAnos,
      taxaReal: TAXA_REAL_SIMULADOR,
      tipoMeta,
      valorMeta,
    });
    return { ...resultado, meta };
  })();

  const alocacaoData = classesAtivas.map((classe) => ({
    name: NOMES_CLASSES_INVESTIMENTO[classe],
    value: metasNivel[classe],
    valorMes: Math.round(dados.aporteMensalBase * metasNivel[classe] / 100),
    color: CORES_CLASSES_INVESTIMENTO[classe],
  })).filter((item) => item.value > 0);

  // Recalculado a cada render (metasNivel e classesAtivas já mudavam a cada render).
  const rebalanceamento = (() => {
    const metas = metasNivel;
    const classes = classesInvestimento.map((id) => ({
      id,
      nome: NOMES_CLASSES_INVESTIMENTO[id],
      metaPercentual: metas[id],
      valorAtual: id === 'tesouro'
        ? Number(dados.tesouroSaldo) || 0
        : id === 'fiis'
          ? fiisValorMercado
          : id === 'acoes'
            ? acoesValorMercado
            : id === 'exterior'
              ? exteriorSaldo
              : criptoSaldo,
      cor: CORES_CLASSES_INVESTIMENTO[id],
      ativa: classesAtivas.includes(id),
      nivelDesbloqueio: nivelDesbloqueio[id],
    }));
    const totalAtual = classes.reduce((total, classe) => total + classe.valorAtual, 0);
    const aporteMensal = Math.max(0, Number(aporteDoDia ?? dados.aporteMensalBase) || 0);
    const totalProjetado = totalAtual + aporteMensal;
    const deficits = classes.map((classe) => classe.ativa
      ? Math.max(0, totalProjetado * classe.metaPercentual / 100 - classe.valorAtual)
      : 0);
    const somaDeficits = deficits.reduce((total, deficit) => total + deficit, 0);
    const pesos = classes.map((classe, index) => (
      somaDeficits > 0 ? deficits[index] / somaDeficits : classe.metaPercentual / 100
    ));
    const aporteCentavos = Math.round(aporteMensal * 100);
    const alocacoesCentavos = pesos.map((peso) => Math.round(aporteCentavos * peso));
    const indiceAjuste = pesos.reduce((resultado, peso, index) => (peso > 0 ? index : resultado), -1);
    if (indiceAjuste >= 0) {
      alocacoesCentavos[indiceAjuste] += aporteCentavos - alocacoesCentavos.reduce((total, valor) => total + valor, 0);
    }

    return {
      aporteMensal,
      metas,
      classes: classes.map((classe, index) => ({
        ...classe,
        percentualAtual: totalAtual > 0 ? (classe.valorAtual / totalAtual) * 100 : 0,
        aporteSugerido: (alocacoesCentavos[index] || 0) / 100,
      })),
      melhoresOportunidades: {
        fiis: ativosAnalisados
          .filter((ativo) => ativo.tipo === 'fiis')
          .sort((a, b) => (Number(b.margemSeguranca) || 0) - (Number(a.margemSeguranca) || 0)),
        acoes: ativosAnalisados
          .filter((ativo) => ativo.tipo === 'acoes')
          .sort((a, b) => (Number(b.margemSeguranca) || 0) - (Number(a.margemSeguranca) || 0)),
        exterior: ativosAnalisados
          .filter((ativo) => ativo.tipo === 'exterior')
          .sort((a, b) => (Number(b.margemSeguranca) || 0) - (Number(a.margemSeguranca) || 0)),
      },

    };
  })();

  // Ações
  const salvarTokenBrapi = (e) => {
    e.preventDefault();
    const limpo = tokenInput.trim();
    localStorage.setItem('brapi_token_v1', limpo);
    setBrapiToken(limpo);
    setModalToken(false);
    if (limpo) atualizarCotacoesB3(limpo);
  };

  const confirmarAporteOuCompra = (e) => {
    e.preventDefault();
    if (modoAporte === 'ativo') {
      const qtd = parseInt(qtdCompra, 10);
      const preco = parseFloat(String(precoCompra).replace(',', '.'));
      if (!qtd || qtd <= 0 || !preco || preco <= 0) return;

      setAtivos((prev) =>
        prev.map((a) => {
          if (a.ticker !== tickerCompra) return a;
          const novasCotas = arredondarBRL(a.cotas + qtd);
          const novoPM = (a.cotas * a.pm + qtd * preco) / novasCotas;
          return {
            ...a,
            cotas: novasCotas,
            pm: arredondarBRL(novoPM),
          };
        })
      );
      adicionarExtratoRenda({ tipo: 'aporte', origem: `Compra ${tickerCompra}`, valor: arredondarBRL(qtd * preco), observacao: `${qtd} cota(s) a R$ ${arredondarBRL(preco).toFixed(2)}` });
      setQtdCompra('');
      setModalAporte(false);
    } else {
      const v = parseFloat(valorInput.replace(',', '.'));
      if (!v || v <= 0) return;
      setDados((prev) => ({
        ...prev,
        tesouroSaldo: arredondarBRL((Number(prev.tesouroSaldo) || 0) + v),
      }));
      adicionarExtratoRenda({ tipo: 'aporte', origem: 'Tesouro / Reserva de Oportunidade', valor: arredondarBRL(v) });
      setValorInput('');
      setModalAporte(false);
    }
  };

  const salvarAportePadrao = (valor) => {
    const aporte = Number(valor);
    if (!Number.isFinite(aporte) || aporte < 0) return false;
    setAporteDoDia(aporte);
    setAporteSimulador(aporte);
    setDados((prev) => ({ ...prev, aporteMensalBase: aporte }));
    return true;
  };

  const salvarMetasAlocacao = (metas) => {
    const valores = classesAtivas.map((classe) => Number(metas?.[classe]));
    if (
      valores.some((valor) => !Number.isFinite(valor) || valor < 0 || valor > 100) ||
      Math.round(valores.reduce((total, valor) => total + valor, 0) * 100) !== 10000
    ) return false;
    const metasSalvas = Object.fromEntries(CLASSES_INVESTIMENTO.map((classe) => [
      classe,
      classesAtivas.includes(classe) ? Number(metas[classe]) : 0,
    ]));
    setDados((prev) => ({
      ...prev,
      metasAlocacao: metasSalvas,
      metasAlocacaoCustomizadas: true,
      metasAlocacaoClasses: [...classesAtivas],
    }));
    return true;
  };

  const registrarComprasRebalanceamento = (plano) => {
    const compras = (Array.isArray(plano?.compras) ? plano.compras : [])
      .filter((compra) => (
        Number.isInteger(Number(compra.quantidade)) &&
        Number(compra.quantidade) > 0 &&
        Number.isFinite(Number(compra.preco)) &&
        Number(compra.preco) > 0 &&
        ativos.some((ativo) => (
          ativo.ticker === compra.ticker && ['fiis', 'acoes', 'exterior'].includes(ativo.tipo)
        ))
      ));
    const valorPlanoSeguro = (valor) => (
      Number.isFinite(Number(valor)) && Number(valor) >= 0 ? Number(valor) : 0
    );
    const valorTesouro = valorPlanoSeguro(plano?.tesouro);
    const exteriorDesbloqueado = modoLivreInvestimentos || modoOportunidadeExtrema || nivelRiqueza.nivel >= 3;
    const criptoDesbloqueado = modoLivreInvestimentos || modoOportunidadeExtrema || nivelRiqueza.nivel >= 4;
    const valorExterior = exteriorDesbloqueado ? valorPlanoSeguro(plano?.exterior) : 0;
    const valorCripto = criptoDesbloqueado ? valorPlanoSeguro(plano?.cripto) : 0;
    if (valorTesouro > 0 || valorExterior > 0 || valorCripto > 0) {
      setDados((prev) => ({
        ...prev,
        tesouroSaldo: arredondarBRL((Number(prev.tesouroSaldo) || 0) + valorTesouro),
        exteriorSaldo: arredondarBRL((Number(prev.exteriorSaldo) || 0) + valorExterior),
        criptoSaldo: arredondarBRL((Number(prev.criptoSaldo) || 0) + valorCripto),
      }));
    }

    if (compras.length > 0) {
      setAtivos((prev) => prev.map((ativo) => {
        const compra = compras.find((item) => item.ticker === ativo.ticker);
        if (!compra) return ativo;
        const cotasAtuais = Number(ativo.cotas) || 0;
        const pmAtual = Number(ativo.pm) || 0;
        const novasCotas = cotasAtuais + Number(compra.quantidade);
        const novoPM = (
          cotasAtuais * pmAtual + Number(compra.quantidade) * Number(compra.preco)
        ) / novasCotas;
        return {
          ...ativo,
          cotas: arredondarBRL(novasCotas),
          pm: arredondarBRL(novoPM),
        };
      }));
    }
    const totalAporte = arredondarBRL(valorTesouro + valorExterior + valorCripto + compras.reduce((total, compra) => total + Number(compra.quantidade) * Number(compra.preco), 0));
    if (totalAporte > 0) adicionarExtratoRenda({ tipo: 'aporte', origem: 'Rebalanceamento de carteira', valor: totalAporte });
  };

  const salvarAtivoRadar = (ativo) => {
    const ticker = String(ativo?.ticker || '').trim().toUpperCase();
    const tipo = ['fiis', 'acoes', 'exterior'].includes(ativo?.tipo) ? ativo.tipo : 'fiis';
    const preco = Math.max(0, Number(ativo?.preco ?? ativo?.precoAtual) || 0);
    if (!ticker || preco <= 0) return false;
    setAtivos((prev) => {
      const salvo = { ...ativo, ticker, tipo, setor: String(ativo.setor || 'Outros'), preco, precoAtual: preco, teto: Math.max(0, Number(ativo.teto) || 0), dyAnual: Math.max(0, Number(ativo.dyAnual) || 0), vp: Math.max(0, Number(ativo.vp) || 0), cotas: Math.max(0, Number(ativo.cotas) || 0), pm: Math.max(0, Number(ativo.pm) || 0) };
      return prev.some((item) => item.ticker === ticker) ? prev.map((item) => item.ticker === ticker ? { ...item, ...salvo } : item) : [...prev, salvo];
    });
    return true;
  };

  const registrarProventoRadar = (registro) => adicionarExtratoRenda({ ...registro, tipo: 'dividendo', categoria: 'Investimentos' });

  const executarComprasRadar = (compras) => {
    const validas = (Array.isArray(compras) ? compras : []).filter((item) => Number(item.cotasComprar) > 0 && Number(item.precoAtual) > 0);
    if (!validas.length) return false;
    setAtivos((prev) => prev.map((ativo) => {
      const compra = validas.find((item) => item.ticker === ativo.ticker);
      if (!compra) return ativo;
      const cotas = Number(compra.cotasComprar) || 0;
      const novasCotas = (Number(ativo.cotas) || 0) + cotas;
      const pm = ((Number(ativo.cotas) || 0) * (Number(ativo.pm) || 0) + cotas * Number(compra.precoAtual)) / novasCotas;
      return { ...ativo, cotas: novasCotas, pm: Number(pm.toFixed(2)) };
    }));
    const total = validas.reduce((soma, item) => soma + Number(item.totalGasto || 0), 0);
    adicionarExtratoRenda({ tipo: 'aporte', origem: 'Radar B3', valor: total, observacao: `Compras: ${validas.map((item) => `${item.ticker} (${item.cotasComprar})`).join(', ')}` });
    return true;
  };

  const atualizarSaldoPilar = (campo, valor) => {
    const saldo = Number(valor);
    if (!Number.isFinite(saldo) || saldo < 0) return false;
    const classe = campo === 'exteriorSaldo' ? 'exterior' : 'cripto';
    const desbloqueado = modoLivreInvestimentos || modoOportunidadeExtrema ||
      (classe === 'exterior' && nivelRiqueza.nivel >= 3) ||
      (classe === 'cripto' && nivelRiqueza.nivel >= 4);
    if (!desbloqueado) return false;
    setDados((prev) => ({ ...prev, [campo]: saldo }));
    return true;
  };

  const atualizarTaxaEconomica = (campo, valor) => {
    const taxa = Number(valor);
    if (!Number.isFinite(taxa) || taxa < 0) return false;
    if (!['selicAtual', 'ipca12m'].includes(campo)) return false;
    setDados((prev) => ({ ...prev, [campo]: taxa }));
    return true;
  };

  const atualizarModoLivreInvestimentos = (ativo) => {
    setDados((prev) => ({ ...prev, modoLivreInvestimentos: ativo === true }));
  };

  const atualizarModoOportunidadeExtrema = (ativo) => {
    setDados((prev) => ({ ...prev, modoOportunidadeExtrema: ativo === true }));
  };

  const sincronizarMetasNivel = () => {
    const metas = obterMetasAlocacaoNivel(nivelRiqueza.nivel);
    const classes = Object.keys(metas).filter((classe) => nivelRiqueza.nivel >= ({ tesouro: 1, fiis: 1, acoes: 2, exterior: 3, cripto: 4 }[classe]));
    setDados((prev) => ({
      ...prev,
      ...(JSON.stringify(prev.metasAlocacao) === JSON.stringify(metas) &&
        prev.metasAlocacaoCustomizadas === false &&
        JSON.stringify(prev.metasAlocacaoClasses) === JSON.stringify(classes)
        ? {}
        : { metasAlocacao: { ...metas }, metasAlocacaoCustomizadas: false, metasAlocacaoClasses: classes }),
    }));
  };

  const salvarCriptos = (criptos) => {
    if (!Array.isArray(criptos)) return false;
    setDados((prev) => JSON.stringify(prev.criptos || []) === JSON.stringify(criptos)
      ? prev
      : { ...prev, criptos });
    return true;
  };

  const atualizarCotacoesCripto = (cotacoes) => {
    if (!cotacoes || typeof cotacoes !== 'object') return;
    setDados((prev) => {
      const criptosAtualizados = (prev.criptos || []).map((cripto) => ({
        ...cripto,
        precoAtual: Number(cotacoes[{ BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', XRP: 'ripple', ADA: 'cardano', BNB: 'binancecoin', DOGE: 'dogecoin', USDT: 'tether' }[cripto.ticker] || cripto.id]?.brl) || cripto.precoAtual,
      }));
      return JSON.stringify(prev.criptos || []) === JSON.stringify(criptosAtualizados)
        ? prev
        : { ...prev, criptos: criptosAtualizados };
    });
  };

  const adicionarExtratoRenda = (registro) => {
    const valor = Number(registro?.valor);
    if (!registro || !Number.isFinite(valor) || valor <= 0) return false;
    setDados((prev) => ({
      ...prev,
      extratoRendas: [{
        id: registro.id ?? `extrato-${Date.now()}`,
        data: dataIsoValida(registro.data) ? registro.data : dataAtualISO(),
        tipo: ['aporte', 'retirada', 'rendimento', 'dividendo'].includes(registro.tipo) ? registro.tipo : 'aporte',
        origem: registro.origem || 'Carteira',
        categoria: registro.categoria || 'Investimentos',
        valor,
        observacao: registro.observacao || '',
      }, ...(prev.extratoRendas || [])],
    }));
    return true;
  };

  const removerExtratoRenda = (id) => setDados((prev) => ({
    ...prev,
    extratoRendas: (prev.extratoRendas || []).filter((item) => item.id !== id),
  }));

  const salvarCartao = (formulario) => {
    const modelo = String(formulario?.modelo || '');
    const titular = String(formulario?.titular || '');
    const funcao = String(formulario?.funcao || '').trim();
    const limiteTotal = Number(formulario?.limiteTotal);
    const diaFechamento = Number(formulario?.diaFechamento);
    const diaVencimento = Number(formulario?.diaVencimento);
    if (
      !MODELOS_CARTAO.includes(modelo) ||
      !['Márcio', 'Joélia'].includes(titular) ||
      !funcao ||
      !Number.isFinite(limiteTotal) || limiteTotal < 0 ||
      !Number.isInteger(diaFechamento) || diaFechamento < 1 || diaFechamento > 31 ||
      !Number.isInteger(diaVencimento) || diaVencimento < 1 || diaVencimento > 31
    ) return false;

    const id = formulario.id ?? Date.now();
    const apelido = String(formulario.apelido || '').trim();
    const cartaoSalvo = {
      ...formulario,
      id,
      modelo,
      apelido,
      titular,
      funcao,
      tag: funcao,
      nome: apelido || `${modelo} • ${titular}`,
      limiteTotal,
      meta: limiteTotal,
      diaFechamento,
      diaVencimento,
      corPersonalizada: /^#[0-9a-f]{6}$/i.test(String(formulario.corPersonalizada || ''))
        ? String(formulario.corPersonalizada).toUpperCase()
        : '',
      ativo: true,
    };
    setDados((prev) => {
      const existe = prev.cartoes.some((cartao) => cartao.id === id);
      return {
        ...prev,
        cartoes: existe
          ? prev.cartoes.map((cartao) => cartao.id === id ? { ...cartao, ...cartaoSalvo } : cartao)
          : [...prev.cartoes, {
            ...cartaoSalvo,
            gasto: 0,
            gastoComprasNovasMes: 0,
            picpayContagemManual: 0,
            picpayContagemManualMes: mesAtualCartoes(),
            picpayContagemZeradaAte: 0,
          }],
      };
    });
    return true;
  };

  const removerCartao = async (cartaoId) => {
    const cartao = dados.cartoes.find((item) => item.id === cartaoId);
    if (!cartao || !(await confirmar({
      titulo: 'Excluir cartão',
      mensagem: `Excluir ${cartao.nome} e os lançamentos vinculados a este cartão?`,
      confirmarTexto: 'Excluir',
      perigo: true,
    }))) return;
    setDados((prev) => ({
      ...prev,
      cartoes: prev.cartoes.map((item) => item.id === cartaoId
        ? { ...item, ativo: false, gasto: 0, gastoComprasNovasMes: 0 }
        : item),
      comprasCartao: (prev.comprasCartao || []).filter((compra) => compra.cartaoId !== cartaoId),
      comprasParceladas: (prev.comprasParceladas || []).filter((compra) => compra.cartaoId !== cartaoId),
      movimentosCartoes: (prev.movimentosCartoes || []).filter((item) => item.cartaoId !== cartaoId),
    }));
  };

  const registrarCompraCartao = (compra) => {
    const cartaoId = Number(compra?.cartaoId);
    const cartao = dados.cartoes.find((item) => item.id === cartaoId && item.ativo !== false);
    const tipo = compra?.tipo === 'parcelada' ? 'parcelada' : 'avista';
    const valorParcela = Number(compra?.valorParcela);
    const parcelaAtual = tipo === 'parcelada' ? Number(compra?.parcelaAtual) : 1;
    const totalParcelas = tipo === 'parcelada' ? Number(compra?.totalParcelas) : 1;
    const descricao = String(compra?.descricao || '').trim();
    const categoria = normalizarCategoriaCartao(compra?.categoria);
    const centroCusto = CENTROS_CUSTO_CARTAO.includes(compra?.centroCusto)
      ? compra.centroCusto
      : 'Casa';
    if (
      !cartao ||
      !descricao ||
      !Number.isFinite(valorParcela) || valorParcela <= 0 ||
      !Number.isInteger(parcelaAtual) || parcelaAtual < 1 ||
      !Number.isInteger(totalParcelas) || totalParcelas < parcelaAtual
    ) return false;

    const id = Date.now();
    const dataISO = dataAtualISO();
    const registro = {
      id,
      cartaoId,
      descricao,
      tipo,
      valorParcela,
      parcelaAtual,
      totalParcelas,
      categoria,
      centroCusto,
      dataISO,
      reembolsadoMes: '',
    };
    registro.competenciaInicial = competenciaInicialParaCompra(registro, cartao, dataISO);
    setDados((prev) => ({
      ...prev,
      cartoes: prev.cartoes.map((item) => item.id === cartaoId
        ? {
          ...item,
          gasto: (Number(item.gasto) || 0) + valorParcela,
          gastoComprasNovasMes: (Number(item.gastoComprasNovasMes) || 0) + valorParcela,
        }
        : item),
      comprasCartao: [...(prev.comprasCartao || []), registro],
      movimentosCartoes: [
        ...(prev.movimentosCartoes || []),
        {
          id,
          cartaoId,
          descricao,
          valor: valorParcela,
          categoria,
          centroCusto,
          dataISO,
        },
      ],
    }));
    return true;
  };

  const removerCompraCartao = (compraId) => {
    const compra = dados.comprasCartao.find((item) => item.id === compraId);
    if (!compra) return;
    const mesAtual = mesAtualCartoes();
    const valorFaturaAtual = compra.tipo === 'parcelada'
      ? compra.parcelaAtual <= compra.totalParcelas ? compra.valorParcela : 0
      : compra.dataISO?.startsWith(`${mesAtual}-`) ? compra.valorParcela : 0;
    setDados((prev) => ({
      ...prev,
      cartoes: prev.cartoes.map((cartao) => cartao.id === compra.cartaoId
        ? {
          ...cartao,
          gasto: Math.max(0, (Number(cartao.gasto) || 0) - valorFaturaAtual),
          gastoComprasNovasMes: Math.max(
            0,
            (Number(cartao.gastoComprasNovasMes) || 0) - valorFaturaAtual
          ),
        }
        : cartao),
      comprasCartao: prev.comprasCartao.filter((item) => item.id !== compraId),
      movimentosCartoes: prev.movimentosCartoes.filter((item) => item.id !== compraId),
    }));
  };

  const editarCompraCartao = (compraEditada) => {
    if (!compraEditada?.id) return false;
    setDados((prev) => ({
      ...prev,
      comprasCartao: (prev.comprasCartao || []).map((compra) => {
        if (compra.id !== compraEditada.id) return compra;
        const editada = { ...compra, ...compraEditada, valorParcela: arredondarBRL(compraEditada.valorParcela ?? compra.valorParcela) };
        // Mudou o tipo ou a parcela atual: recalcula a competência inicial a partir de hoje.
        const cartao = (prev.cartoes || []).find((item) => item.id === editada.cartaoId);
        const mudouParcela = editada.tipo !== compra.tipo ||
          (editada.tipo === 'parcelada' && Number(editada.parcelaAtual) !== parcelaCorrenteDaCompra(compra, cartao, dataAtualISO()));
        if (!mudouParcela) return editada;
        return { ...editada, competenciaInicial: competenciaInicialParaCompra(editada, cartao, dataAtualISO()) };
      }),
    }));
    return true;
  };

  const contarCompraPicPay = (cartaoId) => {
    setDados((prev) => ({
      ...prev,
      cartoes: prev.cartoes.map((cartao) => (
        cartao.id === cartaoId && cartao.modelo === 'PicPay'
          ? {
            ...cartao,
            picpayContagemManual: (cartao.picpayContagemManualMes === mesAtualCartoes()
              ? Number(cartao.picpayContagemManual) || 0
              : 0) + 1,
            picpayContagemManualMes: mesAtualCartoes(),
          }
          : cartao
      )),
    }));
  };

  // Acerto JM: itens da JM da fatura informada (padrão: a fatura em foco do cartão) ainda não acertados.
  const fazerAcertoJMCartao = (cartaoId, contaOperacional = 'combinado', competenciaInformada = null) => {
    const cartaoAcerto = dados.cartoes.find((item) => item.id === cartaoId);
    if (!cartaoAcerto) return false;
    const mesAtual = competenciaInformada || competenciaEmFoco({ cartao: cartaoAcerto, compras: dados.comprasCartao, faturas: dados.faturas, hojeISO: hoje });
    const elegiveis = itensJMPendentes(dados.comprasCartao, cartaoId, mesAtual).map((item) => item.compra);
    const valorReembolso = arredondarBRL(elegiveis.reduce((total, compra) => total + Number(compra.valorParcela || 0), 0));
    if (!['picpayDiaADiaDoceria', 'mercadoPagoDoceria', 'combinado', 'combinar'].includes(contaOperacional)) return false;
    const saldoPicPay = Number(dados.picpayDiaADiaDoceria) || 0;
    const saldoMercadoPago = Number(dados.mercadoPagoDoceria) || 0;
    const disponivel = contaOperacional === 'picpayDiaADiaDoceria' ? saldoPicPay : contaOperacional === 'mercadoPagoDoceria' ? saldoMercadoPago : saldoPicPay + saldoMercadoPago;
    if (valorReembolso <= 0 || valorReembolso > disponivel) return false;
    const debitoPicPay = contaOperacional === 'mercadoPagoDoceria' ? 0 : Math.min(saldoPicPay, valorReembolso);
    const debitoMercadoPago = arredondarBRL(valorReembolso - debitoPicPay);
    const ids = new Set(elegiveis.map((compra) => compra.id));
    setDados((prev) => ({
      ...prev,
      picpayDiaADiaDoceria: arredondarBRL((Number(prev.picpayDiaADiaDoceria) || 0) - debitoPicPay),
      mercadoPagoDoceria: arredondarBRL((Number(prev.mercadoPagoDoceria) || 0) - debitoMercadoPago),
      comprasCartao: prev.comprasCartao.map((compra) => (
        ids.has(compra.id) ? { ...compra, reembolsadoMes: mesAtual } : compra
      )),
    }));
    return true;
  };

  // Legado: só aparece com FLAGS.virarMesLegado = true (src/config/flags.js).
  const virarMesCartoes = async () => {
    if (!(await confirmar({
      titulo: 'Virar o mês',
      mensagem: 'Virar o mês limpará compras à vista do mês e avançará uma parcela de cada compra parcelada. Continuar?',
      confirmarTexto: 'Virar o mês',
      perigo: true,
    }))) return;
    const mesAtual = mesAtualCartoes();
    setDados((prev) => {
      const comprasCartao = prev.comprasCartao.flatMap((compra) => {
        if (compra.tipo !== 'parcelada') {
          return compra.dataISO?.startsWith(`${mesAtual}-`) ? [] : [compra];
        }
        const proximaParcela = Number(compra.parcelaAtual) + 1;
        return proximaParcela > Number(compra.totalParcelas)
          ? []
          : [{ ...compra, parcelaAtual: proximaParcela, reembolsadoMes: '' }];
      });
      const gastoPorCartao = new Map();
      for (const compra of comprasCartao) {
        if (compra.tipo !== 'parcelada') continue;
        gastoPorCartao.set(
          compra.cartaoId,
          (gastoPorCartao.get(compra.cartaoId) || 0) + Number(compra.valorParcela || 0)
        );
      }
      return {
        ...prev,
        cartoes: prev.cartoes.map((cartao) => {
          const gasto = gastoPorCartao.get(cartao.id) || 0;
          return {
            ...cartao,
            gasto,
            gastoComprasNovasMes: gasto,
            picpayContagemManual: 0,
            picpayContagemManualMes: mesAtual,
            picpayContagemZeradaAte: Date.now(),
          };
        }),
        comprasCartao,
        comprasParceladas: [],
      };
    });
  };

  const atualizarSaldoConta = (campo, valor) => {
    const saldo = Number(valor);
    if (!Number.isFinite(saldo) || saldo < 0) return;
    setDados((prev) => aplicarSaldoConta(prev, campo, saldo));
  };

  // Pagamento de fatura: grava em dados.faturas e (opcional) debita a conta de origem, numa única atualização.
  const confirmarPagamentoFatura = ({ cartaoId, competencia, valorCentavos, dataISO, contaOrigem, parteEmpresaCentavos, debitar }) => {
    const cartao = dados.cartoes.find((item) => item.id === cartaoId);
    if (!cartao || !Number.isInteger(valorCentavos) || valorCentavos <= 0) return 'Pagamento inválido.';
    const saldoOrigem = lerSaldoOrigem(dados, contaOrigem);
    if (saldoOrigem === null) return 'Conta de origem não encontrada.';
    if (debitar && toCentavos(saldoOrigem) < valorCentavos) return 'Saldo insuficiente na conta de origem.';
    setDados((prev) => {
      const pagamentos = prev.faturas?.[chaveFatura(cartaoId, competencia)]?.pagamentos || [];
      const id = idPagamento(cartaoId, competencia, pagamentos);
      if (pagamentos.some((item) => item.id === id)) return prev;
      let atualizado = prev;
      if (debitar) {
        const saldoAtual = lerSaldoOrigem(prev, contaOrigem);
        if (saldoAtual === null || toCentavos(saldoAtual) < valorCentavos) return prev;
        atualizado = aplicarSaldoOrigem(prev, contaOrigem, fromCentavos(toCentavos(saldoAtual) - valorCentavos));
      }
      const pagamento = {
        id,
        valorCentavos,
        dataISO,
        contaOrigem,
        parteEmpresaCentavos: Math.max(0, Math.round(Number(parteEmpresaCentavos) || 0)),
        confirmadoPor: usuario?.email || '',
        criadoEm: new Date().toISOString(),
        debitado: debitar === true,
      };
      return { ...atualizado, faturas: adicionarPagamento(atualizado.faturas, cartaoId, competencia, pagamento) };
    });
    return true;
  };

  const desfazerPagamentoFatura = async (cartaoId, competencia) => {
    const pagamentos = dados.faturas?.[chaveFatura(cartaoId, competencia)]?.pagamentos || [];
    const ultimo = pagamentos[pagamentos.length - 1];
    if (!ultimo) return;
    const conta = listarContasOrigem(dados).find((item) => item.id === ultimo.contaOrigem);
    const valor = ocultarSaldos ? 'R$ •••••' : formatarCentavos(ultimo.valorCentavos);
    const ok = await confirmar({
      titulo: 'Desfazer pagamento',
      mensagem: ultimo.debitado
        ? `Desfazer o último pagamento desta fatura (${valor})? O valor volta para ${conta?.nome || 'a conta de origem'}.`
        : `Desfazer o último pagamento desta fatura (${valor})?`,
      confirmarTexto: 'Desfazer',
      perigo: true,
    });
    if (!ok) return;
    setDados((prev) => {
      const { faturas, removido } = removerUltimoPagamento(prev.faturas, cartaoId, competencia);
      if (!removido || removido.id !== ultimo.id) return prev;
      let atualizado = { ...prev, faturas };
      if (removido.debitado) {
        const saldoAtual = lerSaldoOrigem(atualizado, removido.contaOrigem);
        if (saldoAtual !== null) {
          atualizado = aplicarSaldoOrigem(atualizado, removido.contaOrigem, fromCentavos(toCentavos(saldoAtual) + removido.valorCentavos));
        }
      }
      return atualizado;
    });
  };

  const abrirPagamentoFatura = (cartaoId, competencia) => setPagamentoAberto({ cartaoId, competencia });
  const irParaAcertoJM = (cartaoId, competencia) => {
    setPagamentoAberto(null);
    setAba('cartoes');
    setPedidoFocoCartao({ cartaoId, competencia });
  };

  const conciliarSaldoConta = (contaId, saldoReal) => {
    const real = Number(saldoReal);
    if (!Number.isFinite(real) || real < 0 || !INITIAL_DATA.contas[contaId]) return false;
    setDados((prev) => {
      const saldoAtual = Number(prev.contas?.[contaId]?.saldo) || 0;
      const delta = arredondarBRL(real - saldoAtual);
      const tituloConta = contaId === 'picpayMarcio121' ? 'PicPay Márcio 121% CDI' : contaId;
      const atualizado = { ...prev, contas: { ...(prev.contas || INITIAL_DATA.contas), [contaId]: { ...(prev.contas || INITIAL_DATA.contas)[contaId], saldo: arredondarBRL(real) } } };
      if (contaId === 'picpayMarcio121') atualizado.reservaPicPay = arredondarBRL(real);
      if (contaId === 'picpayJMDocinhos') atualizado.doceriaSaldo = arredondarBRL(real);
      if (contaId === 'mercadoPago') atualizado.mercadoPagoSaldo = arredondarBRL(real);
      if (contaId === 'nubankMarcio' || contaId === 'nubankJoelia') atualizado.nubankSaldo = arredondarBRL((Number(atualizado.contas.nubankMarcio?.saldo) || 0) + (Number(atualizado.contas.nubankJoelia?.saldo) || 0));
      if (contaId !== 'picpayJMDocinhos' && delta > 0) atualizado.extratoRendas = [{ id: `conciliacao-${contaId}-${dataAtualISO()}`, data: dataAtualISO(), tipo: 'rendimento', origem: tituloConta, categoria: 'Conciliação', valor: delta, observacao: 'Conciliação com saldo real do banco' }, ...(prev.extratoRendas || [])];
      return atualizado;
    });
    return true;
  };

  const onSalvarCofrinhoExtra = (cofrinho) => {
    if (!cofrinho?.banco || !cofrinho?.apelido) return false;
    setDados((prev) => {
      const lista = Array.isArray(prev.cofrinhosExtras) ? prev.cofrinhosExtras : [];
      const item = normalizarDados({ cofrinhosExtras: [cofrinho] }).cofrinhosExtras[0];
      return { ...prev, cofrinhosExtras: cofrinho.id ? lista.map((atual) => atual.id === cofrinho.id ? { ...atual, ...item, id: cofrinho.id } : atual) : [...lista, { ...item, id: `cofrinho-${Date.now()}` }] };
    });
    return true;
  };
  const onRemoverCofrinhoExtra = (id) => { setDados((prev) => ({ ...prev, cofrinhosExtras: (prev.cofrinhosExtras || []).filter((item) => item.id !== id) })); return true; };
  const onAtualizarSaldoCofrinhoExtra = (id, saldo) => { if (!Number.isFinite(Number(saldo)) || Number(saldo) < 0) return false; setDados((prev) => ({ ...prev, cofrinhosExtras: (prev.cofrinhosExtras || []).map((item) => item.id === id ? { ...item, saldo: arredondarBRL(saldo) } : item) })); return true; };
  const onConciliarCofrinhoExtra = onAtualizarSaldoCofrinhoExtra;

  const atualizarRegraPicPay121 = (cumprida) => {
    setDados((prev) => ({
      ...prev,
      contas: {
        ...(prev.contas || INITIAL_DATA.contas),
        picpayMarcio121: {
          ...(prev.contas || INITIAL_DATA.contas).picpayMarcio121,
          regra121CumpridaMes: cumprida === true,
          regra121Mes: mesAtualCartoes(),
        },
      },
    }));
  };

  const lancarMovimentoDoceria = (e) => {
    e.preventDefault();
    const v = parseFloat(valorInput.replace(',', '.'));
    if (!v || v <= 0) return;
    setDados((prev) => {
      const doceriaSaldo = tipoDoceria === 'entrada'
        ? prev.doceriaSaldo + v
        : Math.max(0, prev.doceriaSaldo - v);
      return {
        ...prev,
        doceriaSaldo,
        contas: {
          ...(prev.contas || INITIAL_DATA.contas),
          picpayJMDocinhos: {
            ...(prev.contas || INITIAL_DATA.contas).picpayJMDocinhos,
            saldo: doceriaSaldo,
          },
        },
        movimentosDoceria: [
          { id: Date.now(), tipo: tipoDoceria, desc: descInput || (tipoDoceria === 'entrada' ? 'Venda JM Docinhos' : 'Insumo / Despesa'), valor: v, dataISO: dataAtualISO() },
          ...prev.movimentosDoceria,
        ],
      };
    });
    setValorInput('');
    setDescInput('');
    setModalDoceria(false);
  };

  const salvarReceitaDoceria = (receita) => {
    setDados((prev) => ({
      ...prev,
      receitasSalvas: [...(Array.isArray(prev.receitasSalvas) ? prev.receitasSalvas : []), receita],
    }));
  };

  const excluirReceitaDoceria = (id) => {
    setDados((prev) => ({
      ...prev,
      receitasSalvas: (Array.isArray(prev.receitasSalvas) ? prev.receitasSalvas : [])
        .filter((receita) => receita.id !== id),
    }));
  };

  const registrarVendaPrecificada = (nome, valor) => {
    const valorVenda = Number(valor);
    if (!nome || !Number.isFinite(valorVenda) || valorVenda <= 0) return;
    setDados((prev) => {
      const doceriaSaldo = (Number(prev.doceriaSaldo) || 0) + valorVenda;
      const contas = prev.contas || INITIAL_DATA.contas;
      return {
        ...prev,
        doceriaSaldo,
        contas: {
          ...contas,
          picpayJMDocinhos: { ...contas.picpayJMDocinhos, saldo: doceriaSaldo },
        },
        movimentosDoceria: [
          {
            id: Date.now(),
            tipo: 'entrada',
            desc: `Venda · ${nome}`,
            valor: valorVenda,
            dataISO: dataAtualISO(),
          },
          ...(Array.isArray(prev.movimentosDoceria) ? prev.movimentosDoceria : []),
        ],
      };
    });
  };

  const retirarProLabore = (valor, destino = 'nubankMarcio') => {
    const valorRetirada = arredondarBRL(valor);
    const destinoFinal = ['nubankMarcio', 'nubankJoelia', 'mercadoPago', 'picpayMarcio121'].includes(destino)
      ? destino
      : 'nubankMarcio';
    if (
      !Number.isFinite(valorRetirada) || valorRetirada <= 0 ||
      valorRetirada > dados.doceriaSaldo
    ) return false;

    setDados((prev) => {
      const doceriaSaldo = arredondarBRL(Math.max(0, prev.doceriaSaldo - valorRetirada));
      const contas = prev.contas || INITIAL_DATA.contas;
      const destinoSaldoAtual = Number(contas[destinoFinal]?.saldo) || 0;
      const reservaPicPay = destinoFinal === 'picpayMarcio121' ? arredondarBRL(destinoSaldoAtual + valorRetirada) : arredondarBRL(prev.reservaPicPay);
      const saldosAtualizados = { ...contas, [destinoFinal]: { ...contas[destinoFinal], saldo: arredondarBRL(destinoSaldoAtual + valorRetirada) } };
      return {
        ...prev,
        doceriaSaldo,
        reservaPicPay,
        contas: {
          ...saldosAtualizados,
          picpayJMDocinhos: { ...contas.picpayJMDocinhos, saldo: doceriaSaldo },
          picpayMarcio121: destinoFinal === 'picpayMarcio121' ? { ...saldosAtualizados.picpayMarcio121, saldo: reservaPicPay } : saldosAtualizados.picpayMarcio121,
        },
        movimentosDoceria: [
          { id: Date.now(), tipo: 'retirada', desc: 'Retirada / Pró-labore', valor: valorRetirada, dataISO: dataAtualISO() },
          ...prev.movimentosDoceria,
        ],
      };
    });
    return true;
  };

  const removerMovimentoDoceria = (item) => {
    setDados((prev) => {
      const doceriaSaldo = item.tipo === 'entrada'
        ? Math.max(0, prev.doceriaSaldo - item.valor)
        : prev.doceriaSaldo + item.valor;
      const reservaPicPay = item.tipo === 'retirada'
        ? Math.max(0, prev.reservaPicPay - item.valor)
        : prev.reservaPicPay;
      const contas = prev.contas || INITIAL_DATA.contas;
      return {
        ...prev,
        doceriaSaldo,
        reservaPicPay,
        contas: {
          ...contas,
          picpayJMDocinhos: { ...contas.picpayJMDocinhos, saldo: doceriaSaldo },
          picpayMarcio121: { ...contas.picpayMarcio121, saldo: reservaPicPay },
        },
        movimentosDoceria: prev.movimentosDoceria.filter((m) => m.id !== item.id),
      };
    });
  };

  if (authCarregando || (usuarioAutorizado && (uidDadosCarregados !== usuarioUid || !hidratado))) {
    return (
      <div className="min-h-screen bg-[#070D19] text-slate-100 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-300">
          <LoaderCircle className="h-5 w-5 animate-spin text-emerald-400" />
          {authCarregando ? 'Validando sessão...' : 'Carregando suas finanças...'}
        </div>
      </div>
    );
  }

  if (!usuarioAutorizado) {
    return (
      <div className="min-h-screen bg-[#070D19] px-5 text-slate-100 flex items-center justify-center">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0B1221] p-8 text-center shadow-2xl">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-lg font-bold text-emerald-400">
            MJ
          </div>
          <h1 className="text-xl font-bold text-white">Finanças Casal • Márcio e Joélia</h1>
          <p className="mt-2 text-sm text-slate-400">
            {usuario ? 'Acesso restrito a Márcio e Joélia' : 'Entre com uma das contas Google autorizadas.'}
          </p>
          {erroAuth && <p role="alert" className="mt-4 text-sm text-rose-300">{erroAuth}</p>}
          {usuario ? (
            <button
              onClick={encerrarSessao}
              className="mt-6 w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              Trocar conta
            </button>
          ) : (
            <button
              onClick={entrarComGoogle}
              disabled={entrando}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-60"
            >
              {entrando && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {entrando ? 'Conectando...' : 'Entrar com Google'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#070D19] text-slate-100 flex font-sans">
      {/* MENU LATERAL (COMPUTADOR - TELA CHEIA) */}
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

      {/* ÁREA PRINCIPAL */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topo Mobile */}
        <header className="lg:hidden px-5 pt-5 pb-4 bg-[#0B1221] flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-slate-800/70 sticky top-0 z-20">
          <div className="flex min-w-0 items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold text-sm">
              MJ
            </div>
            <div>
              <h1 className="truncate text-sm font-semibold text-white sm:text-base">Márcio & Joélia</h1>
              <p className="truncate text-xs text-slate-400">{abaAtual?.titulo}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setOcultarSaldos((atual) => !atual)}
              title={ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'}
              aria-label={ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'}
              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              {ocultarSaldos ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <span className={`text-[11px] px-2.5 py-1 rounded-full border font-medium ${
              salvandoNuvem
                ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                : firebaseConectado
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}>
              {salvandoNuvem ? 'Salvando...' : firebaseConectado ? 'Nuvem OK' : 'Offline'}
            </span>
            <button
              onClick={() => setModalBackup(true)}
              title="Backup JSON"
              aria-label="Abrir Backup JSON"
              className="flex items-center gap-1 rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <Download className="h-4 w-4" />
              <span className="text-[10px]">Backup</span>
            </button>
            <button
              onClick={encerrarSessao}
              aria-label="Sair da conta"
              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Topo Desktop */}
        <header className="hidden lg:flex items-center justify-between px-8 py-5 bg-[#0B1221]/70 backdrop-blur border-b border-slate-800/70 sticky top-0 z-20">
          <div>
            <h2 className="text-2xl font-bold text-white">{abaAtual?.titulo}</h2>
            <p className="text-xs text-slate-400">
              {ultimaSync
                ? `Cotações B3 sincronizadas às ${ultimaSync}`
                : 'Camada de dados pronta para Firebase Firestore • Gestão unificada'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setOcultarSaldos((atual) => !atual)}
              title={ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'}
              aria-label={ocultarSaldos ? 'Mostrar saldos' : 'Ocultar saldos'}
              className="rounded-xl border border-slate-700 p-2 text-slate-300 transition hover:border-emerald-500/50 hover:text-white"
            >
              {ocultarSaldos ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <span className={`order-3 text-xs px-3 py-2 rounded-xl border font-medium ${
              salvandoNuvem
                ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                : firebaseConectado
                  ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}>
              {salvandoNuvem ? 'Salvando...' : firebaseConectado ? 'Nuvem OK' : 'Offline'}
            </span>
            <button
              onClick={() => setModalBackup(true)}
              title="Backup JSON"
              aria-label="Abrir Backup JSON"
              className="order-4 flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-emerald-500/50 hover:text-white"
            >
              <Download className="h-4 w-4" /> Backup
            </button>
            <button
              onClick={() => setAba('radar')}
              className="order-1 px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" /> Top Compra Hoje: {ativosAnalisados[0]?.ticker}
            </button>
            <button
              onClick={abrirModalAporteGeral}
              className="order-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Atribuir
            </button>
            <button
              onClick={encerrarSessao}
              className="order-5 flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white"
            >
              <LogOut className="h-4 w-4" /> Sair
            </button>
          </div>
        </header>

        {avisoConflito && (
          <div role="alert" className="mx-auto mt-4 flex w-[calc(100%-2.5rem)] max-w-7xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-400/15 p-4 text-sm font-semibold text-amber-100 lg:w-[calc(100%-4rem)]">
            <span>{avisoConflito}</span>
            <button type="button" onClick={() => setAvisoConflito('')} className="min-h-11 cursor-pointer rounded-xl bg-amber-400 px-4 text-xs font-bold text-slate-950 hover:bg-amber-300">Entendi</button>
          </div>
        )}

        {/* Conteúdo das Abas */}
        <TabErrorBoundary><Suspense fallback={<div className="py-16 text-center text-xs text-slate-400">Carregando módulo…</div>}><main className="flex-1 p-5 lg:p-8 pb-32 lg:pb-10 max-w-7xl w-full mx-auto space-y-6">
          {aba === 'inicio' && (
            <InicioTab
              key={uidDadosCarregados || 'anon'}
              dados={dados}
              gastoCasaTotal={gastoCasaTotal}
              saldoBancoInter={saldoBancoInter}
              ativosAnalisados={ativosAnalisados}
              patrimonioPessoal={patrimonioPessoal}
              resumoCarteiraB3={resumoCarteiraB3}
              nivelRiqueza={nivelRiqueza}
              modoOportunidadeExtrema={modoOportunidadeExtrema}
              onAbrirAba={setAba}
              onAtualizarSaldoConta={atualizarSaldoConta}
              onAtualizarRegraPicPay121={atualizarRegraPicPay121}
              onSalvarAportePadrao={salvarAportePadrao}
              onAdicionarExtratoRenda={adicionarExtratoRenda}
              onConciliarSaldoConta={conciliarSaldoConta}
              onSalvarCofrinhoExtra={onSalvarCofrinhoExtra}
              onRemoverCofrinhoExtra={onRemoverCofrinhoExtra}
              onAtualizarSaldoCofrinhoExtra={onAtualizarSaldoCofrinhoExtra}
              onConciliarCofrinhoExtra={onConciliarCofrinhoExtra}
              hojeISO={hoje}
              alertasFatura={alertasFatura}
              onAbrirPagamento={abrirPagamentoFatura}
              ocultarSaldos={ocultarSaldos}
            />
          )}

          {aba === 'cartoes' && (
            <CartoesTab
              dados={dados}
              categorias={CATEGORIAS_CARTAO}
              centrosCusto={CENTROS_CUSTO_CARTAO}
              modelos={MODELOS_CARTAO}
              onSalvarCartao={salvarCartao}
              onRemoverCartao={removerCartao}
              onRegistrarCompra={registrarCompraCartao}
              onRemoverCompra={removerCompraCartao}
              onEditarCompra={editarCompraCartao}
              onVirarMes={virarMesCartoes}
              onContarCompraPicPay={contarCompraPicPay}
              onFazerAcertoJM={fazerAcertoJMCartao}
              hojeISO={hoje}
              alertas={alertasFatura}
              pedidoFoco={pedidoFocoCartao}
              onAbrirPagamento={abrirPagamentoFatura}
              onDesfazerPagamento={desfazerPagamentoFatura}
              ocultarSaldos={ocultarSaldos}
            />
          )}

          {aba === 'doceria' && (
            <DoceriaTab
              dados={dados}
              onAbrirLancamento={() => setModalDoceria(true)}
              onRemoverMovimento={removerMovimentoDoceria}
              onRetirada={retirarProLabore}
              onSalvarReceita={salvarReceitaDoceria}
              onExcluirReceita={excluirReceitaDoceria}
              onRegistrarVenda={registrarVendaPrecificada}
              cartoes={dados.cartoes}
              comprasCartao={dados.comprasCartao}
              hojeISO={hoje}
              onAtualizarCaixaGiro={(campo, valor) => {
                if (!['picpayDiaADiaDoceria', 'mercadoPagoDoceria'].includes(campo)) return false;
                if (!Number.isFinite(Number(valor)) || Number(valor) < 0) return false;
                setDados((prev) => ({ ...prev, [campo]: Math.max(0, Number(valor) || 0) }));
                return true;
              }}
              onFazerAcertoJM={fazerAcertoJMCartao}
              ocultarSaldos={ocultarSaldos}
            />
          )}

          {/* ABA 4: RENDA FUTURA + SIMULADOR */}
          {aba === 'investir' && (
            <InvestirTab
              key={uidDadosCarregados || 'anon'}
              data={{
                dados,
                patrimonioPessoal,
                nivelRiqueza,
                modoLivreInvestimentos,
                exteriorSaldo,
                criptoSaldo,
                criptoValorMercado,
                criptos: dados.criptos,
                extratoRendas: dados.extratoRendas,
                ocultarSaldos,
                modoOportunidadeExtrema,
                selicAtual: dados.selicAtual,
                ipca12m: dados.ipca12m,
                fiisValorMercado,
                acoesValorMercado,
                alocacaoData,
                simulacao,
                hojeISO: hoje,
                aporteSimulador,
                prazoSimulador,
                tipoMeta,
                valorMeta,
                rebalanceamento,
                ativosAnalisados,
                brapiToken,
              }}
              actions={{
                onAbrirAporte: abrirModalAporteGeral,
                setAporteSimulador,
                setPrazoSimulador,
                setTipoMeta,
                setValorMeta,
                onAporteDiaChange: setAporteDoDia,
                onSalvarAportePadrao: salvarAportePadrao,
                onSalvarMetasAlocacao: salvarMetasAlocacao,
                onRegistrarCompras: registrarComprasRebalanceamento,
                onAtualizarSaldoPilar: atualizarSaldoPilar,
                onAtualizarTaxaEconomica: atualizarTaxaEconomica,
                onAtualizarModoLivre: atualizarModoLivreInvestimentos,
                onAtualizarModoOportunidadeExtrema: atualizarModoOportunidadeExtrema,
                onSincronizarMetasNivel: sincronizarMetasNivel,
                onSalvarCriptos: salvarCriptos,
                onAtualizarCotacoesCripto: atualizarCotacoesCripto,
                onAdicionarExtratoRenda: adicionarExtratoRenda,
                onRemoverExtratoRenda: removerExtratoRenda,
              }}
            />
          )}

          {aba === 'radar' && (
            <RadarB3Tab
              data={{
                ativosFiltrados,
                brapiToken,
                carregandoB3,
                erroB3,
                filtroRadar,
                resumoCarteiraB3,
                ultimaSync,
                metas: metasNivel,
                nivelAtual: nivelRiqueza.nivel,
                modoOportunidadeExtrema,
                ocultarSaldos,
                aporteDisponivel: rebalanceamento.aporteMensal,
              }}
              actions={{
                onAbrirToken: () => { setTokenInput(brapiToken); setModalToken(true); },
                onAtualizarCotacoes: () => atualizarCotacoesB3(brapiToken, true),
                onConfigurarToken: () => { setTokenInput(brapiToken); setModalToken(true); },
                onFiltrar: setFiltroRadar,
                onComprarAtivo: abrirCompraAtivo,
                onSalvarAtivo: salvarAtivoRadar,
                onRegistrarProvento: registrarProventoRadar,
                onExecutarCompras: executarComprasRadar,
                calcularOrdemEquilibrada,
              }}
            />
          )}
        </main></Suspense></TabErrorBoundary>

        {/* Menu Inferior Fixo (Celular) */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-[#0B1221]/95 backdrop-blur border-t border-slate-800 px-2 py-2 flex justify-around z-30">
          {MENU_ITENS.map((item) => {
            const Icon = item.icon;
            const ativo = aba === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setAba(item.id)}
                className={`flex flex-col items-center gap-1 px-2 py-1 rounded-xl transition ${ativo ? 'text-emerald-400' : 'text-slate-400'}`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* MODAL: REGISTRAR COMPRA NO RADAR B3 (COM RECÁLCULO DE PM) OU TESOURO */}
      {modalAporte && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
          <form onSubmit={confirmarAporteOuCompra} className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white">Registrar Aporte / Compra</h3>
              <button type="button" onClick={() => setModalAporte(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModoAporte('ativo')}
                className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer transition ${modoAporte === 'ativo' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
              >
                Ativo B3 (Cotas + PM)
              </button>
              <button
                type="button"
                onClick={() => setModoAporte('tesouro')}
                className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer transition ${modoAporte === 'tesouro' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
              >
                Tesouro Renda+ (R$)
              </button>
            </div>

            {modoAporte === 'ativo' ? (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400">Escolha o Ativo</label>
                  <select
                    value={tickerCompra}
                    onChange={(e) => {
                      const novoTicker = e.target.value;
                      setTickerCompra(novoTicker);
                      const encontrado = ativos.find((x) => x.ticker === novoTicker);
                      if (encontrado) setPrecoCompra(encontrado.preco.toFixed(2));
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-white text-sm outline-none focus:border-emerald-500"
                  >
                    {ativos.map((a) => (
                      <option key={a.ticker} value={a.ticker}>
                        {a.ticker} ({a.setor}) • Atual: {a.cotas} cotas
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-400">Qtd. de Cotas</label>
                    <input
                      type="number" min="1" step="1" required placeholder="Ex: 20"
                      value={qtdCompra} onChange={(e) => setQtdCompra(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-400">Preço Pago (R$)</label>
                    <input
                      type="number" min="0.01" step="0.01" required placeholder="Ex: 7.95"
                      value={precoCompra} onChange={(e) => setPrecoCompra(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {previaCompra && (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-300">Total desta compra:</span>
                      <span className="font-bold text-white">{formatBRL(previaCompra.totalCompra)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-300">Nova posição:</span>
                      <span className="font-bold text-emerald-400">{previaCompra.novasCotas} cotas</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-300">Novo Preço Médio (PM):</span>
                      <span className="font-bold text-amber-400">{formatBRL(previaCompra.novoPM)}</span>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-slate-400">Informe o valor aplicado no Tesouro Renda+ ou IPCA+ para somar ao seu Patrimônio Total:</p>
                <input
                  type="number" step="0.01" required placeholder="Valor aplicado (ex: 1275.00)"
                  value={valorInput} onChange={(e) => setValorInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center justify-center gap-2 cursor-pointer">
              <CheckCircle2 className="w-4 h-4" /> Confirmar e Atualizar Carteira
            </button>
          </form>
        </div>
      )}

      {/* MODAL: TOKEN BRAPI.DEV */}
      {modalToken && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <form onSubmit={salvarTokenBrapi} className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white">Conectar Cotações Ao Vivo da B3</h3>
              <button type="button" onClick={() => setModalToken(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside">
              <li>Acesse <a href="https://brapi.dev/dashboard" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline font-semibold">brapi.dev/dashboard</a> e crie sua conta gratuita.</li>
              <li>Copie o seu <strong>Token da API</strong>.</li>
              <li>Cole aqui — o app busca o preço real do dia uma vez por dia ao abrir (e quando você tocar em atualizar).</li>
            </ol>
            <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-3 text-xs text-slate-300">
              <p>Uso este mês (neste aparelho): <strong className="text-white">{formatarUsoBrapi(lerUsoBrapi(hoje.slice(0, 7)))}</strong></p>
              <p className="mt-1 text-[11px] text-slate-500">Plano grátis: 1.000 requisições/mês, 1 ativo por requisição.</p>
              {automaticaBloqueadaPorCota(lerUsoBrapi(hoje.slice(0, 7))) && (
                <p role="alert" className="mt-2 text-amber-300">Passou de 900 neste mês: a busca automática está desligada. A atualização manual continua funcionando.</p>
              )}
            </div>
            <input
              type="text" placeholder="Cole seu token da Brapi aqui..."
              value={tokenInput} onChange={(e) => setTokenInput(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-emerald-500"
            />
            <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer">
              Salvar e Sincronizar B3 Agora
            </button>
          </form>
        </div>
      )}

      {/* MODAL: CAIXA JM DOCINHOS */}
      {modalDoceria && (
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
      )}

      <input
        ref={backupInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={restaurarBackupJSON}
      />
      {pagamentoEmEdicao && (
        <ConfirmarPagamentoModal
          key={`${pagamentoEmEdicao.cartao.id}|${pagamentoEmEdicao.competencia}`}
          cartao={pagamentoEmEdicao.cartao}
          competencia={pagamentoEmEdicao.competencia}
          resumo={pagamentoEmEdicao.resumo}
          contasOrigem={contasOrigemPagamento}
          contaPadrao={pagamentoEmEdicao.cartao.titular === 'Joélia' ? 'nubankJoelia' : 'nubankMarcio'}
          hojeISO={hoje}
          ocultarSaldos={ocultarSaldos}
          onConfirmar={confirmarPagamentoFatura}
          onFechar={fecharPagamento}
          onIrParaAcertoJM={irParaAcertoJM}
        />
      )}
      {modalBackup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-white">Backup das Finanças</h3>
              <button type="button" onClick={() => { setModalBackup(false); setErroBackup(''); }} aria-label="Fechar backup">
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <p className="text-xs text-slate-400">
              O arquivo inclui os dados do casal e as posições do Radar B3.
            </p>
            {erroBackup && <p role="alert" className="rounded-lg bg-rose-500/10 p-3 text-xs text-rose-300">{erroBackup}</p>}
            <button
              type="button"
              onClick={exportarBackupJSON}
              className="w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              Exportar Backup (.json)
            </button>
            <button type="button" onClick={copiarResumoWhatsApp} className="w-full rounded-xl border border-emerald-500/40 px-4 py-3 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/10">Copiar Resumo do Mês (WhatsApp)</button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="w-full rounded-xl border border-slate-700 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-emerald-500/50"
            >
              Restaurar Backup (.json)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
