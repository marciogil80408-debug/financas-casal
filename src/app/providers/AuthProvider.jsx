import { useEffect, useState } from 'react';
import {
  getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut
} from 'firebase/auth';
import { auth, googleProvider } from '../../data/firebase';
import { AuthContext } from './authContext';

const ALLOWED_EMAILS = ['marciogil80408@gmail.com', 'joeliasoares16@gmail.com'];

/** Login Google do app principal (movido de App.jsx sem mudar lógica). */
export default function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [authCarregando, setAuthCarregando] = useState(true);
  const [entrando, setEntrando] = useState(false);
  const [erroAuth, setErroAuth] = useState('');
  const usuarioAutorizado = Boolean(
    usuario?.email && ALLOWED_EMAILS.includes(usuario.email.toLowerCase())
  );
  const usuarioUid = usuario?.uid ?? null;

  useEffect(() => {
    let ativo = true;
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        if (!ativo) return;
        setUsuario(user);
        setAuthCarregando(false);
        if (user) setErroAuth('');
      },
      (error) => {
        console.error('Não foi possível validar a sessão do Firebase.', error);
        if (!ativo) return;
        setErroAuth('Não foi possível validar sua sessão. Tente novamente.');
        setAuthCarregando(false);
      }
    );

    getRedirectResult(auth).catch((error) => {
      console.error('Não foi possível concluir o login com redirecionamento.', error);
      if (ativo) setErroAuth('Não foi possível concluir o login com Google. Tente novamente.');
    });

    return () => {
      ativo = false;
      unsubscribe();
    };
  }, []);

  const entrarComGoogle = async () => {
    setEntrando(true);
    setErroAuth('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      if (error.code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectError) {
          console.error('Não foi possível iniciar o login com redirecionamento.', redirectError);
          setErroAuth('Não foi possível abrir o login do Google. Verifique a conexão e tente novamente.');
        }
      } else {
        console.error('Não foi possível entrar com Google.', error);
        setErroAuth('Não foi possível entrar com Google. Tente novamente.');
      }
    } finally {
      setEntrando(false);
    }
  };

  const encerrarSessao = () => {
    signOut(auth).catch((error) => {
      console.error('Não foi possível encerrar a sessão do Firebase.', error);
      setErroAuth('Não foi possível sair da conta. Tente novamente.');
    });
  };

  const valor = {
    usuario,
    usuarioUid,
    usuarioAutorizado,
    authCarregando,
    entrando,
    erroAuth,
    entrarComGoogle,
    encerrarSessao,
  };
  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}
