// Testes das regras v3 no emulador do Firestore.
// PENDENTE: exige Java + firebase-tools + @firebase/rules-unit-testing (não instalados; não instalar sem OK do Márcio).
// Rodar: npm run test:rules  (sobe o emulador e roda este arquivo com vitest.rules.config.js).
// Fica fora do `npm test` (o include do vitest principal é só src/**).
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails, assertSucceeds, initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

const HID = 'casa-marcio-joelia';
const MARCIO = { uid: 'uid-marcio', email: 'marciogil80408@gmail.com' };
const JOELIA = { uid: 'uid-joelia', email: 'joeliasoares16@gmail.com' };
const ESTRANHO = { uid: 'uid-estranho', email: 'alguem@example.com' };

let ambiente;
const como = (pessoa) => ambiente.authenticatedContext(pessoa.uid, { email: pessoa.email, email_verified: true }).firestore();
const anonimo = () => ambiente.unauthenticatedContext().firestore();

const household = (status) => ({
  nome: 'Casa Márcio & Joélia',
  schemaVersion: 3,
  membros: { [MARCIO.uid]: 'owner' },
  emailsMembros: [MARCIO.email, JOELIA.email],
  migracao: { status },
});

const semRegras = (fn) => ambiente.withSecurityRulesDisabled((contexto) => fn(contexto.firestore()));

beforeAll(async () => {
  ambiente = await initializeTestEnvironment({
    projectId: 'demo-financas-regras',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
beforeEach(() => ambiente.clearFirestore());
afterAll(() => ambiente?.cleanup());

describe('regras v3', () => {
  it('anônimo é negado em casal/ e households/', async () => {
    await assertFails(getDoc(doc(anonimo(), 'casal/financas_principais')));
    await assertFails(getDoc(doc(anonimo(), `households/${HID}`)));
  });

  it('e-mail fora da lista é negado', async () => {
    await assertFails(getDoc(doc(como(ESTRANHO), 'casal/financas_principais')));
    await assertFails(getDoc(doc(como(ESTRANHO), `households/${HID}`)));
  });

  it('antes da migração o casal consegue ler o household inexistente (bootstrap)', async () => {
    await assertSucceeds(getDoc(doc(como(MARCIO), `households/${HID}`)));
    await assertSucceeds(getDoc(doc(como(JOELIA), `households/${HID}`)));
  });

  it('o casal cria o household como owner; ninguém de fora cria', async () => {
    await assertFails(setDoc(doc(como(ESTRANHO), `households/${HID}`), { ...household('em_andamento'), membros: { [ESTRANHO.uid]: 'owner' } }));
    await assertSucceeds(setDoc(doc(como(MARCIO), `households/${HID}`), household('em_andamento')));
  });

  it('membro (pela lista de e-mails) lê e grava subcoleção', async () => {
    await semRegras((db) => setDoc(doc(db, `households/${HID}`), household('concluida')));
    await assertSucceeds(setDoc(doc(como(JOELIA), `households/${HID}/cards/c1`), { id: 'c1' }));
    await assertSucceeds(getDoc(doc(como(JOELIA), `households/${HID}/cards/c1`)));
    await assertFails(getDoc(doc(como(ESTRANHO), `households/${HID}/cards/c1`)));
  });

  it('membro entra como membro, mas não vira owner', async () => {
    await semRegras((db) => setDoc(doc(db, `households/${HID}`), household('concluida')));
    await assertFails(updateDoc(doc(como(JOELIA), `households/${HID}`), { [`membros.${JOELIA.uid}`]: 'owner' }));
    await assertSucceeds(updateDoc(doc(como(JOELIA), `households/${HID}`), { [`membros.${JOELIA.uid}`]: 'membro' }));
    await assertFails(updateDoc(doc(como(JOELIA), `households/${HID}`), { nome: 'outro' }));
  });

  it('legado vira somente leitura com status concluida e volta a aceitar escrita com revertida', async () => {
    await semRegras((db) => setDoc(doc(db, 'casal/financas_principais'), { dados: { rev: 1 }, ativos: [] }));
    await semRegras((db) => setDoc(doc(db, `households/${HID}`), household('concluida')));
    await assertSucceeds(getDoc(doc(como(MARCIO), 'casal/financas_principais')));
    await assertFails(setDoc(doc(como(MARCIO), 'casal/financas_principais'), { dados: { rev: 2 }, ativos: [] }));
    await semRegras((db) => updateDoc(doc(db, `households/${HID}`), { 'migracao.status': 'revertida' }));
    await assertSucceeds(setDoc(doc(como(MARCIO), 'casal/financas_principais'), { dados: { rev: 2 }, ativos: [] }));
  });

  it('congelado_pre_v3 pode ser criado, mas não alterado nem apagado', async () => {
    await semRegras((db) => setDoc(doc(db, `households/${HID}`), household('em_andamento')));
    await assertSucceeds(setDoc(doc(como(MARCIO), 'casal/congelado_pre_v3'), { dados: { rev: 1 } }));
    await assertFails(setDoc(doc(como(MARCIO), 'casal/congelado_pre_v3'), { dados: { rev: 2 } }));
    await assertFails(updateDoc(doc(como(JOELIA), 'casal/congelado_pre_v3'), { 'dados.rev': 3 }));
  });

  it('rollback_* pode ser criado mesmo com o legado fechado', async () => {
    await semRegras((db) => setDoc(doc(db, `households/${HID}`), household('concluida')));
    await assertSucceeds(setDoc(doc(como(MARCIO), 'casal/rollback_20261203_1000'), { dados: {} }));
  });

  it('users/{uid}: cada um só o seu', async () => {
    await assertSucceeds(setDoc(doc(como(MARCIO), `users/${MARCIO.uid}`), { email: MARCIO.email }));
    await assertFails(getDoc(doc(como(JOELIA), `users/${MARCIO.uid}`)));
  });
});
