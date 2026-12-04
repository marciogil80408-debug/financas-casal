# Virada controlada para o modelo v3

Roteiro da troca de `casal/financas_principais` (v1, documento único) para `households/casa-marcio-joelia`
(v3, um documento por item). **Cada passo depende do OK do Márcio.** Passos marcados com **[BLOQUEADO]**
não são executados por ninguém além do Márcio, e só depois da confirmação dele.

Garantias que valem em todos os passos:
- A migração **só copia**. `casal/financas_principais`, `casal/backup_pre_v2` e qualquer outro doc em `casal/`
  continuam lá. O legado também fica congelado em `casal/congelado_pre_v3`, que só pode ser criado.
- Quem escolhe v1 ou v3 é o **status da migração no household**, não a flag. Enquanto o status não for
  `concluida`, todo mundo continua no v1.
- `FLAGS.dadosV3` continua `false`. O botão de migrar só aparece no aparelho aberto com `?v3=1`.

Simulação já feita em 03/12/2026, nos dados reais (`?migracao=simular`, localhost): **0 problemas**, 73 documentos,
14,4 KB, rev 3, hash `1fe6a7bf813902`.

---

## 1. [BLOQUEADO] Commit + deploy na Vercel ainda no v1

- Publicar o código da Fase 2 com a migração **não** feita. Todos continuam no v1 (`nao_iniciada`),
  mas os dois aparelhos passam a ter código que sabe ler o v3.
- **Por que primeiro:** um aparelho com o código da Fase 1 não sabe ler o v3. Se a migração rodasse antes,
  esse aparelho continuaria olhando o legado (somente leitura) e as gravações dele falhariam.
- Conferir nos dois celulares: abrir o app, fechar e abrir de novo para pegar a versão nova. Se aparecer
  "Failed to fetch dynamically imported module", o app recarrega sozinho uma vez.
- Conferir que tudo funciona como antes, inclusive a aba Doceria (agora com "Conectar à Fábrica JM").

## 2. [BLOQUEADO] Publicar `firestore.rules` v3 no projeto `financas-marcio-joelia`

- Console do Firebase → Firestore → Regras → colar o conteúdo de `firestore.rules` → Publicar.
  (Ou `firebase deploy --only firestore:rules`, só com OK.)
- As regras novas mantêm o legado gravável enquanto a migração não estiver concluída. O v1 segue igual.
- Conferir: abrir o app nos dois aparelhos, lançar algo pequeno e ver que sincroniza (v1).
- Detalhes e testes: `docs/REGRAS-FIRESTORE.md`.

## 3. Backup JSON (redundância)

- No app: Backup → **Exportar Backup (.json)**. Guardar o arquivo fora do celular (e-mail, Drive, PC).
- Opcional: copiar para `tests/fixtures/backup-real.json` no PC (é ignorado pelo git) e rodar `npm test`,
  que faz o round-trip completo com os dados reais.

## 4. Simulação em produção (somente leitura)

- Abrir `https://<app-na-vercel>/?migracao=simular` logado com a conta do casal.
- Conferir: **0 problemas** e contagens coerentes com a simulação local (73 documentos na última conferência;
  pode variar se houve lançamentos novos). Tocar em "Copiar relatório" e guardar o texto.
- Se houver problema (id duplicado ou ausente): **parar aqui** e mandar o relatório. Nada é corrigido em silêncio.

## 5. [BLOQUEADO] Migração real, só no aparelho do Márcio

1. Avisar a Joélia e **fechar o app no celular dela** (fechar de verdade, não só minimizar).
2. No aparelho do Márcio, online e sem nada pendente de salvar, abrir `https://<app-na-vercel>/?v3=1`.
3. Backup → **Iniciar migração v3** → confirmar.
4. O app: pega a trava (lease de 10 min) → congela o legado em `casal/congelado_pre_v3` → copia → relê o legado
   (se mudou durante a cópia, refaz, até 3 vezes) → verificação deep-equal → marca `concluida`.
5. Guardar o resultado: contagens, verificação OK, tempo.
6. "Recarregar agora". Ao voltar, o app está no v3. Para não deixar o botão visível, abrir uma vez com `?v3=0`.

Se der errado: a mensagem diz o motivo e **nada é concluído**. O legado continua sendo a fonte, todos seguem no
v1, e dá para tentar de novo (a cópia anterior incompleta é limpa na próxima tentativa).

## 6. Joélia entra no v3 automaticamente

- Ao abrir, o app dela vê `concluida`, entra direto no v3 e registra a conta dela como membro do household.
- Se o app dela estava aberto durante a migração, aparece **"Dados atualizados — toque para recarregar"**.
  Até recarregar, nenhuma alteração é salva (nem no legado, que as regras já fecharam, nem no v3).

## 7. Observação por 48 h + rollback disponível

Checklist durante a observação (C4):
- [ ] Todas as telas e ações do checklist A5 funcionando no v3.
- [ ] Márcio e Joélia editando itens diferentes ao mesmo tempo: nenhuma alteração perdida.
- [ ] Modo avião: lançar uma compra, voltar a rede, a compra aparece no outro aparelho.
- [ ] Abrir o app nos dois aparelhos no mesmo minuto num dia útil novo: só um `rendimentosCDI/{hoje}` e os juros
      aplicados uma vez só.
- [ ] `casal/financas_principais` e `casal/congelado_pre_v3` intactos e somente leitura.
- [ ] DoceriaTab: desconectado = nada carrega; conectado = dados da fábrica; desconectar limpa a tela.
- [ ] Sair com "apagar os dados deste aparelho" limpa o cache offline.
- [ ] Rollback testado em dev com dados de teste (**não** em produção).

**Rollback** (disponível durante toda a Fase 3): Backup → **Reverter migração…** (só para o owner, que é quem
migrou). Exige digitar `REVERTER` e escolher:
- **Voltar com os dados atuais:** o legado recebe tudo o que foi feito depois da migração (com `rev` nova).
- **Voltar ao congelado:** o legado fica como estava na migração; o que foi feito depois fica só no `rollback_…`.

Nos dois casos, os dados atuais são copiados primeiro para `casal/rollback_AAAAMMDD_HHmm`. O status vira `revertida`
e os dois aparelhos voltam ao v1 depois de recarregar. Nada é apagado.
