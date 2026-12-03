// Saldos das contas do casal e contas de origem de pagamento (movido de App.jsx sem mudar lógica).
import { arredondarBRL } from '../../utils/simulacao';
import { INITIAL_DATA } from '../../data/normalizarDados';

// Ajuste de saldo das contas do casal (mesma regra dos botões Colocar/Retirar do Início).
export const aplicarSaldoConta = (prev, campo, saldo) => {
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

export const CONTAS_CAIXA_GIRO = ['picpayDiaADiaDoceria', 'mercadoPagoDoceria'];
export const PREFIXO_COFRINHO_EXTRA = 'extra:';
// Contas e cofrinhos que podem pagar uma fatura (id, nome, saldo em reais).
export const listarContasOrigem = (dados) => [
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
export const lerSaldoOrigem = (dados, origem) => listarContasOrigem(dados).find((conta) => conta.id === origem)?.saldo ?? null;
export const aplicarSaldoOrigem = (prev, origem, saldo) => {
  const valor = Math.max(0, arredondarBRL(saldo));
  if (String(origem).startsWith(PREFIXO_COFRINHO_EXTRA)) {
    const id = String(origem).slice(PREFIXO_COFRINHO_EXTRA.length);
    return { ...prev, cofrinhosExtras: (prev.cofrinhosExtras || []).map((item) => String(item.id) === id ? { ...item, saldo: valor } : item) };
  }
  if (CONTAS_CAIXA_GIRO.includes(origem)) return { ...prev, [origem]: valor };
  return aplicarSaldoConta(prev, origem, valor);
};
