// Gastos por categoria: barras horizontais ordenadas, uma cor só, rótulo direto (categoria + valor + %)
// e um traço vertical claro no valor do mês anterior. Não calcula nada: recebe `categorias` do view-model.
// Com menos de 2 meses de histórico (categorias.suficiente = false) o comparativo some: só o mês escolhido.
import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CORES_PAINEL, animacaoPermitida } from './cores';
import TooltipTexto from './TooltipTexto';

const ESPESSURA = 10;

/** Marcador do mês anterior: só um traço vertical na ponta da barra "anterior" (a barra não é pintada). */
function TracoMesAnterior({ x, y, width, height, payload }) {
  if (!payload?.anterior) return null;
  const xFinal = x + width;
  return <line x1={xFinal} x2={xFinal} y1={y - 3} y2={y + height + 3} stroke={CORES_PAINEL.mesAnterior} strokeWidth={2} strokeLinecap="round" />;
}

export default function GraficoCategorias({ categorias }) {
  const animar = animacaoPermitida();
  const itens = categorias.itens;
  const comparar = categorias.suficiente !== false;
  const rotuloDe = (indice) => {
    const item = itens[indice];
    if (!item) return '';
    return comparar ? `${item.rotulo} · ${item.comparativoTexto}` : item.rotulo;
  };
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={itens} layout="vertical" margin={{ top: 14, right: 12, bottom: 0, left: 0 }} barGap={-ESPESSURA} barCategoryGap="45%">
        <XAxis type="number" hide domain={[0, (maximo) => (maximo > 0 ? maximo * 1.05 : 1)]} />
        <YAxis type="category" dataKey="categoria" hide />
        <Tooltip content={TooltipTexto} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
        <Bar dataKey="valor" name="Mês escolhido" fill={CORES_PAINEL.categoria} barSize={ESPESSURA} radius={[0, 4, 4, 0]} isAnimationActive={animar}>
          <LabelList
            dataKey="categoria"
            content={({ x, y, index }) => (
              <text x={x} y={y - 5} fill={CORES_PAINEL.texto} fontSize={10.5}>{rotuloDe(index)}</text>
            )}
          />
        </Bar>
        {comparar && <Bar dataKey="anterior" name="Mês anterior" barSize={ESPESSURA} shape={TracoMesAnterior} isAnimationActive={false} />}
      </BarChart>
    </ResponsiveContainer>
  );
}
