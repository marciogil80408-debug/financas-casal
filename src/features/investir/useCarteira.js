// Cálculos derivados da carteira: patrimônio, nível, metas, Radar, simulador e rebalanceamento
// (movidos de App.jsx sem mudar lógica; recalculados a cada render, como antes).
import { useMemo } from 'react';
import {
  arredondarBRL,
  calcularMetaReversa,
  calcularNivelRiqueza as calcularNivelRiquezaBase,
  calcularSimulacao,
  obterMetasAlocacaoNivel,
} from '../../utils/simulacao';
import { INITIAL_DATA } from '../../data/normalizarDados';
import { lerRadarConfig } from '../../data/radarMensal';
import { ROTULOS, avaliarAtivo } from '../radar/motor/avaliacao';
import {
  CLASSES_INVESTIMENTO,
  CORES_CLASSES_INVESTIMENTO,
  NOMES_CLASSES_INVESTIMENTO,
  TAXA_REAL_SIMULADOR,
} from './constantes';

export default function useCarteira({ dados, ativos, aporteDoDia, filtroRadar, aporteSimulador, prazoSimulador, tipoMeta, valorMeta }) {
  // Motor de Análise (Estilo Investidor10)
  const patrimonioPessoalParaMetas = arredondarBRL(
    (Number(dados.reservaPicPay) || 0) +
    (Number(dados.contas?.nubankMarcio?.saldo) || 0) +
    (Number(dados.contas?.nubankJoelia?.saldo) || 0) +
    (Number(dados.contas?.picpayJoelia110?.saldo) || 0) +
    (Number(dados.contas?.mercadoPago?.saldo) || 0) +
    (Number(dados.tesouroSaldo) || 0) +
    ativos.filter((ativo) => ativo.tipo === 'fiis' || ativo.tipo === 'acoes' || ativo.tipo === 'exterior')
      .reduce((total, ativo) => total + (Number(ativo.cotas) || 0) * (Number(ativo.preco) || 0), 0) +
    (Number(dados.exteriorSaldo) || 0) +
    (Array.isArray(dados.criptos) ? dados.criptos : []).reduce((total, cripto) => total + (Number(cripto.quantidade) || 0) * (Number(cripto.precoAtual) || 0), 0)
  );
  const metasNivelOficial = obterMetasAlocacaoNivel(calcularNivelRiquezaBase(patrimonioPessoalParaMetas).nivel);
  const margemAbaixoDoTeto = lerRadarConfig(dados).margemAbaixoDoTeto;
  const ativosAnalisados = useMemo(() => {
    return ativos
      .map((a) => {
        const pvp = a.tipo === 'fiis' && a.vp > 0 ? a.preco / a.vp : null;
        const margemSeguranca = a.teto > 0 ? ((a.teto - a.preco) / a.teto) * 100 : 0;
        const abaixoDoPM = a.pm > 0 && a.preco < a.pm;

        let score = 50;
        if (margemSeguranca >= 12) score += 30;
        else if (margemSeguranca >= 5) score += 18;
        else if (margemSeguranca < 0) score -= 25;

        if (a.dyAnual >= 11) score += 15;
        else if (a.dyAnual >= 8) score += 10;

        if (abaixoDoPM) score += 10;
        score = Math.max(10, Math.min(99, Math.round(score)));

        // Fase 4 (Resolução CVM 20): o selo descreve o preço contra o teto do próprio casal, com a mesma
        // regra do "Radar do mês" (margem de radarConfig). O score e a ordenação continuam como antes.
        const { rotulo } = avaliarAtivo({ ativo: a, margemAbaixoDoTeto });
        const veredito = { label: ROTULOS[rotulo].texto, cor: ROTULOS[rotulo].cor, rotulo };

        const percentualClasse = Number(metasNivelOficial?.[a.tipo]) || 0;
        const valorAporteCategoria = Math.max(0, Number(aporteDoDia ?? dados.aporteMensalBase) || 0) * percentualClasse / 100;
        const cotasComAporte = a.preco > 0 ? Math.floor(valorAporteCategoria / a.preco) : 0;
        const proventoAnualPorCota = (Number(a.preco) || 0) * (Number(a.dyAnual) || 0) / 100;
        const proventoAnualEstimado = Math.max(0, Number(a.cotas) || 0) * proventoAnualPorCota;

        return {
          ...a,
          pvp,
          margemSeguranca,
          abaixoDoPM,
          score,
          veredito,
          cotasComAporte,
          valorPosicao: (Number(a.cotas) || 0) * (Number(a.preco) || 0),
          yieldOnCost: a.pm > 0 ? (proventoAnualPorCota / a.pm) * 100 : null,
          dividendoMensalEstimado: proventoAnualEstimado / 12,
          pesoClasse: (() => {
            const totalClasse = ativos.filter((item) => item.tipo === a.tipo).reduce((total, item) => total + (Number(item.cotas) || 0) * (Number(item.preco) || 0), 0);
            return totalClasse > 0 ? ((Number(a.cotas) || 0) * (Number(a.preco) || 0) / totalClasse) * 100 : 0;
          })(),
          linkInvestidor10: `https://investidor10.com.br/${a.tipo}/${a.ticker.toLowerCase()}/`,
        };
      })
      .sort((x, y) => y.score - x.score);
  }, [ativos, dados.aporteMensalBase, aporteDoDia, metasNivelOficial, margemAbaixoDoTeto]);

  const ativosFiltrados = ativosAnalisados.filter((a) =>
    filtroRadar === 'todos' ? true : a.tipo === filtroRadar
  );

  const resumoCarteiraB3 = useMemo(() => {
    const posicoes = ativos.filter((ativo) => Number(ativo.cotas) > 0);
    const posicoesComPM = posicoes.filter((ativo) => Number(ativo.pm) > 0);
    const patrimonioB3 = posicoes.reduce(
      (total, ativo) => total + Number(ativo.cotas) * (Number(ativo.preco) || 0),
      0
    );
    const custoTotalPM = posicoesComPM.reduce(
      (total, ativo) => total + Number(ativo.cotas) * Number(ativo.pm),
      0
    );
    const patrimonioComPM = posicoesComPM.reduce(
      (total, ativo) => total + Number(ativo.cotas) * (Number(ativo.preco) || 0),
      0
    );
    const rendaPassivaAnual = posicoes.reduce(
      (total, ativo) => total + (
        Number(ativo.cotas) * (Number(ativo.preco) || 0) * (Number(ativo.dyAnual) || 0) / 100
      ),
      0
    );
    const resultadoReais = patrimonioComPM - custoTotalPM;

    return {
      patrimonioB3,
      custoTotalPM,
      resultadoReais,
      resultadoPercent: custoTotalPM > 0 ? (resultadoReais / custoTotalPM) * 100 : 0,
      rendaPassivaAnual,
      rendaPassivaMensal: rendaPassivaAnual / 12,
    };
  }, [ativos]);

  // Patrimônio calculado em tempo real com base nas cotas + cotações atuais
  const fiisValorMercado = useMemo(
    () => ativos.filter((a) => a.tipo === 'fiis' && a.cotas > 0).reduce((acc, a) => acc + a.cotas * a.preco, 0),
    [ativos]
  );

  const acoesValorMercado = useMemo(
    () => ativos.filter((a) => a.tipo === 'acoes' && a.cotas > 0).reduce((acc, a) => acc + a.cotas * a.preco, 0),
    [ativos]
  );
  const criptoValorMercado = useMemo(
    () => (Array.isArray(dados.criptos) ? dados.criptos : []).reduce(
      (total, cripto) => total + (Number(cripto.quantidade) || 0) * (Number(cripto.precoAtual) || 0), 0
    ),
    [dados.criptos]
  );

  const exteriorValorMercado = useMemo(
    () => ativos.filter((ativo) => ativo.tipo === 'exterior').reduce((total, ativo) => arredondarBRL(total + (Number(ativo.cotas) || 0) * (Number(ativo.preco) || 0)), 0),
    [ativos]
  );
  const exteriorSaldoTotal = arredondarBRL((Number(dados.exteriorSaldo) || 0) + exteriorValorMercado);
  const saldoNubankMarcio = Number(dados.contas?.nubankMarcio?.saldo) || 0;
  const saldoNubankJoelia = Number(dados.contas?.nubankJoelia?.saldo) || 0;
  const criptoSaldo = arredondarBRL(criptoValorMercado || Number(dados.criptoSaldo) || 0);
  const saldoBancoInter = arredondarBRL((Number(dados.tesouroSaldo) || 0) + fiisValorMercado + acoesValorMercado + exteriorValorMercado + criptoSaldo);
  const extrasPessoais = (Array.isArray(dados.cofrinhosExtras) ? dados.cofrinhosExtras : []).filter((item) => item.categoria === 'pessoal' && item.ativo !== false);
  const patrimonioPessoal = arredondarBRL((Number(dados.reservaPicPay) || 0) + saldoNubankMarcio + saldoNubankJoelia + (Number(dados.contas?.picpayJoelia110?.saldo) || 0) + (Number(dados.contas?.mercadoPago?.saldo) || 0) + extrasPessoais.reduce((total, item) => total + (Number(item.saldo) || 0), 0) + (Number(dados.tesouroSaldo) || 0) + fiisValorMercado + acoesValorMercado + exteriorSaldoTotal + criptoSaldo);
  const saldoExterior = exteriorSaldoTotal;
  const exteriorSaldo = saldoExterior;
  const nivelRiqueza = calcularNivelRiquezaBase(patrimonioPessoal);
  const modoLivreInvestimentos = dados.modoLivreInvestimentos === true;
  const classesInvestimento = CLASSES_INVESTIMENTO;
  const modoOportunidadeExtrema = dados.modoOportunidadeExtrema === true;
  const metasPadraoNivel = obterMetasAlocacaoNivel(nivelRiqueza.nivel);
  const nivelDesbloqueio = { tesouro: 1, fiis: 1, acoes: 2, exterior: 3, cripto: 4 };
  const classesAtivas = classesInvestimento.filter((classe) => (
    modoOportunidadeExtrema || modoLivreInvestimentos || nivelRiqueza.nivel >= nivelDesbloqueio[classe]
  ));
  const metasSalvas = dados.metasAlocacao || INITIAL_DATA.metasAlocacao;
  const valoresMetaAtivos = classesAtivas.map((classe) => Number(metasSalvas[classe]));
  const classesMetaSalvas = Array.isArray(dados.metasAlocacaoClasses)
    ? dados.metasAlocacaoClasses
    : classesAtivas;
  const assinaturaMetasCorresponde = classesMetaSalvas.length === classesAtivas.length &&
    classesAtivas.every((classe, index) => classesMetaSalvas[index] === classe);
  const metasSalvasValidas = dados.metasAlocacaoCustomizadas === true &&
    assinaturaMetasCorresponde &&
    valoresMetaAtivos.every((valor) => Number.isFinite(valor) && valor >= 0 && valor <= 100) &&
    Math.round(valoresMetaAtivos.reduce((total, valor) => total + valor, 0) * 100) === 10000 &&
    (!modoLivreInvestimentos || (
      Number(metasSalvas.exterior) > 0 && Number(metasSalvas.cripto) > 0
    ));
  const metasNivel = Object.fromEntries(classesInvestimento.map((classe) => [
    classe,
    classesAtivas.includes(classe)
      ? metasSalvasValidas ? Number(metasSalvas[classe]) : metasPadraoNivel[classe]
      : 0,
  ]));

  // Cards, gráfico e meta reversa compartilham um único resultado (cálculo leve: no máx. ~600 meses).
  const simulacao = (() => {
    const resultado = calcularSimulacao({
      patrimonioInicial: patrimonioPessoal,
      aporteMensal: aporteSimulador,
      prazoAnos: prazoSimulador,
      taxaReal: TAXA_REAL_SIMULADOR,
    });
    const meta = calcularMetaReversa({
      patrimonioInicial: resultado.patrimonioInicial,
      aporteMensal: resultado.aporteMensal,
      prazoAnos: resultado.prazoAnos,
      taxaReal: TAXA_REAL_SIMULADOR,
      tipoMeta,
      valorMeta,
    });
    return { ...resultado, meta };
  })();

  const alocacaoData = classesAtivas.map((classe) => ({
    name: NOMES_CLASSES_INVESTIMENTO[classe],
    value: metasNivel[classe],
    valorMes: Math.round(dados.aporteMensalBase * metasNivel[classe] / 100),
    color: CORES_CLASSES_INVESTIMENTO[classe],
  })).filter((item) => item.value > 0);

  // Recalculado a cada render (metasNivel e classesAtivas já mudavam a cada render).
  const rebalanceamento = (() => {
    const metas = metasNivel;
    const classes = classesInvestimento.map((id) => ({
      id,
      nome: NOMES_CLASSES_INVESTIMENTO[id],
      metaPercentual: metas[id],
      valorAtual: id === 'tesouro'
        ? Number(dados.tesouroSaldo) || 0
        : id === 'fiis'
          ? fiisValorMercado
          : id === 'acoes'
            ? acoesValorMercado
            : id === 'exterior'
              ? exteriorSaldo
              : criptoSaldo,
      cor: CORES_CLASSES_INVESTIMENTO[id],
      ativa: classesAtivas.includes(id),
      nivelDesbloqueio: nivelDesbloqueio[id],
    }));
    const totalAtual = classes.reduce((total, classe) => total + classe.valorAtual, 0);
    const aporteMensal = Math.max(0, Number(aporteDoDia ?? dados.aporteMensalBase) || 0);
    const totalProjetado = totalAtual + aporteMensal;
    const deficits = classes.map((classe) => classe.ativa
      ? Math.max(0, totalProjetado * classe.metaPercentual / 100 - classe.valorAtual)
      : 0);
    const somaDeficits = deficits.reduce((total, deficit) => total + deficit, 0);
    const pesos = classes.map((classe, index) => (
      somaDeficits > 0 ? deficits[index] / somaDeficits : classe.metaPercentual / 100
    ));
    const aporteCentavos = Math.round(aporteMensal * 100);
    const alocacoesCentavos = pesos.map((peso) => Math.round(aporteCentavos * peso));
    const indiceAjuste = pesos.reduce((resultado, peso, index) => (peso > 0 ? index : resultado), -1);
    if (indiceAjuste >= 0) {
      alocacoesCentavos[indiceAjuste] += aporteCentavos - alocacoesCentavos.reduce((total, valor) => total + valor, 0);
    }

    return {
      aporteMensal,
      metas,
      classes: classes.map((classe, index) => ({
        ...classe,
        percentualAtual: totalAtual > 0 ? (classe.valorAtual / totalAtual) * 100 : 0,
        aporteSugerido: (alocacoesCentavos[index] || 0) / 100,
      })),
      melhoresOportunidades: {
        fiis: ativosAnalisados
          .filter((ativo) => ativo.tipo === 'fiis')
          .sort((a, b) => (Number(b.margemSeguranca) || 0) - (Number(a.margemSeguranca) || 0)),
        acoes: ativosAnalisados
          .filter((ativo) => ativo.tipo === 'acoes')
          .sort((a, b) => (Number(b.margemSeguranca) || 0) - (Number(a.margemSeguranca) || 0)),
        exterior: ativosAnalisados
          .filter((ativo) => ativo.tipo === 'exterior')
          .sort((a, b) => (Number(b.margemSeguranca) || 0) - (Number(a.margemSeguranca) || 0)),
      },

    };
  })();

  return {
    ativosAnalisados,
    ativosFiltrados,
    resumoCarteiraB3,
    fiisValorMercado,
    acoesValorMercado,
    criptoValorMercado,
    exteriorSaldo,
    criptoSaldo,
    saldoBancoInter,
    patrimonioPessoal,
    nivelRiqueza,
    modoLivreInvestimentos,
    modoOportunidadeExtrema,
    classesAtivas,
    metasNivel,
    simulacao,
    alocacaoData,
    rebalanceamento,
  };
}
