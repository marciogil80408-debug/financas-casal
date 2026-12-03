import { describe, expect, it } from 'vitest';
import {
  chaveUsoBrapi,
  formatarUsoBrapi,
  lerUsoBrapi,
  marcarBuscaAutomatica,
  podeBuscarAutomaticamente,
  registrarUsoBrapi,
} from '../brapiCota';

const memoria = (inicial = {}) => {
  const dados = { ...inicial };
  return { getItem: (k) => (k in dados ? dados[k] : null), setItem: (k, v) => { dados[k] = String(v); }, dados };
};

describe('cota da Brapi', () => {
  it('contador por mês incrementa por requisição', () => {
    const s = memoria();
    expect(lerUsoBrapi('2026-12', s)).toBe(0);
    expect(registrarUsoBrapi('2026-12', 1, s)).toBe(1);
    expect(registrarUsoBrapi('2026-12', 11, s)).toBe(12);
    expect(s.dados[chaveUsoBrapi('2026-12')]).toBe('12');
    expect(lerUsoBrapi('2027-01', s)).toBe(0);
    expect(formatarUsoBrapi(312)).toBe('312 / 1.000');
  });

  it('automática: no máximo 1x por dia', () => {
    const s = memoria();
    expect(podeBuscarAutomaticamente('2026-12-03', s)).toBe(true);
    marcarBuscaAutomatica('2026-12-03', s);
    expect(podeBuscarAutomaticamente('2026-12-03', s)).toBe(false);
    expect(podeBuscarAutomaticamente('2026-12-04', s)).toBe(true);
  });

  it('automática desliga a partir de 900 requisições no mês', () => {
    const s = memoria({ [chaveUsoBrapi('2026-12')]: '899' });
    expect(podeBuscarAutomaticamente('2026-12-03', s)).toBe(true);
    registrarUsoBrapi('2026-12', 1, s);
    expect(podeBuscarAutomaticamente('2026-12-03', s)).toBe(false);
    expect(podeBuscarAutomaticamente('2027-01-02', s)).toBe(true);
  });
});
