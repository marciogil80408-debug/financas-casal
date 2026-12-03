// Gráfico do Simulador Renda Futura (movido de InvestirTab sem mudar lógica). Carregado sob demanda.
import { useMemo } from 'react';
import {
  Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import { formatBRL as formatBRLOriginal } from '../../utils/simulacao';

const SimulacaoTooltip = ({ active, payload, mensal = false, ocultarSaldos = true }) => {
  if (!active || !payload?.length) return null;

  const { ano, patrimonio, totalAportado, jurosAcumulados } = payload[0].payload;
  const mostrar = (valor) => ocultarSaldos ? 'R$ •••••' : formatBRLOriginal(valor);
  const itens = [
    { nome: 'Patrimônio Total', valor: patrimonio, cor: 'bg-emerald-400' },
    { nome: 'Total Aportado', valor: totalAportado, cor: 'bg-amber-400' },
    { nome: 'Juros Acumulados', valor: jurosAcumulados, cor: 'bg-sky-400' },
  ];

  return (
    <div className="min-w-52 rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-xl">
      <p className="mb-2 text-xs font-semibold text-slate-300">{mensal ? (ano === 0 ? 'Inicial' : `Mês ${ano}`) : `Ano ${ano}`}</p>
      <div className="space-y-1.5">
        {itens.map((item) => (
          <div key={item.nome} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-2 text-slate-400">
              <span className={`h-2 w-2 rounded-full ${item.cor}`} />
              {item.nome}
            </span>
            <span className="font-semibold text-white">{mostrar(item.valor)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function SimulacaoChart({ serieAnual, mensal = false, ocultarSaldos = true }) {
  const serieSegura = useMemo(
    () => Array.isArray(serieAnual) ? serieAnual.filter((ponto) => ponto && typeof ponto === 'object') : [],
    [serieAnual]
  );
  const anoFinal = Number(serieSegura[serieSegura.length - 1]?.ano) || 0;

  return (
    <ResponsiveContainer width="100%" height={280} minWidth={0} debounce={80}>
      <AreaChart data={serieSegura} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
        <defs>
          <linearGradient id="corPatrimonio" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#10B981" stopOpacity={0.45} />
            <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
        <XAxis
          dataKey="ano"
          type="number"
          domain={[0, anoFinal]}
          ticks={serieSegura.map((ponto) => Number(ponto.ano) || 0)}
          tickFormatter={(ano) => mensal ? (ano === 0 ? 'Inicial' : `M${ano}`) : `${ano}a`}
          interval="preserveStartEnd"
          minTickGap={16}
          stroke="#64748b"
          fontSize={11}
          tickMargin={8}
        />
        <YAxis
          domain={[0, (maximo) => Math.max(maximo * 1.15, 1)]}
          stroke="#64748b"
          fontSize={11}
          tickFormatter={(valor) => `R$${Math.round(valor / 1000)}k`}
          width={52}
        />
        <Tooltip content={<SimulacaoTooltip mensal={mensal} ocultarSaldos={ocultarSaldos} />} />
        <Legend
          align="right"
          verticalAlign="top"
          height={32}
          iconType="circle"
          wrapperStyle={{ fontSize: '11px' }}
        />
        <Area
          type="monotone"
          dataKey="patrimonio"
          name="Com Juros Compostos + Reinvestimento"
          stroke="#10B981"
          strokeWidth={3}
          fill="url(#corPatrimonio)"
          activeDot={{ r: 4, strokeWidth: 0 }}
          isAnimationActive={false}
        />
        <Area
          type="monotone"
          dataKey="totalAportado"
          name="Total Aportado (Do Bolso)"
          stroke="#EAB308"
          strokeWidth={2}
          fill="transparent"
          strokeDasharray="6 5"
          activeDot={{ r: 3, strokeWidth: 0 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
