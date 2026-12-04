// Comportamentos antigos mantidos no código, mas desligados na Fase 1.
export const FLAGS = {
  // Botão "Virar Mês" (avançava parcelas na mão). Substituído pelo ciclo real da fatura.
  virarMesLegado: false,
  // Aviso antigo "Faturas vencendo nos próximos 7 dias" do Início. Substituído por AlertasVencimento.
  alertaFaturasLegado: false,
  // Fase 2: quem pode INICIAR a migração para os dados v3. Não escolhe o caminho de leitura/gravação:
  // isso depende só de households/casa-marcio-joelia.migracao.status (ver DadosProvider).
  // Override local: abrir o app com ?v3=1 (fica salvo neste aparelho; ?v3=0 desfaz).
  dadosV3: false,
};
