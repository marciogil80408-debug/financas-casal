// Formatação de datas do Radar no fuso de São Paulo (o job grava instantes ISO em UTC). Puro.
const FUSO = 'America/Sao_Paulo';
const dataValida = (iso) => Number.isFinite(Date.parse(String(iso || '')));

/** 'dd/mm' em São Paulo ('' se inválido). */
export const formatarDiaMes = (iso) => (dataValida(iso)
  ? new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' }).format(new Date(iso))
  : '');

/** 'dd/mm hh:mm' em São Paulo ('' se inválido). */
export const formatarDiaMesHora = (iso) => (dataValida(iso)
  ? new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)).replace(',', '')
  : '');

/** 'AAAA-MM-DD' em São Paulo ('' se inválido). */
export const dataISOEmSP = (iso) => (dataValida(iso)
  ? new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso))
  : '');

/** 'dezembro de 2026' a partir de 'AAAA-MM'. */
export const formatarMesExtenso = (mes) => {
  if (!/^\d{4}-\d{2}$/.test(String(mes || ''))) return '';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(new Date(`${mes}-15T12:00:00Z`));
};
