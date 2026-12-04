// Sincronização granular do caminho v3 (households/casa-marcio-joelia/...).
// setDados(updater) e setAtivos(updater) têm a mesma assinatura do v1: nenhum handler muda.
// Por baixo: novo = updater(atual) -> calcularOperacoes(gravado, novo) -> writeBatch só do que mudou.
// A UI muda na hora (otimista) e depois pelo onSnapshot (que já inclui as gravações locais pendentes).
// Sem localStorage: o cache offline do Firestore assume.
import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../firebase';
import { INITIAL_ATIVOS, INITIAL_DATA, dataAtualISO, normalizarAtivos } from '../normalizarDados';
import { calcularOperacoes } from './calcularOperacoes';
import { montarDados } from './montarDados';
import { aplicarCDIv3, aplicarOperacoes, ouvirV3 } from './firestoreIo';

const mensagemErroGravacao = (erro) => {
  if (erro?.code === 'not-found') return 'Outra pessoa removeu um item que você estava alterando — sua última ação não foi salva. Os dados foram atualizados.';
  if (erro?.code === 'permission-denied') return 'A nuvem recusou a gravação (permissão). Sua última ação não foi salva.';
  return `Não foi possível salvar sua última ação (${erro?.code || erro?.message || 'erro'}). Os dados foram atualizados com a nuvem.`;
};

export function useSincronizacaoV3({ ativo, usuarioUid, email }) {
  const [dados, setDadosEstado] = useState(INITIAL_DATA);
  const [ativos, setAtivosEstado] = useState(INITIAL_ATIVOS);
  const [hidratado, setHidratado] = useState(false);
  const [uidDadosCarregados, setUidDadosCarregados] = useState(null);
  const [firebaseConectado, setFirebaseConectado] = useState(false);
  const [pendenteNoCache, setPendenteNoCache] = useState(false);
  const [gravacoesEmCurso, setGravacoesEmCurso] = useState(0);
  const [avisoConflito, setAvisoConflito] = useState('');
  const estadoRef = useRef(null);
  const cruRef = useRef(null);
  const posicoesRef = useRef({});
  const emailRef = useRef(email);
  const cdiRef = useRef({ feito: false, emCurso: false });

  useEffect(() => {
    emailRef.current = email;
  }, [email]);

  useEffect(() => {
    if (!ativo || !usuarioUid) return undefined;
    let vivo = true;
    let ultimaFonte = null;
    let agendado = false;
    // Vários listeners disparam pela mesma gravação: processa uma vez só, no fim da rodada.
    const processar = () => {
      agendado = false;
      if (!vivo || !ultimaFonte) return;
      const fonte = ultimaFonte;
      setFirebaseConectado(!fonte.doCache);
      setPendenteNoCache(fonte.pendente);
      if (!fonte.completo) return;
      const montado = montarDados(fonte);
      cruRef.current = { dados: montado.cru.dados, ativos: montado.cru.ativos };
      posicoesRef.current = montado.posicoes;
      estadoRef.current = { dados: montado.dados, ativos: montado.ativos };
      setDadosEstado(montado.dados);
      setAtivosEstado(montado.ativos);
      setUidDadosCarregados(usuarioUid);
      setHidratado(true);
    };
    const cancelar = ouvirV3(db, (fonte) => {
      ultimaFonte = fonte;
      if (!agendado) {
        agendado = true;
        window.setTimeout(processar, 0);
      }
    }, (erro) => {
      console.error('Falha ao ouvir os dados v3 no Firestore.', erro);
      if (!vivo) return;
      setFirebaseConectado(false);
      setAvisoConflito(`Não foi possível ler os dados da nuvem (${erro?.code || 'erro'}).`);
    });
    return () => {
      vivo = false;
      cancelar();
    };
  }, [ativo, usuarioUid]);

  /** Aplica uma mudança de estado: otimista na UI + só as operações necessárias no Firestore. */
  const aplicarMudanca = useCallback((transformar) => {
    const atual = estadoRef.current;
    if (!atual || !cruRef.current) return;
    const novo = transformar(atual);
    if (novo.dados === atual.dados && novo.ativos === atual.ativos) return;
    let resultado;
    try {
      resultado = calcularOperacoes(cruRef.current, novo, posicoesRef.current);
    } catch (erro) {
      console.error('Alteração recusada antes de gravar.', erro);
      setAvisoConflito(erro?.name === 'ErroDadosV3'
        ? `Alteração não salva: ${erro.message.replace('Dados com problema; nada foi gravado: ', '')}`
        : 'Alteração não salva (erro inesperado).');
      return;
    }
    estadoRef.current = novo;
    cruRef.current = { dados: novo.dados, ativos: novo.ativos };
    posicoesRef.current = { ...posicoesRef.current, ...resultado.posicoes };
    setDadosEstado(novo.dados);
    setAtivosEstado(novo.ativos);
    if (!resultado.ops.length) return;
    setGravacoesEmCurso((n) => n + 1);
    aplicarOperacoes(db, resultado.ops, emailRef.current)
      .catch((erro) => {
        console.error('Gravação v3 recusada.', erro);
        setAvisoConflito(mensagemErroGravacao(erro));
      })
      .finally(() => setGravacoesEmCurso((n) => Math.max(0, n - 1)));
  }, []);

  const setDados = useCallback((entrada) => aplicarMudanca((atual) => ({
    ...atual,
    dados: typeof entrada === 'function' ? entrada(atual.dados) : entrada,
  })), [aplicarMudanca]);
  const setAtivos = useCallback((entrada) => aplicarMudanca((atual) => ({
    ...atual,
    ativos: typeof entrada === 'function' ? entrada(atual.ativos) : entrada,
  })), [aplicarMudanca]);

  const restaurarEstado = useCallback((estado) => {
    aplicarMudanca(() => ({ dados: estado.dados, ativos: normalizarAtivos(estado.ativos) }));
    return true;
  }, [aplicarMudanca]);

  // CDI do dia: transação idempotente por data. Exige rede; sem rede tenta de novo quando conectar.
  useEffect(() => {
    if (!ativo || !hidratado || !firebaseConectado) return undefined;
    if (cdiRef.current.feito || cdiRef.current.emCurso) return undefined;
    cdiRef.current.emCurso = true;
    aplicarCDIv3(db, { hoje: dataAtualISO(), email: emailRef.current, estadoLocal: estadoRef.current, posicoes: posicoesRef.current })
      .then(() => { cdiRef.current.feito = true; })
      .catch((erro) => console.warn('CDI v3 não aplicado agora; nova tentativa ao reconectar.', erro))
      .finally(() => { cdiRef.current.emCurso = false; });
    return undefined;
  }, [ativo, hidratado, firebaseConectado]);

  return {
    dados,
    setDados,
    ativos,
    setAtivos,
    hidratado,
    uidDadosCarregados,
    firebaseConectado,
    salvandoNuvem: firebaseConectado && (gravacoesEmCurso > 0 || pendenteNoCache),
    avisoConflito,
    setAvisoConflito,
    restaurarEstado,
  };
}
