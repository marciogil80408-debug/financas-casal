import { useEffect, useState } from 'react';
import { hojeISO } from '../../utils/datas';

/**
 * Relógio único do app: data local 'AAAA-MM-DD' que se atualiza na virada do dia
 * e quando a aba volta ao foco (celular que ficou dormindo).
 */
export default function useHoje() {
  const [hoje, setHoje] = useState(() => hojeISO());

  useEffect(() => {
    const atualizar = () => setHoje(hojeISO());
    const agora = new Date();
    const proximaMeiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 0, 0, 1);
    const timer = window.setTimeout(atualizar, Math.max(1000, proximaMeiaNoite.getTime() - agora.getTime()));
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') atualizar();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    window.addEventListener('focus', atualizar);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', aoVoltar);
      window.removeEventListener('focus', atualizar);
    };
  }, [hoje]);

  return hoje;
}
