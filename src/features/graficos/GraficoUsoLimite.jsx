// Uso de limite por cartão: barras horizontais (0–100%) na cor da faixa, com chip da cor oficial do banco
// no rótulo e linhas de referência em 70% (Atenção) e 90% (Crítico). Recebe `limites` do view-model.
import { Bar, BarChart, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { COR_FAIXA, CORES_PAINEL, animacaoPermitida } from './cores';
import TooltipTexto from './TooltipTexto';

export default function GraficoUsoLimite({ limites }) {
  const animar = animacaoPermitida();
  const itens = limites.itens;
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={itens} layout="vertical" margin={{ top: 22, right: 12, bottom: 4, left: 0 }} barCategoryGap="45%">
        <XAxis type="number" domain={[0, 100]} ticks={[0, 70, 90, 100]} tickFormatter={(valor) => `${valor}%`} tick={{ fill: CORES_PAINEL.eixo, fontSize: 10 }} tickLine={false} axisLine={{ stroke: CORES_PAINEL.grade }} />
        <YAxis type="category" dataKey="nome" hide />
        <Tooltip content={TooltipTexto} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
        {limites.referencias.map((referencia) => (
          <ReferenceLine
            key={referencia.valor}
            x={referencia.valor}
            stroke={referencia.valor >= 90 ? CORES_PAINEL.critico : CORES_PAINEL.atencao}
            strokeDasharray="4 3"
            label={{ value: referencia.rotulo, position: 'top', fill: CORES_PAINEL.eixo, fontSize: 10 }}
          />
        ))}
        <Bar dataKey="percentual" name="Uso do limite" barSize={12} radius={[0, 4, 4, 0]} background={{ fill: CORES_PAINEL.grade, radius: 4 }} isAnimationActive={animar}>
          {itens.map((item) => <Cell key={item.cartaoId} fill={COR_FAIXA[item.faixa]} />)}
          <LabelList
            dataKey="nome"
            content={({ x, y, index }) => {
              const item = itens[index];
              if (!item) return null;
              return (
                <g>
                  <rect x={x} y={y - 13} width={10} height={10} rx={2} fill={item.corBanco} stroke={CORES_PAINEL.eixo} strokeWidth={0.5} />
                  <text x={x + 14} y={y - 4} fill={CORES_PAINEL.texto} fontSize={10.5}>{item.rotulo}</text>
                </g>
              );
            }}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
