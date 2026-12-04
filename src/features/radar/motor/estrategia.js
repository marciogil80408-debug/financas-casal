// Checklist "já tenho / falta ter", alocação x meta do nível e prioridade do mês. Puro.
// A meta por classe NÃO é recalculada aqui: vem de rebalanceamento.classes (useCarteira), a mesma fonte
// da tela Investir (metas do nível via obterMetasAlocacaoNivel ou as metas personalizadas válidas).

export const NOMES_CURTOS_CLASSE = { tesouro: 'Tesouro', fiis: 'FIIs', acoes: 'Ações', exterior: 'Exterior', cripto: 'Cripto' };
/** Abaixo disto (em p.p.) a classe conta como "abaixo da meta". */
export const TOLERANCIA_PP = 0.05;

const formatarDecimal = (valor, minimo, maximo) => Number(valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: minimo, maximumFractionDigits: maximo });
export const formatarMargem = (fracao) => `${formatarDecimal(Math.abs(fracao) * 100, 1, 1)}%`;
export const formatarPP = (pp) => `${formatarDecimal(Math.abs(pp), 0, 1)} p.p.`;
export const formatarPercentual = (valor) => `${formatarDecimal(valor, 1, 1)}%`;

/**
 * @param {{ tickersDoMes: string[], ativos: object[] }} entrada
 * @returns {{ jaTenho: Array<{ticker, ativo}>, faltaTer: Array<{ticker, ativo, naCarteira: boolean}> }}
 */
export const checklistDaEstrategia = ({ tickersDoMes = [], ativos = [] } = {}) => {
  const porTicker = new Map((Array.isArray(ativos) ? ativos : []).map((ativo) => [String(ativo?.ticker || '').toUpperCase(), ativo]));
  const jaTenho = [];
  const faltaTer = [];
  for (const ticker of [...new Set(tickersDoMes)]) {
    const ativo = porTicker.get(ticker) || null;
    if (ativo && Number(ativo.cotas) > 0) jaTenho.push({ ticker, ativo });
    else faltaTer.push({ ticker, ativo, naCarteira: Boolean(ativo) });
  }
  return { jaTenho, faltaTer };
};

/**
 * Alocação atual x meta por classe, a partir de rebalanceamento.classes da tela Investir.
 * @param {{ classes: Array<{ id, metaPercentual, percentualAtual, valorAtual, ativa }> }} entrada
 */
export const alocacaoVsMeta = ({ classes = [] } = {}) => {
  const linhas = (Array.isArray(classes) ? classes : [])
    .filter((classe) => classe && classe.ativa !== false)
    .map((classe) => {
      const atual = Number(classe.percentualAtual) || 0;
      const meta = Number(classe.metaPercentual) || 0;
      const diferencaPP = atual - meta;
      return {
        id: classe.id,
        nome: NOMES_CURTOS_CLASSE[classe.id] || String(classe.nome || classe.id),
        atual,
        meta,
        diferencaPP,
        valorAtual: Number(classe.valorAtual) || 0,
        abaixoDaMeta: meta > 0 && diferencaPP < -TOLERANCIA_PP,
      };
    });
  const candidatas = linhas.filter((linha) => linha.abaixoDaMeta);
  const proximaClasse = candidatas.reduce((pior, linha) => (!pior || linha.diferencaPP < pior.diferencaPP ? linha : pior), null);
  return { classes: linhas, proximaClasse };
};

const GRUPO = { abaixoClasseAbaixo: 0, abaixo: 1, perto: 2, acima: 3, semTeto: 4, semPreco: 5 };

const motivoDe = (item, classe) => {
  if (item.rotulo === 'abaixo_do_teto') {
    const base = `Abaixo do seu teto em ${formatarMargem(item.margem)}`;
    return classe?.abaixoDaMeta ? `${base} · classe ${classe.nome} ${formatarPP(classe.diferencaPP)} abaixo da sua meta` : base;
  }
  if (item.rotulo === 'perto_do_teto') return `Perto do seu teto (margem de ${formatarMargem(item.margem)})`;
  if (item.rotulo === 'acima_do_teto') return `Acima do seu teto em ${formatarMargem(item.margem)}`;
  if (item.rotulo === 'sem_teto') return 'Defina seu preço-teto para avaliar pela sua regra';
  return 'Sem cotação disponível para avaliar';
};

/**
 * Ordena: abaixo do teto em classe abaixo da meta -> abaixo do teto -> perto do teto ->
 * acima do teto -> sem teto -> sem preço. Dentro de abaixo/perto, maior margem primeiro;
 * empate mantém a ordem de entrada (sort estável).
 * @param {{ avaliacoes: Array<object & { classe?: string }>, alocacao?: ReturnType<typeof alocacaoVsMeta> }} entrada
 */
export const prioridadeDoMes = ({ avaliacoes = [], alocacao = { classes: [] } } = {}) => {
  const classes = new Map((alocacao?.classes || []).map((classe) => [classe.id, classe]));
  return (Array.isArray(avaliacoes) ? avaliacoes : [])
    .map((item, indice) => {
      const classe = classes.get(item.classe) || null;
      let grupo = GRUPO.semPreco;
      if (item.rotulo === 'abaixo_do_teto') grupo = classe?.abaixoDaMeta ? GRUPO.abaixoClasseAbaixo : GRUPO.abaixo;
      else if (item.rotulo === 'perto_do_teto') grupo = GRUPO.perto;
      else if (item.rotulo === 'acima_do_teto') grupo = GRUPO.acima;
      else if (item.rotulo === 'sem_teto') grupo = GRUPO.semTeto;
      return { ...item, grupo, indice, motivo: motivoDe(item, classe) };
    })
    .sort((a, b) => {
      if (a.grupo !== b.grupo) return a.grupo - b.grupo;
      if (a.grupo <= GRUPO.perto) return (b.margem ?? 0) - (a.margem ?? 0);
      return 0;
    })
    .map((item, posicao) => ({ ...item, posicao: posicao + 1 }));
};
