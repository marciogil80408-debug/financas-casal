// Datas no fuso de São Paulo (o job roda em UTC no GitHub Actions). Puro.
export const FUSO = 'America/Sao_Paulo';

const formatador = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
});
const DIAS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

/**
 * Partes do instante em São Paulo.
 * @param {Date | string | number} instante
 * @returns {{ ano: number, mes: number, dia: number, hora: number, diaSemana: number, mesISO: string, dataISO: string } | null}
 */
export const partesSP = (instante) => {
  const data = instante instanceof Date ? instante : new Date(instante);
  if (Number.isNaN(data.getTime())) return null;
  const partes = Object.fromEntries(formatador.formatToParts(data).map(({ type, value }) => [type, value]));
  const ano = Number(partes.year);
  const mes = Number(partes.month);
  const dia = Number(partes.day);
  return {
    ano, mes, dia,
    hora: Number(partes.hour),
    diaSemana: DIAS[partes.weekday],
    mesISO: `${partes.year}-${partes.month}`,
    dataISO: `${partes.year}-${partes.month}-${partes.day}`,
  };
};

/** 'AAAA-MM' do instante em São Paulo ('' se inválido). */
export const mesSP = (instante) => partesSP(instante)?.mesISO || '';
/** 'AAAA-MM-DD' do instante em São Paulo ('' se inválido). */
export const dataSP = (instante) => partesSP(instante)?.dataISO || '';
/** Segunda a sexta em São Paulo (feriados não são tratados: a Brapi devolve o último fechamento). */
export const ehDiaUtilSP = (instante) => {
  const partes = partesSP(instante);
  return Boolean(partes) && partes.diaSemana >= 1 && partes.diaSemana <= 5;
};
