// Seletor de arquivo (oculto) usado pelo botão "Restaurar Backup (.json)".
export default function InputRestaurarBackup({ backupInputRef, restaurarBackupJSON }) {
  return (
    <input
      ref={backupInputRef}
      type="file"
      accept="application/json,.json"
      className="hidden"
      onChange={restaurarBackupJSON}
    />
  );
}
