import { useContext } from 'react';
import { AuthContext } from './authContext';

/** Sessão Google do app principal. Uso: `const { usuario, usuarioAutorizado } = useAuth();` */
export default function useAuth() {
  const valor = useContext(AuthContext);
  if (!valor) throw new Error('useAuth precisa estar dentro do AuthProvider.');
  return valor;
}
