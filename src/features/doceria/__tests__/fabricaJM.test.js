// Etapa C1/C3: Fábrica JM só lê depois do login; desconectado não abre nenhum listener.
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COLECOES_FABRICA, ligarListenersFabrica, mensagemErroFabrica, submeterConexao,
} from '../fabricaJM';

const fake = vi.hoisted(() => ({ usuario: null, onSnapshot: null }));

vi.mock('../../../data/firebaseFabrica', () => ({
  dbFabrica: { fake: 'db-fabrica' },
  authFabrica: {
    get currentUser() { return fake.usuario; },
  },
}));
vi.mock('firebase/firestore', async (original) => {
  fake.onSnapshot = vi.fn(() => () => {});
  return { ...(await original()), onSnapshot: fake.onSnapshot, collection: vi.fn((db, nome) => ({ db, nome })) };
});

const { default: DoceriaTab } = await import('../DoceriaTab');
const { default: CartaoFabricaJM } = await import('../CartaoFabricaJM');
const { default: ConfirmProvider } = await import('../../../shared/components/ConfirmProvider');
const { normalizarDados } = await import('../../../data/normalizarDados');

const noop = () => {};
const renderizarDoceria = () => renderToString(h(ConfirmProvider, null, h(DoceriaTab, {
  dados: normalizarDados({}), cartoes: [], comprasCartao: [], hojeISO: '2026-12-07', ocultarSaldos: true,
  onAbrirLancamento: noop, onRemoverMovimento: noop, onRetirada: noop, onSalvarReceita: noop,
  onExcluirReceita: noop, onRegistrarVenda: noop, onAtualizarCaixaGiro: noop, onFazerAcertoJM: noop,
}))).replace(/<!-- -->/g, '');

/** onSnapshot falso: guarda os callbacks de cada coleção e conta quantos listeners foram abertos. */
const criarOuvinte = () => {
  const abertos = [];
  const cancelados = [];
  const ouvir = vi.fn((colecao, aoDados, aoErro) => {
    abertos.push({ colecao, aoDados, aoErro });
    return () => cancelados.push(colecao);
  });
  return { ouvir, abertos, cancelados };
};
const callbacks = () => ({ aoMudar: vi.fn(), aoCarregarTudo: vi.fn(), aoErrar: vi.fn() });

beforeEach(() => {
  fake.usuario = null;
  fake.onSnapshot?.mockClear();
});

describe('ligarListenersFabrica', () => {
  it('sem usuário da fábrica: zero listeners', () => {
    const { ouvir } = criarOuvinte();
    const cancelar = ligarListenersFabrica({ usuario: null, ouvir, ...callbacks() });
    expect(ouvir).not.toHaveBeenCalled();
    expect(() => cancelar()).not.toThrow();
  });

  it('com usuário: exatamente 3 listeners (transacoes, devedores, contas_pagar) e o cancelamento fecha os 3', () => {
    const { ouvir, abertos, cancelados } = criarOuvinte();
    const cancelar = ligarListenersFabrica({ usuario: { uid: 'f1' }, ouvir, ...callbacks() });
    expect(ouvir).toHaveBeenCalledTimes(3);
    expect(abertos.map((item) => item.colecao)).toEqual(COLECOES_FABRICA.map(([, colecao]) => colecao));
    cancelar();
    expect(cancelados).toHaveLength(3);
  });

  it('avisa "tudo carregado" só depois das 3 coleções, e ignora resposta após cancelar', () => {
    const { ouvir, abertos } = criarOuvinte();
    const cb = callbacks();
    const cancelar = ligarListenersFabrica({ usuario: { uid: 'f1' }, ouvir, ...cb });
    abertos[0].aoDados([{ id: 't1' }]);
    abertos[1].aoDados([]);
    expect(cb.aoCarregarTudo).not.toHaveBeenCalled();
    abertos[2].aoDados([]);
    expect(cb.aoCarregarTudo).toHaveBeenCalledTimes(1);
    expect(cb.aoMudar).toHaveBeenCalledWith('transacoes', [{ id: 't1' }]);
    cancelar();
    abertos[0].aoDados([{ id: 'tarde' }]);
    expect(cb.aoMudar).toHaveBeenCalledTimes(3);
  });

  it('permission-denied no listener chega ao aoErrar e vira a mensagem certa', () => {
    const { ouvir, abertos } = criarOuvinte();
    const cb = callbacks();
    ligarListenersFabrica({ usuario: { uid: 'f1' }, ouvir, ...cb });
    const erro = { code: 'permission-denied' };
    abertos[2].aoErro(erro);
    expect(cb.aoErrar).toHaveBeenCalledWith('contas_pagar', erro);
    expect(mensagemErroFabrica(erro)).toBe('Sua conta da Fábrica JM não tem permissão para ler estes dados (precisa ser admin no app JM Doceria).');
  });
});

describe('mensagemErroFabrica', () => {
  it('traduz os erros de login pedidos na OS', () => {
    expect(mensagemErroFabrica({ code: 'auth/invalid-credential' })).toBe('E-mail ou senha incorretos. Use a mesma conta do app JM Doceria.');
    expect(mensagemErroFabrica({ code: 'auth/too-many-requests' })).toBe('Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.');
    expect(mensagemErroFabrica({ code: 'auth/network-request-failed' })).toMatch(/Sem conexão/);
    expect(mensagemErroFabrica({ code: 'algo/novo' })).toMatch(/algo\/novo/);
  });
});

describe('submeterConexao', () => {
  const formulario = (email, senha) => ({ elements: { email: { value: email }, senha: { value: senha } } });

  it('passa e-mail e senha ao login e esvazia o campo da senha (a senha não fica guardada)', async () => {
    const form = formulario(' jm@exemplo.com ', 'segredo123');
    const conectar = vi.fn(async () => ({ ok: true }));
    const resultado = await submeterConexao(form, conectar);
    expect(resultado).toEqual({ ok: true });
    expect(conectar).toHaveBeenCalledWith('jm@exemplo.com', 'segredo123');
    expect(form.elements.senha.value).toBe('');
  });

  it('com erro de login também não sobra senha no campo e devolve a mensagem', async () => {
    const form = formulario('jm@exemplo.com', 'errada');
    const resultado = await submeterConexao(form, async () => ({ ok: false, mensagem: 'E-mail ou senha incorretos.' }));
    expect(resultado.ok).toBe(false);
    expect(form.elements.senha.value).toBe('');
  });

  it('sem senha não chama o login', async () => {
    const conectar = vi.fn();
    const resultado = await submeterConexao(formulario('jm@exemplo.com', ''), conectar);
    expect(conectar).not.toHaveBeenCalled();
    expect(resultado.ok).toBe(false);
  });
});

describe('DoceriaTab + Fábrica JM', () => {
  it('desconectada: enquanto verifica a sessão e depois, com o formulário, nenhum onSnapshot', () => {
    expect(renderizarDoceria()).toContain('Verificando sessão da Fábrica JM');
    const html = renderToString(h(CartaoFabricaJM, {
      authPronto: true, usuario: null, status: 'desconectada', erro: '', conectar: noop, desconectar: noop,
    }));
    expect(html).toContain('Conectar à Fábrica JM');
    const campoSenha = (html.match(/<input[^>]*>/g) || []).find((tag) => tag.includes('name="senha"')) || '';
    expect(campoSenha).toContain('type="password"');
    expect(campoSenha).not.toContain('value=');
    expect(html).not.toContain('Desconectar da fábrica');
    expect(fake.onSnapshot).not.toHaveBeenCalled();
  });

  it('com sessão da fábrica: mostra o e-mail conectado e o botão "Desconectar da fábrica"', () => {
    fake.usuario = { uid: 'f1', email: 'fabrica@exemplo.com' };
    const html = renderizarDoceria();
    expect(html).toContain('fabrica@exemplo.com');
    expect(html).toContain('Desconectar da fábrica');
    expect(html).not.toContain('Conectar à Fábrica JM');
  });
});
