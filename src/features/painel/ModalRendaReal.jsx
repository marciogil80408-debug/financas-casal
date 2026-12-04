// "Informar renda real" do mês (Fase 3, Etapa C): única ação que grava a partir do painel.
// Máscara pt-BR na digitação; confirmação só quando o valor novo varia mais de 50% da renda em vigor.
// Com o olho fechado nenhum valor em reais aparece (nem no campo pré-preenchido, nem na confirmação).
import { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';
import { formatarInputBRL, mascaraMoedaDigitacao, parseInputBRL } from '../../utils/bancos';
import { formatarCentavos, fromCentavos, toCentavos } from '../../utils/fatura';
import { formatarPercentualBR } from '../../utils/simulacao';
import { variacaoDaRenda, variacaoPedeConfirmacao } from '../../data/rendasMensais';
import useConfirm from '../../shared/hooks/useConfirm';
import { MASCARA_VALOR } from './calculos/kpis';

export default function ModalRendaReal({ mes, rotuloMes, rendaAtualCentavos, estimada, ocultarSaldos = true, onSalvar, onFechar }) {
  const confirmar = useConfirm();
  const idTitulo = useId();
  const idCampo = useId();
  const [valor, setValor] = useState(() => (
    !ocultarSaldos && !estimada && rendaAtualCentavos > 0 ? formatarInputBRL(fromCentavos(rendaAtualCentavos)) : ''
  ));
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const aoTeclar = (event) => { if (event.key === 'Escape') onFechar(); };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [onFechar]);

  const mostrar = (centavos) => (ocultarSaldos ? MASCARA_VALOR : formatarCentavos(centavos));

  const enviar = async (event) => {
    event.preventDefault();
    if (enviando) return;
    setErro('');
    const novoCentavos = toCentavos(parseInputBRL(valor));
    if (novoCentavos <= 0) { setErro('Informe um valor maior que zero.'); return; }
    setEnviando(true);
    if (variacaoPedeConfirmacao(rendaAtualCentavos, novoCentavos)) {
      const variacao = variacaoDaRenda(rendaAtualCentavos, novoCentavos) * 100;
      const variacaoTexto = `${variacao > 0 ? '+' : '−'}${formatarPercentualBR(Math.abs(variacao), 0)}`;
      const ok = await confirmar({
        titulo: 'Renda muito diferente',
        mensagem: ocultarSaldos
          ? `O valor novo muda ${variacaoTexto} em relação à renda ${estimada ? 'estimada' : 'informada'} de ${rotuloMes}. Salvar mesmo assim?`
          : `O valor novo (${mostrar(novoCentavos)}) muda ${variacaoTexto} em relação à renda ${estimada ? 'estimada' : 'informada'} de ${rotuloMes} (${mostrar(rendaAtualCentavos)}). Salvar mesmo assim?`,
        confirmarTexto: 'Salvar mesmo assim',
      });
      if (!ok) { setEnviando(false); return; }
    }
    const resultado = onSalvar({ mes, valor: fromCentavos(novoCentavos) });
    setEnviando(false);
    if (resultado === false) setErro('Não foi possível salvar a renda.');
    else onFechar();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onFechar(); }}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        onSubmit={enviar}
        className="w-full max-w-md space-y-4 rounded-t-2xl border border-slate-700 bg-slate-900 p-5 sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={idTitulo} className="font-bold text-white">Renda real de {rotuloMes}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {estimada ? `Hoje o painel usa a renda estimada: ${mostrar(rendaAtualCentavos)}.` : `Renda informada atual: ${mostrar(rendaAtualCentavos)}.`}
              {' '}Vale só para este mês; a renda padrão não muda.
            </p>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <label htmlFor={idCampo} className="block text-xs font-semibold text-slate-300">
          Renda recebida no mês (R$)
          <input
            id={idCampo}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            autoFocus
            placeholder="0,00"
            value={valor}
            onChange={(event) => setValor(mascaraMoedaDigitacao(event.target.value))}
            className="mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-base text-white tabular-nums"
          />
        </label>

        {erro && <p role="alert" className="text-xs font-semibold text-rose-300">{erro}</p>}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" onClick={onFechar} className="min-h-11 rounded-xl border border-slate-700 px-4 text-sm font-semibold text-slate-200 hover:border-slate-500">Cancelar</button>
          <button type="submit" disabled={enviando} className="min-h-11 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-60">Salvar renda</button>
        </div>
      </form>
    </div>
  );
}
