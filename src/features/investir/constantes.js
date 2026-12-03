// Constantes da carteira de investimentos (movidas de App.jsx sem mudar valores).

// Taxa real anual (% a.a.) usada no Simulador Renda Futura.
export const TAXA_REAL_SIMULADOR = 6.8;

export const CLASSES_INVESTIMENTO = ['tesouro', 'fiis', 'acoes', 'exterior', 'cripto'];
export const CORES_CLASSES_INVESTIMENTO = {
  tesouro: '#10B981',
  fiis: '#34D399',
  acoes: '#EAB308',
  exterior: '#38BDF8',
  cripto: '#A78BFA',
};
export const NOMES_CLASSES_INVESTIMENTO = {
  tesouro: 'Tesouro / Reserva de Oportunidade',
  fiis: 'FIIs (B3)',
  acoes: 'Ações (B3)',
  exterior: 'Exterior (ETFs + Stocks)',
  cripto: 'Criptomoedas (Inter)',
};

// Versão antiga do cálculo de nível (já estava comentada no App.jsx; mantida como referência).
/* const calcularNivelRiquezaAppLegacy = (valorPatrimonio) => {
  const patrimonio = Math.max(0, Number(valorPatrimonio) || 0);
  const nivel = patrimonio >= 35000 ? 4 : patrimonio >= 20000 ? 3 : patrimonio >= 10000 ? 2 : 1;
  const inicio = [0, 0, 10000, 20000, 35000][nivel];
  const proximo = [10000, 10000, 20000, 35000, 1000000][nivel];
  return {
    ...calcularNivelRiquezaBase(patrimonio),
    nivel,
    nome: ['Construção', 'Construção', 'Aceleração', 'Expansão', 'Liberdade'][nivel],
    marco: `Patrimônio pessoal a partir de ${formatBRL(inicio)}`,
    proximoDesbloqueio: nivel < 4 ? `Nível ${nivel + 1} em ${formatBRL(proximo)}` : 'Rumo a R$ 1 Milhão',
    metaProxima: proximo,
    faltante: Math.max(0, proximo - patrimonio),
    percentualProgresso: nivel === 4 ? Math.min(100, patrimonio / proximo * 100) : Math.min(100, (patrimonio - inicio) / Math.max(1, proximo - inicio) * 100),
  };
}; */
