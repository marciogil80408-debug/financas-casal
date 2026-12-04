// Aba "Como estou": painel de leitura. Todos os números e textos vêm de montarViewModelPainel (já mascarados
// pelo olho de privacidade); os gráficos são lazy (Recharts sob demanda). A única gravação é a ação explícita
// "Informar renda real" (modal), que chama onSalvarRendaMensal; nenhum efeito grava dados.
import { useCallback, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, CircleSlash, CreditCard, Info, Pencil, XCircle } from 'lucide-react';
import { mesDe, somarMeses } from '../../utils/datas';
import { montarViewModelPainel } from './calculos/viewModel';
import { rendaDoMes } from './calculos/fluxo';
import ModalRendaReal from './ModalRendaReal';
import {
  GraficoCategorias,
  GraficoEvolucaoMensal,
  GraficoPessoalEmpresa,
  GraficoProjecaoParcelas,
  GraficoUsoLimite,
} from '../graficos';
import MolduraGrafico, { ItemLegenda } from '../graficos/MolduraGrafico';
import TabelaAcessivel from '../graficos/TabelaAcessivel';
import { COR_FAIXA, CORES_PAINEL } from '../graficos/cores';

const OPCOES_TITULAR = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'Márcio', texto: 'Márcio' },
  { valor: 'Joélia', texto: 'Joélia' },
];
const OPCOES_CENTRO = [
  { valor: 'todos', texto: 'Tudo' },
  { valor: 'pessoal', texto: 'Pessoal' },
  { valor: 'empresa', texto: 'Empresa' },
];
const OPCOES_PERIODO = [
  { valor: 6, texto: '6 meses' },
  { valor: 12, texto: '12 meses' },
];

// Saúde: sempre ícone + texto + cor (nunca só cor).
const ESTILO_SAUDE = {
  ok: { Icone: CheckCircle2, cor: COR_FAIXA.ok, borda: 'border-emerald-400/30' },
  atencao: { Icone: AlertTriangle, cor: COR_FAIXA.atencao, borda: 'border-amber-400/40' },
  critico: { Icone: XCircle, cor: COR_FAIXA.critico, borda: 'border-rose-400/40' },
  vazio: { Icone: CircleSlash, cor: CORES_PAINEL.eixo, borda: 'border-slate-700' },
};

function GrupoBotoes({ rotulo, opcoes, valor, onMudar }) {
  return (
    <div role="group" aria-label={rotulo} className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{rotulo}</span>
      <div className="flex rounded-xl border border-slate-700 bg-slate-950/60 p-0.5">
        {opcoes.map((opcao) => {
          const ativo = opcao.valor === valor;
          return (
            <button
              key={opcao.valor}
              type="button"
              aria-pressed={ativo}
              onClick={() => onMudar(opcao.valor)}
              className={`min-h-11 flex-1 rounded-[10px] px-3 text-xs font-semibold transition ${ativo ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'}`}
            >
              {opcao.texto}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CartaoKpi({ titulo, ariaLabel, children }) {
  return (
    <section aria-label={ariaLabel} className="rounded-2xl border border-slate-800 bg-[#111A2E] p-4">
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{titulo}</h3>
      {children}
    </section>
  );
}

function AtalhoCadastrarCartao({ texto, rotulo, onAbrirAba }) {
  return (
    <>
      <p>{texto}</p>
      {onAbrirAba && (
        <button type="button" onClick={() => onAbrirAba('cartoes')} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-sky-400 px-4 text-xs font-bold text-slate-950 hover:bg-sky-300">
          <CreditCard className="h-4 w-4" aria-hidden="true" /> {rotulo}
        </button>
      )}
    </>
  );
}

export default function ComoEstouTab({ dados, hojeISO, ocultarSaldos = true, onAbrirAba, onSalvarRendaMensal }) {
  const mesAtual = mesDe(hojeISO);
  const [mes, setMes] = useState(mesAtual);
  const [titular, setTitular] = useState('todos');
  const [centro, setCentro] = useState('todos');
  const [periodo, setPeriodo] = useState(6);
  const [modalRendaAberto, setModalRendaAberto] = useState(false);

  // Memorizado pelas dependências exatas: só recalcula quando dados, mês, filtros, olho, hoje ou período mudam.
  const filtros = useMemo(() => ({ titular, centro }), [titular, centro]);
  const vm = useMemo(
    () => montarViewModelPainel(dados, { mes, filtros, ocultarSaldos, hojeISO, periodo }),
    [dados, mes, filtros, ocultarSaldos, hojeISO, periodo],
  );
  // Renda em vigor no mês (valor cru) só para o modal; calculada apenas com o modal aberto.
  const renda = useMemo(() => (modalRendaAberto ? rendaDoMes({ dados, mes }) : null), [modalRendaAberto, dados, mes]);
  const fecharModalRenda = useCallback(() => setModalRendaAberto(false), []);
  const { kpis } = vm;
  const saude = ESTILO_SAUDE[kpis.saude.icone] || ESTILO_SAUDE.vazio;
  const IconeSaude = saude.Icone;

  return (
    <div className="space-y-5">
      {/* 1. Filtros */}
      <section aria-label="Filtros do painel" className="space-y-3 rounded-2xl border border-slate-800 bg-[#0B1220] p-4">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={() => setMes((atual) => somarMeses(atual, -1))} aria-label="Mês anterior" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-700 text-slate-200 hover:border-sky-400/60">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="text-center" aria-live="polite">
            <p className="text-base font-bold capitalize text-white">{vm.rotuloMes}</p>
            {vm.emAndamento && <p className="text-xs text-amber-300">{vm.emAndamentoTexto}</p>}
            {!vm.emAndamento && (
              <button type="button" onClick={() => setMes(mesAtual)} className="min-h-11 px-2 text-xs font-semibold text-sky-300 underline-offset-2 hover:underline">
                Voltar para o mês atual
              </button>
            )}
          </div>
          <button type="button" onClick={() => setMes((atual) => somarMeses(atual, 1))} aria-label="Próximo mês" className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-slate-700 text-slate-200 hover:border-sky-400/60">
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <GrupoBotoes rotulo="Titular" opcoes={OPCOES_TITULAR} valor={titular} onMudar={setTitular} />
          <GrupoBotoes rotulo="Centro" opcoes={OPCOES_CENTRO} valor={centro} onMudar={setCentro} />
          <GrupoBotoes rotulo="Período dos gráficos" opcoes={OPCOES_PERIODO} valor={periodo} onMudar={setPeriodo} />
        </div>
        {vm.notaTitular && (
          <p className="flex items-start gap-1.5 text-xs text-slate-400"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{vm.notaTitular}</p>
        )}
      </section>

      {/* 2. KPIs (sem Recharts) */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoKpi titulo={kpis.taxaPoupanca.titulo} ariaLabel={kpis.taxaPoupanca.ariaLabel}>
          <p className={`mt-1 text-3xl font-bold tabular-nums ${kpis.taxaPoupanca.negativa ? 'text-rose-300' : 'text-white'}`}>{kpis.taxaPoupanca.valor}</p>
          <p className="mt-2 text-xs text-slate-300">{kpis.taxaPoupanca.rendaTexto}</p>
          {kpis.taxaPoupanca.rendaEstimada && <span className="mt-1 inline-block rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] font-semibold text-amber-200">Renda estimada</span>}
          {onSalvarRendaMensal && (
            <button type="button" onClick={() => setModalRendaAberto(true)} className="mt-2 flex min-h-11 items-center gap-1.5 rounded-xl border border-sky-400/40 px-3 text-xs font-semibold text-sky-200 hover:border-sky-300">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> {kpis.taxaPoupanca.acaoRendaTexto}
            </button>
          )}
          <p className="mt-1 text-xs text-slate-400">{kpis.taxaPoupanca.gastosTexto}</p>
          {kpis.taxaPoupanca.proLaboreTexto && <p className="mt-1 text-xs text-slate-400">{kpis.taxaPoupanca.proLaboreTexto}</p>}
        </CartaoKpi>

        <CartaoKpi titulo={kpis.sobra.titulo} ariaLabel={kpis.sobra.ariaLabel}>
          <p className={`mt-1 text-2xl font-bold tabular-nums ${kpis.sobra.negativa ? 'text-rose-300' : 'text-emerald-300'}`}>{kpis.sobra.valor}</p>
          <ul className="mt-2 space-y-0.5 text-xs text-slate-300">
            <li>{kpis.sobra.metaTexto}</li>
            <li>{kpis.sobra.aportadoTexto}</li>
            <li className="font-semibold text-white">{kpis.sobra.aindaCabeTexto}</li>
          </ul>
        </CartaoKpi>

        <CartaoKpi titulo={kpis.reserva.titulo} ariaLabel={kpis.reserva.ariaLabel}>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-bold tabular-nums text-white">{kpis.reserva.percentualTexto}</p>
            <p className="text-xs text-slate-400">{kpis.reserva.metaTexto}</p>
          </div>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-800"><div className="h-full bg-gradient-to-r from-emerald-500 to-amber-400" style={{ width: `${kpis.reserva.percentual}%` }} /></div>
          <div className="mt-2 flex flex-wrap justify-between gap-1 text-xs text-slate-400"><span>{kpis.reserva.saldoTexto}</span><span>{kpis.reserva.faltamTexto}</span></div>
        </CartaoKpi>

        <CartaoKpi titulo={kpis.saude.titulo} ariaLabel={kpis.saude.ariaLabel}>
          <p className={`mt-1 inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-base font-bold text-white ${saude.borda}`}>
            <IconeSaude className="h-5 w-5" style={{ color: saude.cor }} aria-hidden="true" /> {kpis.saude.texto}
          </p>
          <p className="mt-2 text-xs text-slate-300">{kpis.saude.contagemTexto}</p>
          <ul className="mt-2 space-y-1">
            {kpis.saude.porCartao.map((cartao) => {
              const estilo = ESTILO_SAUDE[cartao.icone] || ESTILO_SAUDE.vazio;
              const Icone = estilo.Icone;
              return (
                <li key={cartao.cartaoId} className="flex items-start gap-1.5 text-xs text-slate-300">
                  <Icone className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: estilo.cor }} aria-hidden="true" />
                  <span><strong className="text-slate-100">{cartao.nome}</strong> · {cartao.texto} · {cartao.motivos}</span>
                </li>
              );
            })}
          </ul>
        </CartaoKpi>
      </div>

      {/* 3. Evolução mensal */}
      <MolduraGrafico
        titulo={vm.evolucao.titulo}
        subtitulo="Por mês de vencimento da fatura"
        ariaLabel={vm.evolucao.ariaLabel}
        tabela={vm.evolucao.tabela}
        estadoVazio={vm.evolucao.suficiente ? null : <p>{vm.estados.semHistoricoTexto}</p>}
        legenda={<>
          <ItemLegenda cor={CORES_PAINEL.pessoal} texto={vm.evolucao.legenda.pessoal} />
          <ItemLegenda cor={CORES_PAINEL.empresa} texto={vm.evolucao.legenda.empresa} />
          <ItemLegenda cor={CORES_PAINEL.pessoal} texto={vm.evolucao.legenda.futuro} listrado />
          <span>{vm.evolucao.legenda.emAndamento}</span>
          <span>{vm.evolucao.legenda.semRegistro}</span>
        </>}
      >
        <GraficoEvolucaoMensal evolucao={vm.evolucao} formatar={vm.formatar} />
      </MolduraGrafico>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* 4. Categorias */}
        <MolduraGrafico
          titulo={vm.categorias.titulo}
          subtitulo={vm.rotuloMes}
          ariaLabel={vm.categorias.ariaLabel}
          tabela={vm.categorias.tabela}
          estadoVazio={vm.categorias.itens.length === 0 ? <p>{vm.categorias.ariaLabel}</p> : null}
          legenda={vm.categorias.suficiente
            ? (
              <>
                <ItemLegenda cor={CORES_PAINEL.categoria} texto="Mês escolhido" />
                <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-3 w-0.5 rounded" style={{ backgroundColor: CORES_PAINEL.mesAnterior }} />Mês anterior</span>
              </>
            )
            : <span className="inline-flex items-center gap-1.5 text-slate-400"><Info className="h-3.5 w-3.5" aria-hidden="true" />{vm.estados.semHistoricoTexto}</span>}
        >
          <GraficoCategorias categorias={vm.categorias} />
        </MolduraGrafico>

        {/* 5. Pessoal x Empresa + fluxo */}
        <MolduraGrafico
          titulo={vm.pessoalEmpresa.titulo}
          subtitulo={vm.rotuloMes}
          ariaLabel={vm.pessoalEmpresa.ariaLabel}
          tabela={vm.pessoalEmpresa.tabela}
          altura="barra"
          legenda={<>
            <ItemLegenda cor={CORES_PAINEL.pessoal} texto={vm.pessoalEmpresa.pessoalTexto} />
            <ItemLegenda cor={CORES_PAINEL.empresa} texto={vm.pessoalEmpresa.empresaTexto} />
          </>}
          rodape={(
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                {[vm.pessoalEmpresa.fluxo.casa, vm.pessoalEmpresa.fluxo.doceria].map((coluna) => (
                  <dl key={coluna.titulo} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs">
                    <dt className="mb-1 text-sm font-bold text-white">{coluna.titulo}</dt>
                    <dd className="flex justify-between gap-2 text-slate-300"><span>Entradas</span><span className="tabular-nums">{coluna.entradas}</span></dd>
                    <dd className="flex justify-between gap-2 text-slate-300"><span>Saídas</span><span className="tabular-nums">{coluna.saidas}</span></dd>
                    <dd className={`mt-1 flex justify-between gap-2 border-t border-slate-800 pt-1 font-semibold ${coluna.saldoNegativo ? 'text-rose-300' : 'text-emerald-300'}`}><span>Saldo</span><span className="tabular-nums">{coluna.saldo}</span></dd>
                  </dl>
                ))}
              </div>
              {vm.pessoalEmpresa.fluxo.rendaEstimada && <p className="text-xs text-amber-200">Entradas da Casa = renda estimada.</p>}
              <div>
                <p className="text-xs font-semibold text-slate-300">{vm.pessoalEmpresa.fluxo.rotuloTransferencias}</p>
                {vm.pessoalEmpresa.fluxo.transferencias.length === 0
                  ? <p className="mt-1 text-xs text-slate-400">Nenhuma transferência neste mês.</p>
                  : (
                    <ul className="mt-1 divide-y divide-slate-800 text-xs">
                      {vm.pessoalEmpresa.fluxo.transferencias.map((item, indice) => (
                        <li key={`${item.tipo}-${indice}`} className="flex justify-between gap-2 py-1.5 text-slate-300">
                          <span className="min-w-0"><span className="text-slate-100">{item.descricao}</span> · {item.dePara}</span>
                          <span className="shrink-0 tabular-nums">{item.valor}</span>
                        </li>
                      ))}
                    </ul>
                  )}
              </div>
            </div>
          )}
        >
          <GraficoPessoalEmpresa pessoalEmpresa={vm.pessoalEmpresa} />
        </MolduraGrafico>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        {/* 6. Uso de limite */}
        <MolduraGrafico
          titulo={vm.limites.titulo}
          subtitulo="Faturas não pagas + parcelas futuras"
          ariaLabel={vm.limites.ariaLabel}
          tabela={vm.limites.tabela}
          estadoVazio={vm.limites.semCartao
            ? <AtalhoCadastrarCartao texto={vm.estados.semCartaoTexto} rotulo={vm.estados.cadastrarCartaoTexto} onAbrirAba={onAbrirAba} />
            : null}
          legenda={<>
            <ItemLegenda cor={COR_FAIXA.ok} texto="OK (< 70%)" />
            <ItemLegenda cor={COR_FAIXA.atencao} texto="Atenção (≥ 70%)" />
            <ItemLegenda cor={COR_FAIXA.critico} texto="Crítico (≥ 90%)" />
          </>}
        >
          <GraficoUsoLimite limites={vm.limites} />
        </MolduraGrafico>

        {/* 7. Parcelas comprometidas */}
        <MolduraGrafico
          titulo={vm.parcelas.titulo}
          subtitulo="Próximos 6 meses · só parcelas já compradas"
          ariaLabel={vm.parcelas.ariaLabel}
          tabela={vm.parcelas.tabela}
          estadoVazio={vm.parcelas.semCartao
            ? <AtalhoCadastrarCartao texto={vm.estados.semCartaoTexto} rotulo={vm.estados.cadastrarCartaoTexto} onAbrirAba={onAbrirAba} />
            : null}
          legenda={<>
            <ItemLegenda cor={CORES_PAINEL.pessoal} texto="Pessoal" listrado />
            <ItemLegenda cor={CORES_PAINEL.empresa} texto="Empresa (Doceria JM)" listrado />
          </>}
          rodape={vm.parcelas.semCartao ? null : (
            <details className="mt-3 rounded-xl border border-slate-800">
              <summary className="flex min-h-11 cursor-pointer items-center px-3 text-xs font-semibold text-slate-200">Ver por cartão</summary>
              <div className="px-3 pb-3"><TabelaAcessivel tabela={vm.parcelas.tabelaPorCartao} /></div>
            </details>
          )}
        >
          <GraficoProjecaoParcelas parcelas={vm.parcelas} formatar={vm.formatar} />
        </MolduraGrafico>
      </div>

      {/* 8. Qualidade dos dados */}
      <section aria-label={vm.qualidade.titulo} className="rounded-2xl border border-slate-800 bg-[#0B1220] p-4">
        <h3 className="text-sm font-bold text-white">{vm.qualidade.titulo}</h3>
        <p className="mt-1 text-xs text-slate-300">{vm.qualidade.historicoTexto}</p>
        {vm.qualidade.avisos.length > 0 && (
          <ul className="mt-2 space-y-1 text-xs text-slate-400">
            {vm.qualidade.avisos.map((aviso) => (
              <li key={aviso} className="flex items-start gap-1.5"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{aviso}</li>
            ))}
          </ul>
        )}
      </section>

      {modalRendaAberto && renda && onSalvarRendaMensal && (
        <ModalRendaReal
          mes={mes}
          rotuloMes={vm.rotuloMes}
          rendaAtualCentavos={renda.centavos}
          estimada={renda.estimada}
          ocultarSaldos={ocultarSaldos}
          onSalvar={onSalvarRendaMensal}
          onFechar={fecharModalRenda}
        />
      )}
    </div>
  );
}
