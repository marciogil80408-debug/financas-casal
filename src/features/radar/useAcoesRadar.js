// Ações da aba Radar B3 (movidas de App.jsx sem mudar lógica).
export default function useAcoesRadar({ setAtivos, adicionarExtratoRenda }) {
  const salvarAtivoRadar = (ativo) => {
    const ticker = String(ativo?.ticker || '').trim().toUpperCase();
    const tipo = ['fiis', 'acoes', 'exterior'].includes(ativo?.tipo) ? ativo.tipo : 'fiis';
    const preco = Math.max(0, Number(ativo?.preco ?? ativo?.precoAtual) || 0);
    if (!ticker || preco <= 0) return false;
    setAtivos((prev) => {
      const salvo = { ...ativo, ticker, tipo, setor: String(ativo.setor || 'Outros'), preco, precoAtual: preco, teto: Math.max(0, Number(ativo.teto) || 0), dyAnual: Math.max(0, Number(ativo.dyAnual) || 0), vp: Math.max(0, Number(ativo.vp) || 0), cotas: Math.max(0, Number(ativo.cotas) || 0), pm: Math.max(0, Number(ativo.pm) || 0) };
      return prev.some((item) => item.ticker === ticker) ? prev.map((item) => item.ticker === ticker ? { ...item, ...salvo } : item) : [...prev, salvo];
    });
    return true;
  };

  const registrarProventoRadar = (registro) => adicionarExtratoRenda({ ...registro, tipo: 'dividendo', categoria: 'Investimentos' });

  const executarComprasRadar = (compras) => {
    const validas = (Array.isArray(compras) ? compras : []).filter((item) => Number(item.cotasComprar) > 0 && Number(item.precoAtual) > 0);
    if (!validas.length) return false;
    setAtivos((prev) => prev.map((ativo) => {
      const compra = validas.find((item) => item.ticker === ativo.ticker);
      if (!compra) return ativo;
      const cotas = Number(compra.cotasComprar) || 0;
      const novasCotas = (Number(ativo.cotas) || 0) + cotas;
      const pm = ((Number(ativo.cotas) || 0) * (Number(ativo.pm) || 0) + cotas * Number(compra.precoAtual)) / novasCotas;
      return { ...ativo, cotas: novasCotas, pm: Number(pm.toFixed(2)) };
    }));
    const total = validas.reduce((soma, item) => soma + Number(item.totalGasto || 0), 0);
    adicionarExtratoRenda({ tipo: 'aporte', origem: 'Radar B3', valor: total, observacao: `Compras: ${validas.map((item) => `${item.ticker} (${item.cotasComprar})`).join(', ')}` });
    return true;
  };

  return { salvarAtivoRadar, registrarProventoRadar, executarComprasRadar };
}
