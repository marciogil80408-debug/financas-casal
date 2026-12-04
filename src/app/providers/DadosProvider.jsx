import { useEffect, useRef, useState } from 'react';
import { useSincronizacaoV1 } from '../../data/legacy/sincronizacaoV1';
import { db } from '../../data/firebase';
import { dataAtualISO } from '../../data/normalizarDados';
import { aplicarRendimentoCDI } from '../../features/contas/rendimentoCDI';
import { garantirMembro } from '../../data/v3/firestoreIo';
import { podeIniciarMigracao } from '../../data/v3/flagsV3';
import useStatusMigracao from '../../data/v3/useStatusMigracao';
import { useSincronizacaoV3 } from '../../data/v3/useSincronizacaoV3';
import { DadosContext } from './dadosContext';
import useAuth from './useAuth';

/**
 * Dados do casal. O caminho é escolhido UMA vez por usuário, pelo status da migração no household
 * (não pela flag): 'concluida' -> v3 (granular); qualquer outro -> v1 (documento único, intacto).
 * Se o status mudar depois (outro aparelho migrou ou reverteu), pede para recarregar em vez de trocar no meio.
 */
export default function DadosProvider({ children }) {
  const { usuario, usuarioAutorizado, usuarioUid } = useAuth();
  const email = (usuario?.email || '').toLowerCase();
  const statusMigracao = useStatusMigracao({ ativo: usuarioAutorizado, uid: usuarioUid });
  const [escolha, setEscolha] = useState({ uid: null, caminho: null });

  // Fixa o caminho na primeira decisão para este uid (ajuste no render, sem efeito).
  if (statusMigracao.decidido && escolha.uid !== usuarioUid) {
    setEscolha({ uid: usuarioUid, caminho: statusMigracao.status === 'concluida' ? 'v3' : 'v1' });
  }
  const caminho = usuarioAutorizado && escolha.uid === usuarioUid ? escolha.caminho : null;

  const v1 = useSincronizacaoV1({ usuarioAutorizado: usuarioAutorizado && caminho === 'v1', usuarioUid });
  const v3 = useSincronizacaoV3({ ativo: usuarioAutorizado && caminho === 'v3', usuarioUid, email });
  const { hidratado: hidratadoV1, setDados: setDadosV1 } = v1;
  const cdiProcessadoRef = useRef(false);

  // v1: atualiza o rendimento do CDI uma única vez por sessão, como antes (no v3 é a transação por data).
  useEffect(() => {
    if (caminho !== 'v1' || !hidratadoV1 || cdiProcessadoRef.current) return;
    cdiProcessadoRef.current = true;
    setDadosV1((prev) => aplicarRendimentoCDI(prev, dataAtualISO()));
  }, [caminho, hidratadoV1, setDadosV1]);

  // v3: o outro membro, no primeiro login depois da migração, entra em membros (se o e-mail estiver na lista).
  const household = statusMigracao.household;
  useEffect(() => {
    if (caminho !== 'v3' || !usuarioUid || !email || !household) return;
    garantirMembro(db, { uid: usuarioUid, email, household })
      .catch((erro) => console.warn('Não foi possível registrar o membro no household.', erro));
  }, [caminho, usuarioUid, email, household]);

  const base = caminho === 'v3' ? v3 : caminho === 'v1' ? v1 : { ...v1, hidratado: false, uidDadosCarregados: null };
  const statusAtual = statusMigracao.status;
  const recarregarNecessario = Boolean(caminho && statusMigracao.decidido && (
    (caminho === 'v1' && statusAtual === 'concluida') || (caminho === 'v3' && statusAtual !== 'concluida')
  ));
  const ehOwner = Boolean(usuarioUid && household?.membros?.[usuarioUid] === 'owner');

  const valor = {
    ...base,
    caminho,
    statusMigracao: statusAtual,
    household,
    recarregarNecessario,
    podeIniciarMigracao: caminho === 'v1' && podeIniciarMigracao(),
    ehOwner,
  };
  return <DadosContext.Provider value={valor}>{children}</DadosContext.Provider>;
}
