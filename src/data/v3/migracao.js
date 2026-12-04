// Migração v2 (casal/financas_principais) -> v3 (households/casa-marcio-joelia/...).
// Só COPIA: o legado nunca é apagado nem alterado. Idempotente (ids determinísticos).
// O acesso ao Firestore fica no adaptador `io` (ver firestoreIo.js), para testar sem rede.
import { normalizarAtivos, normalizarDados } from '../normalizarDados';
import { calcularOperacoes } from './calcularOperacoes';
import { decomporEstado } from './decompor';
import { montarDados } from './montarDados';
import {
  COLECAO_CONFIG,
  COLECOES_V3,
  ID_GERAL,
  LIMITE_DOC_BYTES,
  diferencas,
  hashTexto,
  jsonEstavel,
  tamanhoBytes,
} from './esquema';

export const LEASE_MS = 10 * 60 * 1000;
export const MAX_TENTATIVAS_COPIA = 3;

/** Estado do legado no formato da UI antes de virar plano (ativos passam pela normalização, que não cria id). */
const estadoDoLegado = (legado) => ({
  dados: legado?.dados,
  ativos: normalizarAtivos(legado?.ativos),
});

export const hashDoLegado = (legado) => hashTexto(jsonEstavel({ dados: legado?.dados ?? null, ativos: legado?.ativos ?? null }));

/**
 * Modo simulação: não grava nada.
 * @param {{ dados: object, ativos: any[] }} legado conteúdo de casal/financas_principais
 */
export const planejarMigracao = (legado) => {
  const estado = estadoDoLegado(legado);
  const decomposto = decomporEstado(estado);
  const contagens = { [`${COLECAO_CONFIG}/${ID_GERAL}`]: 1 };
  for (const colecao of COLECOES_V3) contagens[colecao] = Object.keys(decomposto.colecoes[colecao].docs).length;
  const base = {
    contagens,
    problemas: decomposto.problemas,
    hashOrigem: hashDoLegado(legado),
    revOrigem: Number(legado?.dados?.rev) || 0,
  };
  if (decomposto.problemas.length) return { ...base, ops: [], alertas: [], tamanhoTotalBytes: 0 };

  const { ops } = calcularOperacoes(null, estado);
  const alertas = [];
  let tamanhoTotalBytes = 0;
  for (const op of ops) {
    const bytes = tamanhoBytes(op.dados);
    tamanhoTotalBytes += bytes;
    if (bytes > LIMITE_DOC_BYTES) alertas.push({ colecao: op.colecao, id: op.id, bytes });
  }
  return { ...base, ops, alertas, tamanhoTotalBytes };
};

/**
 * Pode entrar na trava? Só se a casa não existe, se o status é nao_iniciada/revertida,
 * ou se está em_andamento com leaseAte vencido.
 */
export const avaliarLease = (household, agoraMs) => {
  if (!household) return { pode: true, criar: true, motivo: 'casa_inexistente' };
  const migracao = household.migracao || {};
  const status = migracao.status || 'nao_iniciada';
  if (status === 'concluida') return { pode: false, motivo: 'ja_concluida' };
  if (status === 'nao_iniciada' || status === 'revertida') return { pode: true, criar: false, motivo: status };
  if (status === 'em_andamento') {
    const leaseAte = Number(migracao.leaseAte) || 0;
    if (leaseAte < agoraMs) return { pode: true, criar: false, motivo: 'lease_vencido' };
    return { pode: false, motivo: 'em_andamento', por: migracao.por || '', leaseAte };
  }
  return { pode: false, motivo: `status_desconhecido:${status}` };
};

/** O que precisa ser apagado no v3 para ficar igual ao plano (sobras de uma tentativa anterior). */
export const operacoesDeLimpeza = (idsExistentes, ops) => {
  const planejados = new Set(ops.filter((op) => op.tipo === 'set').map((op) => `${op.colecao}/${op.id}`));
  const limpeza = [];
  for (const colecao of COLECOES_V3) {
    for (const id of [...(idsExistentes?.[colecao] || [])].sort()) {
      if (!planejados.has(`${colecao}/${id}`)) limpeza.push({ tipo: 'delete', colecao, id });
    }
  }
  return limpeza;
};

/** Verificação final: o v3 remontado tem de ser igual ao legado normalizado. */
export const verificarCopia = (fonteV3, legado) => {
  const montado = montarDados(fonteV3);
  const esperado = { dados: normalizarDados(legado?.dados), ativos: normalizarAtivos(legado?.ativos) };
  return diferencas({ dados: montado.dados, ativos: montado.ativos }, esperado);
};

/**
 * Executa a migração real.
 * @param {object} io adaptador (adquirirLease, congelarLegado, lerLegado, listarIdsV3, gravarOps, lerV3, concluir, liberarLease, registrarUsuario)
 * @param {{ uid: string, email: string, agora?: () => number }} quem
 */
export const executarMigracao = async (io, { uid, email, agora = () => Date.now() }) => {
  const inicio = agora();
  const lease = await io.adquirirLease({ uid, email, agoraMs: inicio, leaseAteMs: inicio + LEASE_MS });
  if (!lease.ok) return { status: lease.motivo === 'ja_concluida' ? 'ja_concluida' : 'ocupada', detalhe: lease };

  const relatorio = { status: 'abortada', tentativas: 0, copias: 0 };
  try {
    relatorio.congelado = await io.congelarLegado();
    for (let tentativa = 1; tentativa <= MAX_TENTATIVAS_COPIA; tentativa += 1) {
      relatorio.tentativas = tentativa;
      const legado = await io.lerLegado();
      if (!legado) {
        relatorio.motivo = 'legado_inexistente';
        break;
      }
      const plano = planejarMigracao(legado);
      Object.assign(relatorio, { contagens: plano.contagens, alertas: plano.alertas, hashOrigem: plano.hashOrigem, revOrigem: plano.revOrigem });
      if (plano.problemas.length) {
        relatorio.motivo = 'problemas_nos_dados';
        relatorio.problemas = plano.problemas;
        break;
      }
      const limpeza = operacoesDeLimpeza(await io.listarIdsV3(), plano.ops);
      await io.gravarOps([...limpeza, ...plano.ops]);
      relatorio.copias += 1;
      relatorio.removidosDeTentativaAnterior = limpeza.length;

      const releitura = await io.lerLegado();
      if (!releitura || hashDoLegado(releitura) !== plano.hashOrigem) continue; // mudou durante a cópia: refaz

      const diferencasEncontradas = verificarCopia(await io.lerV3(), releitura);
      if (diferencasEncontradas.length) {
        relatorio.status = 'falhou_verificacao';
        relatorio.motivo = 'diferenca_na_verificacao';
        relatorio.diferencas = diferencasEncontradas;
        break;
      }

      const conclusao = await io.concluir({
        uid, email, agoraMs: agora(), revOrigem: plano.revOrigem, hashOrigem: plano.hashOrigem, contagens: plano.contagens,
      });
      if (!conclusao.ok) continue; // rev mudou entre a verificação e a conclusão: refaz
      await io.registrarUsuario({ uid, email, agoraMs: agora() });
      relatorio.status = 'concluida';
      relatorio.motivo = '';
      relatorio.tempoMs = agora() - inicio;
      return relatorio;
    }
    if (!relatorio.motivo) relatorio.motivo = 'legado_mudando_durante_a_copia';
  } catch (erro) {
    relatorio.status = 'erro';
    relatorio.motivo = erro?.code || erro?.message || String(erro);
  }
  await io.liberarLease({ email, agoraMs: agora(), relatorio }).catch(() => {});
  relatorio.tempoMs = agora() - inicio;
  return relatorio;
};

/** Texto do relatório da simulação (só contagens e problemas; nenhum valor financeiro). */
export const textoRelatorio = (plano, origem = 'casal/financas_principais') => {
  const linhas = [
    `Simulação da migração v3 — origem: ${origem}`,
    `rev de origem: ${plano.revOrigem} · hash: ${plano.hashOrigem}`,
    `Tamanho estimado: ${(plano.tamanhoTotalBytes / 1024).toFixed(1)} KB`,
    '',
    'Documentos por coleção:',
    ...Object.entries(plano.contagens).map(([colecao, n]) => `  ${colecao}: ${n}`),
    '',
    plano.problemas.length ? `PROBLEMAS (${plano.problemas.length}) — a migração seria ABORTADA:` : 'Problemas: nenhum',
    ...plano.problemas.map((p) => `  - ${p.colecao}: ${p.tipo}${p.id !== undefined ? ` id=${p.id}` : ''}${p.posicoes ? ` posições=${p.posicoes.join(',')}` : ''}${p.campo ? ` campo=${p.campo}` : ''}`),
  ];
  if (plano.alertas?.length) {
    linhas.push('', 'Documentos acima de 500 KB:', ...plano.alertas.map((a) => `  - ${a.colecao}/${a.id}: ${(a.bytes / 1024).toFixed(1)} KB`));
  }
  return linhas.join('\n');
};
