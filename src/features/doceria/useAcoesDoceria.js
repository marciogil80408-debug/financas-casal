// Ações da aba Doceria e do modal Caixa JM Docinhos (movidas de App.jsx sem mudar lógica).
// `valorInput` é compartilhado com o modal de aporte, como era no App.
import { useState } from 'react';
import { arredondarBRL } from '../../utils/simulacao';
import { INITIAL_DATA, dataAtualISO } from '../../data/normalizarDados';

export default function useAcoesDoceria({ dados, setDados, valorInput, setValorInput }) {
  const [modalDoceria, setModalDoceria] = useState(false);
  const [descInput, setDescInput] = useState('');
  const [tipoDoceria, setTipoDoceria] = useState('entrada');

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

  // Antes era uma função inline na prop onAtualizarCaixaGiro da DoceriaTab.
  const atualizarCaixaGiro = (campo, valor) => {
    if (!['picpayDiaADiaDoceria', 'mercadoPagoDoceria'].includes(campo)) return false;
    if (!Number.isFinite(Number(valor)) || Number(valor) < 0) return false;
    setDados((prev) => ({ ...prev, [campo]: Math.max(0, Number(valor) || 0) }));
    return true;
  };

  return {
    modalDoceria,
    setModalDoceria,
    descInput,
    setDescInput,
    tipoDoceria,
    setTipoDoceria,
    lancarMovimentoDoceria,
    salvarReceitaDoceria,
    excluirReceitaDoceria,
    registrarVendaPrecificada,
    retirarProLabore,
    removerMovimentoDoceria,
    atualizarCaixaGiro,
  };
}
