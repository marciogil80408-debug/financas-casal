import { describe, expect, it } from 'vitest';
import { AVISO_ORCAMENTO, ESPERA_RETRY_MS, criarClienteBrapi, tetoDoJob } from '../lib/brapi.mjs';

const ok = (preco, variacao = 0.5) => ({ ok: true, status: 200, json: async () => ({ results: [{ regularMarketPrice: preco, regularMarketChangePercent: variacao }] }) });
const erro = (status) => ({ ok: false, status, json: async () => ({ error: true }) });
const semEspera = async () => {};

describe('cliente Brapi com orçamento', () => {
  it('teto do job = limiteBrapiMes - reservaBrapiNavegador (padrão 800)', () => {
    expect(tetoDoJob()).toBe(800);
    expect(tetoDoJob({ limiteBrapiMes: 1000, reservaBrapiNavegador: 300 })).toBe(700);
  });

  it('respeita o teto mensal: parou no limite, avisa e não chama mais', async () => {
    let chamadas = 0;
    const cliente = criarClienteBrapi({ token: 't', usoInicial: 798, teto: 800, fetchFn: async () => { chamadas += 1; return ok(10); }, esperar: semEspera });
    expect((await cliente.cotar('AAAA11')).ok).toBe(true);
    expect((await cliente.cotar('BBBB11')).ok).toBe(true);
    expect(await cliente.cotar('CCCC11')).toEqual({ ok: false, motivo: 'orcamento' });
    expect(chamadas).toBe(2);
    expect(cliente.uso()).toBe(800);
    expect(cliente.avisos()).toEqual([AVISO_ORCAMENTO]);
  });

  it('429 faz 1 nova tentativa depois de 2 s', async () => {
    const esperas = [];
    const respostas = [erro(429), ok(9.87, -0.4)];
    const cliente = criarClienteBrapi({ token: 't', fetchFn: async () => respostas.shift(), esperar: async (ms) => { esperas.push(ms); } });
    expect(await cliente.cotar('AAAA11')).toEqual({ ok: true, preco: 9.87, variacao: -0.4 });
    expect(esperas).toEqual([ESPERA_RETRY_MS]);
    expect(ESPERA_RETRY_MS).toBe(2000);
    expect(cliente.novas()).toBe(2);
  });

  it('5xx persistente: 1 retry só, aviso e segue', async () => {
    let chamadas = 0;
    const cliente = criarClienteBrapi({ token: 't', fetchFn: async () => { chamadas += 1; return erro(503); }, esperar: semEspera });
    expect(await cliente.cotar('AAAA11')).toEqual({ ok: false, motivo: 'erro' });
    expect(chamadas).toBe(2);
    expect(cliente.avisos()).toHaveLength(1);
  });

  it('ticker inválido (404 ou sem preço) volta como inválido, sem retry', async () => {
    const respostas = [erro(404), { ok: true, status: 200, json: async () => ({ results: [] }) }];
    const cliente = criarClienteBrapi({ token: 't', fetchFn: async () => respostas.shift(), esperar: semEspera });
    expect(await cliente.cotar('ZZZZ11')).toEqual({ ok: false, motivo: 'invalido' });
    expect(await cliente.cotar('YYYY11')).toEqual({ ok: false, motivo: 'invalido' });
    expect(cliente.novas()).toBe(2);
  });

  it('a contagem soma ao brapiUso anterior (inclusive os retries)', async () => {
    const respostas = [erro(500), ok(1), ok(2)];
    const cliente = criarClienteBrapi({ token: 't', usoInicial: 18, fetchFn: async () => respostas.shift(), esperar: semEspera });
    await cliente.cotar('AAAA11');
    await cliente.cotar('BBBB11');
    expect(cliente.uso()).toBe(21);
    expect(cliente.novas()).toBe(3);
  });

  it('nunca passa do teto, mesmo com 30 tickers e retries', async () => {
    let chamadas = 0;
    const cliente = criarClienteBrapi({ token: 't', usoInicial: 790, teto: 800, fetchFn: async () => { chamadas += 1; return chamadas % 2 ? erro(429) : ok(5); }, esperar: semEspera });
    for (let i = 0; i < 30; i += 1) await cliente.cotar(`T${String(i).padStart(3, '0')}11`);
    expect(chamadas).toBe(10);
    expect(cliente.uso()).toBe(800);
  });

  it('o token nunca aparece no resultado nem nos avisos; sem token não chama', async () => {
    let chamadas = 0;
    const cliente = criarClienteBrapi({ token: 'segredo-123', fetchFn: async () => { chamadas += 1; return erro(503); }, esperar: semEspera });
    const r = await cliente.cotar('AAAA11');
    expect(JSON.stringify([r, cliente.avisos()])).not.toContain('segredo-123');
    const semToken = criarClienteBrapi({ token: '', fetchFn: async () => { chamadas += 100; return ok(1); } });
    expect(await semToken.cotar('AAAA11')).toEqual({ ok: false, motivo: 'sem_token' });
    expect(chamadas).toBe(2);
  });
});
