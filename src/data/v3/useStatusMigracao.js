// Status da migração em households/casa-marcio-joelia. É ISTO (e não a flag) que escolhe o caminho v1/v3.
// - documento inexistente               -> 'nao_iniciada'
// - erro (ex.: regras antigas negam)    -> 'nao_iniciada' (fica no v1, que continua funcionando)
// - snapshot só do cache estando online -> espera o servidor (até 5 s) antes de decidir
import { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { db } from '../firebase';
import { refHousehold } from './firestoreIo';

export const CHAVE_STATUS_CONHECIDO = 'financas_v3_status';
const ESPERA_SERVIDOR_MS = 5000;

const lembrar = (status) => {
  try { localStorage.setItem(CHAVE_STATUS_CONHECIDO, status); } catch { /* opcional */ }
};
const lembrado = () => {
  try { return localStorage.getItem(CHAVE_STATUS_CONHECIDO) || ''; } catch { return ''; }
};

export default function useStatusMigracao({ ativo, uid }) {
  const [info, setInfo] = useState({ uid: null, decidido: false, status: 'carregando', household: null, erro: '' });

  useEffect(() => {
    if (!ativo || !uid) return undefined;
    let vivo = true;
    let ultimo = null;
    const decidir = (status, household, erro = '') => {
      if (!vivo) return;
      if (status !== 'carregando') lembrar(status);
      setInfo({ uid, decidido: true, status, household, erro });
    };
    // Sem resposta do servidor a tempo: usa o último snapshot (do cache) ou o status lembrado neste aparelho.
    const timer = window.setTimeout(() => {
      if (ultimo) decidir(ultimo.status, ultimo.household);
      else decidir(lembrado() === 'concluida' ? 'concluida' : 'nao_iniciada', null, 'sem_resposta');
    }, ESPERA_SERVIDOR_MS);

    const cancelar = onSnapshot(refHousehold(db), { includeMetadataChanges: true }, (snapshot) => {
      const household = snapshot.exists() ? snapshot.data() : null;
      const status = household?.migracao?.status || 'nao_iniciada';
      ultimo = { status, household };
      const online = typeof navigator === 'undefined' || navigator.onLine !== false;
      if (snapshot.metadata.fromCache && online) return; // espera a confirmação do servidor
      window.clearTimeout(timer);
      decidir(status, household);
    }, (erro) => {
      window.clearTimeout(timer);
      // Regras antigas (antes de publicar as v3) negam households/*: o app segue no v1.
      decidir(lembrado() === 'concluida' ? 'concluida' : 'nao_iniciada', null, erro?.code || 'erro');
    });

    return () => {
      vivo = false;
      window.clearTimeout(timer);
      cancelar();
    };
  }, [ativo, uid]);

  return ativo && info.uid === uid ? info : { uid: null, decidido: false, status: 'carregando', household: null, erro: '' };
}
