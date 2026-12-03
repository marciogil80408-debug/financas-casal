import { LoaderCircle } from 'lucide-react';

export default function TelaLogin({ usuario, erroAuth, encerrarSessao, entrarComGoogle, entrando }) {
  return (
    <div className="min-h-screen bg-[#070D19] px-5 text-slate-100 flex items-center justify-center">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0B1221] p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-lg font-bold text-emerald-400">
          MJ
        </div>
        <h1 className="text-xl font-bold text-white">Finanças Casal • Márcio e Joélia</h1>
        <p className="mt-2 text-sm text-slate-400">
          {usuario ? 'Acesso restrito a Márcio e Joélia' : 'Entre com uma das contas Google autorizadas.'}
        </p>
        {erroAuth && <p role="alert" className="mt-4 text-sm text-rose-300">{erroAuth}</p>}
        {usuario ? (
          <button
            onClick={encerrarSessao}
            className="mt-6 w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
          >
            Trocar conta
          </button>
        ) : (
          <button
            onClick={entrarComGoogle}
            disabled={entrando}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-60"
          >
            {entrando && <LoaderCircle className="h-4 w-4 animate-spin" />}
            {entrando ? 'Conectando...' : 'Entrar com Google'}
          </button>
        )}
      </div>
    </div>
  );
}
