import { describe, expect, it } from 'vitest';
import {
  diaClampado,
  diasNoMes,
  diferencaEmDias,
  ehDiaUtil,
  feriadosBancarios,
  hojeISO,
  mesDe,
  mesesEntre,
  nomeDoMes,
  pascoa,
  proximoDiaUtil,
  somarMeses,
} from '../datas';

describe('datas', () => {
  it('hojeISO usa o fuso local, não UTC', () => {
    expect(hojeISO(new Date(2026, 0, 1, 23, 59))).toBe('2026-01-01');
    expect(hojeISO(new Date(2026, 11, 3, 0, 1))).toBe('2026-12-03');
  });

  it('mesDe e somarMeses atravessando o ano', () => {
    expect(mesDe('2026-12-03')).toBe('2026-12');
    expect(somarMeses('2026-12', 1)).toBe('2027-01');
    expect(somarMeses('2026-01', -1)).toBe('2025-12');
    expect(somarMeses('2026-11', -13)).toBe('2025-10');
    expect(somarMeses('2026-03', 24)).toBe('2028-03');
    expect(mesesEntre('2026-09', '2027-01')).toBe(4);
  });

  it('diasNoMes e diaClampado (fevereiro comum, bissexto e abril)', () => {
    expect(diasNoMes('2027-02')).toBe(28);
    expect(diasNoMes('2028-02')).toBe(29);
    expect(diasNoMes('2026-04')).toBe(30);
    expect(diaClampado('2027-02', 31)).toBe(28);
    expect(diaClampado('2028-02', 31)).toBe(29);
    expect(diaClampado('2026-04', 31)).toBe(30);
    expect(diaClampado('2026-12', 7)).toBe(7);
  });

  it('Páscoa pelo algoritmo de Meeus', () => {
    expect(pascoa(2024)).toBe('2024-03-31');
    expect(pascoa(2025)).toBe('2025-04-20');
    expect(pascoa(2026)).toBe('2026-04-05');
    expect(pascoa(2027)).toBe('2027-03-28');
  });

  it('feriados bancários fixos e móveis de 2026', () => {
    const feriados = feriadosBancarios(2026);
    ['2026-01-01', '2026-04-21', '2026-05-01', '2026-09-07', '2026-10-12', '2026-11-02', '2026-11-15', '2026-11-20', '2026-12-25']
      .forEach((data) => expect(feriados.has(data)).toBe(true));
    expect(feriados.has('2026-02-16')).toBe(true); // Carnaval segunda
    expect(feriados.has('2026-02-17')).toBe(true); // Carnaval terça
    expect(feriados.has('2026-04-03')).toBe(true); // Sexta-feira Santa
    expect(feriados.has('2026-06-04')).toBe(true); // Corpus Christi
    expect(feriados.has('2026-02-18')).toBe(false); // Quarta de cinzas tem expediente
  });

  it('ehDiaUtil: fim de semana e feriado não são úteis', () => {
    expect(ehDiaUtil('2026-12-03')).toBe(true); // quinta
    expect(ehDiaUtil('2026-12-05')).toBe(false); // sábado
    expect(ehDiaUtil('2026-12-06')).toBe(false); // domingo
    expect(ehDiaUtil('2026-12-25')).toBe(false); // Natal
  });

  it('proximoDiaUtil', () => {
    expect(proximoDiaUtil('2026-12-03')).toBe('2026-12-03');
    expect(proximoDiaUtil('2026-12-05')).toBe('2026-12-07');
    expect(proximoDiaUtil('2026-12-25')).toBe('2026-12-28');
    expect(proximoDiaUtil('2026-04-03')).toBe('2026-04-06');
    expect(proximoDiaUtil('2026-02-14')).toBe('2026-02-18'); // sábado + Carnaval
  });

  it('diferencaEmDias (B - A), inclusive virando o ano', () => {
    expect(diferencaEmDias('2026-12-03', '2026-12-07')).toBe(4);
    expect(diferencaEmDias('2026-12-07', '2026-12-03')).toBe(-4);
    expect(diferencaEmDias('2026-12-31', '2027-01-01')).toBe(1);
    expect(diferencaEmDias('2026-03-01', '2026-03-31')).toBe(30);
  });

  it('nomeDoMes', () => {
    expect(nomeDoMes('2026-12')).toBe('dezembro');
    expect(nomeDoMes('2027-01', true)).toBe('janeiro de 2027');
  });
});
