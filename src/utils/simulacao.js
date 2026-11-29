export const formatBRL = (valor) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor || 0);

const TAXA_RENDA_VITALICIA = 0.0055;
const FATOR_RENDA_MAIS = 1.8 / 240;

const calcularTaxaMensal = (taxaReal) => Math.pow(1 + taxaReal / 100, 1 / 12) - 1;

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
  const serieAnual = [];
  let saldo = patrimonioInicial;

  for (let ano = 0; ano <= prazoAnos; ano++) {
    const totalAportado = patrimonioInicial + aporteMensal * ano * 12;
    serieAnual.push({
      ano,
      patrimonio: saldo,
      totalAportado,
      jurosAcumulados: saldo - totalAportado,
    });

    if (ano < prazoAnos) {
      for (let mes = 0; mes < 12; mes++) {
        saldo = saldo * (1 + taxaMensal) + aporteMensal;
      }
    }
  }

  const final = serieAnual[serieAnual.length - 1];
  return {
    serieAnual,
    patrimonioInicial,
    aporteMensal,
    prazoAnos,
    totalAportado: final.totalAportado,
    jurosAcumulados: final.jurosAcumulados,
    patrimonioFinal: final.patrimonio,
    rendaVitaliciaMensal: final.patrimonio * TAXA_RENDA_VITALICIA,
    rendaMaisMensal: final.patrimonio * FATOR_RENDA_MAIS,
  };
};

export const calcularMetaReversa = ({
  patrimonioInicial,
  aporteMensal,
  prazoAnos,
  taxaReal,
  tipoMeta,
  valorMeta,
}) => {
  const valorAlvo = Math.max(0, valorMeta);
  const multiplicadorRenda = tipoMeta === 'rendaVitalicia'
    ? TAXA_RENDA_VITALICIA
    : FATOR_RENDA_MAIS;
  const patrimonioAlvo = tipoMeta === 'patrimonio'
    ? valorAlvo
    : valorAlvo / multiplicadorRenda;
  const taxaMensal = calcularTaxaMensal(taxaReal);
  const mesesNoPrazo = prazoAnos * 12;
  const fatorPrazo = Math.pow(1 + taxaMensal, mesesNoPrazo);
  let aporteNecessario;

  if (patrimonioInicial * fatorPrazo >= patrimonioAlvo) {
    aporteNecessario = 0;
  } else if (taxaMensal === 0) {
    aporteNecessario = (patrimonioAlvo - patrimonioInicial) / mesesNoPrazo;
  } else {
    aporteNecessario =
      ((patrimonioAlvo - patrimonioInicial * fatorPrazo) * taxaMensal) / (fatorPrazo - 1);
  }

  let mesesAteAlvo;
  if (patrimonioAlvo <= patrimonioInicial) {
    mesesAteAlvo = 0;
  } else if (aporteMensal <= 0) {
    mesesAteAlvo = taxaMensal > 0 && patrimonioInicial > 0
      ? Math.log(patrimonioAlvo / patrimonioInicial) / Math.log(1 + taxaMensal)
      : Infinity;
  } else if (taxaMensal === 0) {
    mesesAteAlvo = (patrimonioAlvo - patrimonioInicial) / aporteMensal;
  } else {
    const base = patrimonioInicial + aporteMensal / taxaMensal;
    const razao = (patrimonioAlvo + aporteMensal / taxaMensal) / base;
    mesesAteAlvo = base > 0 && razao > 0
      ? Math.log(razao) / Math.log(1 + taxaMensal)
      : Infinity;
  }

  return {
    patrimonioAlvo,
    aporteNecessario: Math.ceil(Math.max(0, aporteNecessario) * 100) / 100,
    prazoComAporteAtual: formatarPrazoMeses(mesesAteAlvo),
  };
};
