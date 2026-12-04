// Acesso ao Firestore do caminho v3 (households/casa-marcio-joelia). Toda a lógica de decisão fica nos
// módulos puros (calcularOperacoes, migracao, rollback, cdiV3); aqui só se lê e grava.
import {
  FieldPath,
  collection,
  deleteField,
  doc,
  getDocFromServer,
  getDocsFromServer,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { APAGAR, dividirEmLotes } from './calcularOperacoes';
import { avaliarLease } from './migracao';
import { planejarCDIv3 } from './cdiV3';
import {
  COLECAO_CONFIG,
  COLECAO_RENDIMENTOS_CDI,
  COLECOES_V3,
  DOC_CONGELADO,
  DOC_LEGADO,
  EMAILS_MEMBROS,
  HID,
  ID_CDI,
  ID_GERAL,
  NOME_CASA,
  ORIGEM_LEGADO,
  SCHEMA_V3,
} from './esquema';

export const refHousehold = (db) => doc(db, 'households', HID);
export const refDocV3 = (db, colecao, id) => doc(db, 'households', HID, colecao, String(id));
const refColecaoV3 = (db, colecao) => collection(db, 'households', HID, colecao);
const refCasal = (db, id) => doc(db, 'casal', id);

const carimbo = (email) => ({ _atualizadoEm: serverTimestamp(), _atualizadoPor: email || '' });

/** Aplica uma operação (formato de calcularOperacoes) num writeBatch ou numa transação. */
const aplicarOperacao = (alvo, db, op, email) => {
  const ref = refDocV3(db, op.colecao, op.id);
  if (op.tipo === 'delete') {
    alvo.delete(ref);
    return;
  }
  if (op.tipo === 'set') {
    // merge: doc compartilhado com o job (radar/): cria sem apagar campos que o job já gravou.
    if (op.merge === true) alvo.set(ref, { ...op.dados, ...carimbo(email) }, { merge: true });
    else alvo.set(ref, { ...op.dados, ...carimbo(email) });
    return;
  }
  const pares = op.campos.flatMap(({ caminho, valor }) => [new FieldPath(...caminho), valor === APAGAR ? deleteField() : valor]);
  const meta = carimbo(email);
  pares.push(new FieldPath('_atualizadoEm'), meta._atualizadoEm, new FieldPath('_atualizadoPor'), meta._atualizadoPor);
  alvo.update(ref, pares[0], pares[1], ...pares.slice(2));
};

/**
 * Grava as operações em writeBatch (lotes de até 400). Todos os lotes são enviados na hora, em ordem
 * (o Firestore preserva a ordem das gravações do mesmo aparelho): offline, todos entram no cache local
 * imediatamente e a promessa só resolve quando o servidor confirmar.
 */
export const aplicarOperacoes = async (db, ops, email) => {
  const envios = dividirEmLotes(ops).map((lote) => {
    const batch = writeBatch(db);
    for (const op of lote) aplicarOperacao(batch, db, op, email);
    return batch.commit();
  });
  await Promise.all(envios);
};

/**
 * Escuta config/geral e todas as subcoleções. `aoMudar({ geral, colecoes, completo, doCache, pendente })`.
 * `completo` só fica true depois que todas as fontes entregaram o primeiro snapshot.
 */
export const ouvirV3 = (db, aoMudar, aoErrar) => {
  const fonte = { geral: null, colecoes: {} };
  const recebidos = new Set();
  const total = COLECOES_V3.length + 1;
  const estado = { doCache: true, pendentes: new Set() };
  const avisar = () => aoMudar({
    geral: fonte.geral,
    colecoes: { ...fonte.colecoes },
    completo: recebidos.size === total,
    doCache: estado.doCache,
    pendente: estado.pendentes.size > 0,
  });
  const marcarPendencia = (nome, snapshot) => {
    if (snapshot.metadata.hasPendingWrites) estado.pendentes.add(nome);
    else estado.pendentes.delete(nome);
  };
  const cancelamentos = [
    onSnapshot(doc(db, 'households', HID, COLECAO_CONFIG, ID_GERAL), { includeMetadataChanges: true }, (snapshot) => {
      fonte.geral = snapshot.exists() ? snapshot.data() : null;
      estado.doCache = snapshot.metadata.fromCache;
      marcarPendencia(ID_GERAL, snapshot);
      recebidos.add(ID_GERAL);
      avisar();
    }, aoErrar),
    ...COLECOES_V3.map((colecao) => onSnapshot(refColecaoV3(db, colecao), { includeMetadataChanges: true }, (snapshot) => {
      fonte.colecoes[colecao] = snapshot.docs.map((item) => ({ id: item.id, data: item.data() }));
      marcarPendencia(colecao, snapshot);
      recebidos.add(colecao);
      avisar();
    }, aoErrar)),
  ];
  return () => cancelamentos.forEach((cancelar) => cancelar());
};

/** Lê o v3 inteiro direto do servidor (verificação da migração e rollback). */
export const lerV3DoServidor = async (db) => {
  const geral = await getDocFromServer(doc(db, 'households', HID, COLECAO_CONFIG, ID_GERAL));
  const colecoes = {};
  for (const colecao of COLECOES_V3) {
    const snapshot = await getDocsFromServer(refColecaoV3(db, colecao));
    colecoes[colecao] = snapshot.docs.map((item) => ({ id: item.id, data: item.data() }));
  }
  return { geral: geral.exists() ? geral.data() : null, colecoes };
};

/** Conteúdo de casal/financas_principais lido do servidor (somente leitura). */
export const lerLegadoDoServidor = async (db) => {
  const snapshot = await getDocFromServer(refCasal(db, DOC_LEGADO));
  return snapshot.exists() ? snapshot.data() : null;
};

/** Adaptador da migração real (ver migracao.executarMigracao). */
export const criarIoMigracao = (db, { email: emailMigracao }) => ({
  adquirirLease: ({ uid, email, agoraMs, leaseAteMs }) => runTransaction(db, async (transacao) => {
    const ref = refHousehold(db);
    const atual = await transacao.get(ref);
    const avaliacao = avaliarLease(atual.exists() ? atual.data() : null, agoraMs);
    if (!avaliacao.pode) return { ok: false, ...avaliacao };
    const migracao = {
      ...(atual.exists() ? atual.data().migracao : {}),
      status: 'em_andamento', por: email, leaseAte: leaseAteMs, iniciadaEm: agoraMs, origem: ORIGEM_LEGADO,
    };
    if (avaliacao.criar) {
      transacao.set(ref, {
        nome: NOME_CASA,
        schemaVersion: SCHEMA_V3,
        membros: { [uid]: 'owner' },
        emailsMembros: EMAILS_MEMBROS,
        migracao,
        criadoEm: agoraMs,
        atualizadoEm: agoraMs,
      });
    } else {
      transacao.update(ref, { migracao, atualizadoEm: agoraMs });
    }
    return { ok: true, ...avaliacao };
  }),
  congelarLegado: () => runTransaction(db, async (transacao) => {
    const congelado = await transacao.get(refCasal(db, DOC_CONGELADO));
    if (congelado.exists()) return { criado: false };
    const legado = await transacao.get(refCasal(db, DOC_LEGADO));
    if (!legado.exists()) throw new Error('casal/financas_principais não existe.');
    transacao.set(refCasal(db, DOC_CONGELADO), { ...legado.data(), congeladoEm: new Date().toISOString() });
    return { criado: true };
  }),
  lerLegado: () => lerLegadoDoServidor(db),
  listarIdsV3: async () => {
    const ids = {};
    for (const colecao of COLECOES_V3) ids[colecao] = (await getDocsFromServer(refColecaoV3(db, colecao))).docs.map((item) => item.id);
    return ids;
  },
  gravarOps: (ops) => aplicarOperacoes(db, ops, emailMigracao),
  lerV3: () => lerV3DoServidor(db),
  concluir: ({ email, agoraMs, revOrigem, hashOrigem, contagens }) => runTransaction(db, async (transacao) => {
    const legado = await transacao.get(refCasal(db, DOC_LEGADO));
    const household = await transacao.get(refHousehold(db));
    const revAtual = Number(legado.data()?.dados?.rev) || 0;
    if (revAtual !== revOrigem) return { ok: false, motivo: 'rev_mudou' };
    if (household.data()?.migracao?.por !== email) return { ok: false, motivo: 'lease_perdido' };
    transacao.update(refHousehold(db), {
      migracao: { ...household.data().migracao, status: 'concluida', leaseAte: 0, concluidaEm: agoraMs, revOrigem, hashOrigem, contagens },
      atualizadoEm: agoraMs,
    });
    return { ok: true };
  }),
  liberarLease: async ({ email, agoraMs, relatorio }) => {
    await runTransaction(db, async (transacao) => {
      const household = await transacao.get(refHousehold(db));
      if (!household.exists() || household.data().migracao?.status !== 'em_andamento' || household.data().migracao?.por !== email) return;
      transacao.update(refHousehold(db), {
        migracao: {
          ...household.data().migracao,
          status: 'nao_iniciada',
          leaseAte: 0,
          ultimaFalhaEm: agoraMs,
          ultimaFalha: String(relatorio?.motivo || ''),
        },
        atualizadoEm: agoraMs,
      });
    });
  },
  registrarUsuario: ({ uid, email, agoraMs }) => registrarUsuario(db, { uid, email, agoraMs }),
});

export const registrarUsuario = (db, { uid, email, agoraMs }) => setDoc(doc(db, 'users', uid), {
  email,
  nome: email.startsWith('joelia') ? 'Joélia' : email.startsWith('marcio') ? 'Márcio' : email,
  householdIds: [HID],
  householdAtivo: HID,
  criadoEm: agoraMs,
}, { merge: true });

/** Primeiro login do outro membro depois da migração: entra como 'membro' (se o e-mail estiver na lista). */
export const garantirMembro = async (db, { uid, email, household }) => {
  if (!household || household.membros?.[uid] || !household.emailsMembros?.includes(email)) return false;
  const agoraMs = Date.now();
  await runTransaction(db, async (transacao) => {
    const atual = await transacao.get(refHousehold(db));
    if (!atual.exists() || atual.data().membros?.[uid]) return;
    transacao.update(refHousehold(db), { [`membros.${uid}`]: 'membro' });
  });
  await registrarUsuario(db, { uid, email, agoraMs });
  return true;
};

/** Adaptador do rollback (ver rollback.executarRollback). */
export const criarIoRollback = (db) => ({
  lerV3: () => lerV3DoServidor(db),
  criarDocCasal: (idBase, conteudo) => runTransaction(db, async (transacao) => {
    let id = idBase;
    for (let n = 2; (await transacao.get(refCasal(db, id))).exists(); n += 1) id = `${idBase}_${n}`;
    transacao.set(refCasal(db, id), conteudo);
    return id;
  }),
  marcarRevertida: ({ email, opcao, rollbackId, agoraMs }) => runTransaction(db, async (transacao) => {
    const household = await transacao.get(refHousehold(db));
    transacao.update(refHousehold(db), {
      migracao: { ...household.data().migracao, status: 'revertida', revertidaEm: agoraMs, revertidaPor: email, opcaoRollback: opcao, rollbackId },
      atualizadoEm: agoraMs,
    });
  }),
  gravarLegadoComRevNovo: (estado, email) => runTransaction(db, async (transacao) => {
    const legado = await transacao.get(refCasal(db, DOC_LEGADO));
    const rev = (Number(legado.data()?.dados?.rev) || 0) + 1;
    transacao.set(refCasal(db, DOC_LEGADO), {
      dados: { ...estado.dados, rev, atualizadoPor: email, idGravacao: `rollback-${Date.now()}` },
      ativos: estado.ativos,
    });
    return rev;
  }),
});

/**
 * CDI do dia no v3, numa transação (exige rede: offline a promessa falha e o app tenta de novo depois).
 * Contagem de compras do mês (regra JM ≥ 10) vem do estado local: transações não fazem consulta.
 */
export const aplicarCDIv3 = (db, { hoje, email, estadoLocal, posicoes }) => runTransaction(db, async (transacao) => {
  const ler = async (colecao, id) => {
    const snapshot = await transacao.get(refDocV3(db, colecao, id));
    return snapshot.exists() ? snapshot.data() : null;
  };
  const cdi = await ler(COLECAO_CONFIG, ID_CDI);
  const geral = await ler(COLECAO_CONFIG, ID_GERAL);
  if (!geral) return { acao: 'nada', motivo: 'sem_config_geral' };
  const contas = {};
  for (const id of Object.keys(estadoLocal.dados.contas || {})) {
    const conta = await ler('contas', id);
    if (conta) contas[id] = conta;
  }
  const cofrinhos = [];
  for (const item of estadoLocal.dados.cofrinhosExtras || []) {
    const cofrinho = await ler('cofrinhos', item.id);
    if (cofrinho) cofrinhos.push(cofrinho);
  }
  const extratoJaTemHoje = Boolean(await ler('extratoRendas', `cdi-${hoje}`));
  const rendimentoDeHojeExiste = Boolean(await ler(COLECAO_RENDIMENTOS_CDI, hoje));
  const posicoesExtrato = Object.values(posicoes?.extratoRendas || {});
  const plano = planejarCDIv3({
    geral,
    contas,
    cofrinhos,
    comprasCartao: estadoLocal.dados.comprasCartao || [],
    cdi,
    extratoJaTemHoje,
    rendimentoDeHojeExiste,
    hoje,
    menorPosExtrato: posicoesExtrato.length ? Math.min(...posicoesExtrato) : null,
    email,
    agoraISO: new Date().toISOString(),
  });
  if (plano.acao === 'gravar') for (const op of plano.escritas) aplicarOperacao(transacao, db, op, email);
  return plano;
});
