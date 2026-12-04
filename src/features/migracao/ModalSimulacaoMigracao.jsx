// ?migracao=simular — SOMENTE LEITURA. Lê casal/financas_principais do servidor (ou um backup .json escolhido)
// e mostra o que a migração v3 faria: documentos por coleção, problemas e tamanho. Nada é gravado.
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { db } from '../../data/firebase';
import { lerLegadoDoServidor } from '../../data/v3/firestoreIo';
import { planejarMigracao, textoRelatorio } from '../../data/v3/migracao';

const simular = (legado, origem) => {
  const plano = planejarMigracao(legado);
  return { texto: textoRelatorio(plano, origem), problemas: plano.problemas.length };
};

export default function ModalSimulacaoMigracao({ onFechar }) {
  const [estado, setEstado] = useState({ carregando: true, texto: '', problemas: 0, erro: '' });
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    let vivo = true;
    lerLegadoDoServidor(db)
      .then((legado) => {
        if (!vivo) return;
        if (!legado) setEstado({ carregando: false, texto: '', problemas: 0, erro: 'casal/financas_principais não existe no servidor.' });
        else setEstado({ carregando: false, erro: '', ...simular(legado, 'casal/financas_principais (servidor)') });
      })
      .catch((erro) => {
        if (vivo) setEstado({ carregando: false, texto: '', problemas: 0, erro: `Não foi possível ler do servidor (${erro?.code || erro?.message || 'erro'}). Use um backup .json.` });
      });
    return () => { vivo = false; };
  }, []);

  const simularArquivo = async (event) => {
    const arquivo = event.target.files?.[0];
    event.target.value = '';
    if (!arquivo) return;
    try {
      const backup = JSON.parse(await arquivo.text());
      if (!backup || typeof backup.dados !== 'object' || backup.dados === null) throw new Error('O arquivo não tem "dados".');
      setEstado({ carregando: false, erro: '', ...simular({ dados: backup.dados, ativos: backup.ativos }, `arquivo ${arquivo.name}`) });
    } catch (erro) {
      setEstado((atual) => ({ ...atual, erro: erro instanceof SyntaxError ? 'Arquivo JSON inválido.' : erro.message }));
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(estado.texto);
      setCopiado(true);
    } catch {
      setEstado((atual) => ({ ...atual, erro: 'Não foi possível copiar; selecione o texto manualmente.' }));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-simulacao" className="flex max-h-[90vh] w-full max-w-lg flex-col gap-4 rounded-2xl border border-slate-700 bg-slate-900 p-6">
        <div className="flex items-center justify-between">
          <h3 id="titulo-simulacao" className="font-bold text-white">Simulação da migração v3</h3>
          <button type="button" onClick={onFechar} aria-label="Fechar simulação" className="cursor-pointer">
            <X className="h-5 w-5 text-slate-400" />
          </button>
        </div>
        <p className="text-xs text-slate-400">Somente leitura: nada é gravado. O relatório não mostra valores, só contagens e problemas.</p>
        {estado.carregando && <p className="text-sm text-slate-300">Lendo do servidor…</p>}
        {estado.erro && <p role="alert" className="rounded-lg bg-rose-500/10 p-3 text-xs text-rose-300">{estado.erro}</p>}
        {estado.texto && (
          <>
            <p className={`text-sm font-bold ${estado.problemas ? 'text-amber-300' : 'text-emerald-300'}`}>
              {estado.problemas ? `${estado.problemas} problema(s): a migração real seria abortada sem gravar nada.` : 'Nenhum problema encontrado.'}
            </p>
            <pre className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-950 p-3 text-[11px] text-slate-300">{estado.texto}</pre>
          </>
        )}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={copiar} disabled={!estado.texto} className="min-h-11 flex-1 cursor-pointer rounded-xl bg-emerald-500 px-4 text-sm font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40">
            {copiado ? 'Copiado!' : 'Copiar relatório'}
          </button>
          <label className="flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl border border-slate-700 px-4 text-sm font-semibold text-slate-200 hover:border-emerald-500/50">
            Simular a partir de backup .json
            <input type="file" accept="application/json,.json" onChange={simularArquivo} className="sr-only" />
          </label>
        </div>
      </div>
    </div>
  );
}
