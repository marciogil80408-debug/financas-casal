// "Sair e apagar os dados deste aparelho": encerra as sessões (casal e Fábrica JM), apaga o cache offline do Firestore
// (IndexedDB) e as cópias do casal no localStorage. NÃO toca em nada na nuvem.
import { signOut } from 'firebase/auth';
import { clearIndexedDbPersistence, terminate } from 'firebase/firestore';
import { auth, db } from './firebase';

export const CHAVES_LOCAIS_DO_CASAL = [
  'marcio_joelia_v2_dados',
  'marcio_joelia_v2_ativos',
  'financas_backup_pre_v2',
  'financas_v3_override',
  'financas_v3_status',
  'brapi_token_v1',
  'financas_casal_cripto_cache',
  'financas_casal_cripto_sync',
];

export async function sairEApagarDadosDoAparelho() {
  try {
    await signOut(auth);
  } catch (erro) {
    console.error('Não foi possível encerrar a sessão.', erro);
  }
  try {
    // Sessão da Fábrica JM (e-mail e senha) também sai deste aparelho.
    const { authFabrica } = await import('./firebaseFabrica');
    await signOut(authFabrica);
  } catch (erro) {
    console.error('Não foi possível encerrar a sessão da Fábrica JM.', erro);
  }
  try {
    await terminate(db);
    await clearIndexedDbPersistence(db);
  } catch (erro) {
    // Outra aba aberta segura o cache: o usuário é avisado e o restante continua.
    console.error('Não foi possível apagar o cache offline do Firestore.', erro);
    window.alert('Não foi possível apagar o cache offline (feche as outras abas do app e tente de novo). As cópias locais foram apagadas.');
  }
  for (const chave of CHAVES_LOCAIS_DO_CASAL) {
    try { localStorage.removeItem(chave); } catch { /* sem acesso ao armazenamento */ }
  }
  window.location.reload();
}
