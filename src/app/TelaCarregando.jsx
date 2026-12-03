import { LoaderCircle } from 'lucide-react';

export default function TelaCarregando({ authCarregando }) {
  return (
    <div className="min-h-screen bg-[#070D19] text-slate-100 flex items-center justify-center">
      <div className="flex items-center gap-3 text-sm text-slate-300">
        <LoaderCircle className="h-5 w-5 animate-spin text-emerald-400" />
        {authCarregando ? 'Validando sessão...' : 'Carregando suas finanças...'}
      </div>
    </div>
  );
}
