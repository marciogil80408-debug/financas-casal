import { useEffect, useId, useState } from 'react';
import { ArrowRightLeft, Check, X } from 'lucide-react';
import { formatarInputBRL, mascaraMoedaDigitacao, parseInputBRL } from '../../utils/bancos';
import { formatarCentavos, fromCentavos, rotuloFatura, toCentavos } from '../../utils/fatura';
import { formatarDiaMes } from '../../utils/datas';
import useConfirm from '../../shared/hooks/useConfirm';
import StatusFaturaChip from './StatusFaturaChip';

const REGEX_DATA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Confirma o pagamento de uma fatura: grava em dados.faturas e, se marcado,
 * debita o valor da conta de origem (via onConfirmar, que usa o ajuste de saldo do app).
 */
export default function ConfirmarPagamentoModal({
  cartao,
  competencia,
  resumo,
  contasOrigem = [],
  contaPadrao,
  hojeISO,
  ocultarSaldos = false,
  onConfirmar,
  onFechar,
  onIrParaAcertoJM,
}) {
  const confirmar = useConfirm();
  const idTitulo = useId();
  const [valor, setValor] = useState(() => formatarInputBRL(fromCentavos(resumo.restanteCentavos)));
  const [dataISO, setDataISO] = useState(hojeISO);
  const [contaOrigem, setContaOrigem] = useState(() => (
    contasOrigem.some((conta) => conta.id === contaPadrao) ? contaPadrao : contasOrigem[0]?.id || ''
  ));
  const [parteEmpresa, setParteEmpresa] = useState(() => formatarInputBRL(fromCentavos(resumo.parteEmpresaCentavos)));
  const [debitar, setDebitar] = useState(true);
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const aoTeclar = (event) => { if (event.key === 'Escape') onFechar(); };
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [onFechar]);

  const mostrar = (centavos) => (ocultarSaldos ? 'R$ •••••' : formatarCentavos(centavos));
  const valorCentavos = toCentavos(parseInputBRL(valor));
  const parteEmpresaCentavos = toCentavos(parseInputBRL(parteEmpresa));
  const conta = contasOrigem.find((item) => item.id === contaOrigem);
  const saldoAntesCentavos = toCentavos(conta?.saldo);
  const saldoDepoisCentavos = saldoAntesCentavos - valorCentavos;
  const saldoInsuficiente = debitar && conta && saldoDepoisCentavos < 0;
  const nomeCartao = cartao?.apelido || cartao?.nome || 'Cartão';

  const enviar = async (event) => {
    event.preventDefault();
    if (enviando) return;
    setErro('');
    if (valorCentavos <= 0) { setErro('Informe um valor maior que zero.'); return; }
    if (!REGEX_DATA.test(dataISO)) { setErro('Informe a data do pagamento.'); return; }
    if (!conta) { setErro('Escolha a conta de origem.'); return; }
    if (parteEmpresaCentavos < 0 || parteEmpresaCentavos > valorCentavos) {
      setErro('A parte da empresa deve ficar entre zero e o valor pago.');
      return;
    }
    if (saldoInsuficiente) {
      setErro('Saldo insuficiente na conta de origem — desmarque o débito ou escolha outra conta.');
      return;
    }
    setEnviando(true);
    if (valorCentavos > resumo.restanteCentavos) {
      const ok = await confirmar({
        titulo: 'Valor acima do restante',
        mensagem: `O valor informado (${mostrar(valorCentavos)}) é maior que o restante desta fatura (${mostrar(resumo.restanteCentavos)}). Registrar mesmo assim?`,
        confirmarTexto: 'Registrar mesmo assim',
        perigo: true,
      });
      if (!ok) { setEnviando(false); return; }
    }
    const resultado = onConfirmar({
      cartaoId: cartao.id,
      competencia,
      valorCentavos,
      dataISO,
      contaOrigem,
      parteEmpresaCentavos,
      debitar,
    });
    setEnviando(false);
    if (resultado === true) onFechar();
    else setErro(typeof resultado === 'string' ? resultado : 'Não foi possível registrar o pagamento.');
  };

  const campo = 'mt-1 min-h-11 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-sm text-white';

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 p-0 sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onFechar(); }}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        onSubmit={enviar}
        className="max-h-[92vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-t-2xl border border-slate-700 bg-slate-900 p-5 sm:rounded-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={idTitulo} className="font-bold text-white">Confirmar pagamento</h2>
            <p className="mt-1 text-xs text-slate-400">
              {nomeCartao} · {rotuloFatura(resumo.datas)} · fecha {formatarDiaMes(resumo.datas.fechamentoISO)} · vence {formatarDiaMes(resumo.datas.vencimentoISO)}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <StatusFaturaChip status={resumo.status} />
              <span>Total {mostrar(resumo.totalCentavos)} · Pago {mostrar(resumo.pagoCentavos)} · Restante {mostrar(resumo.restanteCentavos)}</span>
            </div>
          </div>
          <button type="button" onClick={onFechar} aria-label="Fechar" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="text-xs text-slate-400">
            Valor pago (R$)
            <input
              inputMode="numeric"
              autoComplete="off"
              value={valor}
              onChange={(event) => setValor(mascaraMoedaDigitacao(event.target.value))}
              className={campo}
            />
          </label>
          <label className="text-xs text-slate-400">
            Data do pagamento
            <input type="date" value={dataISO} onChange={(event) => setDataISO(event.target.value)} className={campo} />
          </label>
          <label className="text-xs text-slate-400 sm:col-span-2">
            Conta de origem
            <select value={contaOrigem} onChange={(event) => setContaOrigem(event.target.value)} className={campo}>
              {contasOrigem.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}{ocultarSaldos ? '' : ` — ${formatarCentavos(toCentavos(item.saldo))}`}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-slate-700 bg-slate-950/60 p-3 text-xs text-slate-300">
          <input type="checkbox" checked={debitar} onChange={(event) => setDebitar(event.target.checked)} className="mt-0.5 h-5 w-5 accent-emerald-500" />
          <span>
            <span className="block font-semibold text-white">Debitar do saldo da conta de origem</span>
            {conta && (
              <span className={`mt-1 block ${saldoInsuficiente ? 'text-rose-300' : 'text-slate-400'}`}>
                {conta.nome}: {mostrar(saldoAntesCentavos)} → {debitar ? mostrar(saldoDepoisCentavos) : mostrar(saldoAntesCentavos)}
                {saldoInsuficiente && ' (saldo insuficiente)'}
              </span>
            )}
          </span>
        </label>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3">
          <label className="block text-xs text-amber-100">
            Parte da empresa (JM) nesta fatura (R$)
            <input
              inputMode="numeric"
              autoComplete="off"
              value={parteEmpresa}
              onChange={(event) => setParteEmpresa(mascaraMoedaDigitacao(event.target.value))}
              className={campo}
            />
          </label>
          <p className="mt-2 text-[11px] text-slate-400">
            Só registra quanto deste pagamento é da JM. O reembolso do Cofrinho Doceria continua no fluxo de Acerto JM.
          </p>
          {onIrParaAcertoJM && (
            <button
              type="button"
              onClick={() => onIrParaAcertoJM(cartao.id, competencia)}
              className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-semibold text-amber-200 underline underline-offset-2 hover:text-amber-100"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" /> Abrir o Acerto JM deste cartão
            </button>
          )}
        </div>

        {erro && <p role="alert" className="text-xs text-rose-300">{erro}</p>}
        <button
          type="submit"
          disabled={enviando}
          className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-60"
        >
          <Check className="h-4 w-4" /> Confirmar pagamento
        </button>
      </form>
    </div>
  );
}
