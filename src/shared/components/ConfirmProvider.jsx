import { useCallback, useRef, useState } from 'react';
import ConfirmDialog from './ConfirmDialog';
import { ConfirmContext } from '../hooks/confirmContext';

/**
 * Fornece `useConfirm()` para todo o app e renderiza um ConfirmDialog por vez.
 * Resposta: true/false; com `opcoes`, o `valor` da opção escolhida (ou null se cancelar).
 */
export default function ConfirmProvider({ children }) {
  const [pedido, setPedido] = useState(null);
  const resolverRef = useRef(null);
  const comOpcoesRef = useRef(false);

  const confirmar = useCallback((opcoes) => new Promise((resolve) => {
    // Um novo pedido cancela o anterior que ainda estiver aberto.
    resolverRef.current?.(comOpcoesRef.current ? null : false);
    resolverRef.current = resolve;
    const novo = typeof opcoes === 'string' ? { mensagem: opcoes } : { ...(opcoes || {}) };
    comOpcoesRef.current = Array.isArray(novo.opcoes);
    setPedido(novo);
  }), []);

  const responder = useCallback((resultado) => {
    const resolver = resolverRef.current;
    const comOpcoes = comOpcoesRef.current;
    resolverRef.current = null;
    setPedido(null);
    if (comOpcoes) resolver?.(resultado === false || resultado === undefined ? null : resultado);
    else resolver?.(resultado === true);
  }, []);

  return (
    <ConfirmContext.Provider value={confirmar}>
      {children}
      {pedido && <ConfirmDialog {...pedido} onResponder={responder} />}
    </ConfirmContext.Provider>
  );
}
