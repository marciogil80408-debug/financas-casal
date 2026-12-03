import { describe, expect, it } from 'vitest';
import { ESTILOS_BANCO, LISTA_BANCOS, TOKENS_BANCO, contraste, misturarCor, obterTokens } from '../bancos';

describe('tokens dos bancos', () => {
  it('mantém ESTILOS_BANCO/LISTA_BANCOS e tem token para cada modelo', () => {
    expect(LISTA_BANCOS).toEqual(Object.keys(ESTILOS_BANCO));
    LISTA_BANCOS.forEach((banco) => expect(TOKENS_BANCO[banco]).toBeTruthy());
  });

  it('obterTokens: modelo, fallback Outros e cor personalizada', () => {
    expect(obterTokens({ modelo: 'Nubank' }).gradDe).toBe('#820AD1');
    expect(obterTokens({ modelo: 'Mercado Pago' }).gradAte).toBe('#0A1E3C');
    expect(obterTokens({ modelo: 'Desconhecido' })).toBe(TOKENS_BANCO.Outros);
    const p = obterTokens({ modelo: 'Nubank', corPersonalizada: '#ff0000' });
    expect(p.marca).toBe('#FF0000');
    expect(p.gradAte).toBe(misturarCor('#FF0000', 0, 0.4));
    expect(obterTokens({ modelo: 'PicPay', corPersonalizada: 'xyz' })).toBe(TOKENS_BANCO.PicPay);
  });

  it('texto do cartão tem contraste mínimo de 4.5 sobre o gradiente', () => {
    Object.entries(TOKENS_BANCO).forEach(([banco, t]) => {
      expect(contraste(t.texto, t.gradDe), banco).toBeGreaterThanOrEqual(4.5);
      expect(contraste(t.badgeTexto, t.badgeBg), banco).toBeGreaterThanOrEqual(4.5);
    });
    const claro = obterTokens({ corPersonalizada: '#FFE600' });
    expect(claro.texto).toBe('#0F172A');
  });
});
