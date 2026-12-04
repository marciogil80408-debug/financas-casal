// Conexão com a Fábrica JM: formulário de e-mail e senha (desconectado) ou indicador + desconectar.
// A senha fica só no campo do formulário: não vai para o estado do React nem para o localStorage.
import { useState } from 'react';
import { submeterConexao } from './fabricaJM';

export default function CartaoFabricaJM({ authPronto, usuario, status, erro, conectar, desconectar }) {
  const [enviando, setEnviando] = useState(false);
  const [mensagem, setMensagem] = useState('');

  if (!authPronto && !usuario) {
    return <p className="text-right text-[11px] text-slate-400 lg:col-span-2">Verificando sessão da Fábrica JM…</p>;
  }

  if (usuario) {
    return (
      <div className="flex flex-wrap items-center justify-end gap-2 text-[11px] lg:col-span-2">
        <span role="status" className={`rounded-full border px-2.5 py-1 ${status === 'erro'
          ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
          : status === 'conectada' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-slate-700 bg-slate-900 text-slate-400'}`}>
          {status === 'erro' ? erro : status === 'conectada' ? `Fábrica JM conectada como ${usuario.email}` : `Conectando à Fábrica JM como ${usuario.email}…`}
        </span>
        <button
          type="button"
          onClick={desconectar}
          className="min-h-11 cursor-pointer rounded-xl border border-slate-700 px-4 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white"
        >
          Desconectar da fábrica
        </button>
      </div>
    );
  }

  const enviar = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    setEnviando(true);
    setMensagem('');
    const resultado = await submeterConexao(form, conectar);
    setEnviando(false);
    if (!resultado.ok) setMensagem(resultado.mensagem);
  };

  return (
    <section aria-labelledby="titulo-conectar-fabrica" className="space-y-3 rounded-2xl border border-sky-500/20 bg-slate-900/80 p-5 lg:col-span-2">
      <div>
        <h3 id="titulo-conectar-fabrica" className="text-base font-bold text-white">Conectar à Fábrica JM</h3>
        <p className="mt-1 text-xs text-slate-400">Use a mesma conta (e-mail e senha) do app JM Doceria. Os dados da fábrica são só lidos, nunca alterados.</p>
      </div>
      <form onSubmit={enviar} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <label className="text-xs text-slate-300">
          E-mail
          <input name="email" type="email" required autoComplete="username" className="mt-1 min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none focus:border-sky-400" />
        </label>
        <label className="text-xs text-slate-300">
          Senha
          <input name="senha" type="password" required autoComplete="current-password" className="mt-1 min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm text-white outline-none focus:border-sky-400" />
        </label>
        <button type="submit" disabled={enviando} className="min-h-11 cursor-pointer self-end rounded-xl bg-sky-500 px-5 text-sm font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-wait disabled:opacity-50">
          {enviando ? 'Conectando…' : 'Conectar'}
        </button>
      </form>
      {mensagem && <p role="alert" className="rounded-lg bg-rose-500/10 p-3 text-xs text-rose-300">{mensagem}</p>}
    </section>
  );
}
