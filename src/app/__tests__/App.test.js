// Fumaça da casca modular: App compõe abas, topo, menu e modais a partir dos providers
// (contextos falsos, sem Firebase). Pega prop faltando ou variável indefinida na composição.
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import App from '../App';
import { AuthContext } from '../providers/authContext';
import { DadosContext } from '../providers/dadosContext';
import ConfirmProvider from '../../shared/components/ConfirmProvider';
import { INITIAL_ATIVOS, normalizarAtivos, normalizarDados } from '../../data/normalizarDados';

beforeAll(() => {
  // useBrapi lê o token salvo no aparelho ao montar. Define um localStorage em memória
  // sem ler o global do Node (ler dispara um aviso experimental).
  const mapa = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    writable: true,
    value: {
      getItem: (chave) => (mapa.has(chave) ? mapa.get(chave) : null),
      setItem: (chave, valor) => mapa.set(chave, String(valor)),
      removeItem: (chave) => mapa.delete(chave),
    },
  });
});

const noop = () => {};
const auth = (extra = {}) => ({
  usuario: { uid: 'u1', email: 'marciogil80408@gmail.com' },
  usuarioUid: 'u1',
  usuarioAutorizado: true,
  authCarregando: false,
  entrando: false,
  erroAuth: '',
  entrarComGoogle: noop,
  encerrarSessao: noop,
  ...extra,
});
const dadosCtx = (extra = {}) => ({
  dados: normalizarDados({}),
  setDados: noop,
  ativos: normalizarAtivos(INITIAL_ATIVOS),
  setAtivos: noop,
  hidratado: true,
  uidDadosCarregados: 'u1',
  firebaseConectado: true,
  salvandoNuvem: false,
  avisoConflito: '',
  setAvisoConflito: noop,
  restaurarEstado: () => true,
  ...extra,
});
const renderizar = (valorAuth, valorDados) => renderToString(
  h(ConfirmProvider, null,
    h(AuthContext.Provider, { value: valorAuth },
      h(DadosContext.Provider, { value: valorDados }, h(App))))
).replace(/<!-- -->/g, '');

describe('App (casca modular)', () => {
  it('logado e hidratado: mostra o Início, menu, status da nuvem e saldos ocultos', () => {
    const html = renderizar(auth(), dadosCtx());
    expect(html).toContain('Visão Geral');
    expect(html).toContain('Radar B3');
    expect(html).toContain('Nuvem OK');
    expect(html).toContain('R$ •••••');
    // Fase 4 (Etapa C): rótulo neutro no lugar de "Top Compra Hoje".
    expect(html).toContain('Destaque pela sua regra');
    expect(html).not.toContain('Top Compra Hoje');
  });

  it('sem login: tela de entrada com Google', () => {
    const html = renderizar(auth({ usuario: null, usuarioUid: null, usuarioAutorizado: false }), dadosCtx());
    expect(html).toContain('Entrar com Google');
  });

  it('e-mail fora da lista: acesso restrito e botão Trocar conta', () => {
    const html = renderizar(auth({ usuario: { uid: 'x', email: 'outra@pessoa.com' }, usuarioAutorizado: false }), dadosCtx());
    expect(html).toContain('Acesso restrito a Márcio e Joélia');
    expect(html).toContain('Trocar conta');
  });

  it('dados ainda não hidratados: tela de carregamento', () => {
    expect(renderizar(auth(), dadosCtx({ hidratado: false }))).toContain('Carregando suas finanças...');
    expect(renderizar(auth({ authCarregando: true }), dadosCtx())).toContain('Validando sessão...');
  });

  it('aviso de conflito do sync v1 aparece no topo', () => {
    const html = renderizar(auth(), dadosCtx({ avisoConflito: 'Joélia acabou de atualizar — sua última ação não foi salva, refaça.' }));
    expect(html).toContain('Joélia acabou de atualizar');
    expect(html).toContain('Entendi');
  });
});
