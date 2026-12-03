import { useContext } from 'react';
import { DadosContext } from './dadosContext';

/** Dados do casal + status de sincronização. Uso: `const { dados, setDados } = useDados();` */
export default function useDados() {
  const valor = useContext(DadosContext);
  if (!valor) throw new Error('useDados precisa estar dentro do DadosProvider.');
  return valor;
}
