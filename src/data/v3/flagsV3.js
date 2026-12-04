// Leitura dos parâmetros de URL da Fase 2 (?v3=1 e ?migracao=simular). Sem efeito colateral além do
// override ?v3, que fica salvo no aparelho para continuar valendo depois de recarregar.
import { FLAGS } from '../../config/flags';

export const CHAVE_OVERRIDE_V3 = 'financas_v3_override';

const parametros = () => (typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search));

/** Aplica ?v3=1 / ?v3=0 no localStorage e devolve se o override está ligado. */
export const lerOverrideV3 = () => {
  try {
    const valor = parametros().get('v3');
    if (valor === '1') localStorage.setItem(CHAVE_OVERRIDE_V3, '1');
    if (valor === '0') localStorage.removeItem(CHAVE_OVERRIDE_V3);
    return localStorage.getItem(CHAVE_OVERRIDE_V3) === '1';
  } catch {
    return false;
  }
};

/** Quem pode ver o botão "Iniciar migração": FLAGS.dadosV3 ou o override ?v3=1. */
export const podeIniciarMigracao = () => FLAGS.dadosV3 === true || lerOverrideV3();

/** ?migracao=simular: abre o modal de simulação (somente leitura) para usuário logado e autorizado. */
export const simulacaoPedidaNaUrl = () => parametros().get('migracao') === 'simular';
