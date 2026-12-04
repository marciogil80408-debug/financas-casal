// Round-trip com os dados reais do casal. LOCAL e nunca versionado:
// exporte o backup pelo app (Backup -> Exportar) e salve como tests/fixtures/backup-real.json.
// Sem o arquivo, o teste é pulado com aviso. Só imprime contagens e problemas (nenhum valor).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { planejarMigracao, textoRelatorio } from '../migracao';
import { fonteDosSets, montarDados } from '../montarDados';
import { normalizarAtivos, normalizarDados } from '../../normalizarDados';

const ARQUIVO = path.resolve(process.cwd(), 'tests/fixtures/backup-real.json');
const existe = fs.existsSync(ARQUIVO);
if (!existe) console.warn(`[round-trip real] PULADO: ${ARQUIVO} não existe (exporte o backup pelo app e salve com esse nome).`);

describe('round-trip com backup real', () => {
  it.skipIf(!existe)('planejar + montar devolve exatamente o legado normalizado (ou aborta listando os problemas)', () => {
    const legado = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
    const plano = planejarMigracao(legado);
    console.info(`\n${textoRelatorio(plano, 'tests/fixtures/backup-real.json')}\n`);
    if (plano.problemas.length) {
      // Regra B3: com problema a migração aborta sem gravar nada (o Márcio decide caso a caso).
      expect(plano.ops).toEqual([]);
      return;
    }
    const montado = montarDados(fonteDosSets(plano.ops));
    expect(montado.dados).toEqual(normalizarDados(legado.dados));
    expect(montado.ativos).toEqual(normalizarAtivos(legado.ativos));
  });
});
