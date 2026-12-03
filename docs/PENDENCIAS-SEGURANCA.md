# Pendências de segurança

Registro do que ficou para depois da Fase 1. Nada aqui foi publicado: as regras do
Firestore estão versionadas em `firestore.rules`, mas ainda não foram aplicadas no projeto.

## 1. Aplicar `firestore.rules` no projeto `financas-marcio-joelia`

- **Situação:** arquivo criado na Fase 1 e ainda não publicado.
- **O que a regra faz:** só o Márcio e a Joélia (e-mail verificado) leem e gravam em `casal/{docId}`. Qualquer outra coleção é negada.
- **Antes de publicar:** conferir no console do Firebase (Firestore → Regras) o que está ativo hoje e testar no simulador de regras, com e sem login.
- **Responsável:** Márcio.

## 2. DoceriaTab lê o projeto `jm-doceria` sem autenticação — resolver na Fase 2

- **Onde:** `src/firebaseFabrica.js` inicializa um segundo app Firebase (`jm-doceria`). A `DoceriaTab` assina coleções dele com `onSnapshot`, sem nenhum login nesse projeto.
- **Risco:** para essa leitura funcionar, as regras do `jm-doceria` precisam permitir leitura sem autenticação. Assim, qualquer pessoa com a configuração pública do app (que vai no bundle do site) consegue ler esses dados.
- **Proposta para a Fase 2:**
  1. Exigir login no `jm-doceria` (mesmo Google, via `getAuth(fabricaApp)`) ou expor só um resumo por uma Cloud Function autenticada.
  2. Fechar as regras do `jm-doceria` para as mesmas contas permitidas.
  3. Validar que a aba da Doceria continua funcionando com as regras novas antes de publicá-las.
- **Status:** pendente (Fase 2).

## 3. Observações

- `marcio_joelia_v2_dados` (localStorage) e `financas_backup_pre_v2` ficam no navegador do aparelho. Quem tem acesso físico ao celular desbloqueado consegue ver os dados.
- O token da Brapi fica em `localStorage['brapi_token_v1']` no aparelho. É um token de plano grátis, mas não deve ser compartilhado.
