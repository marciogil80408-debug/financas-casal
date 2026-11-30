export const formatBRL = (valor) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor || 0);

export const arredondarBRL = (valor) => Math.round((Number(valor) || 0) * 100) / 100;

export const formatarPercentualBR = (valor, casas = 1) => (
  `${Number(valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`
);

export const obterMetasAlocacaoNivel = (nivel) => {
  const metas = {
    1: { tesouro: 50, fiis: 50, acoes: 0, exterior: 0, cripto: 0 },
    2: { tesouro: 35, fiis: 35, acoes: 30, exterior: 0, cripto: 0 },
    3: { tesouro: 25, fiis: 25, acoes: 25, exterior: 25, cripto: 0 },
    4: { tesouro: 25, fiis: 25, acoes: 25, exterior: 20, cripto: 5 },
  };
  return { ...(metas[Math.min(4, Math.max(1, Number(nivel) || 1))] || metas[1]) };
};

export const calcularNivelRiqueza = (valorPatrimonio) => {
  const patrimonio = Math.max(0, Number(valorPatrimonio) || 0);
  const faixas = patrimonio < 10000
    ? { nivel: 1, nome: 'Construção', inicio: 0, proximo: 10000, proximoDesbloqueio: 'Aceleração' }
    : patrimonio < 20000
      ? { nivel: 2, nome: 'Aceleração', inicio: 10000, proximo: 20000, proximoDesbloqueio: 'Expansão' }
      : patrimonio < 35000
        ? { nivel: 3, nome: 'Expansão', inicio: 20000, proximo: 35000, proximoDesbloqueio: 'Liberdade' }
        : { nivel: 4, nome: 'Liberdade', inicio: 35000, proximo: 1000000, proximoDesbloqueio: 'Marco de R$ 1 Milhão' };
  const progresso = faixas.nivel === 4 ? patrimonio / faixas.proximo * 100 : (patrimonio - faixas.inicio) / (faixas.proximo - faixas.inicio) * 100;
  return { nivel: faixas.nivel, nome: faixas.nome, marco: `Patrimônio pessoal a partir de ${formatBRL(faixas.inicio)}`, proximoDesbloqueio: faixas.proximoDesbloqueio, metaProxima: faixas.proximo, faltante: arredondarBRL(Math.max(0, faixas.proximo - patrimonio)), percentualProgresso: Math.min(100, Math.max(0, progresso)) };
};

export const calcularCDIBrutoEstimado = (selic, multiplicador) => Math.max(0, (Number(selic) || 0) - 0.10) * Math.max(0, Number(multiplicador) || 0);

export const calcularTaxaDiariaCDI = (selicAnual, percentualCDI = 100) => {
  const cdiAnual = Math.max(0, (Number(selicAnual) || 0) - 0.10);
  const taxaDiaria100 = Math.pow(1 + cdiAnual / 100, 1 / 252) - 1;
  return taxaDiaria100 * (Number(percentualCDI) || 0) / 100;
};

export const contarDiasUteisEntre = (dataInicioISO, dataFimISO) => {
  const inicioPartes = String(dataInicioISO || '').split('-').map(Number);
  const fimPartes = String(dataFimISO || '').split('-').map(Number);
  if (inicioPartes.length !== 3 || fimPartes.length !== 3 || inicioPartes.some(Number.isNaN) || fimPartes.some(Number.isNaN)) return 0;
  const inicio = new Date(inicioPartes[0], inicioPartes[1] - 1, inicioPartes[2]);
  const fim = new Date(fimPartes[0], fimPartes[1] - 1, fimPartes[2]);
  let atual = new Date(inicio);
  let dias = 0;
  while (atual < fim && dias < 60) {
    atual.setDate(atual.getDate() + 1);
    const dia = atual.getDay();
    if (dia !== 0 && dia !== 6) dias += 1;
  }
  return dias;
};

const TAXA_RENDA_VITALICIA = 0.0055;
const FATOR_RENDA_MAIS = 1.8 / 240;
const calcularTaxaMensal = (taxaReal) => Math.pow(1 + Math.max(-0.99, Number(taxaReal) || 0) / 100, 1 / 12) - 1;

export const formatarPrazoMeses = (meses) => {
  if (!Number.isFinite(meses)) return 'Não alcançável com o aporte atual';
  if (meses <= 0) return 'Meta já atingida';
  const mesesInteiros = Math.ceil(meses);
  const anos = Math.floor(mesesInteiros / 12);
  const mesesRestantes = mesesInteiros % 12;
  if (anos === 0) return `${mesesRestantes} ${mesesRestantes === 1 ? 'mês' : 'meses'}`;
  if (mesesRestantes === 0) return `${anos} ${anos === 1 ? 'ano' : 'anos'}`;
  return `${anos} ${anos === 1 ? 'ano' : 'anos'} e ${mesesRestantes} ${mesesRestantes === 1 ? 'mês' : 'meses'}`;
};

export const calcularSimulacao = ({ patrimonioInicial, aporteMensal, prazoAnos, taxaReal }) => {
  const taxaMensal = calcularTaxaMensal(taxaReal);
  const inicial = arredondarBRL(patrimonioInicial);
  const aporte = arredondarBRL(aporteMensal);
  let saldo = inicial;
  const serieAnual = [];
  if (Number(prazoAnos) === 1) {
    for (let mes = 0; mes <= 12; mes += 1) {
      if (mes > 0) saldo = arredondarBRL(saldo * (1 + taxaMensal) + aporte);
      const totalAportado = arredondarBRL(inicial + aporte * mes);
      serieAnual.push({ mes, ano: mes, patrimonio: saldo, totalAportado, jurosAcumulados: arredondarBRL(saldo - totalAportado) });
    }
  } else {
    for (let ano = 0; ano <= prazoAnos; ano += 1) {
      const totalAportado = arredondarBRL(inicial + aporte * ano * 12);
      serieAnual.push({ ano, patrimonio: saldo, totalAportado, jurosAcumulados: arredondarBRL(saldo - totalAportado) });
      if (ano < prazoAnos) for (let mes = 0; mes < 12; mes += 1) saldo = arredondarBRL(saldo * (1 + taxaMensal) + aporte);
    }
  }
  const final = serieAnual[serieAnual.length - 1];
  return { serieAnual, patrimonioInicial: inicial, aporteMensal: aporte, prazoAnos, totalAportado: final.totalAportado, jurosAcumulados: final.jurosAcumulados, patrimonioFinal: final.patrimonio, rendaVitaliciaMensal: arredondarBRL(final.patrimonio * TAXA_RENDA_VITALICIA), rendaMaisMensal: arredondarBRL(final.patrimonio * FATOR_RENDA_MAIS) };
};

export const calcularMetaReversa = ({ patrimonioInicial, aporteMensal, prazoAnos, taxaReal, tipoMeta, valorMeta }) => {
  const valorAlvo = Math.max(0, Number(valorMeta) || 0);
  const multiplicadorRenda = tipoMeta === 'rendaVitalicia' ? TAXA_RENDA_VITALICIA : FATOR_RENDA_MAIS;
  const patrimonioAlvo = tipoMeta === 'patrimonio' ? valorAlvo : valorAlvo / multiplicadorRenda;
  const taxaMensal = calcularTaxaMensal(taxaReal);
  const mesesNoPrazo = prazoAnos * 12;
  const fatorPrazo = Math.pow(1 + taxaMensal, mesesNoPrazo);
  let aporteNecessario;
  if (patrimonioInicial * fatorPrazo >= patrimonioAlvo) aporteNecessario = 0;
  else if (taxaMensal === 0) aporteNecessario = (patrimonioAlvo - patrimonioInicial) / mesesNoPrazo;
  else aporteNecessario = ((patrimonioAlvo - patrimonioInicial * fatorPrazo) * taxaMensal) / (fatorPrazo - 1);
  let mesesAteAlvo;
  if (patrimonioAlvo <= patrimonioInicial) mesesAteAlvo = 0;
  else if (aporteMensal <= 0) mesesAteAlvo = taxaMensal > 0 && patrimonioInicial > 0 ? Math.log(patrimonioAlvo / patrimonioInicial) / Math.log(1 + taxaMensal) : Infinity;
  else if (taxaMensal === 0) mesesAteAlvo = (patrimonioAlvo - patrimonioInicial) / aporteMensal;
  else {
    const base = patrimonioInicial + aporteMensal / taxaMensal;
    const razao = (patrimonioAlvo + aporteMensal / taxaMensal) / base;
    mesesAteAlvo = base > 0 && razao > 0 ? Math.log(razao) / Math.log(1 + taxaMensal) : Infinity;
  }
  return { patrimonioAlvo, aporteNecessario: arredondarBRL(Math.max(0, aporteNecessario)), prazoComAporteAtual: formatarPrazoMeses(mesesAteAlvo) };
};
