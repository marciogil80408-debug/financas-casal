// Utilitários de datas de calendário (puros, sem React/Firebase).
// Datas trafegam como strings 'AAAA-MM-DD' e meses como 'AAAA-MM'.
// Toda aritmética interna usa Date.UTC para não sofrer com fuso/horário de verão.

const pad2 = (n) => String(n).padStart(2, '0');

const partesISO = (iso) => {
  const [ano, mes, dia] = String(iso).split('-').map(Number);
  return { ano, mes, dia };
};

const isoDeUTC = (data) => (
  `${data.getUTCFullYear()}-${pad2(data.getUTCMonth() + 1)}-${pad2(data.getUTCDate())}`
);

const utcDeISO = (iso) => {
  const { ano, mes, dia } = partesISO(iso);
  return new Date(Date.UTC(ano, mes - 1, dia));
};

const somarDias = (iso, dias) => {
  const data = utcDeISO(iso);
  data.setUTCDate(data.getUTCDate() + dias);
  return isoDeUTC(data);
};

/** Data de hoje no fuso LOCAL do aparelho (nunca toISOString, que usa UTC). */
export const hojeISO = (agora = new Date()) => (
  `${agora.getFullYear()}-${pad2(agora.getMonth() + 1)}-${pad2(agora.getDate())}`
);

export const mesDe = (iso) => String(iso).slice(0, 7);

export const somarMeses = (mesISO, n) => {
  const [ano, mes] = String(mesISO).split('-').map(Number);
  const total = ano * 12 + (mes - 1) + Number(n);
  const novoAno = Math.floor(total / 12);
  const novoMes = total - novoAno * 12 + 1;
  return `${novoAno}-${pad2(novoMes)}`;
};

/** Quantidade de meses de A até B (B - A). */
export const mesesEntre = (mesA, mesB) => {
  const [anoA, mA] = String(mesA).split('-').map(Number);
  const [anoB, mB] = String(mesB).split('-').map(Number);
  return (anoB * 12 + mB) - (anoA * 12 + mA);
};

export const diasNoMes = (mesISO) => {
  const [ano, mes] = String(mesISO).split('-').map(Number);
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate();
};

export const diaClampado = (mesISO, dia) => Math.min(Math.max(1, Math.trunc(Number(dia) || 1)), diasNoMes(mesISO));

/** Monta 'AAAA-MM-DD' a partir de um mês e de um dia (já clampado ao fim do mês). */
export const dataNoMes = (mesISO, dia) => `${mesISO}-${pad2(diaClampado(mesISO, dia))}`;

/** Domingo de Páscoa pelo algoritmo de Meeus/Jones/Butcher (calendário gregoriano). */
export const pascoa = (ano) => {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${pad2(mes)}-${pad2(dia)}`;
};

const cacheFeriados = new Map();

/**
 * Feriados em que não há expediente bancário (nacionais fixos + móveis pela Páscoa).
 * ATENÇÃO: validar anualmente com o calendário FEBRABAN (feriados novos, pontos
 * facultativos e o último dia útil do ano não estão cobertos aqui).
 */
export const feriadosBancarios = (ano) => {
  if (cacheFeriados.has(ano)) return cacheFeriados.get(ano);
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']
    .map((md) => `${ano}-${md}`);
  const domingoPascoa = pascoa(ano);
  const moveis = [
    somarDias(domingoPascoa, -48), // Carnaval (segunda)
    somarDias(domingoPascoa, -47), // Carnaval (terça)
    somarDias(domingoPascoa, -2), // Sexta-feira Santa
    somarDias(domingoPascoa, 60), // Corpus Christi
  ];
  const conjunto = new Set([...fixos, ...moveis]);
  cacheFeriados.set(ano, conjunto);
  return conjunto;
};

export const ehDiaUtil = (iso) => {
  const diaSemana = utcDeISO(iso).getUTCDay();
  if (diaSemana === 0 || diaSemana === 6) return false;
  return !feriadosBancarios(partesISO(iso).ano).has(iso);
};

/** Próximo dia útil bancário; se a data já for útil, retorna ela mesma. */
export const proximoDiaUtil = (iso) => {
  let atual = iso;
  while (!ehDiaUtil(atual)) atual = somarDias(atual, 1);
  return atual;
};

/** Diferença inteira em dias (B - A). */
export const diferencaEmDias = (isoA, isoB) => Math.round((utcDeISO(isoB) - utcDeISO(isoA)) / 86400000);

/** 'AAAA-MM-DD' -> 'dd/mm'. */
export const formatarDiaMes = (iso) => {
  const { mes, dia } = partesISO(iso);
  return `${pad2(dia)}/${pad2(mes)}`;
};

const NOMES_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** 'AAAA-MM' -> 'dezembro' (ou 'dezembro de 2027' com ano=true). */
export const nomeDoMes = (mesISO, ano = false) => {
  const [a, m] = String(mesISO).split('-').map(Number);
  return ano ? `${NOMES_MESES[m - 1]} de ${a}` : NOMES_MESES[m - 1];
};

export { somarDias };
