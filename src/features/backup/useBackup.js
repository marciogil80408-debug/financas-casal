// Exportar/restaurar backup JSON e resumo para WhatsApp (movidos de App.jsx sem mudar lógica).
import { useRef, useState } from 'react';
import { formatBRL } from '../../utils/simulacao';
import { dataAtualISO, normalizarDados } from '../../data/normalizarDados';

export default function useBackup({ dados, ativos, ocultarSaldos, patrimonioPessoal, confirmar, restaurarEstado }) {
  const [modalBackup, setModalBackup] = useState(false);
  const [erroBackup, setErroBackup] = useState('');
  const backupInputRef = useRef(null);

  const exportarBackupJSON = () => {
    const backup = new Blob([JSON.stringify({ dados, ativos }, null, 2)], {
      type: 'application/json',
    });
    const url = window.URL.createObjectURL(backup);
    const link = document.createElement('a');
    link.href = url;
    link.download = `financas-casal-backup-${dataAtualISO()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };
  const copiarResumoWhatsApp = async () => {
    if (ocultarSaldos) { setErroBackup('Abra o olho dos saldos antes de copiar o resumo.'); return; }
    const texto = `Resumo Finanças MJ — ${dataAtualISO()}\nPatrimônio pessoal: ${formatBRL(patrimonioPessoal)}\nCaixa JM Docinhos: ${formatBRL(Number(dados.doceriaSaldo) || 0)}`;
    try { await navigator.clipboard.writeText(texto); setErroBackup('Resumo copiado para o WhatsApp.'); } catch { setErroBackup('Não foi possível copiar o resumo.'); }
  };

  const restaurarBackupJSON = async (event) => {
    const arquivo = event.target.files?.[0];
    event.target.value = '';
    if (!arquivo) return;
    setErroBackup('');

    try {
      const backup = JSON.parse(await arquivo.text());
      if (
        !backup ||
        typeof backup !== 'object' ||
        !backup.dados ||
        typeof backup.dados !== 'object' ||
        Array.isArray(backup.dados) ||
        !Array.isArray(backup.ativos) ||
        backup.ativos.some((ativo) => !ativo || typeof ativo.ticker !== 'string')
      ) {
        throw new Error('O arquivo não contém dados e ativos em um formato válido.');
      }

      if (!(await confirmar({
        titulo: 'Restaurar backup',
        mensagem: 'Restaurar este backup substituirá os dados atuais do casal. Deseja continuar?',
        confirmarTexto: 'Restaurar',
        perigo: true,
      }))) return;
      const estado = {
        dados: normalizarDados(backup.dados),
        ativos: backup.ativos,
      };
      const localSalvo = restaurarEstado(estado);
      if (localSalvo) {
        setErroBackup('');
        setModalBackup(false);
      } else {
        setErroBackup('Backup aplicado; não foi possível salvar a cópia local. A sincronização com a nuvem será tentada.');
      }
    } catch (error) {
      console.error('Não foi possível restaurar o backup JSON.', error);
      setErroBackup(error instanceof SyntaxError
        ? 'Arquivo JSON inválido.'
        : error.message || 'Não foi possível restaurar este backup.');
    }
  };

  return {
    modalBackup,
    setModalBackup,
    erroBackup,
    setErroBackup,
    backupInputRef,
    exportarBackupJSON,
    copiarResumoWhatsApp,
    restaurarBackupJSON,
  };
}
