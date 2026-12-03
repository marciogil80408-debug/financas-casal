// Teste de fumaça: renderiza as telas tocadas na Fase 1 com dados realistas (sem navegador).
// Pega erros de execução no render (variável indefinida, prop faltando etc.).
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CartoesTab from '../cartoes/CartoesTab';
import InicioTab from '../inicio/InicioTab';
import AlertasVencimento from '../cartoes/AlertasVencimento';
import ConfirmarPagamentoModal from '../cartoes/ConfirmarPagamentoModal';
import ConfirmDialog from '../../shared/components/ConfirmDialog';
import ConfirmProvider from '../../shared/components/ConfirmProvider';
import DoceriaTab from '../doceria/DoceriaTab';
import { migrarDadosV2 } from '../../utils/migracaoFaturas';
import { alertasDeVencimento, resumoDaFatura } from '../../utils/fatura';

const HOJE = '2026-12-07';
const dadosBase = migrarDadosV2({
  contas: { nubankMarcio: { saldo: 1500 }, nubankJoelia: { saldo: 800 }, picpayMarcio121: { saldo: 100 } },
  cartoes: [
    { id: 1, modelo: 'Banco Inter', apelido: 'Inter Márcio', nome: 'Inter Márcio', titular: 'Márcio', funcao: 'Casa', limiteTotal: 5000, diaFechamento: 28, diaVencimento: 7, gasto: 300, gastoComprasNovasMes: 0 },
    { id: 2, modelo: 'Nubank', apelido: '', nome: 'Nubank • Joélia', titular: 'Joélia', funcao: 'Exclusivo JM Docinhos', limiteTotal: 3000, diaFechamento: 5, diaVencimento: 15, corPersonalizada: '#FFE600' },
    { id: 3, modelo: 'Mercado Pago', apelido: 'MP', nome: 'MP', titular: 'Márcio', funcao: 'Uso geral', limiteTotal: 1000, diaFechamento: 1, diaVencimento: 10, ativo: false },
  ],
  comprasCartao: [
    { id: 10, cartaoId: 1, descricao: 'Geladeira', tipo: 'parcelada', valorParcela: 250.5, parcelaAtual: 3, totalParcelas: 10, categoria: 'Obra/Casa', centroCusto: 'Casa', dataISO: '2026-10-01', competenciaInicial: '2026-09' },
    { id: 11, cartaoId: 1, descricao: 'Mercado', tipo: 'avista', valorParcela: 420.3, parcelaAtual: 1, totalParcelas: 1, categoria: 'Mercado', centroCusto: 'Casa', dataISO: '2026-11-20', competenciaInicial: '2026-11' },
    { id: 12, cartaoId: 2, descricao: 'Insumos', tipo: 'avista', valorParcela: 199.9, parcelaAtual: 1, totalParcelas: 1, categoria: 'Insumo Doceria', centroCusto: 'JM Docinhos', dataISO: '2026-12-01', competenciaInicial: '2026-12' },
  ],
  movimentosCartoes: [],
  cofrinhosExtras: [{ id: 'c1', banco: 'PicPay', apelido: 'Viagem', titular: 'Márcio', categoria: 'pessoal', percentualCDI: 100, saldo: 50, ativo: true }],
  picpayDiaADiaDoceria: 500,
  mercadoPagoDoceria: 0,
  metaCasa: 8000,
}, '2026-10-01').dados;
// Controle por ciclo desde a fatura que fechou em 28/11 (2026-10 e anteriores = histórico).
const dados = { ...dadosBase, cartoes: dadosBase.cartoes.map((c) => ({ ...c, inicioCicloV2: '2026-11' })) };

const CATEGORIAS = ['Mercado', 'Obra/Casa', 'Insumo Doceria', 'Casa/Fixos', 'Lazer', 'Pessoal', 'Outros'];
const CENTROS = ['Casa', 'Márcio', 'Joélia', 'JM Docinhos'];
const noop = () => {};
// Remove os comentários que o React insere entre trechos de texto.
const comProvider = (elemento) => renderToString(h(ConfirmProvider, null, elemento)).replace(/<!-- -->/g, '');

describe('renderização das telas da Fase 1', () => {
  const alertas = alertasDeVencimento({ cartoes: dados.cartoes, compras: dados.comprasCartao, faturas: dados.faturas, hojeISO: HOJE });

  it('gera alerta de "HOJE" para o Inter (vence 07/12)', () => {
    expect(alertas.map((a) => `${a.cartaoId}:${a.tipo}`)).toContain('1:vence_hoje');
  });

  it('CartoesTab renderiza cartões, status e alertas', () => {
    const html = comProvider(h(CartoesTab, {
      dados, categorias: CATEGORIAS, centrosCusto: CENTROS, modelos: ['Banco Inter', 'Nubank', 'Mercado Pago'],
      hojeISO: HOJE, alertas, onAbrirPagamento: noop, onDesfazerPagamento: noop, onSalvarCartao: noop,
      onRemoverCartao: noop, onRegistrarCompra: noop, onEditarCompra: noop, onRemoverCompra: noop,
      onVirarMes: noop, onContarCompraPicPay: noop, onFazerAcertoJM: noop, ocultarSaldos: false,
    }));
    expect(html).toContain('HOJE é o dia de pagar o cartão Inter Márcio');
    expect(html).toContain('Fatura de dezembro');
    expect(html).toContain('Vence hoje');
    expect(html).not.toContain('Virar Mês');
    expect(html).toContain('linear-gradient(135deg, #CF4900, #9C3700)');
  });

  it('CartoesTab respeita o olho de privacidade nos alertas', () => {
    const html = comProvider(h(CartoesTab, {
      dados, categorias: CATEGORIAS, centrosCusto: CENTROS, modelos: [], hojeISO: HOJE, alertas,
      onAbrirPagamento: noop, onDesfazerPagamento: noop, ocultarSaldos: true,
    }));
    expect(html).toContain('R$ •••••');
    expect(html).not.toContain('670,80');
  });

  it('InicioTab renderiza com alertas no topo', () => {
    const html = comProvider(h(InicioTab, {
      dados, gastoCasaTotal: 670.8, saldoBancoInter: 0, hojeISO: HOJE, alertasFatura: alertas,
      onAbrirPagamento: noop, ocultarSaldos: false,
    }));
    expect(html).toContain('Confirmar pagamento');
    expect(html).toContain('HOJE é o dia de pagar');
  });

  it('DoceriaTab lista a dívida JM da fatura em foco (com parcela pelo ciclo real)', () => {
    const html = comProvider(h(DoceriaTab, {
      dados, cartoes: dados.cartoes, comprasCartao: dados.comprasCartao, hojeISO: HOJE, ocultarSaldos: false,
      onAbrirLancamento: noop, onRemoverMovimento: noop, onRetirada: noop, onSalvarReceita: noop,
      onExcluirReceita: noop, onRegistrarVenda: noop, onAtualizarCaixaGiro: noop, onFazerAcertoJM: noop,
    }));
    expect(html).toContain('Insumos');
  });

  it('AlertasVencimento não renderiza nada sem alertas', () => {
    expect(renderToString(h(AlertasVencimento, { alertas: [] }))).toBe('');
  });

  it('ConfirmarPagamentoModal pré-preenche o restante e a parte da empresa', () => {
    const cartao = dados.cartoes[0];
    const resumo = resumoDaFatura({ cartao, competencia: '2026-11', compras: dados.comprasCartao, faturaDoc: null, hojeISO: HOJE });
    const html = comProvider(h(ConfirmarPagamentoModal, {
      cartao, competencia: '2026-11', resumo, hojeISO: HOJE, ocultarSaldos: false,
      contasOrigem: [{ id: 'nubankMarcio', nome: 'Nubank Márcio', saldo: 1500 }], contaPadrao: 'nubankMarcio',
      onConfirmar: () => true, onFechar: noop, onIrParaAcertoJM: noop,
    }));
    expect(resumo.totalCentavos).toBe(67080);
    expect(html).toContain('value="670,80"');
    expect(html).toContain('Nubank Márcio: R$ 1.500,00 → R$ 829,20');
    expect(html).toContain('role="dialog"');
  });

  it('ConfirmDialog tem semântica de diálogo e botões de 44 px', () => {
    const html = renderToString(h(ConfirmDialog, { titulo: 'Excluir', mensagem: 'Tem certeza?', perigo: true, onResponder: noop }));
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-labelledby=');
    expect(html).toContain('min-h-11');
  });
});
