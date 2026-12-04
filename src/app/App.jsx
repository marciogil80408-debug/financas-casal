import { lazy, Suspense, useState } from 'react';
import useAuth from './providers/useAuth';
import useDados from './providers/useDados';
import { MENU_ITENS } from './menu';
import TelaCarregando from './TelaCarregando';
import TelaLogin from './TelaLogin';
import MenuLateral from './layout/MenuLateral';
import MenuInferior from './layout/MenuInferior';
import TopoDesktop from './layout/TopoDesktop';
import TopoMobile from './layout/TopoMobile';
import { CATEGORIAS_CARTAO, CENTROS_CUSTO_CARTAO, INITIAL_DATA, MODELOS_CARTAO } from '../data/normalizarDados';
import { calcularOrdemEquilibrada } from '../utils/bancos';
import useHoje from '../shared/hooks/useHoje';
import useConfirm from '../shared/hooks/useConfirm';
import TabErrorBoundary from '../shared/components/TabErrorBoundary';
import InicioTab from '../features/inicio/InicioTab';
import ConfirmarPagamentoModal from '../features/cartoes/ConfirmarPagamentoModal';
import useAcoesCartoes from '../features/cartoes/useAcoesCartoes';
import useAcoesContas from '../features/contas/useAcoesContas';
import useAcoesDoceria from '../features/doceria/useAcoesDoceria';
import useAcoesPainel from '../features/painel/useAcoesPainel';
import ModalCaixaDoceria from '../features/doceria/ModalCaixaDoceria';
import useCarteira from '../features/investir/useCarteira';
import useAcoesInvestimentos from '../features/investir/useAcoesInvestimentos';
import useAcoesRadar from '../features/radar/useAcoesRadar';
import useBrapi from '../features/radar/useBrapi';
import useModalAporte from '../features/radar/useModalAporte';
import ModalAporte from '../features/radar/ModalAporte';
import ModalTokenBrapi from '../features/radar/ModalTokenBrapi';
import useBackup from '../features/backup/useBackup';
import ModalBackup from '../features/backup/ModalBackup';
import InputRestaurarBackup from '../features/backup/InputRestaurarBackup';
import { simulacaoPedidaNaUrl } from '../data/v3/flagsV3';
import { usoJobBrapiDoMes } from '../data/radarMensal';
const ComoEstouTab = lazy(() => import('../features/painel/ComoEstouTab'));
const CartoesTab = lazy(() => import('../features/cartoes/CartoesTab'));
const DoceriaTab = lazy(() => import('../features/doceria/DoceriaTab'));
const InvestirTab = lazy(() => import('../features/investir/InvestirTab'));
const RadarB3Tab = lazy(() => import('../features/radar/RadarB3Tab'));
const PainelMigracao = lazy(() => import('../features/migracao/PainelMigracao'));
const ModalSimulacaoMigracao = lazy(() => import('../features/migracao/ModalSimulacaoMigracao'));

export default function App() {
  const { usuario, usuarioUid, usuarioAutorizado, authCarregando, entrando, erroAuth, entrarComGoogle, encerrarSessao } = useAuth();
  const {
    dados, setDados, ativos, setAtivos, hidratado, uidDadosCarregados, firebaseConectado,
    salvandoNuvem, avisoConflito, setAvisoConflito, restaurarEstado,
    caminho, recarregarNecessario, podeIniciarMigracao, ehOwner,
  } = useDados();
  // ?migracao=simular: relatório somente leitura (só abre para usuário autorizado, já dentro do app).
  const [simulacaoAberta, setSimulacaoAberta] = useState(() => simulacaoPedidaNaUrl());
  const [aba, setAba] = useState('inicio');
  const [ocultarSaldos, setOcultarSaldos] = useState(true);
  const [aporteDoDia, setAporteDoDia] = useState(null);
  // Compartilhado pelo modal de aporte (Tesouro) e pelo modal Caixa JM Docinhos, como antes.
  const [valorInput, setValorInput] = useState('');
  const hoje = useHoje();
  const confirmar = useConfirm();

  // Simulador Renda Futura
  const [aporteSimulador, setAporteSimulador] = useState(INITIAL_DATA.aporteMensalBase);
  const [prazoSimulador, setPrazoSimulador] = useState(20);
  const [tipoMeta, setTipoMeta] = useState('rendaVitalicia');
  const [valorMeta, setValorMeta] = useState(10000);

  // O simulador acompanha o aporte padrão salvo sempre que ele muda (ajuste no render, sem efeito).
  const [aporteBaseAcompanhado, setAporteBaseAcompanhado] = useState(dados.aporteMensalBase);
  if (dados.aporteMensalBase !== aporteBaseAcompanhado) {
    setAporteBaseAcompanhado(dados.aporteMensalBase);
    const aportePadrao = Number(dados.aporteMensalBase);
    if (Number.isFinite(aportePadrao) && aportePadrao >= 0) setAporteSimulador(aportePadrao);
  }

  // Requisições do job do Radar no mês (radar/{mes}.brapiUso): somam ao contador deste aparelho.
  const usoJobBrapi = usoJobBrapiDoMes(dados, hoje.slice(0, 7));
  const brapi = useBrapi({ ativos, setAtivos, hoje, hidratado, usoJob: usoJobBrapi });
  const carteira = useCarteira({
    dados, ativos, aporteDoDia, filtroRadar: brapi.filtroRadar, aporteSimulador, prazoSimulador, tipoMeta, valorMeta,
  });
  const investimentos = useAcoesInvestimentos({
    ativos, setDados, setAtivos, setAporteDoDia, setAporteSimulador,
    classesAtivas: carteira.classesAtivas,
    nivelRiqueza: carteira.nivelRiqueza,
    modoLivreInvestimentos: carteira.modoLivreInvestimentos,
    modoOportunidadeExtrema: carteira.modoOportunidadeExtrema,
  });
  const { adicionarExtratoRenda } = investimentos;
  const radar = useAcoesRadar({ setAtivos, adicionarExtratoRenda, setDados, usuario, mes: hoje.slice(0, 7) });
  const aporte = useModalAporte({ ativos, setAtivos, setDados, valorInput, setValorInput, adicionarExtratoRenda });
  const cartoes = useAcoesCartoes({ dados, setDados, confirmar, hoje, usuario, ocultarSaldos, setAba });
  const contas = useAcoesContas({ setDados });
  const doceria = useAcoesDoceria({ dados, setDados, valorInput, setValorInput });
  const painel = useAcoesPainel({ setDados, usuario });
  const backup = useBackup({
    dados, ativos, ocultarSaldos, patrimonioPessoal: carteira.patrimonioPessoal, confirmar, restaurarEstado,
  });
  const abaAtual = MENU_ITENS.find((m) => m.id === aba);
  const mostrarPainelMigracao = podeIniciarMigracao || (caminho === 'v3' && ehOwner);

  // Sair: escolhe entre só sair ou sair e apagar o cache/cópias deste aparelho (nada na nuvem é apagado).
  const sair = async () => {
    const escolha = await confirmar({
      titulo: 'Sair da conta',
      mensagem: 'Em aparelho emprestado ou compartilhado, apague os dados deste aparelho. Nada na nuvem é apagado.',
      opcoes: [
        { valor: 'sair', texto: 'Sair' },
        { valor: 'apagar', texto: 'Sair e apagar os dados deste aparelho', perigo: true },
      ],
    });
    if (escolha === 'sair') encerrarSessao();
    if (escolha === 'apagar') {
      const { sairEApagarDadosDoAparelho } = await import('../data/sairDoAparelho');
      await sairEApagarDadosDoAparelho();
    }
  };

  if (authCarregando || (usuarioAutorizado && (uidDadosCarregados !== usuarioUid || !hidratado))) {
    return <TelaCarregando authCarregando={authCarregando} />;
  }

  if (!usuarioAutorizado) {
    return (
      <TelaLogin
        usuario={usuario}
        erroAuth={erroAuth}
        encerrarSessao={encerrarSessao}
        entrarComGoogle={entrarComGoogle}
        entrando={entrando}
      />
    );
  }

  const { patrimonioPessoal, nivelRiqueza, modoOportunidadeExtrema, ativosAnalisados, resumoCarteiraB3 } = carteira;

  return (
    <div className="min-h-screen w-full bg-[#070D19] text-slate-100 flex font-sans">
      <MenuLateral
        aba={aba}
        setAba={setAba}
        firebaseConectado={firebaseConectado}
        ocultarSaldos={ocultarSaldos}
        patrimonioPessoal={patrimonioPessoal}
        dados={dados}
      />

      {/* ÁREA PRINCIPAL */}
      <div className="flex-1 flex flex-col min-w-0">
        <TopoMobile
          abaAtual={abaAtual}
          ocultarSaldos={ocultarSaldos}
          setOcultarSaldos={setOcultarSaldos}
          salvandoNuvem={salvandoNuvem}
          firebaseConectado={firebaseConectado}
          setModalBackup={backup.setModalBackup}
          encerrarSessao={sair}
        />

        <TopoDesktop
          abaAtual={abaAtual}
          ultimaSync={brapi.ultimaSync}
          ocultarSaldos={ocultarSaldos}
          setOcultarSaldos={setOcultarSaldos}
          salvandoNuvem={salvandoNuvem}
          firebaseConectado={firebaseConectado}
          setModalBackup={backup.setModalBackup}
          setAba={setAba}
          ativosAnalisados={ativosAnalisados}
          abrirModalAporteGeral={aporte.abrirModalAporteGeral}
          encerrarSessao={sair}
        />

        {recarregarNecessario && (
          <div role="alert" className="mx-auto mt-4 flex w-[calc(100%-2.5rem)] max-w-7xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/50 bg-sky-400/15 p-4 text-sm font-semibold text-sky-100 lg:w-[calc(100%-4rem)]">
            <span>Dados atualizados — toque para recarregar. Até recarregar, nenhuma alteração é salva.</span>
            <button type="button" onClick={() => window.location.reload()} className="min-h-11 cursor-pointer rounded-xl bg-sky-400 px-4 text-xs font-bold text-slate-950 hover:bg-sky-300">Recarregar</button>
          </div>
        )}

        {avisoConflito && (
          <div role="alert" className="mx-auto mt-4 flex w-[calc(100%-2.5rem)] max-w-7xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-400/15 p-4 text-sm font-semibold text-amber-100 lg:w-[calc(100%-4rem)]">
            <span>{avisoConflito}</span>
            <button type="button" onClick={() => setAvisoConflito('')} className="min-h-11 cursor-pointer rounded-xl bg-amber-400 px-4 text-xs font-bold text-slate-950 hover:bg-amber-300">Entendi</button>
          </div>
        )}

        {/* Conteúdo das Abas */}
        <TabErrorBoundary><Suspense fallback={<div className="py-16 text-center text-xs text-slate-400">Carregando módulo…</div>}><main className="flex-1 p-5 lg:p-8 pb-32 lg:pb-10 max-w-7xl w-full mx-auto space-y-6">
          {aba === 'inicio' && (
            <InicioTab
              key={uidDadosCarregados || 'anon'}
              dados={dados}
              gastoCasaTotal={cartoes.gastoCasaTotal}
              saldoBancoInter={carteira.saldoBancoInter}
              ativosAnalisados={ativosAnalisados}
              patrimonioPessoal={patrimonioPessoal}
              resumoCarteiraB3={resumoCarteiraB3}
              nivelRiqueza={nivelRiqueza}
              modoOportunidadeExtrema={modoOportunidadeExtrema}
              onAbrirAba={setAba}
              onAtualizarSaldoConta={contas.atualizarSaldoConta}
              onAtualizarRegraPicPay121={contas.atualizarRegraPicPay121}
              onSalvarAportePadrao={investimentos.salvarAportePadrao}
              onAdicionarExtratoRenda={adicionarExtratoRenda}
              onConciliarSaldoConta={contas.conciliarSaldoConta}
              onSalvarCofrinhoExtra={contas.onSalvarCofrinhoExtra}
              onRemoverCofrinhoExtra={contas.onRemoverCofrinhoExtra}
              onAtualizarSaldoCofrinhoExtra={contas.onAtualizarSaldoCofrinhoExtra}
              onConciliarCofrinhoExtra={contas.onConciliarCofrinhoExtra}
              hojeISO={hoje}
              alertasFatura={cartoes.alertasFatura}
              onAbrirPagamento={cartoes.abrirPagamentoFatura}
              ocultarSaldos={ocultarSaldos}
            />
          )}

          {aba === 'painel' && (
            <ComoEstouTab
              dados={dados}
              hojeISO={hoje}
              ocultarSaldos={ocultarSaldos}
              onAbrirAba={setAba}
              onSalvarRendaMensal={painel.salvarRendaMensal}
            />
          )}

          {aba === 'cartoes' && (
            <CartoesTab
              dados={dados}
              categorias={CATEGORIAS_CARTAO}
              centrosCusto={CENTROS_CUSTO_CARTAO}
              modelos={MODELOS_CARTAO}
              onSalvarCartao={cartoes.salvarCartao}
              onRemoverCartao={cartoes.removerCartao}
              onRegistrarCompra={cartoes.registrarCompraCartao}
              onRemoverCompra={cartoes.removerCompraCartao}
              onEditarCompra={cartoes.editarCompraCartao}
              onVirarMes={cartoes.virarMesCartoes}
              onContarCompraPicPay={cartoes.contarCompraPicPay}
              onFazerAcertoJM={cartoes.fazerAcertoJMCartao}
              hojeISO={hoje}
              alertas={cartoes.alertasFatura}
              pedidoFoco={cartoes.pedidoFocoCartao}
              onAbrirPagamento={cartoes.abrirPagamentoFatura}
              onDesfazerPagamento={cartoes.desfazerPagamentoFatura}
              ocultarSaldos={ocultarSaldos}
            />
          )}

          {aba === 'doceria' && (
            <DoceriaTab
              dados={dados}
              onAbrirLancamento={() => doceria.setModalDoceria(true)}
              onRemoverMovimento={doceria.removerMovimentoDoceria}
              onRetirada={doceria.retirarProLabore}
              onSalvarReceita={doceria.salvarReceitaDoceria}
              onExcluirReceita={doceria.excluirReceitaDoceria}
              onRegistrarVenda={doceria.registrarVendaPrecificada}
              cartoes={dados.cartoes}
              comprasCartao={dados.comprasCartao}
              hojeISO={hoje}
              onAtualizarCaixaGiro={doceria.atualizarCaixaGiro}
              onFazerAcertoJM={cartoes.fazerAcertoJMCartao}
              ocultarSaldos={ocultarSaldos}
            />
          )}

          {/* ABA 4: RENDA FUTURA + SIMULADOR */}
          {aba === 'investir' && (
            <InvestirTab
              key={uidDadosCarregados || 'anon'}
              data={{
                dados,
                patrimonioPessoal,
                nivelRiqueza,
                modoLivreInvestimentos: carteira.modoLivreInvestimentos,
                exteriorSaldo: carteira.exteriorSaldo,
                criptoSaldo: carteira.criptoSaldo,
                criptoValorMercado: carteira.criptoValorMercado,
                criptos: dados.criptos,
                extratoRendas: dados.extratoRendas,
                ocultarSaldos,
                modoOportunidadeExtrema,
                selicAtual: dados.selicAtual,
                ipca12m: dados.ipca12m,
                fiisValorMercado: carteira.fiisValorMercado,
                acoesValorMercado: carteira.acoesValorMercado,
                alocacaoData: carteira.alocacaoData,
                simulacao: carteira.simulacao,
                hojeISO: hoje,
                aporteSimulador,
                prazoSimulador,
                tipoMeta,
                valorMeta,
                rebalanceamento: carteira.rebalanceamento,
                ativosAnalisados,
                brapiToken: brapi.brapiToken,
              }}
              actions={{
                onAbrirAporte: aporte.abrirModalAporteGeral,
                setAporteSimulador,
                setPrazoSimulador,
                setTipoMeta,
                setValorMeta,
                onAporteDiaChange: setAporteDoDia,
                onSalvarAportePadrao: investimentos.salvarAportePadrao,
                onSalvarMetasAlocacao: investimentos.salvarMetasAlocacao,
                onRegistrarCompras: investimentos.registrarComprasRebalanceamento,
                onAtualizarSaldoPilar: investimentos.atualizarSaldoPilar,
                onAtualizarTaxaEconomica: investimentos.atualizarTaxaEconomica,
                onAtualizarModoLivre: investimentos.atualizarModoLivreInvestimentos,
                onAtualizarModoOportunidadeExtrema: investimentos.atualizarModoOportunidadeExtrema,
                onSincronizarMetasNivel: investimentos.sincronizarMetasNivel,
                onSalvarCriptos: investimentos.salvarCriptos,
                onAtualizarCotacoesCripto: investimentos.atualizarCotacoesCripto,
                onAdicionarExtratoRenda: adicionarExtratoRenda,
                onRemoverExtratoRenda: investimentos.removerExtratoRenda,
              }}
            />
          )}

          {aba === 'radar' && (
            <RadarB3Tab
              data={{
                ativosFiltrados: carteira.ativosFiltrados,
                brapiToken: brapi.brapiToken,
                carregandoB3: brapi.carregandoB3,
                erroB3: brapi.erroB3,
                filtroRadar: brapi.filtroRadar,
                resumoCarteiraB3,
                ultimaSync: brapi.ultimaSync,
                metas: carteira.metasNivel,
                nivelAtual: nivelRiqueza.nivel,
                modoOportunidadeExtrema,
                ocultarSaldos,
                aporteDisponivel: carteira.rebalanceamento.aporteMensal,
                radarDoMes: { dados, ativos, classesAlocacao: carteira.rebalanceamento.classes, mes: hoje.slice(0, 7) },
              }}
              actions={{
                onAbrirToken: () => { brapi.setTokenInput(brapi.brapiToken); brapi.setModalToken(true); },
                onAtualizarCotacoes: () => brapi.atualizarCotacoesB3(brapi.brapiToken, true),
                onConfigurarToken: () => { brapi.setTokenInput(brapi.brapiToken); brapi.setModalToken(true); },
                onFiltrar: brapi.setFiltroRadar,
                onComprarAtivo: aporte.abrirCompraAtivo,
                onSalvarAtivo: radar.salvarAtivoRadar,
                onRegistrarProvento: radar.registrarProventoRadar,
                onExecutarCompras: radar.executarComprasRadar,
                onConfirmarRadar: radar.confirmarRadar,
                onSalvarRadarConfig: radar.salvarConfigRadar,
                calcularOrdemEquilibrada,
              }}
            />
          )}
        </main></Suspense></TabErrorBoundary>

        <MenuInferior aba={aba} setAba={setAba} />
      </div>

      {aporte.modalAporte && (
        <ModalAporte
          ativos={ativos}
          confirmarAporteOuCompra={aporte.confirmarAporteOuCompra}
          setModalAporte={aporte.setModalAporte}
          modoAporte={aporte.modoAporte}
          setModoAporte={aporte.setModoAporte}
          tickerCompra={aporte.tickerCompra}
          setTickerCompra={aporte.setTickerCompra}
          qtdCompra={aporte.qtdCompra}
          setQtdCompra={aporte.setQtdCompra}
          precoCompra={aporte.precoCompra}
          setPrecoCompra={aporte.setPrecoCompra}
          previaCompra={aporte.previaCompra}
          valorInput={valorInput}
          setValorInput={setValorInput}
        />
      )}

      {brapi.modalToken && (
        <ModalTokenBrapi
          salvarTokenBrapi={brapi.salvarTokenBrapi}
          setModalToken={brapi.setModalToken}
          hoje={hoje}
          tokenInput={brapi.tokenInput}
          setTokenInput={brapi.setTokenInput}
          usoJob={usoJobBrapi}
        />
      )}

      {doceria.modalDoceria && (
        <ModalCaixaDoceria
          lancarMovimentoDoceria={doceria.lancarMovimentoDoceria}
          setModalDoceria={doceria.setModalDoceria}
          tipoDoceria={doceria.tipoDoceria}
          setTipoDoceria={doceria.setTipoDoceria}
          descInput={doceria.descInput}
          setDescInput={doceria.setDescInput}
          valorInput={valorInput}
          setValorInput={setValorInput}
        />
      )}

      <InputRestaurarBackup backupInputRef={backup.backupInputRef} restaurarBackupJSON={backup.restaurarBackupJSON} />
      {cartoes.pagamentoEmEdicao && (
        <ConfirmarPagamentoModal
          key={`${cartoes.pagamentoEmEdicao.cartao.id}|${cartoes.pagamentoEmEdicao.competencia}`}
          cartao={cartoes.pagamentoEmEdicao.cartao}
          competencia={cartoes.pagamentoEmEdicao.competencia}
          resumo={cartoes.pagamentoEmEdicao.resumo}
          contasOrigem={cartoes.contasOrigemPagamento}
          contaPadrao={cartoes.pagamentoEmEdicao.cartao.titular === 'Joélia' ? 'nubankJoelia' : 'nubankMarcio'}
          hojeISO={hoje}
          ocultarSaldos={ocultarSaldos}
          onConfirmar={cartoes.confirmarPagamentoFatura}
          onFechar={cartoes.fecharPagamento}
          onIrParaAcertoJM={cartoes.irParaAcertoJM}
        />
      )}
      {backup.modalBackup && (
        <ModalBackup
          setModalBackup={backup.setModalBackup}
          erroBackup={backup.erroBackup}
          setErroBackup={backup.setErroBackup}
          exportarBackupJSON={backup.exportarBackupJSON}
          copiarResumoWhatsApp={backup.copiarResumoWhatsApp}
          backupInputRef={backup.backupInputRef}
        >
          {mostrarPainelMigracao && (
            <Suspense fallback={null}>
              <PainelMigracao
                caminho={caminho}
                usuarioUid={usuarioUid}
                email={(usuario?.email || '').toLowerCase()}
                firebaseConectado={firebaseConectado}
                salvandoNuvem={salvandoNuvem}
                confirmar={confirmar}
              />
            </Suspense>
          )}
        </ModalBackup>
      )}
      {simulacaoAberta && (
        <Suspense fallback={null}>
          <ModalSimulacaoMigracao onFechar={() => setSimulacaoAberta(false)} />
        </Suspense>
      )}
    </div>
  );
}
