// Sincronização v1 (documento único casal/financas_principais + guarda de rev + cópia em localStorage).
// Movido de App.jsx SEM mudar lógica: onSnapshot, runTransaction, fila de gravação, eco por idGravacao,
// backup pré-v2 e fallback local continuam exatamente iguais.
import { useCallback, useEffect, useRef, useState } from 'react';
import { doc, onSnapshot, runTransaction } from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  INITIAL_ATIVOS,
  INITIAL_DATA,
  normalizarAtivos,
  normalizarDadosComMigracao,
} from '../normalizarDados';

export const COUPLE_DOC_ID = 'marcio_joelia_v2';
export const LOCAL_DATA_KEY = `${COUPLE_DOC_ID}_dados`;
export const LOCAL_ASSETS_KEY = `${COUPLE_DOC_ID}_ativos`;
const loadLocalState = () => {
  const load = (key, fallback) => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : fallback;
    } catch (error) {
      console.error(`Não foi possível carregar ${key} do armazenamento local.`, error);
      return fallback;
    }
  };

  const dadosSalvos = load(LOCAL_DATA_KEY, null);
  const { dados, migrou } = normalizarDadosComMigracao(dadosSalvos || INITIAL_DATA);
  if (migrou && dadosSalvos) {
    salvarBackupPreV2Local({ dados: dadosSalvos, ativos: load(LOCAL_ASSETS_KEY, null) });
  }
  const estado = {
    dados,
    ativos: normalizarAtivos(load(LOCAL_ASSETS_KEY, INITIAL_ATIVOS)),
  };
  // Propriedade não enumerável: não entra no JSON comparado com o estado sincronizado.
  Object.defineProperty(estado, 'migrou', { value: migrou, enumerable: false });
  return estado;
};

const BACKUP_PRE_V2_KEY = 'financas_backup_pre_v2';
// Cópia do estado ANTES da primeira migração para o schema v2 (grava só uma vez).
const salvarBackupPreV2Local = (estadoAntigo) => {
  try {
    if (localStorage.getItem(BACKUP_PRE_V2_KEY) !== null) return;
    localStorage.setItem(BACKUP_PRE_V2_KEY, JSON.stringify({ salvoEm: new Date().toISOString(), ...estadoAntigo }));
  } catch (error) {
    console.error('Não foi possível salvar o backup pré-v2 local.', error);
  }
};
const salvarBackupPreV2Nuvem = (estadoAntigo, email) => runTransaction(db, async (transacao) => {
  const referencia = doc(db, 'casal', 'backup_pre_v2');
  const existente = await transacao.get(referencia);
  if (existente.exists()) return;
  transacao.set(referencia, { ...estadoAntigo, salvoEm: new Date().toISOString(), salvoPor: email || '' });
}).catch((error) => console.error('Não foi possível salvar o backup pré-v2 na nuvem.', error));

export const saveLocalState = ({ dados, ativos }) => {
  try {
    localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify(dados));
    localStorage.setItem(LOCAL_ASSETS_KEY, JSON.stringify(ativos));
    return true;
  } catch (error) {
    console.error('Não foi possível salvar os dados no armazenamento local.', error);
    return false;
  }
};

const nomeDoAutor = (email) => {
  const texto = String(email || '').toLowerCase();
  if (texto.startsWith('marcio')) return 'Márcio';
  if (texto.startsWith('joelia')) return 'Joélia';
  return texto || 'Outra pessoa';
};
const mensagemConflito = (remoto) => (
  `${nomeDoAutor(remoto?.dados?.atualizadoPor)} acabou de atualizar — sua última ação não foi salva, refaça.`
);

/**
 * Grava { dados, ativos } só se a rev remota ainda for revBase (ninguém gravou no meio).
 * Grava rev = revBase + 1, atualizadoPor e idGravacao (para reconhecer o próprio eco no onSnapshot).
 */
const gravarComGuardaRev = (estado, revBase, email, idGravacao) => runTransaction(db, async (transacao) => {
  const referencia = doc(db, 'casal', 'financas_principais');
  const atual = await transacao.get(referencia);
  const remoto = atual.exists() ? atual.data() : null;
  const revRemoto = Number(remoto?.dados?.rev) || 0;
  if (remoto && revRemoto !== revBase) return { conflito: true, remoto };
  const rev = revBase + 1;
  transacao.set(referencia, { ...estado, dados: { ...estado.dados, rev, atualizadoPor: email, idGravacao } });
  return { conflito: false, rev };
});

/**
 * Hook do caminho v1. Devolve o mesmo estado que o App mantinha antes da modularização.
 * `restaurarEstado` repete exatamente os passos que restaurarBackupJSON fazia no App.
 */
export function useSincronizacaoV1({ usuarioAutorizado, usuarioUid }) {
  const [hidratado, setHidratado] = useState(false);
  const [uidDadosCarregados, setUidDadosCarregados] = useState(null);
  const [firebaseConectado, setFirebaseConectado] = useState(false);
  const [salvandoNuvem, setSalvandoNuvem] = useState(false);
  const [dados, setDados] = useState(INITIAL_DATA);
  const [ativos, setAtivos] = useState(INITIAL_ATIVOS);
  const estadoSincronizado = useRef(null);
  const [avisoConflito, setAvisoConflito] = useState('');
  // Guarda de revisão do documento casal/financas_principais (ver gravarComGuardaRev).
  const revBaseRef = useRef(0);
  const filaGravacaoRef = useRef(null);
  const gravandoRef = useRef(false);
  const minhasGravacoesRef = useRef([]);

  // Aplica um documento remoto (normalizado + migrado) ao estado local e guarda a rev conhecida.
  const aplicarEstadoRemoto = useCallback((remoto) => {
    const { dados: dadosRemotos, migrou } = normalizarDadosComMigracao(remoto?.dados);
    if (migrou) {
      salvarBackupPreV2Local(remoto);
      salvarBackupPreV2Nuvem(remoto, auth.currentUser?.email);
    }
    const estado = {
      dados: dadosRemotos,
      ativos: normalizarAtivos(remoto?.ativos),
    };
    revBaseRef.current = Number(remoto?.dados?.rev) || 0;
    // Se acabou de migrar, deixa o efeito de gravação salvar a versão migrada na nuvem.
    estadoSincronizado.current = migrou ? null : JSON.stringify(estado);
    saveLocalState(estado);
    setDados(estado.dados);
    setAtivos(normalizarAtivos(estado.ativos));
  }, []);

  // Grava na nuvem, uma gravação por vez, sempre a versão local mais recente da fila.
  // Guarda de revisão: se outro celular gravou antes, não sobrescreve — aplica o remoto e avisa.
  const processarFilaGravacao = useCallback(async () => {
    if (gravandoRef.current) return;
    gravandoRef.current = true;
    const timerIndicador = window.setTimeout(() => setSalvandoNuvem(true), 0);
    try {
      while (filaGravacaoRef.current) {
        const estado = filaGravacaoRef.current;
        filaGravacaoRef.current = null;
        const idGravacao = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
        minhasGravacoesRef.current = [...minhasGravacoesRef.current.slice(-19), idGravacao];
        let resultado;
        try {
          resultado = await gravarComGuardaRev(estado, revBaseRef.current, auth.currentUser?.email || '', idGravacao);
        } catch (error) {
          console.error('Não foi possível salvar no Firestore; os dados locais foram mantidos.', error);
          // Mantém a pendência (sem perder uma versão mais nova que chegou durante a tentativa).
          if (!filaGravacaoRef.current) filaGravacaoRef.current = estado;
          setFirebaseConectado(false);
          break;
        }
        if (resultado.conflito) {
          filaGravacaoRef.current = null;
          aplicarEstadoRemoto(resultado.remoto);
          setAvisoConflito(mensagemConflito(resultado.remoto));
          break;
        }
        revBaseRef.current = resultado.rev;
        setFirebaseConectado(true);
      }
    } finally {
      window.clearTimeout(timerIndicador);
      gravandoRef.current = false;
      setSalvandoNuvem(false);
    }
  }, [aplicarEstadoRemoto]);

  // Carregamento inicial e sincronização em tempo real com fallback local.
  useEffect(() => {
    if (!usuarioAutorizado || !usuarioUid) {
      return undefined;
    }

    const referencia = doc(db, 'casal', 'financas_principais');
    let ativo = true;
    revBaseRef.current = 0;
    filaGravacaoRef.current = null;

    const aplicarEstadoLocal = () => {
      const local = loadLocalState();
      // Se acabou de migrar, deixa o efeito de gravação salvar a versão migrada.
      estadoSincronizado.current = local.migrou ? null : JSON.stringify(local);
      setDados(local.dados);
      setAtivos(normalizarAtivos(local.ativos));
      setFirebaseConectado(false);
      setUidDadosCarregados(usuarioUid);
      setHidratado(true);
    };

    const unsubscribe = onSnapshot(
      referencia,
      (snapshot) => {
        if (!ativo) return;
        if (snapshot.exists()) {
          const remoto = snapshot.data();
          const revRemoto = Number(remoto?.dados?.rev) || 0;
          const ehMinha = minhasGravacoesRef.current.includes(remoto?.dados?.idGravacao);
          const temPendencia = gravandoRef.current || Boolean(filaGravacaoRef.current);
          if (temPendencia) {
            if (ehMinha || revRemoto === revBaseRef.current) {
              // Eco da nossa gravação (ou versão já conhecida): mantém o que está na tela.
              if (ehMinha) revBaseRef.current = Math.max(revBaseRef.current, revRemoto);
              setFirebaseConectado(true);
              if (!gravandoRef.current) processarFilaGravacao();
              return;
            }
            // Outro celular gravou enquanto havia alteração local não salva: o remoto vence e avisamos.
            filaGravacaoRef.current = null;
            setAvisoConflito(mensagemConflito(remoto));
          }
          aplicarEstadoRemoto(remoto);
          setFirebaseConectado(true);
          setUidDadosCarregados(usuarioUid);
          setHidratado(true);
          return;
        }

        const local = loadLocalState();
        estadoSincronizado.current = null;
        setDados(local.dados);
        setAtivos(normalizarAtivos(local.ativos));
        setFirebaseConectado(true);
        setUidDadosCarregados(usuarioUid);
        setHidratado(true);
      },
      (error) => {
        console.error('Não foi possível sincronizar com o Firestore; usando dados locais.', error);
        if (ativo) aplicarEstadoLocal();
      }
    );

    const listenerLocal = (event) => {
      if (event.key !== LOCAL_DATA_KEY && event.key !== LOCAL_ASSETS_KEY) return;
      const local = loadLocalState();
      estadoSincronizado.current = local.migrou ? null : JSON.stringify(local);
      setDados(local.dados);
      setAtivos(normalizarAtivos(local.ativos));
    };
    // Voltou a internet com alteração pendente: tenta gravar de novo.
    const aoVoltarOnline = () => {
      if (filaGravacaoRef.current) processarFilaGravacao();
    };
    window.addEventListener('storage', listenerLocal);
    window.addEventListener('online', aoVoltarOnline);

    return () => {
      ativo = false;
      unsubscribe();
      window.removeEventListener('storage', listenerLocal);
      window.removeEventListener('online', aoVoltarOnline);
    };
  }, [usuarioAutorizado, usuarioUid, aplicarEstadoRemoto, processarFilaGravacao]);

  // Persiste alterações: cópia local sempre; nuvem pela fila com guarda de revisão.
  useEffect(() => {
    if (!usuarioAutorizado || !usuarioUid || uidDadosCarregados !== usuarioUid || !hidratado) return;
    const estado = { dados, ativos };
    const serializado = JSON.stringify(estado);
    if (estadoSincronizado.current === serializado) return;

    estadoSincronizado.current = serializado;
    saveLocalState(estado);
    filaGravacaoRef.current = estado;
    if (!firebaseConectado) return;
    // Gravação na nuvem é assíncrona (sistema externo); a fila roda fora do corpo do efeito.
    queueMicrotask(processarFilaGravacao);
  }, [dados, ativos, hidratado, firebaseConectado, usuarioAutorizado, usuarioUid, uidDadosCarregados, processarFilaGravacao]);

  const restaurarEstado = (estado) => {
    const localSalvo = saveLocalState(estado);
    setDados(estado.dados);
    setAtivos(normalizarAtivos(estado.ativos));
    estadoSincronizado.current = null;
    return localSalvo;
  };

  return {
    dados,
    setDados,
    ativos,
    setAtivos,
    hidratado,
    uidDadosCarregados,
    firebaseConectado,
    salvandoNuvem,
    avisoConflito,
    setAvisoConflito,
    restaurarEstado,
  };
}
