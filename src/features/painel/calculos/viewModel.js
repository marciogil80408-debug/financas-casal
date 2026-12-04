// View-model do painel "Como estou": tudo pronto para a tela, já formatado e mascarado.
// Puro: sem React, Firebase ou Recharts. Os gráficos recebem isto e não calculam nada.
import { formatarCentavos, fromCentavos } from '../../../utils/fatura';
import { hojeISO as hojeLocalISO, mesDe, nomeDoMes, somarMeses } from '../../../utils/datas';
import { formatarPercentualBR } from '../../../utils/simulacao';
import { obterTokens } from '../../../utils/bancos';
import { gastosPorCategoria } from './categorias';
import { fluxoDoMes } from './fluxo';
import { indicadoresComoEstou } from './indicadores';
import { usoDeLimitePorCartao } from './limites';
import { projecaoParcelas } from './parcelas';
import { qualidadeDosDados } from './qualidade';
import { FILTROS_PADRAO, gastosPorMes } from './serieMensal';

export const MASCARA_VALOR = 'R$ •••••';
/** Meses futuros (comprometido) mostrados depois do mês escolhido na evolução mensal. */
export const MESES_FUTUROS_EVOLUCAO = 2;
export const MESES_PROJECAO = 6;

const ROTULOS_MES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
export const rotuloMesCurto = (mes) => ROTULOS_MES[Number(String(mes).slice(5, 7)) - 1] || mes;
export const rotuloMesEixo = (mes) => `${rotuloMesCurto(mes).replace('.', '')}/${String(mes).slice(2, 4)}`;

const TEXTO_SAUDE = {
  verde: { texto: 'Tudo em dia', icone: 'ok' },
  amarelo: { texto: 'Atenção', icone: 'atencao' },
  vermelho: { texto: 'Crítico', icone: 'critico' },
};
const TEXTO_FAIXA = { ok: 'OK', atencao: 'Atenção', critico: 'Crítico' };
const ROTULO_FILTRO_CENTRO = { todos: 'Tudo', pessoal: 'Pessoal', empresa: 'Empresa' };

/** Formatadores do painel; com ocultarSaldos todo valor em reais vira R$ •••••. Percentual fica visível. */
export const criarFormatadores = (ocultarSaldos) => {
  const valor = (centavos) => (ocultarSaldos ? MASCARA_VALOR : formatarCentavos(centavos));
  return {
    valor,
    /** Eixo e tooltip dos gráficos recebem reais (número), não centavos. Eixo compacto: R$ 850 / R$ 1,2 mil. */
    eixo: (reais) => {
      if (ocultarSaldos) return '•••';
      const numero = Number(reais) || 0;
      return Math.abs(numero) < 1000
        ? `R$ ${Math.round(numero)}`
        : `R$ ${(numero / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 1 })} mil`;
    },
    tooltip: (reais) => (ocultarSaldos ? MASCARA_VALOR : formatarCentavos(Math.round(Number(reais || 0) * 100))),
    percentual: (numero, casas = 1) => (numero === null || numero === undefined || !Number.isFinite(numero) ? '—' : formatarPercentualBR(numero, casas)),
  };
};

const textoVariacao = (variacao, mesAnterior) => {
  if (variacao === null) return 'novo';
  const arredondada = Math.round(variacao);
  const sinal = arredondada > 0 ? '+' : arredondada < 0 ? '−' : '';
  return `${sinal}${Math.abs(arredondada)}% vs ${rotuloMesCurto(mesAnterior)}`;
};

/**
 * @param {object} dados estado do app
 * @param {{ mes?: string, filtros?: {titular:string, centro:string}, ocultarSaldos?: boolean, hojeISO?: string, periodo?: 6|12 }} opcoes
 */
export const montarViewModelPainel = (dados, opcoes = {}) => {
  const hojeISO = opcoes.hojeISO || hojeLocalISO();
  const mesAtual = mesDe(hojeISO);
  const mes = opcoes.mes || mesAtual;
  const filtros = { ...FILTROS_PADRAO, ...(opcoes.filtros || {}) };
  const periodo = Number(opcoes.periodo) === 12 ? 12 : 6;
  const ocultarSaldos = opcoes.ocultarSaldos === true;
  const fmt = criarFormatadores(ocultarSaldos);
  const nomeMes = nomeDoMes(mes, true);
  const emAndamento = mes === mesAtual;

  // --- KPIs ---------------------------------------------------------------------------------------
  const ind = indicadoresComoEstou({ dados, mes, hojeISO });
  const sobraNegativa = ind.sobraCentavos < 0;
  const saudeGeral = ind.saude.geral ? TEXTO_SAUDE[ind.saude.geral] : null;
  const { contagem } = ind.saude;
  const kpis = {
    taxaPoupanca: {
      titulo: 'Taxa de poupança',
      valor: fmt.percentual(ind.taxaPoupanca),
      negativa: ind.taxaPoupanca !== null && ind.taxaPoupanca < 0,
      rendaEstimada: ind.rendaEstimada,
      rendaTexto: `Renda deste mês: ${fmt.valor(ind.rendaCentavos)}${ind.rendaEstimada ? ' (estimada)' : ''}`,
      gastosTexto: `Gastos pessoais: ${fmt.valor(ind.gastosPessoaisCentavos)}`,
      proLaboreTexto: ind.proLaboreRecebidoCentavos > 0 ? `Pró-labore recebido (não somado à renda): ${fmt.valor(ind.proLaboreRecebidoCentavos)}` : '',
      ariaLabel: `Taxa de poupança de ${nomeMes}: ${fmt.percentual(ind.taxaPoupanca)}${ind.rendaEstimada ? ', com renda estimada' : ''}`,
    },
    sobra: {
      titulo: 'Sobra para investir',
      valor: sobraNegativa ? `Faltaram ${fmt.valor(-ind.sobraCentavos)}` : fmt.valor(ind.sobraCentavos),
      negativa: sobraNegativa,
      metaTexto: `Meta de aporte: ${fmt.valor(ind.metaAporteCentavos)}`,
      aportadoTexto: `Já aportado: ${fmt.valor(ind.aportadoCentavos)}`,
      aindaCabeTexto: `Ainda cabe aportar: ${fmt.valor(ind.aindaCabeCentavos)}`,
      ariaLabel: `Sobra para investir em ${nomeMes}: ${sobraNegativa ? `faltaram ${fmt.valor(-ind.sobraCentavos)}` : fmt.valor(ind.sobraCentavos)}`,
    },
    reserva: {
      titulo: 'Reserva pessoal',
      percentual: ind.reserva.percentual,
      percentualTexto: fmt.percentual(ind.reserva.percentual),
      saldoTexto: `Saldo considerado: ${fmt.valor(ind.reserva.totalCentavos)}`,
      faltamTexto: `Faltam ${fmt.valor(ind.reserva.faltamCentavos)}`,
      metaTexto: `Meta de ${fmt.valor(ind.reserva.metaCentavos)}`,
      ariaLabel: `Reserva pessoal: ${fmt.percentual(ind.reserva.percentual)} da meta`,
    },
    saude: {
      titulo: 'Saúde das faturas',
      nivel: ind.saude.geral,
      texto: saudeGeral ? saudeGeral.texto : 'Nenhum cartão ativo',
      icone: saudeGeral ? saudeGeral.icone : 'vazio',
      contagemTexto: `${contagem.verde} em dia · ${contagem.amarelo} em atenção · ${contagem.vermelho} crítico${contagem.vermelho === 1 ? '' : 's'}`,
      porCartao: ind.saude.porCartao.map((item) => ({
        cartaoId: item.cartaoId,
        nome: item.nome,
        banco: item.banco,
        nivel: item.nivel,
        texto: TEXTO_SAUDE[item.nivel].texto,
        icone: TEXTO_SAUDE[item.nivel].icone,
        motivos: item.motivos.join(' · ') || 'Sem pendências',
      })),
      ariaLabel: saudeGeral ? `Saúde das faturas: ${saudeGeral.texto}. ${contagem.verde} em dia, ${contagem.amarelo} em atenção, ${contagem.vermelho} crítico${contagem.vermelho === 1 ? '' : 's'}` : 'Saúde das faturas: nenhum cartão ativo',
    },
  };

  // --- Evolução mensal ----------------------------------------------------------------------------
  const serie = gastosPorMes({
    dados,
    mesInicial: somarMeses(mes, -(periodo - 1)),
    mesFinal: somarMeses(mes, MESES_FUTUROS_EVOLUCAO),
    filtros,
    hojeISO,
  }).filter((ponto) => ponto.mes <= mes || ponto.futuro);
  const pontosEvolucao = serie.map((ponto) => {
    const sufixo = ponto.emAndamento ? ' (em andamento)' : ponto.futuro ? ' (comprometido)' : '';
    const totalTexto = ponto.temRegistro ? fmt.valor(ponto.totalCentavos) : 'sem registro';
    return {
      mes: ponto.mes,
      rotulo: `${rotuloMesEixo(ponto.mes)}${ponto.emAndamento ? '*' : ''}`,
      pessoal: fromCentavos(ponto.pessoalCentavos),
      empresa: fromCentavos(ponto.empresaCentavos),
      emAndamento: ponto.emAndamento,
      futuro: ponto.futuro,
      temRegistro: ponto.temRegistro,
      /** Segunda linha do eixo: "—" marca mês sem registro (legenda explica). */
      marcaEixo: ponto.temRegistro ? '' : '—',
      tooltip: `${nomeDoMes(ponto.mes, true)}${sufixo}: Pessoal ${fmt.valor(ponto.pessoalCentavos)} · Empresa ${fmt.valor(ponto.empresaCentavos)} · Total ${totalTexto}`,
    };
  });
  const mesesPassadosComRegistro = serie.filter((ponto) => ponto.temRegistro && !ponto.futuro).length;
  const evolucao = {
    titulo: 'Evolução mensal de gastos',
    pontos: pontosEvolucao,
    suficiente: mesesPassadosComRegistro >= 2,
    legenda: { pessoal: 'Pessoal', empresa: 'Empresa (Doceria JM)', futuro: 'Comprometido (parcelas já compradas)', emAndamento: '* mês em andamento', semRegistro: '— sem registro' },
    ariaLabel: pontosEvolucao.length
      ? `Gráfico de barras empilhadas, gastos Pessoal e Empresa por mês de vencimento, de ${nomeDoMes(pontosEvolucao[0].mes, true)} a ${nomeDoMes(pontosEvolucao.at(-1).mes, true)}. ${pontosEvolucao.map((p) => p.tooltip).join('. ')}`
      : 'Sem gastos registrados no período.',
    tabela: {
      titulo: 'Gastos por mês',
      colunas: ['Mês', 'Pessoal', 'Empresa', 'Total', 'Situação'],
      linhas: serie.map((ponto) => [
        nomeDoMes(ponto.mes, true),
        fmt.valor(ponto.pessoalCentavos),
        fmt.valor(ponto.empresaCentavos),
        ponto.temRegistro ? fmt.valor(ponto.totalCentavos) : 'sem registro',
        ponto.emAndamento ? 'em andamento' : ponto.futuro ? 'comprometido' : ponto.temRegistro ? 'fechado' : 'sem registro',
      ]),
    },
  };

  // --- Categorias ---------------------------------------------------------------------------------
  const mesAnterior = somarMeses(mes, -1);
  const cats = gastosPorCategoria({ dados, mes, filtros });
  const itensCategorias = cats.map((item) => ({
    categoria: item.categoria,
    valor: fromCentavos(item.centavos),
    anterior: fromCentavos(item.mesAnteriorCentavos),
    percentual: item.percentual,
    valorTexto: fmt.valor(item.centavos),
    percentualTexto: fmt.percentual(item.percentual),
    comparativoTexto: textoVariacao(item.variacaoPercentual, mesAnterior),
    rotulo: `${item.categoria} · ${fmt.valor(item.centavos)} · ${fmt.percentual(item.percentual)}`,
    tooltip: `${item.categoria}: ${fmt.valor(item.centavos)} (${fmt.percentual(item.percentual)}); ${rotuloMesCurto(mesAnterior)}: ${fmt.valor(item.mesAnteriorCentavos)}; média 3 meses: ${item.mediaTresMesesCentavos === null ? '—' : fmt.valor(item.mediaTresMesesCentavos)}`,
  }));
  const categorias = {
    titulo: 'Gastos por categoria',
    itens: itensCategorias,
    suficiente: mesesPassadosComRegistro >= 2,
    ariaLabel: itensCategorias.length
      ? `Gráfico de barras horizontais, gastos por categoria em ${nomeMes}, com marcador do mês anterior. ${itensCategorias.map((i) => `${i.rotulo}, ${i.comparativoTexto}`).join('. ')}`
      : `Sem gastos em ${nomeMes}.`,
    tabela: {
      titulo: `Gastos por categoria — ${nomeMes}`,
      colunas: ['Categoria', 'Valor', '%', 'Mês anterior', 'Média 3 meses', 'Variação'],
      linhas: cats.map((item) => [
        item.categoria,
        fmt.valor(item.centavos),
        fmt.percentual(item.percentual),
        fmt.valor(item.mesAnteriorCentavos),
        item.mediaTresMesesCentavos === null ? '—' : fmt.valor(item.mediaTresMesesCentavos),
        textoVariacao(item.variacaoPercentual, mesAnterior),
      ]),
    },
  };

  // --- Pessoal x Empresa + fluxo ------------------------------------------------------------------
  const fluxo = fluxoDoMes({ dados, mes });
  const totalMes = ind.gastosPessoaisCentavos + ind.gastosEmpresaCentavos;
  const pctPessoal = totalMes > 0 ? (ind.gastosPessoaisCentavos / totalMes) * 100 : null;
  const pctEmpresa = totalMes > 0 ? 100 - pctPessoal : null;
  const colunaFluxo = (coluna, titulo) => ({
    titulo,
    entradas: fmt.valor(coluna.entradas),
    saidas: fmt.valor(coluna.saidas),
    saldo: coluna.saldo < 0 ? `−${fmt.valor(-coluna.saldo)}` : fmt.valor(coluna.saldo),
    saldoNegativo: coluna.saldo < 0,
  });
  const pessoalEmpresa = {
    titulo: 'Pessoal x Empresa',
    barra: { pessoal: pctPessoal ?? 0, empresa: pctEmpresa ?? 0 },
    pessoalTexto: `Pessoal ${fmt.valor(ind.gastosPessoaisCentavos)} (${fmt.percentual(pctPessoal)})`,
    empresaTexto: `Empresa ${fmt.valor(ind.gastosEmpresaCentavos)} (${fmt.percentual(pctEmpresa)})`,
    ariaLabel: totalMes > 0
      ? `Barra 100% de ${nomeMes}: Pessoal ${fmt.percentual(pctPessoal)}, Empresa ${fmt.percentual(pctEmpresa)}`
      : `Sem gastos em ${nomeMes}.`,
    fluxo: {
      casa: colunaFluxo(fluxo.casa, 'Casa'),
      doceria: colunaFluxo(fluxo.doceria, 'Doceria JM'),
      rendaEstimada: fluxo.rendaEstimada,
      rotuloTransferencias: 'Transferências — não contam como gasto',
      transferencias: fluxo.transferencias.map((item) => ({
        tipo: item.tipo,
        descricao: item.descricao,
        dePara: `${item.de} → ${item.para}`,
        valor: fmt.valor(item.centavos),
      })),
    },
    tabela: {
      titulo: `Pessoal x Empresa — ${nomeMes}`,
      colunas: ['Centro', 'Valor', '%'],
      linhas: [
        ['Pessoal', fmt.valor(ind.gastosPessoaisCentavos), fmt.percentual(pctPessoal)],
        ['Empresa (Doceria JM)', fmt.valor(ind.gastosEmpresaCentavos), fmt.percentual(pctEmpresa)],
      ],
    },
  };

  // --- Uso de limite ------------------------------------------------------------------------------
  const usos = usoDeLimitePorCartao({ dados, hojeISO })
    .filter((uso) => filtros.titular === 'todos' || uso.titular === filtros.titular);
  const cartaoPorId = new Map((Array.isArray(dados?.cartoes) ? dados.cartoes : []).map((cartao) => [String(cartao?.id), cartao]));
  const limites = {
    titulo: 'Uso de limite por cartão',
    referencias: [{ valor: 70, rotulo: 'Atenção (70%)' }, { valor: 90, rotulo: 'Crítico (90%)' }],
    itens: usos.map((uso) => ({
      cartaoId: uso.cartaoId,
      nome: uso.nome,
      banco: uso.banco,
      /** Cor oficial do banco (tokens da Fase 1) para o chip; o nome do cartão vai sempre junto. */
      corBanco: obterTokens(cartaoPorId.get(String(uso.cartaoId))).marca,
      percentual: Math.min(100, uso.percentual),
      percentualTexto: fmt.percentual(uso.percentual),
      faixa: uso.faixa,
      faixaTexto: TEXTO_FAIXA[uso.faixa],
      rotulo: `${uso.nome} · ${fmt.percentual(uso.percentual)}${uso.faixa === 'ok' ? '' : ` · ${TEXTO_FAIXA[uso.faixa]}`}`,
      tooltip: `${uso.nome}: ${fmt.valor(uso.bloqueadoCentavos)} de ${fmt.valor(uso.limiteCentavos)} (${fmt.percentual(uso.percentual)}); disponível ${fmt.valor(uso.disponivelCentavos)}`,
    })),
    semCartao: usos.length === 0,
    ariaLabel: usos.length
      ? `Gráfico de barras horizontais, uso de limite por cartão, com referências em 70% e 90%. ${usos.map((u) => `${u.nome}: ${fmt.percentual(u.percentual)}, ${TEXTO_FAIXA[u.faixa]}`).join('. ')}`
      : 'Nenhum cartão ativo.',
    tabela: {
      titulo: 'Uso de limite',
      colunas: ['Cartão', 'Bloqueado', 'Limite', 'Disponível', '% usado', 'Faixa'],
      linhas: usos.map((uso) => [uso.nome, fmt.valor(uso.bloqueadoCentavos), fmt.valor(uso.limiteCentavos), fmt.valor(uso.disponivelCentavos), fmt.percentual(uso.percentual), TEXTO_FAIXA[uso.faixa]]),
    },
  };

  // --- Parcelas comprometidas ---------------------------------------------------------------------
  const projecao = projecaoParcelas({ dados, hojeISO, meses: MESES_PROJECAO, filtros });
  const cartoesAtivos = (Array.isArray(dados?.cartoes) ? dados.cartoes : []).filter((cartao) => cartao && cartao.ativo !== false);
  const cartoesNaProjecao = cartoesAtivos.filter((cartao) => projecao.some((ponto) => ponto.porCartao[cartao.id]));
  const parcelas = {
    titulo: 'Parcelas comprometidas',
    semCartao: cartoesAtivos.length === 0,
    pontos: projecao.map((ponto) => ({
      mes: ponto.mes,
      rotulo: rotuloMesEixo(ponto.mes),
      pessoal: fromCentavos(ponto.pessoalCentavos),
      empresa: fromCentavos(ponto.empresaCentavos),
      tooltip: `${nomeDoMes(ponto.mes, true)}: Pessoal ${fmt.valor(ponto.pessoalCentavos)} · Empresa ${fmt.valor(ponto.empresaCentavos)} · Total ${fmt.valor(ponto.totalCentavos)}`,
    })),
    ariaLabel: `Gráfico de barras empilhadas, parcelas já compradas nos próximos ${MESES_PROJECAO} meses. ${projecao.map((p) => `${nomeDoMes(p.mes, true)}: ${fmt.valor(p.totalCentavos)}`).join('. ')}`,
    tabela: {
      titulo: 'Parcelas comprometidas por mês',
      colunas: ['Mês', 'Pessoal', 'Empresa', 'Total'],
      linhas: projecao.map((ponto) => [nomeDoMes(ponto.mes, true), fmt.valor(ponto.pessoalCentavos), fmt.valor(ponto.empresaCentavos), fmt.valor(ponto.totalCentavos)]),
    },
    tabelaPorCartao: {
      titulo: 'Parcelas comprometidas por cartão',
      colunas: ['Cartão', ...projecao.map((ponto) => rotuloMesEixo(ponto.mes))],
      linhas: cartoesNaProjecao.map((cartao) => [
        cartao.apelido || cartao.nome || 'Cartão',
        ...projecao.map((ponto) => fmt.valor(ponto.porCartao[cartao.id] || 0)),
      ]),
    },
  };

  // --- Qualidade dos dados ------------------------------------------------------------------------
  const q = qualidadeDosDados({ dados });
  const qualidade = {
    titulo: 'Qualidade dos dados',
    historicoTexto: q.historicoDesde ? `Histórico desde ${nomeDoMes(q.historicoDesde, true)}` : 'Ainda não há gastos registrados',
    mesesComRegistro: q.mesesComRegistro,
    avisos: q.avisos,
  };

  return {
    mes,
    rotuloMes: nomeMes,
    emAndamento,
    emAndamentoTexto: emAndamento ? 'mês em andamento' : '',
    filtros,
    // Decisão 2 (aprovada): saídas do caixa da Doceria não têm titular e só entram em "Todos".
    notaTitular: filtros.titular === 'todos' ? '' : 'Despesas do caixa da Doceria JM aparecem só em "Todos".',
    filtrosTexto:`${filtros.titular === 'todos' ? 'Todos' : filtros.titular} · ${ROTULO_FILTRO_CENTRO[filtros.centro] || 'Tudo'} · ${periodo} meses`,
    periodo,
    ocultarSaldos,
    kpis,
    evolucao,
    categorias,
    pessoalEmpresa,
    limites,
    parcelas,
    qualidade,
    formatar: { eixo: fmt.eixo, tooltip: fmt.tooltip },
  };
};
