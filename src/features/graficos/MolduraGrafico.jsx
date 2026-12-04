// Moldura comum dos gráficos do painel (sem Recharts): título, área role="img" com aria-label
// já mascarado do view-model, legenda em texto e o botão "Ver em tabela".
// Com `estadoVazio` (histórico curto, sem cartão) mostra o aviso no lugar do gráfico e não monta o Recharts.
import { useId, useState } from 'react';
import { Table2 } from 'lucide-react';
import { ALTURA_GRAFICO } from './cores';
import TabelaAcessivel from './TabelaAcessivel';

export default function MolduraGrafico({ titulo, subtitulo, ariaLabel, tabela, altura = 'padrao', legenda = null, rodape = null, estadoVazio = null, children }) {
  const [tabelaAberta, setTabelaAberta] = useState(false);
  const idTabela = useId();
  return (
    <section className="rounded-2xl border border-slate-800 bg-[#111A2E] p-4 lg:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-white">{titulo}</h3>
          {subtitulo && <p className="mt-0.5 text-xs text-slate-400">{subtitulo}</p>}
        </div>
        <button
          type="button"
          onClick={() => setTabelaAberta((atual) => !atual)}
          aria-expanded={tabelaAberta}
          aria-controls={idTabela}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-700 px-3 text-xs font-semibold text-slate-200 transition hover:border-sky-400/60"
        >
          <Table2 className="h-4 w-4" aria-hidden="true" /> {tabelaAberta ? 'Ocultar tabela' : 'Ver em tabela'}
        </button>
      </div>
      {legenda && !estadoVazio && <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-300">{legenda}</div>}
      {estadoVazio
        ? (
          <div data-estado-vazio="" className="mt-3 flex min-h-[120px] flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-slate-700 p-4 text-center text-sm text-slate-300">
            {estadoVazio}
          </div>
        )
        : (
          <div role="img" aria-label={ariaLabel} className={`mt-3 w-full ${ALTURA_GRAFICO[altura] || ALTURA_GRAFICO.padrao}`}>
            {children}
          </div>
        )}
      {rodape}
      <div id={idTabela} hidden={!tabelaAberta}>
        {tabelaAberta && <TabelaAcessivel tabela={tabela} />}
      </div>
    </section>
  );
}

/** Item de legenda: amostra da cor (ou listrada) + texto em token de texto, nunca na cor da série. */
export function ItemLegenda({ cor, texto, listrado = false }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className="inline-block h-3 w-3 rounded-sm"
        style={listrado
          ? { backgroundImage: `repeating-linear-gradient(45deg, ${cor} 0 2px, transparent 2px 5px)`, border: `1px solid ${cor}` }
          : { backgroundColor: cor }}
      />
      {texto}
    </span>
  );
}
