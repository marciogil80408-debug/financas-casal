// Parcelas comprometidas nos próximos 6 meses: colunas empilhadas Pessoal + Empresa, listradas
// (futuro = comprometido). Recebe `parcelas` e `formatar` do view-model.
import { useId } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CORES_PAINEL, animacaoPermitida } from './cores';
import PadraoListrado from './PadraoListrado';
import TooltipTexto from './TooltipTexto';

export default function GraficoProjecaoParcelas({ parcelas, formatar }) {
  const base = useId().replace(/:/g, '');
  const idPessoal = `${base}-proj-pessoal`;
  const idEmpresa = `${base}-proj-empresa`;
  const animar = animacaoPermitida();
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={parcelas.pontos} margin={{ top: 8, right: 4, bottom: 4, left: 0 }} barCategoryGap="25%">
        <defs>
          <PadraoListrado id={idPessoal} cor={CORES_PAINEL.pessoal} />
          <PadraoListrado id={idEmpresa} cor={CORES_PAINEL.empresa} />
        </defs>
        <CartesianGrid stroke={CORES_PAINEL.grade} vertical={false} />
        <XAxis dataKey="rotulo" interval={0} tickLine={false} axisLine={{ stroke: CORES_PAINEL.grade }} tick={{ fill: CORES_PAINEL.eixo, fontSize: 10 }} />
        <YAxis width={58} tickLine={false} axisLine={false} tick={{ fill: CORES_PAINEL.eixo, fontSize: 10 }} tickFormatter={formatar.eixo} />
        <Tooltip content={TooltipTexto} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
        <Bar dataKey="pessoal" name="Pessoal" stackId="parcelas" fill={`url(#${idPessoal})`} maxBarSize={24} stroke={CORES_PAINEL.superficie} strokeWidth={1} isAnimationActive={animar} />
        <Bar dataKey="empresa" name="Empresa" stackId="parcelas" fill={`url(#${idEmpresa})`} maxBarSize={24} radius={[4, 4, 0, 0]} stroke={CORES_PAINEL.superficie} strokeWidth={1} isAnimationActive={animar} />
      </BarChart>
    </ResponsiveContainer>
  );
}
