import { useEffect, useRef } from 'react';
import { useSincronizacaoV1 } from '../../data/legacy/sincronizacaoV1';
import { dataAtualISO } from '../../data/normalizarDados';
import { aplicarRendimentoCDI } from '../../features/contas/rendimentoCDI';
import { DadosContext } from './dadosContext';
import useAuth from './useAuth';

/** Dados do casal pelo caminho v1 (legado) + rendimento do CDI, como era no App. */
export default function DadosProvider({ children }) {
  const { usuarioAutorizado, usuarioUid } = useAuth();
  const sincronizacao = useSincronizacaoV1({ usuarioAutorizado, usuarioUid });
  const { hidratado, setDados } = sincronizacao;
  const cdiProcessadoRef = useRef(false);

  // Atualiza o rendimento do CDI uma única vez por sessão, depois que os dados são hidratados.
  useEffect(() => {
    if (!hidratado || cdiProcessadoRef.current) return;
    cdiProcessadoRef.current = true;
    setDados((prev) => aplicarRendimentoCDI(prev, dataAtualISO()));
  }, [hidratado, setDados]);

  return <DadosContext.Provider value={sincronizacao}>{children}</DadosContext.Provider>;
}
