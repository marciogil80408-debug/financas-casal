// Conteúdo do tooltip dos gráficos do painel: mostra o texto pronto (e já mascarado) do view-model.
export default function TooltipTexto({ active, payload }) {
  const texto = active && Array.isArray(payload) ? payload[0]?.payload?.tooltip : null;
  if (!texto) return null;
  return (
    <div className="max-w-64 rounded-lg border border-slate-700 bg-slate-950/95 px-3 py-2 text-xs text-slate-100 shadow-lg">
      {texto}
    </div>
  );
}
