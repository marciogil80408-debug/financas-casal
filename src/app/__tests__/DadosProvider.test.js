// Etapa C3: o caminho (v1/v3) vem do status da migração, nunca da flag; mudança com o app aberto
// pede recarga e bloqueia gravações; botão de migrar só com flag ou ?v3=1.
import { createElement as h, useContext } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { caminhoPeloStatus, mostrarIniciarMigracao, precisaRecarregar } from '../providers/caminhoDados';

const fake = vi.hoisted(() => ({
  flags: { dadosV3: false },
  statusSequencia: [],
  chamadasStatus: 0,
  v1: null,
  v3: null,
}));

const statusDecidido = (status) => ({ uid: 'u1', decidido: true, status, household: null, erro: '' });
const STATUS_CARREGANDO = { uid: null, decidido: false, status: 'carregando', household: null, erro: '' };

vi.mock('../../config/flags', () => ({ FLAGS: fake.flags }));
vi.mock('../../data/firebase', () => ({ db: { fake: 'db' } }));
vi.mock('../../data/v3/firestoreIo', () => ({ garantirMembro: vi.fn(async () => false) }));
vi.mock('../providers/useAuth', () => ({
  default: () => ({ usuario: { uid: 'u1', email: 'marciogil80408@gmail.com' }, usuarioUid: 'u1', usuarioAutorizado: true }),
}));
vi.mock('../../data/v3/useStatusMigracao', () => ({
  default: () => {
    // Devolve a sequência configurada: cada nova renderização avança (simula o status mudando com o app aberto).
    const indice = Math.min(fake.chamadasStatus, fake.statusSequencia.length - 1);
    fake.chamadasStatus += 1;
    return fake.statusSequencia[indice];
  },
}));
vi.mock('../../data/legacy/sincronizacaoV1', () => ({ useSincronizacaoV1: (args) => fake.v1(args) }));
vi.mock('../../data/v3/useSincronizacaoV3', () => ({ useSincronizacaoV3: (args) => fake.v3(args) }));

const { default: DadosProvider } = await import('../providers/DadosProvider');
const { DadosContext } = await import('../providers/dadosContext');

const sincronizacaoFalsa = (nome) => {
  const chamadas = [];
  const setDados = vi.fn();
  const setAtivos = vi.fn();
  const restaurarEstado = vi.fn(() => true);
  const hook = (args) => {
    chamadas.push(args);
    return {
      origem: nome, dados: { origem: nome }, setDados, ativos: [], setAtivos, hidratado: true, uidDadosCarregados: 'u1',
      firebaseConectado: true, salvandoNuvem: false, avisoConflito: '', setAvisoConflito: () => {}, restaurarEstado,
    };
  };
  return { hook, chamadas, setDados, setAtivos, restaurarEstado };
};

let v1;
let v3;
const renderizar = (...sequencia) => {
  fake.statusSequencia = sequencia;
  fake.chamadasStatus = 0;
  let valor = null;
  const Leitor = () => {
    valor = useContext(DadosContext);
    return null;
  };
  renderToString(h(DadosProvider, null, h(Leitor)));
  return valor;
};
const ultima = (lista) => lista[lista.length - 1];

beforeAll(() => {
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
beforeEach(() => {
  fake.flags.dadosV3 = false;
  localStorage.removeItem('financas_v3_override');
  v1 = sincronizacaoFalsa('v1');
  v3 = sincronizacaoFalsa('v3');
  fake.v1 = v1.hook;
  fake.v3 = v3.hook;
});
afterEach(() => vi.unstubAllGlobals());

describe('DadosProvider — escolha do caminho', () => {
  it('status concluida -> v3 com a flag DESLIGADA (v1 fica sem listener)', () => {
    const valor = renderizar(statusDecidido('concluida'));
    expect(valor.caminho).toBe('v3');
    expect(valor.origem).toBe('v3');
    expect(ultima(v3.chamadas).ativo).toBe(true);
    expect(ultima(v1.chamadas).usuarioAutorizado).toBe(false);
  });

  it('status concluida -> v3 também com a flag LIGADA (a flag não escolhe caminho)', () => {
    fake.flags.dadosV3 = true;
    const valor = renderizar(statusDecidido('concluida'));
    expect(valor.caminho).toBe('v3');
    expect(valor.podeIniciarMigracao).toBe(false);
  });

  it.each(['nao_iniciada', 'em_andamento', 'revertida'])('status %s -> v1 (v3 desligado)', (status) => {
    const valor = renderizar(statusDecidido(status));
    expect(valor.caminho).toBe('v1');
    expect(valor.origem).toBe('v1');
    expect(ultima(v1.chamadas).usuarioAutorizado).toBe(true);
    expect(ultima(v3.chamadas).ativo).toBe(false);
    expect(valor.recarregarNecessario).toBe(false);
  });

  it('antes de decidir: nenhum caminho ativo e o app fica carregando', () => {
    const valor = renderizar(STATUS_CARREGANDO);
    expect(valor.caminho).toBe(null);
    expect(valor.hidratado).toBe(false);
    expect(ultima(v1.chamadas).usuarioAutorizado).toBe(false);
    expect(ultima(v3.chamadas).ativo).toBe(false);
  });

  it('abriu no v1 e o status virou concluida: aviso de recarregar e NENHUMA gravação no legado', () => {
    const valor = renderizar(statusDecidido('nao_iniciada'), statusDecidido('concluida'));
    expect(valor.caminho).toBe('v1');
    expect(valor.recarregarNecessario).toBe(true);
    // v1 desligado (sem listener e sem gravação) e setters bloqueados.
    expect(ultima(v1.chamadas).usuarioAutorizado).toBe(false);
    valor.setDados((prev) => ({ ...prev, mudou: true }));
    valor.setAtivos([]);
    expect(valor.restaurarEstado({ dados: {}, ativos: [] })).toBe(false);
    expect(v1.setDados).not.toHaveBeenCalled();
    expect(v1.setAtivos).not.toHaveBeenCalled();
    expect(v1.restaurarEstado).not.toHaveBeenCalled();
    expect(ultima(v3.chamadas).ativo).toBe(false);
  });

  it('abriu no v3 e o status virou revertida: também pede recarga e bloqueia', () => {
    const valor = renderizar(statusDecidido('concluida'), statusDecidido('revertida'));
    expect(valor.caminho).toBe('v3');
    expect(valor.recarregarNecessario).toBe(true);
    valor.setDados({});
    expect(v3.setDados).not.toHaveBeenCalled();
  });
});

describe('DadosProvider — botão "Iniciar migração v3"', () => {
  it('flag desligada e sem ?v3=1: não aparece', () => {
    expect(renderizar(statusDecidido('nao_iniciada')).podeIniciarMigracao).toBe(false);
  });

  it('flag ligada: aparece (no v1)', () => {
    fake.flags.dadosV3 = true;
    expect(renderizar(statusDecidido('nao_iniciada')).podeIniciarMigracao).toBe(true);
  });

  it('?v3=1 na URL: aparece mesmo com a flag desligada', () => {
    vi.stubGlobal('window', { location: { search: '?v3=1' } });
    expect(renderizar(statusDecidido('nao_iniciada')).podeIniciarMigracao).toBe(true);
  });
});

describe('caminhoDados (funções puras)', () => {
  it('caminho, recarga e botão', () => {
    expect(caminhoPeloStatus('concluida')).toBe('v3');
    expect(caminhoPeloStatus('em_andamento')).toBe('v1');
    expect(precisaRecarregar('v1', 'concluida')).toBe(true);
    expect(precisaRecarregar('v1', 'em_andamento')).toBe(false);
    expect(precisaRecarregar('v3', 'concluida')).toBe(false);
    expect(precisaRecarregar('v3', 'concluida', false)).toBe(false);
    expect(precisaRecarregar(null, 'concluida')).toBe(false);
    expect(mostrarIniciarMigracao('v3', true)).toBe(false);
    expect(mostrarIniciarMigracao('v1', false)).toBe(false);
    expect(mostrarIniciarMigracao('v1', true)).toBe(true);
  });
});
