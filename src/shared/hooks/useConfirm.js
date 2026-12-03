import { useContext } from 'react';
import { ConfirmContext } from './confirmContext';

const semProvider = () => {
  console.error('useConfirm usado fora do ConfirmProvider; ação cancelada.');
  return Promise.resolve(false);
};

/**
 * Substitui o confirm nativo do navegador. Uso: `const confirmar = useConfirm();`
 * `if (!(await confirmar({ titulo, mensagem, perigo: true }))) return;`
 * Aceita também uma string (vira a mensagem). Resolve true/false.
 */
export default function useConfirm() {
  return useContext(ConfirmContext) || semProvider;
}
