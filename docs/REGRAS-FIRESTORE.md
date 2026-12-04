# Regras do Firestore — v3 (Fase 2)

O arquivo `firestore.rules` tem as regras v3 do projeto `financas-marcio-joelia` (seção B7 da OS).
**Elas estão versionadas, mas NÃO foram publicadas.** Só publique com OK explícito do Márcio, pelo
console do Firebase (Firestore → Regras) ou com `firebase deploy --only firestore:rules`.

## O que muda em relação às regras da Fase 1

| Caminho | Fase 1 | v3 |
|---|---|---|
| `casal/*` | casal lê e grava tudo | lê sempre; grava `financas_principais` só enquanto a migração não está `concluida`; `backup_*`, `congelado_pre_v3*` e `rollback_*` só podem ser **criados**; nada pode ser apagado |
| `households/{hid}` | negado | get/list para membros (e get no doc inexistente para o casal: bootstrap); create só pelo casal como owner; update por owner, ou só `migracao`/`atualizadoEm`, ou o próprio membro entrando como `membro` |
| `households/{hid}/*/*` | negado | membros leem e gravam |
| `users/{uid}` | negado | cada um só o seu |
| resto | negado | negado |

## Notas

- Depois da migração concluída, o legado (`casal/financas_principais`) fica **somente leitura** pela própria
  regra; volta a aceitar escrita se o status for `revertida`.
- Em `households/{hid}`, a regra usa `resource.data` direto (economiza leituras) e libera `get` quando
  `resource == null && doLegado()` para o bootstrap da migração (o app lê o status antes de o household existir).
- Nas subcoleções, cada avaliação de `membro(hid)` conta 1 leitura de documento; aceitável no plano grátis
  (50 mil leituras/dia).
- O rollback grava nesta ordem por causa da regra acima: cria `casal/rollback_…` → marca `revertida`
  → (opção "dados atuais") grava o legado com `rev` nova. Gravar o legado antes de marcar `revertida` seria negado.

## Ordem segura de publicação (Etapa C / cutover)

1. Publicar estas regras **antes** de iniciar a migração. Com as regras antigas, `households/*` é negado:
   o app trata isso como "não iniciada" e segue no v1, mas a migração falharia.
2. Com as regras v3 publicadas e a migração ainda não iniciada, o v1 continua funcionando igual
   (`legadoAberto()` é verdadeiro enquanto o household não existe).

## Testes das regras (PENDENTES)

`tests/rules/firestore.rules.test.js` cobre: anônimo negado; e-mail fora da lista negado; get antes da
migração permitido ao casal; criação do household só como owner; membro lê subcoleção; membro não vira owner;
legado somente leitura após `concluida` (e de volta com `revertida`); `congelado_pre_v3` não pode ser alterado;
`rollback_*` criado com o legado fechado; `users/{uid}` isolado.

Estão **pendentes** porque precisam de Java + firebase-tools + `@firebase/rules-unit-testing`, que não estão
instalados (e não foram instalados sem OK). Para rodar, depois de instalar:

```powershell
npm install -D @firebase/rules-unit-testing
npm install -g firebase-tools   # exige Java 11+ no PATH
npm run test:rules
```

O emulador usa o projeto fictício `demo-financas-regras` (nada é enviado ao Firebase real).
Esses testes ficam fora do `npm test`.
