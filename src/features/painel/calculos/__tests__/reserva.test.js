import { describe, expect, it } from 'vitest';
import { toCentavos } from '../../../../utils/fatura';
import { META_NUBANK, META_RESERVA_PESSOAL, progressoReserva } from '../reserva';
import { FIXTURES_GOLDEN } from './fixtures';

// Referência: lógica ANTIGA copiada de InicioTab.jsx antes da extração.
const referenciaInicio = (dados) => {
  const contas = dados.contas || {};
  const saldos = {
    picpayMarcio121: Number(contas.picpayMarcio121?.saldo) || 0,
    nubankMarcio: Number(contas.nubankMarcio?.saldo) || 0,
    nubankJoelia: Number(contas.nubankJoelia?.saldo) || 0,
  };
  const totalReserva = saldos.picpayMarcio121 + saldos.nubankMarcio + saldos.nubankJoelia;
  const percentualReserva = Math.min(100, totalReserva / 20000 * 100);
  return {
    totalReserva,
    percentualReserva,
    faltam: Math.max(0, 20000 - totalReserva),
    faltaNubankMarcio: Math.max(0, 5000 - saldos.nubankMarcio),
    faltaNubankJoelia: Math.max(0, 5000 - saldos.nubankJoelia),
  };
};

describe('progressoReserva — golden x Início', () => {
  it.each(FIXTURES_GOLDEN)('fixture %s: mesmos números', (_nome, dados) => {
    const ref = referenciaInicio(dados);
    const novo = progressoReserva({ dados });
    expect(novo.totalCentavos).toBe(toCentavos(ref.totalReserva));
    expect(novo.percentual).toBeCloseTo(ref.percentualReserva, 9);
    expect(novo.faltamCentavos).toBe(toCentavos(ref.faltam));
    expect(novo.nubankMarcio.faltamCentavos).toBe(toCentavos(ref.faltaNubankMarcio));
    expect(novo.nubankJoelia.faltamCentavos).toBe(toCentavos(ref.faltaNubankJoelia));
  });

  it('metas continuam R$ 20.000 e R$ 5.000; percentual limitado a 100%', () => {
    expect(META_RESERVA_PESSOAL).toBe(20000);
    expect(META_NUBANK).toBe(5000);
    const cheia = progressoReserva({ dados: { contas: { picpayMarcio121: { saldo: 30000 } } } });
    expect(cheia).toMatchObject({ percentual: 100, faltamCentavos: 0 });
  });
});
