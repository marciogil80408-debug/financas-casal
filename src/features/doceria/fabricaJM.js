// Regras puras da conexão com a Fábrica JM (projeto jm-doceria), separadas do React para teste.
// Somente leitura: nada aqui grava no projeto da fábrica.

export const COLECOES_FABRICA = [
  ['transacoes', 'transacoes'],
  ['devedores', 'devedores'],
  ['contasPagar', 'contas_pagar'],
];

export const FABRICA_VAZIA = Object.freeze({ transacoes: [], devedores: [], contasPagar: [] });

/** Mensagem em português para erros de login e de leitura da fábrica. */
export const mensagemErroFabrica = (erro) => {
  const codigo = String(erro?.code || '').replace(/^firestore\//, '');
  switch (codigo) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos. Use a mesma conta do app JM Doceria.';
    case 'auth/invalid-email':
      return 'E-mail inválido.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.';
    case 'auth/user-disabled':
      return 'Esta conta da Fábrica JM está desativada.';
    case 'auth/network-request-failed':
    case 'unavailable':
      return 'Sem conexão com a Fábrica JM. Verifique a internet e tente de novo.';
    case 'permission-denied':
      return 'Sua conta da Fábrica JM não tem permissão para ler estes dados (precisa ser admin no app JM Doceria).';
    default:
      return `Não foi possível falar com a Fábrica JM (${codigo || 'erro desconhecido'}).`;
  }
};

/**
 * Liga os 3 listeners somente leitura. Sem usuário da fábrica: NENHUM listener (devolve função vazia).
 * `ouvir(colecao, aoDados, aoErro)` é o onSnapshot já amarrado ao banco da fábrica e devolve o cancelamento.
 */
export function ligarListenersFabrica({ usuario, ouvir, aoMudar, aoCarregarTudo, aoErrar }) {
  if (!usuario) return () => {};
  let ativo = true;
  const carregadas = new Set();
  const cancelamentos = COLECOES_FABRICA.map(([chave, colecao]) => {
    try {
      return ouvir(colecao, (docs) => {
        if (!ativo) return;
        aoMudar(chave, docs);
        carregadas.add(chave);
        if (carregadas.size === COLECOES_FABRICA.length) aoCarregarTudo();
      }, (erro) => {
        if (ativo) aoErrar(colecao, erro);
      });
    } catch (erro) {
      aoErrar(colecao, erro);
      return null;
    }
  }).filter(Boolean);
  return () => {
    ativo = false;
    cancelamentos.forEach((cancelar) => cancelar());
  };
}

/**
 * Envio do formulário de conexão. A senha é lida direto do campo (nunca vai para o estado do React)
 * e o campo é esvaziado na hora, antes mesmo da resposta do login.
 */
export async function submeterConexao(form, conectar) {
  const email = String(form.elements.email?.value || '').trim();
  const campoSenha = form.elements.senha;
  const senha = String(campoSenha?.value || '');
  if (campoSenha) campoSenha.value = '';
  if (!email || !senha) return { ok: false, mensagem: 'Informe o e-mail e a senha da Fábrica JM.' };
  return conectar(email, senha);
}
