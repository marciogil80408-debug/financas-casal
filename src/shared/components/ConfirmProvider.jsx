import { useCallback, useRef, useState } from 'react';
import ConfirmDialog from './ConfirmDialog';
import { ConfirmContext } from '../hooks/confirmContext';

/** Fornece `useConfirm()` para todo o app e renderiza um ConfirmDialog por vez. */
export default function ConfirmProvider({ children }) {
  const [pedido, setPedido] = useState(null);
  const resolverRef = useRef(null);

  const confirmar = useCallback((opcoes) => new Promise((resolve) => {
    // Um novo pedido cancela o anterior que ainda estiver aberto.
    resolverRef.current?.(false);
    resolverRef.current = resolve;
    setPedido(typeof opcoes === 'string' ? { mensagem: opcoes } : { ...(opcoes || {}) });
  }), []);

  const responder = useCallback((resultado) => {
    const resolver = resolverRef.current;
    resolverRef.current = null;
    setPedido(null);
    resolver?.(resultado === true);
  }, []);

  return (
    <ConfirmContext.Provider value={confirmar}>
      {children}
      {pedido && <ConfirmDialog {...pedido} onResponder={responder} />}
    </ConfirmContext.Provider>
  );
}
