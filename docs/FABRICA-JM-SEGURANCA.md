# Fábrica JM (projeto `jm-doceria`) — checklist de segurança

A aba **Doceria** do financas-casal lê três coleções do projeto Firebase `jm-doceria`:
`transacoes`, `devedores` e `contas_pagar`. A partir da Fase 2 (Etapa C1):

- O app **não abre nenhum listener** no `jm-doceria` enquanto não houver login na fábrica.
- O login usa **e-mail e senha da mesma conta do app JM Doceria** (`signInWithEmailAndPassword` em
  `authFabrica = getAuth(fabricaApp)`). Essa sessão é **separada** da conta Google do app principal.
- A senha só existe no campo do formulário: não vai para o estado do React nem para o localStorage,
  e o campo é esvaziado no envio.
- O app **só lê**. Não há nenhuma gravação no `jm-doceria` a partir do financas-casal.
- "Desconectar da fábrica" encerra a sessão da fábrica, desliga os listeners e limpa os dados da tela.
- "Sair e apagar os dados deste aparelho" também encerra a sessão da fábrica.

O código não basta: enquanto as regras do `jm-doceria` permitirem leitura anônima, qualquer pessoa com
a configuração pública (que vai no bundle do site) ainda consegue ler. **Os passos abaixo são feitos
pelo Márcio no console do projeto `jm-doceria`.** Nada aqui foi alterado no projeto.

---

## 1. Descobrir onde o app JM Doceria guarda o papel do usuário

- [ ] No app JM Doceria (código ou console), verificar se o papel de admin está:
  - **(a)** num *custom claim* do token (por exemplo `papel: 'admin'`, definido por Admin SDK ou Cloud Function), ou
  - **(b)** num documento `usuarios/{uid}` com o campo `papel: 'admin'`, ou
  - **(c)** em outro lugar (outro nome de coleção ou de campo, por exemplo `role`, `admin: true`).
- [ ] Se for (c), ajustar o modelo do passo 2 ao nome real antes de publicar. (Se não souber, pergunte antes.)

## 2. Regras do Firestore: leitura só para admin logado

- [ ] Em Firestore → Regras, confirmar que `transacoes`, `devedores` e `contas_pagar` **não** têm
      `allow read: if true` nem uma regra de leitura que não verifique `request.auth`.
- [ ] Trocar **só a parte de leitura** desses três caminhos pelo modelo abaixo. As regras de escrita da
      doceria continuam como estão.

```
function isAdmin() {
  return request.auth != null &&
    (request.auth.token.papel == 'admin'
     || get(/databases/$(database)/documents/usuarios/$(request.auth.uid)).data.papel == 'admin');
}
match /transacoes/{id}   { allow read: if isAdmin(); }
match /devedores/{id}    { allow read: if isAdmin(); }
match /contas_pagar/{id} { allow read: if isAdmin(); }
```

Observações:
- Se o papel estiver só no custom claim, a parte do `get(...)` pode sair (economiza 1 leitura por avaliação).
- Se estiver só no documento, a primeira condição não atrapalha, mas o `get` só funciona se `usuarios/{uid}` existir para a conta.
- [ ] Testar no **Simulador de regras** antes de publicar: leitura de `transacoes/qualquer` sem autenticação deve ser
      **negada**; como a conta admin deve ser **permitida**; como uma conta sem papel admin deve ser **negada**.
- [ ] Publicar e conferir que o próprio app JM Doceria continua funcionando (login, listas, lançamentos).

## 3. Prova de que a leitura anônima acabou

Com o financas-casal aberto **desconectado da fábrica** (cartão "Conectar à Fábrica JM" visível),
no console do navegador (F12 → Console):

```js
const { getApp } = await import('/node_modules/.vite/deps/firebase_app.js');
const { getFirestore, getDocs, collection } = await import('/node_modules/.vite/deps/firebase_firestore.js');
await getDocs(collection(getFirestore(getApp('fabricaJM')), 'transacoes'));
```

(Esses caminhos valem no `npm run dev`. Em produção, rode o mesmo teste pelo Simulador de regras ou por
uma página HTML local com a config pública do `jm-doceria`.)

- [ ] Resultado esperado: erro **`permission-denied`** (Missing or insufficient permissions).
- [ ] Repetir para `devedores` e `contas_pagar`.
- [ ] Depois, conectar à fábrica pelo cartão: os dados devem aparecer normalmente.

## 4. Chave de API web do `jm-doceria`

- [ ] Google Cloud Console → projeto `jm-doceria` → APIs e Serviços → Credenciais → chave web (Browser key).
- [ ] Se a chave tiver **restrição por referenciador HTTP**, incluir:
  - o domínio do financas-casal na Vercel (por exemplo `https://SEU-APP.vercel.app/*` e o domínio próprio, se houver);
  - `http://localhost:5173/*` (desenvolvimento).
- [ ] Se a chave **não** tiver restrição, considerar restringir aos domínios do app JM Doceria + os do financas-casal.
      A chave de API não é segredo; a proteção real são as regras do passo 2.

## 5. O que não precisa mexer

- A lista de **domínios autorizados** do Firebase Auth vale para login por popup/redirect. O login por
  e-mail e senha não depende dela.
- Nenhuma conta nova precisa ser criada: use a conta (admin) que já entra no app JM Doceria.

## 6. Conferência final (checklist manual C4)

- [ ] DoceriaTab desconectada: nada da fábrica carrega (nenhum pedido ao `jm-doceria` na aba Rede do navegador).
- [ ] Conectada: aparecem contas a pagar, devedores e o DRE da fábrica, com "Fábrica JM conectada como {e-mail}".
- [ ] "Desconectar da fábrica": os dados da fábrica somem da tela e o cartão de login volta.
- [ ] Senha errada: "E-mail ou senha incorretos…"; muitas tentativas: "Muitas tentativas seguidas…".
- [ ] Conta sem papel admin: "Sua conta da Fábrica JM não tem permissão…".
