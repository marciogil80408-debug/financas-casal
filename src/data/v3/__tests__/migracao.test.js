import { describe, expect, it, vi } from 'vitest';
import {
  LEASE_MS,
  avaliarLease,
  executarMigracao,
  operacoesDeLimpeza,
  planejarMigracao,
  textoRelatorio,
  verificarCopia,
} from '../migracao';
import { fonteDosSets } from '../montarDados';
import { clonar, criarBancoMemoria, fixtureRica } from './auxiliares';

const AGORA = Date.UTC(2026, 11, 7, 15, 0, 0);

/** io falso: legado em memória (que pode mudar a cada leitura) + banco v3 em memória. */
const criarIo = ({ leituras, banco = criarBancoMemoria(), lease = { ok: true }, concluir = () => ({ ok: true }) }) => {
  let indice = 0;
  const io = {
    banco,
    adquirirLease: vi.fn(async () => lease),
    congelarLegado: vi.fn(async () => ({ criado: true })),
    lerLegado: vi.fn(async () => clonar(leituras[Math.min(indice++, leituras.length - 1)])),
    listarIdsV3: vi.fn(async () => banco.ids()),
    gravarOps: vi.fn(async (ops) => banco.aplicar(ops)),
    lerV3: vi.fn(async () => banco.fonte()),
    concluir: vi.fn(async (args) => concluir(args)),
    liberarLease: vi.fn(async () => {}),
    registrarUsuario: vi.fn(async () => {}),
  };
  return io;
};

describe('planejarMigracao', () => {
  it('é determinístico: duas execuções geram as mesmas operações, contagens e hash', () => {
    expect(planejarMigracao(fixtureRica())).toEqual(planejarMigracao(clonar(fixtureRica())));
  });

  it('conta documentos por coleção', () => {
    const { contagens } = planejarMigracao(fixtureRica());
    expect(contagens).toMatchObject({ 'config/geral': 1, cards: 2, purchases: 2, statements: 1, contas: 7, extratoRendas: 2, ativos: 2 });
  });

  it('id repetido (ex.: conciliação 2x no mesmo dia) aborta e lista o caso, sem gravar', () => {
    const legado = fixtureRica();
    const conciliacao = { id: 'conciliacao-nubankMarcio-2026-12-06', data: '2026-12-06', tipo: 'rendimento', valor: 5 };
    legado.dados.extratoRendas.push(conciliacao, { ...conciliacao, valor: 7 });
    const plano = planejarMigracao(legado);
    expect(plano.ops).toEqual([]);
    expect(plano.problemas).toEqual([{ colecao: 'extratoRendas', tipo: 'id_duplicado', id: 'conciliacao-nubankMarcio-2026-12-06', posicoes: [2, 3] }]);
    expect(textoRelatorio(plano)).toContain('ABORTADA');
    expect(textoRelatorio(plano)).not.toContain('67080');
  });

  it('item sem id e ativo sem ticker abortam (nenhum id é inventado)', () => {
    const legado = fixtureRica();
    legado.dados.movimentosDoceria.push({ tipo: 'saida', valor: 10 });
    legado.ativos.push({ ticker: '', tipo: 'fiis' });
    const { problemas, ops } = planejarMigracao(legado);
    expect(ops).toEqual([]);
    expect(problemas).toEqual(expect.arrayContaining([
      { colecao: 'doceriaMovimentos', tipo: 'sem_id', posicoes: [1] },
      { colecao: 'ativos', tipo: 'sem_ticker', posicoes: [2] },
    ]));
  });

  it('cópia sem diferença: a verificação não acusa nada', () => {
    const legado = fixtureRica();
    expect(verificarCopia(fonteDosSets(planejarMigracao(legado).ops), legado)).toEqual([]);
  });

  it('verificação acusa diferença (só o caminho, sem valor)', () => {
    const legado = fixtureRica();
    const fonte = fonteDosSets(planejarMigracao(legado).ops);
    fonte.colecoes.purchases[0].data.valorParcela = 999;
    expect(verificarCopia(fonte, legado)).toEqual(['dados.comprasCartao.0.valorParcela']);
  });
});

describe('avaliarLease (trava de 10 min)', () => {
  it('casa inexistente: cria e entra', () => {
    expect(avaliarLease(null, AGORA)).toMatchObject({ pode: true, criar: true });
  });
  it('lease válido de outro aparelho: espera', () => {
    expect(avaliarLease({ migracao: { status: 'em_andamento', por: 'joelia', leaseAte: AGORA + 1000 } }, AGORA))
      .toMatchObject({ pode: false, motivo: 'em_andamento', por: 'joelia' });
  });
  it('lease vencido: pode assumir', () => {
    expect(avaliarLease({ migracao: { status: 'em_andamento', leaseAte: AGORA - 1 } }, AGORA)).toMatchObject({ pode: true, motivo: 'lease_vencido' });
  });
  it('revertida ou nao_iniciada: pode; concluida: não', () => {
    expect(avaliarLease({ migracao: { status: 'revertida' } }, AGORA).pode).toBe(true);
    expect(avaliarLease({ migracao: { status: 'nao_iniciada' } }, AGORA).pode).toBe(true);
    expect(avaliarLease({ migracao: { status: 'concluida' } }, AGORA)).toMatchObject({ pode: false, motivo: 'ja_concluida' });
  });
});

describe('executarMigracao', () => {
  it('caminho feliz: congela, copia, verifica, conclui e registra o usuário', async () => {
    const io = criarIo({ leituras: [fixtureRica()] });
    const relatorio = await executarMigracao(io, { uid: 'u1', email: 'marciogil80408@gmail.com', agora: () => AGORA });
    expect(relatorio).toMatchObject({ status: 'concluida', copias: 1, tentativas: 1, revOrigem: 41 });
    expect(io.adquirirLease).toHaveBeenCalledWith(expect.objectContaining({ leaseAteMs: AGORA + LEASE_MS }));
    expect(io.congelarLegado).toHaveBeenCalledTimes(1);
    expect(io.concluir).toHaveBeenCalledWith(expect.objectContaining({ revOrigem: 41, hashOrigem: relatorio.hashOrigem }));
    expect(io.registrarUsuario).toHaveBeenCalledTimes(1);
    expect(io.liberarLease).not.toHaveBeenCalled();
  });

  it('rev do legado mudou durante a cópia: refaz a cópia (idempotente) e só então conclui', async () => {
    const antes = fixtureRica();
    const depois = fixtureRica();
    depois.dados.rev = 42;
    depois.dados.comprasCartao.push({ id: 12, cartaoId: 1, descricao: 'Feita no meio', tipo: 'avista', valorParcela: 10, dataISO: '2026-12-07' });
    // leituras: plano(1) -> releitura(2, mudou) -> plano(3) -> releitura(4, igual)
    const io = criarIo({ leituras: [antes, depois, depois, depois] });
    const relatorio = await executarMigracao(io, { uid: 'u1', email: 'm@x', agora: () => AGORA });
    expect(relatorio).toMatchObject({ status: 'concluida', copias: 2, revOrigem: 42 });
    expect(io.banco.ids().purchases.sort()).toEqual(['10', '11', '12']);
  });

  it('problema nos dados: aborta sem gravar e devolve a trava', async () => {
    const legado = fixtureRica();
    legado.dados.receitasSalvas.push({ nome: 'Sem id' });
    const io = criarIo({ leituras: [legado] });
    const relatorio = await executarMigracao(io, { uid: 'u1', email: 'm@x', agora: () => AGORA });
    expect(relatorio).toMatchObject({ status: 'abortada', motivo: 'problemas_nos_dados' });
    expect(relatorio.problemas).toEqual([{ colecao: 'receitas', tipo: 'sem_id', posicoes: [1] }]);
    expect(io.gravarOps).not.toHaveBeenCalled();
    expect(io.liberarLease).toHaveBeenCalledTimes(1);
  });

  it('outro aparelho com a trava: não faz nada', async () => {
    const io = criarIo({ leituras: [fixtureRica()], lease: { ok: false, motivo: 'em_andamento', por: 'joelia' } });
    const relatorio = await executarMigracao(io, { uid: 'u1', email: 'm@x', agora: () => AGORA });
    expect(relatorio.status).toBe('ocupada');
    expect(io.congelarLegado).not.toHaveBeenCalled();
  });

  it('nova execução apaga sobras de uma tentativa anterior e chega ao mesmo conteúdo', async () => {
    const banco = criarBancoMemoria();
    banco.aplicar([{ tipo: 'set', colecao: 'purchases', id: '999', dados: { id: 999, _pos: 9 } }]);
    const io = criarIo({ leituras: [fixtureRica()], banco });
    const relatorio = await executarMigracao(io, { uid: 'u1', email: 'm@x', agora: () => AGORA });
    expect(relatorio).toMatchObject({ status: 'concluida', removidosDeTentativaAnterior: 1 });
    expect(operacoesDeLimpeza({ purchases: ['999', '10'] }, [{ tipo: 'set', colecao: 'purchases', id: '10' }]))
      .toEqual([{ tipo: 'delete', colecao: 'purchases', id: '999' }]);
  });

  it('conclusão recusada (rev mudou no último instante) e legado sempre mudando: desiste sem concluir', async () => {
    const io = criarIo({ leituras: [fixtureRica()], concluir: () => ({ ok: false, motivo: 'rev_mudou' }) });
    const relatorio = await executarMigracao(io, { uid: 'u1', email: 'm@x', agora: () => AGORA });
    expect(relatorio).toMatchObject({ status: 'abortada', motivo: 'legado_mudando_durante_a_copia', tentativas: 3 });
    expect(io.liberarLease).toHaveBeenCalledTimes(1);
  });
});
