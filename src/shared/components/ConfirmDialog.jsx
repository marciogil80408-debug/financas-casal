import { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, HelpCircle } from 'lucide-react';

/**
 * Diálogo de confirmação acessível (substitui o confirm nativo do navegador).
 * Foco inicial no botão seguro (Cancelar), Esc cancela, Tab fica preso no diálogo.
 * Opcional (Fase 2): `opcoes` = [{ valor, texto, perigo }] troca o botão único de confirmar por vários
 * (responde com o `valor` escolhido); `exigirTexto` = palavra que precisa ser digitada para liberar a confirmação.
 */
export default function ConfirmDialog({
  titulo = 'Confirmar',
  mensagem = '',
  confirmarTexto = 'Confirmar',
  cancelarTexto = 'Cancelar',
  perigo = false,
  opcoes = null,
  exigirTexto = '',
  onResponder,
}) {
  const [digitado, setDigitado] = useState('');
  const dialogoRef = useRef(null);
  const textoConfere = !exigirTexto || digitado.trim() === exigirTexto;
  const idTitulo = useId();
  const idMensagem = useId();
  const cancelarRef = useRef(null);
  const confirmarRef = useRef(null);
  const responderRef = useRef(onResponder);

  useEffect(() => {
    responderRef.current = onResponder;
  }, [onResponder]);

  useEffect(() => {
    const focoAnterior = document.activeElement;
    cancelarRef.current?.focus();
    const aoTeclar = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        responderRef.current?.(false);
        return;
      }
      if (event.key === 'Tab') {
        const botoes = [...(dialogoRef.current?.querySelectorAll('button:not([disabled]), input') || [])];
        const indice = botoes.indexOf(document.activeElement);
        event.preventDefault();
        const proximo = event.shiftKey
          ? botoes[(indice - 1 + botoes.length) % botoes.length]
          : botoes[(indice + 1) % botoes.length];
        proximo?.focus();
      }
    };
    // Captura na janela: o Esc daqui não chega a outros modais abertos por baixo.
    window.addEventListener('keydown', aoTeclar, true);
    return () => {
      window.removeEventListener('keydown', aoTeclar, true);
      if (focoAnterior && typeof focoAnterior.focus === 'function') focoAnterior.focus();
    };
  }, []);

  const Icone = perigo ? AlertTriangle : HelpCircle;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onResponder(false); }}
    >
      <div
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={idMensagem}
        className={`w-full max-w-md rounded-2xl border bg-slate-900 p-6 shadow-2xl ${perigo ? 'border-rose-500/40' : 'border-slate-700'}`}
      >
        <div className="flex items-start gap-3">
          <Icone aria-hidden="true" className={`mt-0.5 h-5 w-5 shrink-0 ${perigo ? 'text-rose-300' : 'text-emerald-300'}`} />
          <div className="min-w-0">
            <h2 id={idTitulo} className="text-base font-bold text-white">{titulo}</h2>
            <p id={idMensagem} className="mt-2 whitespace-pre-line text-sm text-slate-300">{mensagem}</p>
          </div>
        </div>
        {exigirTexto && (
          <label className="mt-4 block text-xs text-slate-300">
            Digite <strong className="text-white">{exigirTexto}</strong> para confirmar
            <input
              value={digitado}
              onChange={(event) => setDigitado(event.target.value)}
              autoComplete="off"
              className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-600 bg-slate-950 px-3 text-sm text-white outline-none focus:border-rose-400"
            />
          </label>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <button
            ref={cancelarRef}
            type="button"
            onClick={() => onResponder(false)}
            className="min-h-11 cursor-pointer rounded-xl border border-slate-600 px-4 text-sm font-semibold text-slate-200 transition hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
          >
            {cancelarTexto}
          </button>
          {Array.isArray(opcoes) ? opcoes.map((opcao) => (
            <button
              key={String(opcao.valor)}
              type="button"
              disabled={!textoConfere}
              onClick={() => onResponder(opcao.valor)}
              className={`min-h-11 cursor-pointer rounded-xl px-4 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 ${opcao.perigo
                ? 'bg-rose-600 text-white hover:bg-rose-500 focus-visible:outline-rose-300'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 focus-visible:outline-emerald-300'}`}
            >
              {opcao.texto}
            </button>
          )) : (
          <button
            ref={confirmarRef}
            type="button"
            disabled={!textoConfere}
            onClick={() => onResponder(true)}
            className={`min-h-11 cursor-pointer rounded-xl px-4 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 ${perigo
              ? 'bg-rose-600 text-white hover:bg-rose-500 focus-visible:outline-rose-300'
              : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 focus-visible:outline-emerald-300'}`}
          >
            {confirmarTexto}
          </button>
          )}
        </div>
      </div>
    </div>
  );
}
