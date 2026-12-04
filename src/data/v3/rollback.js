// Rollback do v3 para o legado. Nada em households/ é apagado.
// Ordem real (exigida pelas regras v3: o legado só aceita gravação quando o status NÃO é 'concluida'):
//   1) grava o estado v3 atual em casal/rollback_AAAAMMDD_HHmm;
//   2) marca migracao.status = 'revertida' (o legado volta a aceitar gravação);
//   3) opção 'atuais': grava esse estado em casal/financas_principais (rev novo). Opção 'congelado': não mexe no legado.
import { montarDados } from './montarDados';

export const OPCOES_ROLLBACK = {
  atuais: 'Voltar ao legado com os dados ATUAIS: o legado recebe tudo o que foi feito depois da migração.',
  congelado: 'Voltar ao legado CONGELADO: o legado fica como estava na migração; o que foi feito depois fica só no rollback_….',
};

const dois = (n) => String(n).padStart(2, '0');
/** Id do documento de rollback na hora local: rollback_AAAAMMDD_HHmm. */
export const idRollback = (data = new Date()) => (
  `rollback_${data.getFullYear()}${dois(data.getMonth() + 1)}${dois(data.getDate())}_${dois(data.getHours())}${dois(data.getMinutes())}`
);

/**
 * @param {object} io adaptador (lerV3, criarDocCasal, marcarRevertida, gravarLegadoComRevNovo)
 * @param {{ opcao: 'atuais' | 'congelado', email: string, agora?: () => Date }} pedido
 */
export const executarRollback = async (io, { opcao, email, agora = () => new Date() }) => {
  if (!(opcao in OPCOES_ROLLBACK)) throw new Error('Opção de rollback inválida.');
  const montado = montarDados(await io.lerV3());
  const estado = { dados: montado.dados, ativos: montado.ativos };
  const id = await io.criarDocCasal(idRollback(agora()), {
    ...estado,
    criadoEm: agora().toISOString(),
    criadoPor: email,
    origem: 'households/casa-marcio-joelia',
    opcao,
  });
  await io.marcarRevertida({ email, opcao, rollbackId: id, agoraMs: agora().getTime() });
  let revLegado = null;
  if (opcao === 'atuais') revLegado = await io.gravarLegadoComRevNovo(estado, email);
  return { rollbackId: id, opcao, revLegado };
};
