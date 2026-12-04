// Alternativa em tabela para cada gráfico (sem Recharts). Recebe { titulo, colunas, linhas } do view-model.
export default function TabelaAcessivel({ tabela }) {
  if (!tabela) return null;
  return (
    <div className="mt-3 overflow-x-auto rounded-xl border border-slate-800">
      <table className="w-full min-w-max text-left text-xs text-slate-300">
        <caption className="px-3 py-2 text-left text-xs font-semibold text-slate-200">{tabela.titulo}</caption>
        <thead className="bg-slate-900 text-slate-400">
          <tr>
            {tabela.colunas.map((coluna) => <th key={coluna} scope="col" className="px-3 py-2 font-semibold">{coluna}</th>)}
          </tr>
        </thead>
        <tbody>
          {tabela.linhas.length === 0 && (
            <tr><td colSpan={tabela.colunas.length} className="px-3 py-2 text-slate-400">Sem dados.</td></tr>
          )}
          {tabela.linhas.map((linha, indice) => (
            <tr key={`${linha[0]}-${indice}`} className="border-t border-slate-800">
              {linha.map((celula, coluna) => (
                coluna === 0
                  ? <th key={coluna} scope="row" className="px-3 py-2 font-medium text-slate-200">{celula}</th>
                  : <td key={coluna} className="px-3 py-2 tabular-nums">{celula}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
