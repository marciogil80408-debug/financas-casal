// Ações da aba Cartões + pagamento de fatura (movidas de App.jsx sem mudar lógica).
import { useState } from 'react';
import { arredondarBRL } from '../../utils/simulacao';
import { competenciaInicialParaCompra } from '../../utils/migracaoFaturas';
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
} from '../../utils/fatura';
import {
  CENTROS_CUSTO_CARTAO,
  MODELOS_CARTAO,
  dataAtualISO,
  mesAtualCartoes,
  normalizarCategoriaCartao,
} from '../../data/normalizarDados';
import { aplicarSaldoOrigem, lerSaldoOrigem, listarContasOrigem } from '../contas/contas';

export default function useAcoesCartoes({ dados, setDados, confirmar, hoje, usuario, ocultarSaldos, setAba }) {
  const [pagamentoAberto, setPagamentoAberto] = useState(null);
  const [pedidoFocoCartao, setPedidoFocoCartao] = useState(null);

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

  return {
    gastoCasaTotal,
    alertasFatura,
    pagamentoEmEdicao,
    contasOrigemPagamento,
    fecharPagamento,
    pedidoFocoCartao,
    salvarCartao,
    removerCartao,
    registrarCompraCartao,
    removerCompraCartao,
    editarCompraCartao,
    contarCompraPicPay,
    fazerAcertoJMCartao,
    virarMesCartoes,
    confirmarPagamentoFatura,
    desfazerPagamentoFatura,
    abrirPagamentoFatura,
    irParaAcertoJM,
  };
}
