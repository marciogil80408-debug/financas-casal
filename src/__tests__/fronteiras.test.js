// Fronteiras de import (Fase 3): Recharts só em src/features/graficos/, nenhum firebase/* no painel
// e a lista de arquivos que importam firebase/* idêntica à de antes da fase (tag pre-fase-3).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const RAIZ_SRC = fileURLToPath(new URL('..', import.meta.url));

function listarFontes(pasta) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return listarFontes(caminho);
    return /\.(js|jsx)$/.test(nome) ? [caminho] : [];
  });
}

const FONTES = listarFontes(RAIZ_SRC)
  .filter((caminho) => !caminho.endsWith('.test.js'))
  .map((caminho) => ({ rel: relative(RAIZ_SRC, caminho).split(sep).join('/'), codigo: readFileSync(caminho, 'utf8') }));

// import estático (`from 'x'`), dinâmico (`import('x')`) ou só de efeito (`import 'x'`).
const importa = (codigo, padrao) => new RegExp(`(?:from\\s*|import\\s*\\(\\s*|import\\s+)['"]${padrao}`).test(codigo);

const IMPORTADORES_FIREBASE_BASELINE = [
  'app/providers/AuthProvider.jsx',
  'data/firebase.js',
  'data/firebaseFabrica.js',
  'data/legacy/sincronizacaoV1.js',
  'data/sairDoAparelho.js',
  'data/v3/firestoreIo.js',
  'data/v3/useStatusMigracao.js',
  'features/doceria/useFabricaJM.js',
];

describe('fronteiras de import', () => {
  it('encontra os fontes (sanidade da varredura)', () => {
    expect(FONTES.length).toBeGreaterThan(50);
    expect(FONTES.some((f) => f.rel === 'features/painel/ComoEstouTab.jsx')).toBe(true);
  });

  it('Recharts só é importado dentro de src/features/graficos/', () => {
    const fora = FONTES.filter((f) => importa(f.codigo, 'recharts') && !f.rel.startsWith('features/graficos/'));
    expect(fora.map((f) => f.rel)).toEqual([]);
  });

  it('nenhum arquivo do painel nem dos gráficos importa firebase/*', () => {
    const proibidos = FONTES.filter((f) => (f.rel.startsWith('features/painel/') || f.rel.startsWith('features/graficos/'))
      && importa(f.codigo, '(?:firebase|@firebase)/'));
    expect(proibidos.map((f) => f.rel)).toEqual([]);
  });

  it('a lista de importadores de firebase/* é a mesma de antes da Fase 3', () => {
    const atuais = FONTES.filter((f) => importa(f.codigo, '(?:firebase|@firebase)/')).map((f) => f.rel).sort();
    expect(atuais).toEqual(IMPORTADORES_FIREBASE_BASELINE);
  });

  it('o painel não importa Recharts direto: só os wrappers lazy de ../graficos', () => {
    const painel = FONTES.filter((f) => f.rel.startsWith('features/painel/'));
    for (const arquivo of painel) {
      expect(importa(arquivo.codigo, 'recharts'), arquivo.rel).toBe(false);
      expect(/from\s*['"]\.\.\/graficos\/Grafico/.test(arquivo.codigo), arquivo.rel).toBe(false);
    }
  });

  // Fase 4: firebase-firestore está a 1,5 kB do limite — nenhum símbolo novo de firebase/* em src/.
  it('símbolos importados de firebase/* em src/ são idênticos a docs/baseline-firebase-imports.json', () => {
    const baseline = JSON.parse(readFileSync(fileURLToPath(new URL('../../docs/baseline-firebase-imports.json', import.meta.url)), 'utf8')).modulos;
    const atuais = {};
    for (const fonte of FONTES) {
      const re = /import\s*\{([^}]*)\}\s*from\s*['"](firebase\/[\w-]+)['"]/g;
      for (let m = re.exec(fonte.codigo); m; m = re.exec(fonte.codigo)) {
        const simbolos = m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
        ((atuais[m[2]] ||= {})[fonte.rel] ||= []).push(...simbolos);
      }
    }
    const ordenar = (mapa) => Object.fromEntries(Object.keys(mapa).sort().map((modulo) => [modulo, Object.fromEntries(
      Object.keys(mapa[modulo]).sort().map((arquivo) => [arquivo, [...new Set(mapa[modulo][arquivo])].sort()])
    )]));
    expect(ordenar(atuais)).toEqual(ordenar(baseline));
  });

  it('src/ não importa nada de scripts/ nem firebase-admin', () => {
    expect(FONTES.filter((f) => /(?:from\s*|import\s*\(\s*|import\s+)['"](?:\.\.\/)+scripts\//.test(f.codigo)).map((f) => f.rel)).toEqual([]);
    expect(FONTES.filter((f) => importa(f.codigo, 'firebase-admin')).map((f) => f.rel)).toEqual([]);
  });

  it('o motor do radar é puro: sem React, Firebase nem Recharts', () => {
    const motor = FONTES.filter((f) => f.rel.startsWith('features/radar/motor/'));
    expect(motor.length).toBeGreaterThanOrEqual(4);
    for (const arquivo of motor) {
      expect(importa(arquivo.codigo, '(?:react|recharts|firebase|@firebase)'), arquivo.rel).toBe(false);
    }
  });

  it('a aba "Como estou" é carregada com React.lazy no App', () => {
    const app = FONTES.find((f) => f.rel === 'app/App.jsx').codigo;
    expect(app).toMatch(/const ComoEstouTab = lazy\(\(\) => import\('\.\.\/features\/painel\/ComoEstouTab'\)\)/);
    expect(app).not.toMatch(/import ComoEstouTab from/);
  });
});
