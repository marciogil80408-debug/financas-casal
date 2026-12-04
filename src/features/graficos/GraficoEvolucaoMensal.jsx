// Evolução mensal de gastos: barras empilhadas Pessoal + Empresa por mês de vencimento.
// Meses futuros (comprometido) usam a mesma cor da série com padrão listrado. Não calcula nada:
// recebe `evolucao` e `formatar` do view-model (já mascarados).
import { useId } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CORES_PAINEL, animacaoPermitida } from './cores';
import PadraoListrado from './PadraoListrado';
import TooltipTexto from './TooltipTexto';

function TickMes({ x, y, payload, pontos }) {
  const ponto = pontos.find((item) => item.rotulo === payload?.value);
  return (
    <g transform={`translate(${x},${y})`}>
      <text dy={12} textAnchor="middle" fill={CORES_PAINEL.eixo} fontSize={10}>{payload?.value}</text>
      {ponto?.marcaEixo && <text dy={24} textAnchor="middle" fill={CORES_PAINEL.eixo} fontSize={10}>{ponto.marcaEixo}</text>}
    </g>
  );
}

export default function GraficoEvolucaoMensal({ evolucao, formatar }) {
  const base = useId().replace(/:/g, '');
  const idPessoal = `${base}-listra-pessoal`;
  const idEmpresa = `${base}-listra-empresa`;
  const animar = animacaoPermitida();
  const pontos = evolucao.pontos;
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={pontos} margin={{ top: 8, right: 4, bottom: 4, left: 0 }} barCategoryGap="20%">
        <defs>
          <PadraoListrado id={idPessoal} cor={CORES_PAINEL.pessoal} />
          <PadraoListrado id={idEmpresa} cor={CORES_PAINEL.empresa} />
        </defs>
        <CartesianGrid stroke={CORES_PAINEL.grade} vertical={false} />
        <XAxis dataKey="rotulo" interval={0} height={32} tickLine={false} axisLine={{ stroke: CORES_PAINEL.grade }} tick={<TickMes pontos={pontos} />} />
        <YAxis width={58} tickLine={false} axisLine={false} tick={{ fill: CORES_PAINEL.eixo, fontSize: 10 }} tickFormatter={formatar.eixo} />
        <Tooltip content={TooltipTexto} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
        <Bar dataKey="pessoal" name="Pessoal" stackId="gastos" maxBarSize={24} stroke={CORES_PAINEL.superficie} strokeWidth={1} isAnimationActive={animar}>
          {pontos.map((ponto) => <Cell key={ponto.mes} fill={ponto.futuro ? `url(#${idPessoal})` : CORES_PAINEL.pessoal} />)}
        </Bar>
        <Bar dataKey="empresa" name="Empresa" stackId="gastos" maxBarSize={24} radius={[4, 4, 0, 0]} stroke={CORES_PAINEL.superficie} strokeWidth={1} isAnimationActive={animar}>
          {pontos.map((ponto) => <Cell key={ponto.mes} fill={ponto.futuro ? `url(#${idEmpresa})` : CORES_PAINEL.empresa} />)}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
