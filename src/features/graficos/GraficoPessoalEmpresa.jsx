// Pessoal x Empresa: uma barra 100% empilhada do mês. Recebe `pessoalEmpresa` do view-model.
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { CORES_PAINEL, animacaoPermitida } from './cores';

export default function GraficoPessoalEmpresa({ pessoalEmpresa }) {
  const animar = animacaoPermitida();
  const dados = [{ nome: 'mês', pessoal: pessoalEmpresa.barra.pessoal, empresa: pessoalEmpresa.barra.empresa }];
  const vazio = pessoalEmpresa.barra.pessoal === 0 && pessoalEmpresa.barra.empresa === 0;
  return (
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={vazio ? [{ nome: 'mês', vazio: 100 }] : dados} layout="vertical" margin={{ top: 20, right: 0, bottom: 20, left: 0 }}>
        <XAxis type="number" hide domain={[0, 100]} />
        <YAxis type="category" dataKey="nome" hide />
        {vazio
          ? <Bar dataKey="vazio" fill={CORES_PAINEL.grade} barSize={24} radius={4} isAnimationActive={false} />
          : [
            <Bar key="pessoal" dataKey="pessoal" stackId="mes" fill={CORES_PAINEL.pessoal} barSize={24} radius={[4, 0, 0, 4]} stroke={CORES_PAINEL.superficie} strokeWidth={2} isAnimationActive={animar} />,
            <Bar key="empresa" dataKey="empresa" stackId="mes" fill={CORES_PAINEL.empresa} barSize={24} radius={[0, 4, 4, 0]} stroke={CORES_PAINEL.superficie} strokeWidth={2} isAnimationActive={animar} />,
          ]}
      </BarChart>
    </ResponsiveContainer>
  );
}
