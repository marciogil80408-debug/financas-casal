// Estado inicial e normalização dos dados do casal (movido de App.jsx sem mudar lógica).
// Usado pelo sync v1 (legacy/sincronizacaoV1.js), restauração de backup e cofrinhos extras.
import { arredondarBRL } from '../utils/simulacao';
import { migrarDadosV2 } from '../utils/migracaoFaturas';
import { normalizarRendasMensais } from './rendasMensais';
import { normalizarRadarConfig, normalizarRadarMensal } from './radarMensal';

export const INITIAL_CRIPTOS = [
  { id: 'solana', ticker: 'SOL', nome: 'Solana', quantidade: 0.03823, precoMedio: 466.13, totalInvestido: 17.82, precoAtual: 404.24, corretora: 'Banco Inter' },
  { id: 'ethereum', ticker: 'ETH', nome: 'Ethereum', quantidade: 0.00132243, precoMedio: 14934.63, totalInvestido: 19.75, precoAtual: 9385.97, corretora: 'Banco Inter' },
  { id: 'bitcoin', ticker: 'BTC', nome: 'Bitcoin', quantidade: 0.00002742, precoMedio: 331564.55, totalInvestido: 9.09, precoAtual: 339074.19, corretora: 'Banco Inter' },
  { id: 'ripple', ticker: 'XRP', nome: 'Ripple', quantidade: 1.062041, precoMedio: 18.55, totalInvestido: 19.70, precoAtual: 5.29, corretora: 'Banco Inter' },
];

export const INITIAL_DATA = {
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

export const dataAtualISO = () => {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  const dia = String(hoje.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};

export const mesAtualCartoes = () => dataAtualISO().slice(0, 7);

export const dataIsoValida = (valor) => {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [ano, mes, dia] = valor.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
};

export const CATEGORIAS_CARTAO = [
  'Mercado',
  'Obra/Casa',
  'Insumo Doceria',
  'Casa/Fixos',
  'Lazer',
  'Pessoal',
  'Outros',
];
export const MODELOS_CARTAO = [
  'PicPay',
  'Nubank',
  'Mercado Pago',
  'InfinitePay',
  'Magazine Luiza / Magalu',
  'Banco Inter',
  'Banco Inter Black',
];
export const CENTROS_CUSTO_CARTAO = ['Casa', 'Márcio', 'Joélia', 'JM Docinhos'];
export const normalizarCategoriaCartao = (categoria) => (
  categoria === 'Contas Fixas' ? 'Casa/Fixos'
    : CATEGORIAS_CARTAO.includes(categoria) ? categoria : 'Outros'
);

export const normalizarDadosBase = (dados) => {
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
    // Fase 3 (aditivo): só normaliza quando a chave existe; ausente continua ausente (sem criar [] nem
    // disparar um update extra de config/geral na primeira gravação depois de abrir o app).
    ...(dados && Object.prototype.hasOwnProperty.call(dados, 'rendasMensais')
      ? { rendasMensais: normalizarRendasMensais(dados.rendasMensais) }
      : {}),
    // Fase 4 (aditivo, mesmo padrão): radar mensal e configuração do radar só quando presentes.
    ...(dados && Object.prototype.hasOwnProperty.call(dados, 'radarMensal')
      ? { radarMensal: normalizarRadarMensal(dados.radarMensal) }
      : {}),
    ...(dados && Object.prototype.hasOwnProperty.call(dados, 'radarConfig')
      ? { radarConfig: normalizarRadarConfig(dados.radarConfig) }
      : {}),
  };
};

// Normaliza e aplica a migração idempotente para o schema v2 (ciclo real da fatura).
export const normalizarDadosComMigracao = (dados) => {
  const { dados: migrados, mudou } = migrarDadosV2(normalizarDadosBase(dados), dataAtualISO());
  return { dados: migrados, migrou: mudou };
};
export const normalizarDados = (dados) => normalizarDadosComMigracao(dados).dados;

// Carteira monitorada no Radar B3 (posição inicial real + ativos-alvo da estratégia)
export const INITIAL_ATIVOS = [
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

export const normalizarAtivos = (valor) => {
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
