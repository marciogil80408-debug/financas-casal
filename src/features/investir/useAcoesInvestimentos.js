// Ações da aba Investir e do extrato de rendas (movidas de App.jsx sem mudar lógica).
import { arredondarBRL, obterMetasAlocacaoNivel } from '../../utils/simulacao';
import { dataAtualISO, dataIsoValida } from '../../data/normalizarDados';
import { CLASSES_INVESTIMENTO } from './constantes';

export default function useAcoesInvestimentos({
  ativos, setDados, setAtivos, setAporteDoDia, setAporteSimulador,
  classesAtivas, nivelRiqueza, modoLivreInvestimentos, modoOportunidadeExtrema,
}) {
  const salvarAportePadrao = (valor) => {
    const aporte = Number(valor);
    if (!Number.isFinite(aporte) || aporte < 0) return false;
    setAporteDoDia(aporte);
    setAporteSimulador(aporte);
    setDados((prev) => ({ ...prev, aporteMensalBase: aporte }));
    return true;
  };

  const salvarMetasAlocacao = (metas) => {
    const valores = classesAtivas.map((classe) => Number(metas?.[classe]));
    if (
      valores.some((valor) => !Number.isFinite(valor) || valor < 0 || valor > 100) ||
      Math.round(valores.reduce((total, valor) => total + valor, 0) * 100) !== 10000
    ) return false;
    const metasSalvas = Object.fromEntries(CLASSES_INVESTIMENTO.map((classe) => [
      classe,
      classesAtivas.includes(classe) ? Number(metas[classe]) : 0,
    ]));
    setDados((prev) => ({
      ...prev,
      metasAlocacao: metasSalvas,
      metasAlocacaoCustomizadas: true,
      metasAlocacaoClasses: [...classesAtivas],
    }));
    return true;
  };

  const registrarComprasRebalanceamento = (plano) => {
    const compras = (Array.isArray(plano?.compras) ? plano.compras : [])
      .filter((compra) => (
        Number.isInteger(Number(compra.quantidade)) &&
        Number(compra.quantidade) > 0 &&
        Number.isFinite(Number(compra.preco)) &&
        Number(compra.preco) > 0 &&
        ativos.some((ativo) => (
          ativo.ticker === compra.ticker && ['fiis', 'acoes', 'exterior'].includes(ativo.tipo)
        ))
      ));
    const valorPlanoSeguro = (valor) => (
      Number.isFinite(Number(valor)) && Number(valor) >= 0 ? Number(valor) : 0
    );
    const valorTesouro = valorPlanoSeguro(plano?.tesouro);
    const exteriorDesbloqueado = modoLivreInvestimentos || modoOportunidadeExtrema || nivelRiqueza.nivel >= 3;
    const criptoDesbloqueado = modoLivreInvestimentos || modoOportunidadeExtrema || nivelRiqueza.nivel >= 4;
    const valorExterior = exteriorDesbloqueado ? valorPlanoSeguro(plano?.exterior) : 0;
    const valorCripto = criptoDesbloqueado ? valorPlanoSeguro(plano?.cripto) : 0;
    if (valorTesouro > 0 || valorExterior > 0 || valorCripto > 0) {
      setDados((prev) => ({
        ...prev,
        tesouroSaldo: arredondarBRL((Number(prev.tesouroSaldo) || 0) + valorTesouro),
        exteriorSaldo: arredondarBRL((Number(prev.exteriorSaldo) || 0) + valorExterior),
        criptoSaldo: arredondarBRL((Number(prev.criptoSaldo) || 0) + valorCripto),
      }));
    }

    if (compras.length > 0) {
      setAtivos((prev) => prev.map((ativo) => {
        const compra = compras.find((item) => item.ticker === ativo.ticker);
        if (!compra) return ativo;
        const cotasAtuais = Number(ativo.cotas) || 0;
        const pmAtual = Number(ativo.pm) || 0;
        const novasCotas = cotasAtuais + Number(compra.quantidade);
        const novoPM = (
          cotasAtuais * pmAtual + Number(compra.quantidade) * Number(compra.preco)
        ) / novasCotas;
        return {
          ...ativo,
          cotas: arredondarBRL(novasCotas),
          pm: arredondarBRL(novoPM),
        };
      }));
    }
    const totalAporte = arredondarBRL(valorTesouro + valorExterior + valorCripto + compras.reduce((total, compra) => total + Number(compra.quantidade) * Number(compra.preco), 0));
    if (totalAporte > 0) adicionarExtratoRenda({ tipo: 'aporte', origem: 'Rebalanceamento de carteira', valor: totalAporte });
  };

  const atualizarSaldoPilar = (campo, valor) => {
    const saldo = Number(valor);
    if (!Number.isFinite(saldo) || saldo < 0) return false;
    const classe = campo === 'exteriorSaldo' ? 'exterior' : 'cripto';
    const desbloqueado = modoLivreInvestimentos || modoOportunidadeExtrema ||
      (classe === 'exterior' && nivelRiqueza.nivel >= 3) ||
      (classe === 'cripto' && nivelRiqueza.nivel >= 4);
    if (!desbloqueado) return false;
    setDados((prev) => ({ ...prev, [campo]: saldo }));
    return true;
  };

  const atualizarTaxaEconomica = (campo, valor) => {
    const taxa = Number(valor);
    if (!Number.isFinite(taxa) || taxa < 0) return false;
    if (!['selicAtual', 'ipca12m'].includes(campo)) return false;
    setDados((prev) => ({ ...prev, [campo]: taxa }));
    return true;
  };

  const atualizarModoLivreInvestimentos = (ativo) => {
    setDados((prev) => ({ ...prev, modoLivreInvestimentos: ativo === true }));
  };

  const atualizarModoOportunidadeExtrema = (ativo) => {
    setDados((prev) => ({ ...prev, modoOportunidadeExtrema: ativo === true }));
  };

  const sincronizarMetasNivel = () => {
    const metas = obterMetasAlocacaoNivel(nivelRiqueza.nivel);
    const classes = Object.keys(metas).filter((classe) => nivelRiqueza.nivel >= ({ tesouro: 1, fiis: 1, acoes: 2, exterior: 3, cripto: 4 }[classe]));
    setDados((prev) => ({
      ...prev,
      ...(JSON.stringify(prev.metasAlocacao) === JSON.stringify(metas) &&
        prev.metasAlocacaoCustomizadas === false &&
        JSON.stringify(prev.metasAlocacaoClasses) === JSON.stringify(classes)
        ? {}
        : { metasAlocacao: { ...metas }, metasAlocacaoCustomizadas: false, metasAlocacaoClasses: classes }),
    }));
  };

  const salvarCriptos = (criptos) => {
    if (!Array.isArray(criptos)) return false;
    setDados((prev) => JSON.stringify(prev.criptos || []) === JSON.stringify(criptos)
      ? prev
      : { ...prev, criptos });
    return true;
  };

  const atualizarCotacoesCripto = (cotacoes) => {
    if (!cotacoes || typeof cotacoes !== 'object') return;
    setDados((prev) => {
      const criptosAtualizados = (prev.criptos || []).map((cripto) => ({
        ...cripto,
        precoAtual: Number(cotacoes[{ BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', XRP: 'ripple', ADA: 'cardano', BNB: 'binancecoin', DOGE: 'dogecoin', USDT: 'tether' }[cripto.ticker] || cripto.id]?.brl) || cripto.precoAtual,
      }));
      return JSON.stringify(prev.criptos || []) === JSON.stringify(criptosAtualizados)
        ? prev
        : { ...prev, criptos: criptosAtualizados };
    });
  };

  const adicionarExtratoRenda = (registro) => {
    const valor = Number(registro?.valor);
    if (!registro || !Number.isFinite(valor) || valor <= 0) return false;
    setDados((prev) => ({
      ...prev,
      extratoRendas: [{
        id: registro.id ?? `extrato-${Date.now()}`,
        data: dataIsoValida(registro.data) ? registro.data : dataAtualISO(),
        tipo: ['aporte', 'retirada', 'rendimento', 'dividendo'].includes(registro.tipo) ? registro.tipo : 'aporte',
        origem: registro.origem || 'Carteira',
        categoria: registro.categoria || 'Investimentos',
        valor,
        observacao: registro.observacao || '',
      }, ...(prev.extratoRendas || [])],
    }));
    return true;
  };

  const removerExtratoRenda = (id) => setDados((prev) => ({
    ...prev,
    extratoRendas: (prev.extratoRendas || []).filter((item) => item.id !== id),
  }));

  return {
    salvarAportePadrao,
    salvarMetasAlocacao,
    registrarComprasRebalanceamento,
    atualizarSaldoPilar,
    atualizarTaxaEconomica,
    atualizarModoLivreInvestimentos,
    atualizarModoOportunidadeExtrema,
    sincronizarMetasNivel,
    salvarCriptos,
    atualizarCotacoesCripto,
    adicionarExtratoRenda,
    removerExtratoRenda,
  };
}
