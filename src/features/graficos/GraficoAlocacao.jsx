// Pizza "Alocação do Aporte Mensal" (movida de InvestirTab sem mudar lógica). Carregada sob demanda.
import { Cell, Pie, PieChart, ResponsiveContainer } from 'recharts';

export default function GraficoAlocacao({ alocacaoData }) {
  return (
    <ResponsiveContainer width={144} height={144}>
      <PieChart>
        <Pie data={alocacaoData} dataKey="value" innerRadius={38} outerRadius={60} paddingAngle={3} isAnimationActive={false}>
          {alocacaoData.map((item, index) => (
            <Cell key={index} fill={item.color} />
          ))}
        </Pie>
      </PieChart>
    </ResponsiveContainer>
  );
}
