// Painel dentro do modal de Backup. Só aparece para quem pode iniciar a migração (flag ou ?v3=1, no v1)
// ou para o owner já no v3 (rollback). A migração SÓ COPIA: casal/* fica intacto.
import { useState } from 'react';
import { db } from '../../data/firebase';
import { criarIoMigracao, criarIoRollback } from '../../data/v3/firestoreIo';
import { executarMigracao } from '../../data/v3/migracao';
import { OPCOES_ROLLBACK, executarRollback } from '../../data/v3/rollback';

const MOTIVOS = {
  ocupada: 'Outra migração está em andamento (aguarde até 10 minutos e tente de novo).',
  ja_concluida: 'A migração já foi concluída.',
  problemas_nos_dados: 'Dados com problema (ids duplicados ou ausentes): nada foi concluído. Rode ?migracao=simular para ver a lista.',
  diferenca_na_verificacao: 'A cópia ficou diferente do original na verificação: nada foi concluído.',
  legado_mudando_durante_a_copia: 'Os dados mudaram durante a cópia 3 vezes seguidas: nada foi concluído. Tente quando ninguém estiver usando.',
  legado_inexistente: 'casal/financas_principais não existe.',
};

export default function PainelMigracao({ caminho, usuarioUid, email, firebaseConectado, salvandoNuvem, confirmar }) {
  const [executando, setExecutando] = useState(false);
  const [mensagem, setMensagem] = useState('');

  const iniciarMigracao = async () => {
    if (!firebaseConectado || salvandoNuvem || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setMensagem('Para migrar é preciso estar online e sem alterações pendentes de salvar.');
      return;
    }
    if (!(await confirmar({
      titulo: 'Migrar para o modelo v3',
      mensagem: 'Copia os dados de casal/financas_principais para o novo modelo (nada é apagado; o original fica congelado como cópia). Evite usar o app no outro celular durante a migração. Continuar?',
      confirmarTexto: 'Migrar',
    }))) return;
    setExecutando(true);
    setMensagem('Migrando… não feche esta tela.');
    try {
      const relatorio = await executarMigracao(criarIoMigracao(db, { email }), { uid: usuarioUid, email });
      if (relatorio.status === 'concluida') {
        setMensagem('Migração concluída e verificada.');
        if (await confirmar({ titulo: 'Migração concluída', mensagem: 'Recarregue o app para passar a usar o modelo v3.', confirmarTexto: 'Recarregar agora', cancelarTexto: 'Depois' })) {
          window.location.reload();
        }
      } else {
        setMensagem(`Migração não concluída: ${MOTIVOS[relatorio.status] || MOTIVOS[relatorio.motivo] || relatorio.motivo || relatorio.status}`);
      }
    } catch (erro) {
      setMensagem(`Migração não concluída (${erro?.code || erro?.message || 'erro'}).`);
    } finally {
      setExecutando(false);
    }
  };

  const reverter = async () => {
    if (!firebaseConectado) {
      setMensagem('Para reverter é preciso estar online.');
      return;
    }
    const opcao = await confirmar({
      titulo: 'Reverter para o modelo antigo',
      mensagem: `Antes de qualquer coisa, os dados atuais são copiados para casal/rollback_AAAAMMDD_HHmm.\n\n• ${OPCOES_ROLLBACK.atuais}\n\n• ${OPCOES_ROLLBACK.congelado}`,
      opcoes: [
        { valor: 'atuais', texto: 'Voltar com os dados atuais' },
        { valor: 'congelado', texto: 'Voltar ao congelado', perigo: true },
      ],
      exigirTexto: 'REVERTER',
      perigo: true,
    });
    if (!opcao) return;
    setExecutando(true);
    setMensagem('Revertendo…');
    try {
      const resultado = await executarRollback(criarIoRollback(db), { opcao, email });
      setMensagem(`Revertido. Cópia salva em casal/${resultado.rollbackId}. Recarregando…`);
      window.setTimeout(() => window.location.reload(), 1500);
    } catch (erro) {
      setMensagem(`Não foi possível reverter (${erro?.code || erro?.message || 'erro'}).`);
      setExecutando(false);
    }
  };

  return (
    <div className="space-y-2 border-t border-slate-700 pt-4">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-400">Modelo de dados ({caminho})</p>
      {caminho === 'v1' ? (
        <button type="button" disabled={executando} onClick={iniciarMigracao} className="w-full cursor-pointer rounded-xl border border-sky-500/50 px-4 py-3 text-sm font-semibold text-sky-200 transition hover:bg-sky-500/10 disabled:cursor-wait disabled:opacity-50">
          Iniciar migração v3
        </button>
      ) : (
        <button type="button" disabled={executando} onClick={reverter} className="w-full cursor-pointer rounded-xl border border-rose-500/50 px-4 py-3 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/10 disabled:cursor-wait disabled:opacity-50">
          Reverter migração…
        </button>
      )}
      {mensagem && <p role="status" className="rounded-lg bg-slate-800 p-3 text-xs text-slate-200">{mensagem}</p>}
    </div>
  );
}
