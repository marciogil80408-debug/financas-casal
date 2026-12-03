// Ações sobre saldos das contas, conciliação, cofrinhos extras e regra PicPay 121% (movidas de App.jsx sem mudar lógica).
import { arredondarBRL } from '../../utils/simulacao';
import { INITIAL_DATA, dataAtualISO, mesAtualCartoes, normalizarDados } from '../../data/normalizarDados';
import { aplicarSaldoConta } from './contas';

export default function useAcoesContas({ setDados }) {
  const atualizarSaldoConta = (campo, valor) => {
    const saldo = Number(valor);
    if (!Number.isFinite(saldo) || saldo < 0) return;
    setDados((prev) => aplicarSaldoConta(prev, campo, saldo));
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

  return {
    atualizarSaldoConta,
    conciliarSaldoConta,
    onSalvarCofrinhoExtra,
    onRemoverCofrinhoExtra,
    onAtualizarSaldoCofrinhoExtra,
    onConciliarCofrinhoExtra,
    atualizarRegraPicPay121,
  };
}
