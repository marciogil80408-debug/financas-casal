// Auxiliares dos testes do v3: fixtures e um "Firestore em memória" que aplica as operações.
import { APAGAR } from '../calcularOperacoes';
import { INITIAL_DATA } from '../../normalizarDados';

export const clonar = (valor) => JSON.parse(JSON.stringify(valor));

export const fixtureVazia = () => ({ dados: {}, ativos: undefined });
export const fixtureInicial = () => ({ dados: clonar(INITIAL_DATA), ativos: undefined });
export const fixtureRica = () => ({
  dados: {
    rendaMensal: 15000,
    reservaPicPay: 2000,
    selicAtual: 14.25,
    rev: 41,
    versaoSchema: 2,
    atualizadoPor: 'marciogil80408@gmail.com',
    idGravacao: 'abc-1',
    metasAlocacao: { tesouro: 50, fiis: 30, acoes: 20, exterior: 0, cripto: 0 },
    metasAlocacaoClasses: ['tesouro', 'fiis', 'acoes'],
    metasAlocacaoCustomizadas: true,
    contas: {
      picpayMarcio121: { saldo: 2000, regra121CumpridaMes: true, regra121Mes: '2026-12' },
      picpayJMDocinhos: { saldo: 900 },
      picpayJoelia110: { saldo: 10 },
      nubankMarcio: { saldo: 300 },
      nubankJoelia: { saldo: 450 },
      bancoInter: { somenteLeitura: true },
      mercadoPago: { saldo: 25000 },
    },
    doceriaSaldo: 900,
    cartoes: [
      { id: 1, modelo: 'Banco Inter', apelido: 'Inter Márcio', titular: 'Márcio', funcao: 'Casa', limiteTotal: 5000, diaFechamento: 28, diaVencimento: 7, gasto: 0, gastoComprasNovasMes: 0, inicioCicloV2: '2026-11', legadoMigrado: true },
      { id: 2, modelo: 'Nubank', nome: 'Nubank • Joélia', titular: 'Joélia', funcao: 'Exclusivo JM Docinhos', limiteTotal: 3000, diaFechamento: 5, diaVencimento: 15, inicioCicloV2: '2026-12' },
    ],
    comprasCartao: [
      { id: 10, cartaoId: 1, descricao: 'Geladeira', tipo: 'parcelada', valorParcela: 250.5, parcelaAtual: 3, totalParcelas: 10, categoria: 'Obra/Casa', centroCusto: 'Casa', dataISO: '2026-10-01', competenciaInicial: '2026-09' },
      { id: 11, cartaoId: 2, descricao: 'Insumos', tipo: 'avista', valorParcela: 199.9, parcelaAtual: 1, totalParcelas: 1, categoria: 'Insumo Doceria', centroCusto: 'JM Docinhos', dataISO: '2026-12-01', competenciaInicial: '2026-12' },
    ],
    faturas: {
      '1|2026-11': { pagamentos: [{ id: '1|2026-11#1', valorCentavos: 67080, dataISO: '2026-12-05', contaOrigem: 'nubankMarcio', debitado: true }] },
    },
    movimentosDoceria: [{ id: 5, tipo: 'entrada', desc: 'Venda', valor: 120, dataISO: '2026-12-02' }],
    movimentosCartoes: [],
    comprasParceladas: [],
    extratoRendas: [
      { id: 'cdi-2026-12-05', data: '2026-12-05', tipo: 'rendimento', origem: 'Cofrinhos CDI (Automático)', categoria: 'Cofrinhos pessoais', valor: 3.21, observacao: '' },
      { id: 'extrato-1', data: '2026-12-01', tipo: 'aporte', origem: 'FIIs', categoria: 'Investimentos', valor: 500, observacao: '' },
    ],
    receitasSalvas: [{ id: 'r1', nome: 'Brigadeiro', custoIngredientes: 20, quantidadeUnidades: 30, margemDesejada: 60 }],
    cofrinhosExtras: [{ id: 'c1', banco: 'PicPay', apelido: 'Viagem', titular: 'Joélia', categoria: 'pessoal', percentualCDI: 105, saldo: 80, ativo: true }],
    criptos: [{ id: 'bitcoin', ticker: 'BTC', nome: 'Bitcoin', quantidade: 0.001, precoMedio: 300000, totalInvestido: 300, precoAtual: 350000, corretora: 'Banco Inter' }],
    campoFuturo: { qualquer: 'coisa' },
  },
  ativos: [
    { ticker: 'VGIR11', tipo: 'fiis', setor: 'Papel', cotas: 43, pm: 8.7, preco: 7.95 },
    { ticker: 'IVVB11', tipo: 'exterior', setor: 'ETF', cotas: 0, pm: 0, preco: 350 },
  ],
});

const definirCaminho = (alvo, caminho, valor) => {
  let atual = alvo;
  for (const parte of caminho.slice(0, -1)) {
    if (!atual[parte] || typeof atual[parte] !== 'object') atual[parte] = {};
    atual = atual[parte];
  }
  const ultimo = caminho[caminho.length - 1];
  if (valor === APAGAR) delete atual[ultimo];
  else atual[ultimo] = clonar(valor);
};

/** set(..., { merge: true }): mapas são mesclados campo a campo; o resto é substituído. */
const mesclar = (atual, novo) => {
  const saida = clonar(atual);
  for (const [chave, valor] of Object.entries(novo)) {
    const ehMapa = (v) => v && typeof v === 'object' && !Array.isArray(v);
    saida[chave] = ehMapa(valor) && ehMapa(saida[chave]) ? mesclar(saida[chave], valor) : clonar(valor);
  }
  return saida;
};

/** Banco em memória: { 'colecao/id': dados }. Mesma semântica de set/update/delete do Firestore. */
export const criarBancoMemoria = () => {
  const docs = new Map();
  return {
    docs,
    aplicar(ops) {
      for (const op of ops) {
        const chave = `${op.colecao}/${op.id}`;
        if (op.tipo === 'delete') docs.delete(chave);
        else if (op.tipo === 'set' && op.merge === true) docs.set(chave, mesclar(docs.get(chave) || {}, op.dados));
        else if (op.tipo === 'set') docs.set(chave, clonar(op.dados));
        else {
          if (!docs.has(chave)) throw new Error(`not-found: ${chave}`);
          const atual = docs.get(chave);
          for (const { caminho, valor } of op.campos) definirCaminho(atual, caminho, valor);
        }
      }
    },
    fonte() {
      const fonte = { geral: null, colecoes: {} };
      for (const [chave, dados] of docs) {
        const [colecao, id] = chave.split('/');
        if (colecao === 'config') {
          if (id === 'geral') fonte.geral = clonar(dados);
          continue;
        }
        (fonte.colecoes[colecao] ||= []).push({ id, data: clonar(dados) });
      }
      return fonte;
    },
    ids() {
      const ids = {};
      for (const chave of docs.keys()) {
        const [colecao, id] = chave.split('/');
        if (colecao !== 'config') (ids[colecao] ||= []).push(id);
      }
      return ids;
    },
  };
};
