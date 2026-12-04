// Sessão e leitura da Fábrica JM. Desconectado: nenhum onSnapshot no projeto jm-doceria.
import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { collection, onSnapshot } from 'firebase/firestore';
import { authFabrica, dbFabrica } from '../../data/firebaseFabrica';
import { FABRICA_VAZIA, ligarListenersFabrica, mensagemErroFabrica } from './fabricaJM';

const leituraInicial = (uid) => ({ uid, dados: FABRICA_VAZIA, status: 'conectando', erro: '' });

export default function useFabricaJM() {
  const [usuario, setUsuario] = useState(() => authFabrica.currentUser);
  const [authPronto, setAuthPronto] = useState(false);
  const [leitura, setLeitura] = useState(() => leituraInicial(null));

  useEffect(() => onAuthStateChanged(authFabrica, (atual) => {
    setUsuario(atual);
    setAuthPronto(true);
  }), []);

  const uid = usuario?.uid ?? null;
  useEffect(() => {
    if (!uid) return undefined;
    // Atualiza só a leitura deste uid (descarta restos de uma sessão anterior).
    const atualizar = (mudar) => setLeitura((atual) => mudar(atual.uid === uid ? atual : leituraInicial(uid)));
    let comErro = false;
    return ligarListenersFabrica({
      usuario: { uid },
      ouvir: (colecao, aoDados, aoErro) => onSnapshot(
        collection(dbFabrica, colecao),
        (snapshot) => aoDados(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
        aoErro,
      ),
      aoMudar: (chave, docs) => atualizar((atual) => ({ ...atual, dados: { ...atual.dados, [chave]: docs } })),
      aoCarregarTudo: () => {
        if (!comErro) atualizar((atual) => ({ ...atual, status: 'conectada', erro: '' }));
      },
      aoErrar: (colecao, erro) => {
        comErro = true;
        console.warn(`Não foi possível ler a coleção ${colecao} da Fábrica JM.`, erro);
        atualizar((atual) => ({ ...atual, status: 'erro', erro: mensagemErroFabrica(erro) }));
      },
    });
  }, [uid]);

  const conectar = useCallback(async (email, senha) => {
    try {
      await signInWithEmailAndPassword(authFabrica, email, senha);
      return { ok: true };
    } catch (erro) {
      return { ok: false, mensagem: mensagemErroFabrica(erro) };
    }
  }, []);

  const desconectar = useCallback(async () => {
    setLeitura(leituraInicial(null));
    try {
      await signOut(authFabrica);
    } catch (erro) {
      console.error('Não foi possível desconectar da Fábrica JM.', erro);
    }
  }, []);

  const daSessao = Boolean(uid) && leitura.uid === uid;
  return {
    authPronto,
    usuario,
    fabrica: daSessao ? leitura.dados : FABRICA_VAZIA,
    status: !uid ? 'desconectada' : daSessao ? leitura.status : 'conectando',
    erro: daSessao ? leitura.erro : '',
    conectar,
    desconectar,
  };
}
