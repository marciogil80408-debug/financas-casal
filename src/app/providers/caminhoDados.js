// Decisão do caminho de dados (pura, para teste). Quem decide é o status da migração no household,
// NUNCA a flag: a flag (ou ?v3=1) só libera o botão de iniciar a migração.

/** 'concluida' -> v3; qualquer outro status -> v1. */
export const caminhoPeloStatus = (status) => (status === 'concluida' ? 'v3' : 'v1');

/**
 * O caminho foi fixado ao abrir; se o status mudou depois (outro aparelho migrou ou reverteu),
 * o app precisa recarregar e, até lá, não grava nada (nem no legado, nem no v3).
 */
export const precisaRecarregar = (caminho, status, decidido = true) => Boolean(
  caminho && decidido && (caminho === 'v1' ? status === 'concluida' : status !== 'concluida')
);

/** Botão "Iniciar migração v3": só no v1 e só com a flag ligada ou o override ?v3=1. */
export const mostrarIniciarMigracao = (caminho, flagOuOverride) => caminho === 'v1' && Boolean(flagOuOverride);
