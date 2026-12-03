// Gráfico "Evolução" do extrato de rendas (movido de InvestirTab sem mudar lógica). Carregado sob demanda.
// `formatBRL` é o formatador da InvestirTab (já respeita o olho de privacidade).
import {
  Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';

export default function GraficoEvolucao({ graficoEvolucao, graficoSaldoModo, ocultarSaldos, formatBRL }) {
  return (
    <ResponsiveContainer width="100%" height={256} minWidth={0}>
      <AreaChart data={graficoEvolucao}>
        <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
        <XAxis dataKey="nome" stroke="#64748b" fontSize={10} />
        <YAxis stroke="#64748b" fontSize={10} tickFormatter={(valor) => ocultarSaldos ? '•••' : Math.abs(Number(valor)) < 1000 ? `R$ ${Math.round(Number(valor))}` : `R$ ${(Number(valor) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}k`} />
        <Tooltip formatter={(valor) => ocultarSaldos ? 'R$ •••••' : formatBRL(valor)} />
        <Legend />
        <Area type="monotone" dataKey="patrimonio" name={graficoSaldoModo === 'carteira' ? 'Saldo Total (c/ Carteira)' : 'Evolução dos Lançamentos'} stroke="#10B981" strokeWidth={2.5} fill="#10B981" fillOpacity={0.18} isAnimationActive={false} />
        <Area type="monotone" dataKey="aportado" name="Aportado (Do Bolso)" stroke="#EAB308" fill="transparent" isAnimationActive={false} />
        <Area type="monotone" dataKey="ganhos" name="Rendimentos + Crescimento" stroke="#38BDF8" fill="#38BDF8" fillOpacity={0.15} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
