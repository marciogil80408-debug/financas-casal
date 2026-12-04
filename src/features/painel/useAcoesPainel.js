// Ações do painel "Como estou". Só uma: salvar a renda real do mês em `rendasMensais` (config/geral),
// pelo setDados existente — o diff v3 transforma isso em 1 update do campo em config/geral.
// Sem import de Firebase, sem efeito: roda só quando a pessoa confirma o modal.
import { REGEX_MES_RENDA, registrarRendaMensal } from '../../data/rendasMensais';

export default function useAcoesPainel({ setDados, usuario }) {
  const salvarRendaMensal = ({ mes, valor }) => {
    const numero = Number(valor);
    if (!REGEX_MES_RENDA.test(mes) || !Number.isFinite(numero) || numero <= 0) return false;
    const atualizadoPor = String(usuario?.email || '').toLowerCase();
    setDados((prev) => registrarRendaMensal(prev, { mes, valor: numero, atualizadoPor }));
    return true;
  };
  return { salvarRendaMensal };
}
