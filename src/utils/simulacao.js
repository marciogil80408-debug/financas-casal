export const formatBRL = (valor) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor || 0);

export const obterMetasAlocacaoNivel = (nivel) => {
  if (nivel === 2) {
    return { tesouro: 50, fiis: 20, acoes: 20, exterior: 10, cripto: 0 };
  }
  if (nivel >= 3) {
    return { tesouro: 45, fiis: 20, acoes: 20, exterior: 10, cripto: 5 };
  }
  return { tesouro: 60, fiis: 25, acoes: 15, exterior: 0, cripto: 0 };
};

export const calcularNivelRiqueza = (valorPatrimonio) => {
  const patrimonio = Math.max(0, Number(valorPatrimonio) || 0);
  let nivel;
  let nome;
  let inicioFaixa;
  let metaProxima;
  let marco;
  let proximoDesbloqueio;

  if (patrimonio <= 25000) {
    nivel = 1;
    nome = 'Blindagem';
    inicioFaixa = 0;
    metaProxima = 25000;
    marco = 'PicPay Black Epic';
    proximoDesbloqueio = 'Exterior / Dólar';
  } else if (patrimonio <= 50000) {
    nivel = 2;
    nome = 'Global';
    inicioFaixa = 25000;
    metaProxima = 50000;
    marco = '2º Black (Ultravioleta/Epic)';
    proximoDesbloqueio = 'Criptomoedas (Bitcoin)';
  } else if (patrimonio <= 150000) {
    nivel = 3;
    nome = '5 Pilares';
    inicioFaixa = 50000;
    metaProxima = 150000;
    marco = 'Rumo ao Inter Prime';
    proximoDesbloqueio = 'Nível 4 — Liberdade';
  } else {
    nivel = 4;
    nome = 'Liberdade';
    inicioFaixa = 150000;
    metaProxima = 1000000;
    marco = 'Inter Prime • rumo a R$ 1 Milhão';
    proximoDesbloqueio = 'Marco de R$ 1 Milhão';
  }

  const tamanhoFaixa = metaProxima - inicioFaixa;
  const progresso = nivel === 4
    ? patrimonio / metaProxima * 100
    : (patrimonio - inicioFaixa) / tamanhoFaixa * 100;

  return {
    nivel,
    nome,
    marco,
    proximoDesbloqueio,
    metaProxima,
    faltante: Math.max(0, metaProxima - patrimonio),
    percentualProgresso: Math.min(100, Math.max(0, progresso)),
  };
};

export const calcularCDIBrutoEstimado = (selic, multiplicador) => (
  Math.max(0, Number(selic) || 0) * Math.max(0, Number(multiplicador) || 0)
);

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
