import { useEffect, useState } from 'react';
import { ArrowRightLeft, Plus, Trash2, Wallet } from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { dbFabrica } from '../../data/firebaseFabrica';
import { arredondarBRL, formatBRL, formatarPercentualBR } from '../../utils/simulacao';
import { ESTILOS_BANCO } from '../../utils/bancos';
import { competenciaEmFoco, itensJMPendentes } from '../../utils/fatura';
import { hojeISO as hojeLocalISO } from '../../utils/datas';
import useConfirm from '../../shared/hooks/useConfirm';

const mesAtualISO = () => {
  const hoje = new Date();
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
};
const nomeCartao = (cartao) => cartao?.apelido || cartao?.nome || `${cartao?.modelo || 'Cartão'} • ${cartao?.titular || ''}`;

export default function DoceriaTab({
  dados,
  onAbrirLancamento,
  onRemoverMovimento,
  onRetirada,
  onSalvarReceita,
  onExcluirReceita,
  onRegistrarVenda,
  cartoes = [],
  comprasCartao = [],
  onAtualizarCaixaGiro,
  onFazerAcertoJM,
  hojeISO = hojeLocalISO(),
  ocultarSaldos = true,
}) {
  const confirmar = useConfirm();
  const [mesSelecionado, setMesSelecionado] = useState(mesAtualISO);
  const [valorRetirada, setValorRetirada] = useState('');
  const [destinoProLabore, setDestinoProLabore] = useState('nubankMarcio');
  const [produto, setProduto] = useState('');
  const [custoIngredientes, setCustoIngredientes] = useState('');
  const [custoEmbalagens, setCustoEmbalagens] = useState('');
  const [custosFixos, setCustosFixos] = useState('');
  const [quantidadeUnidades, setQuantidadeUnidades] = useState('1');
  const [margemDesejada, setMargemDesejada] = useState('50');
  const [percentualReinvestir, setPercentualReinvestir] = useState('50');
  const [valoresGiro, setValoresGiro] = useState({
    picpayDiaADiaDoceria: '',
    mercadoPagoDoceria: '',
  });
  const [fabrica, setFabrica] = useState({ transacoes: [], devedores: [], contasPagar: [] });
  const [fabricaStatus, setFabricaStatus] = useState('conectando');
  const [fabricaErro, setFabricaErro] = useState('');
  const [ocultarCartoesFabrica, setOcultarCartoesFabrica] = useState(true);
  const [percentualDivisao, setPercentualDivisao] = useState('50');

  useEffect(() => {
    const carregadas = new Set();
    const erros = new Set();
    let ativo = true;
    const leituras = [
      ['transacoes', 'transacoes'],
      ['devedores', 'devedores'],
      ['contasPagar', 'contas_pagar'],
    ].map(([chave, colecao]) => {
      try {
        return onSnapshot(
      collection(dbFabrica, colecao),
      (snapshot) => {
        if (!ativo) return;
        setFabrica((anterior) => ({ ...anterior, [chave]: snapshot.docs.map((item) => ({ id: item.id, ...item.data() })) }));
        carregadas.add(chave);
        if (carregadas.size === 3 && erros.size === 0) {
          setFabricaStatus('conectada');
          setFabricaErro('');
        }
      },
      (error) => {
        if (!ativo) return;
        console.warn(`Não foi possível ler a coleção ${colecao} da Fábrica JM.`, error);
        erros.add(chave); setFabricaStatus('erro');
        setFabricaErro('Leitura da Fábrica JM indisponível no momento.');
      }
        );
      } catch (error) {
        console.warn(`Não foi possível assinar a coleção ${colecao} da Fábrica JM.`, error);
        erros.add(chave); setFabricaStatus('erro');
        setFabricaErro('Leitura da Fábrica JM indisponível no momento.');
        return null;
      }
    }).filter(Boolean);
    return () => {
      ativo = false;
      leituras.forEach((desinscrever) => desinscrever());
    };
  }, []);
  const movimentos = Array.isArray(dados.movimentosDoceria) ? dados.movimentosDoceria : [];
  const movimentosDoMes = movimentos.filter(
    (movimento) => movimento.dataISO?.startsWith(`${mesSelecionado}-`)
  );
  const faturamento = movimentosDoMes
    .filter((movimento) => movimento.tipo === 'entrada')
    .reduce((total, movimento) => total + (Number(movimento.valor) || 0), 0);
  const custos = movimentosDoMes
    .filter((movimento) => movimento.tipo === 'saida')
    .reduce((total, movimento) => total + (Number(movimento.valor) || 0), 0);
  const lucroLiquido = faturamento - custos;
  const margem = faturamento > 0 ? (lucroLiquido / faturamento) * 100 : 0;
  const saldoDoceria = Number(dados.doceriaSaldo) || 0;
  const tetoDoceria = Number(dados.doceriaTeto) || 50000;
  const mostrarSaldo = (valor) => (ocultarSaldos ? 'R$ •••••' : formatBRL(valor));
  const retiradaNumerica = Number(valorRetirada);
  const custoTotal = Math.max(0, Number(custoIngredientes) || 0) +
    Math.max(0, Number(custoEmbalagens) || 0) + Math.max(0, Number(custosFixos) || 0);
  const unidades = Math.max(0, Math.floor(Number(quantidadeUnidades) || 0));
  const margemNumerica = Math.min(99, Math.max(0, Number(margemDesejada) || 0));
  const custoPorUnidade = unidades > 0 ? custoTotal / unidades : 0;
  const precoVendaSugerido = margemNumerica < 100
    ? Math.round((custoPorUnidade / (1 - margemNumerica / 100)) * 100) / 100
    : 0;
  const lucroTotalPrecificador = Math.max(0, Math.round(((precoVendaSugerido * unidades) - custoTotal) * 100) / 100);
  const percentualReinvestirNumerico = Math.min(100, Math.max(0, Number(percentualReinvestir) || 0));
  const receitasSalvas = Array.isArray(dados.receitasSalvas) ? dados.receitasSalvas : [];
  const precoVendaTotal = Math.round(precoVendaSugerido * unidades * 100) / 100;
  const caixaPicPay = Math.max(0, Number(dados.picpayDiaADiaDoceria) || 0);
  const caixaMercadoPago = Math.max(0, Number(dados.mercadoPagoDoceria) || 0);
  const caixaGiroTotal = caixaPicPay + caixaMercadoPago;
  const mesAtual = mesAtualISO();
  const compraEhDoceria = (compra) => (
    compra?.centroCusto === 'JM Docinhos' || compra?.reembolsoJM === true || compra?.reembolso === 'JM Docinhos'
  );
  // Ciclo real (Fase 1): dívida da JM = itens da JM ainda não acertados na fatura em foco do cartão.
  const dividasDoceria = cartoes
    .filter((cartao) => cartao?.ativo !== false)
    .map((cartao) => {
      const competencia = competenciaEmFoco({ cartao, compras: comprasCartao, faturas: dados.faturas, hojeISO });
      const itens = itensJMPendentes(comprasCartao, cartao.id, competencia, compraEhDoceria);
      return {
        cartao,
        competencia,
        compras: itens.map((item) => ({ ...item.compra, parcelaNaFatura: item.parcela })),
      };
    })
    .map((item) => ({
      ...item,
      total: item.compras.reduce((total, compra) => total + (Number(compra.valorParcela) || 0), 0),
    }))
    .filter((item) => item.total > 0)
    .sort((a, b) => (
      (Number(a.cartao.diaVencimento) || 99) - (Number(b.cartao.diaVencimento) || 99)
    ));
  const totalDevidoDoceria = dividasDoceria.reduce((total, item) => total + item.total, 0);
  const dataFabricaISO = (valor) => {
    try {
      if (typeof valor === 'string') return valor.slice(0, 10);
      const data = valor?.toDate ? valor.toDate() : valor instanceof Date ? valor : null;
      if (data) return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`;
    } catch {
      return '';
    }
    return '';
  };
  const seloVencimento = (valor) => {
    const iso = dataFabricaISO(valor);
    if (!iso) return null;
    const hoje = new Date();
    hoje.setHours(0, 0, 0, 0);
    const vencimento = new Date(`${iso}T00:00:00`);
    const dias = Math.ceil((vencimento.getTime() - hoje.getTime()) / 86400000);
    return dias < 0 ? 'Vencida' : dias <= 7 ? 'Vence em até 7 dias' : null;
  };
  const formaCartao = (valor) => String(valor || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === 'cartao';
  const contasPagarFabrica = fabrica.contasPagar
    .map((conta) => ({
      ...conta,
      saldo: Math.max(0, Number(conta.valorTotal || 0) - Number(conta.valorPago || 0)),
    }))
    .filter((conta) => conta.saldo > 0 && (!ocultarCartoesFabrica || !formaCartao(conta.formaPagamento)))
    .sort((a, b) => dataFabricaISO(a.dataVencimento).localeCompare(dataFabricaISO(b.dataVencimento)));
  const totalPendenteFabrica = contasPagarFabrica.reduce((total, conta) => total + conta.saldo, 0);
  const totalGeralPagar = totalDevidoDoceria + totalPendenteFabrica;
  const mesDRE = mesSelecionado;
  const transacoesDoMes = fabrica.transacoes.filter((transacao) => dataFabricaISO(transacao.data).startsWith(`${mesDRE}-`));
  const faturamentoFabrica = transacoesDoMes
    .filter((transacao) => transacao.tipo === 'entrada')
    .reduce((total, transacao) => total + (Number(transacao.valor) || 0), 0);
  const custoFabricacao = transacoesDoMes
    .filter((transacao) => transacao.tipo === 'entrada')
    .reduce((total, transacao) => total + (Number(transacao.custo) || 0), 0);
  const despesasFabrica = transacoesDoMes
    .filter((transacao) => transacao.tipo === 'saida' && !String(transacao.descricao || '').startsWith('Retirada de Lucro'))
    .reduce((total, transacao) => total + (Number(transacao.valor) || 0), 0);
  const retiradasLucro = transacoesDoMes
    .filter((transacao) => transacao.tipo === 'saida' && String(transacao.descricao || '').startsWith('Retirada de Lucro'))
    .reduce((total, transacao) => total + (Number(transacao.valor) || 0), 0);
  const aReceberRua = fabrica.devedores.reduce((total, devedor) => total + (Number(devedor.valor) || 0), 0);
  const resultadoOperacional = faturamentoFabrica - despesasFabrica;
  const resultadoPosCompromissos = resultadoOperacional - totalGeralPagar;
  const resultadoLiquido = resultadoOperacional - (mesDRE === mesAtual ? totalGeralPagar : 0);
  const margemBruta = faturamentoFabrica > 0 ? ((faturamentoFabrica - custoFabricacao) / faturamentoFabrica) * 100 : 0;
  const margemLiquida = faturamentoFabrica > 0 ? (resultadoOperacional / faturamentoFabrica) * 100 : 0;
  const percentualDivisaoNumerico = Math.min(100, Math.max(0, Number(percentualDivisao) || 0));
  const resultadoPositivo = Math.max(0, resultadoLiquido);
  const valorCofrinho110 = resultadoPositivo * percentualDivisaoNumerico / 100;
  const proLaboreBruto = resultadoPositivo - valorCofrinho110;
  const proLaboreLivre = Math.max(0, proLaboreBruto - retiradasLucro);

  const ajustarCaixaGiro = (campo, delta) => {
    const atual = Math.max(0, Number(dados[campo]) || 0);
    const valor = arredondarBRL(Number(valoresGiro[campo]));
    if (!Number.isFinite(valor) || valor <= 0 || (delta < 0 && valor > atual)) return;
    onAtualizarCaixaGiro?.(campo, atual + (delta * valor));
    setValoresGiro((prev) => ({ ...prev, [campo]: '' }));
  };

  const pagarDividaDoceria = (item, campo) => {
    const disponivel = campo === 'combinar' ? caixaGiroTotal : Number(dados[campo] || 0);
    if (item.total > disponivel) return;
    onFazerAcertoJM?.(item.cartao.id, campo, item.competencia);
  };

  const salvarReceita = () => {
    const nome = produto.trim();
    if (!nome || unidades < 1) return;
    onSalvarReceita({
      id: Date.now(),
      nome,
      custoIngredientes: Math.max(0, Number(custoIngredientes) || 0),
      custoEmbalagens: Math.max(0, Number(custoEmbalagens) || 0),
      custosFixos: Math.max(0, Number(custosFixos) || 0),
      quantidadeUnidades: unidades,
      margemDesejada: margemNumerica,
      percentualReinvestir: percentualReinvestirNumerico,
    });
  };

  const carregarReceita = (receita) => {
    setProduto(receita.nome || '');
    setCustoIngredientes(String(receita.custoIngredientes ?? 0));
    setCustoEmbalagens(String(receita.custoEmbalagens ?? 0));
    setCustosFixos(String(receita.custosFixos ?? 0));
    setQuantidadeUnidades(String(receita.quantidadeUnidades ?? 1));
    setMargemDesejada(String(receita.margemDesejada ?? 50));
    setPercentualReinvestir(String(receita.percentualReinvestir ?? 50));
  };

  const confirmarVendaPrecificada = async () => {
    if (!produto.trim() || precoVendaTotal <= 0) return;
    if (!(await confirmar({ titulo: 'Registrar venda', mensagem: `Registrar ${mostrarSaldo(precoVendaTotal)} de faturamento para "${produto.trim()}" no Caixa da Doceria?`, confirmarTexto: 'Registrar' }))) return;
    onRegistrarVenda(produto.trim(), precoVendaTotal);
  };

  const confirmarRetirada = (event) => {
    event.preventDefault();
    if (retiradaNumerica > 0 && retiradaNumerica <= saldoDoceria && onRetirada(retiradaNumerica, destinoProLabore)) {
      setValorRetirada('');
    }
  };

  const escolherPercentual = (percentual) => {
    setValorRetirada((saldoDoceria * percentual / 100).toFixed(2));
  };

  return (
    <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="flex items-center justify-end gap-2 text-[11px] lg:col-span-2">
        <span className={`rounded-full border px-2.5 py-1 ${fabricaStatus === 'conectada' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : fabricaStatus === 'erro' ? 'border-amber-500/30 bg-amber-500/10 text-amber-300' : 'border-slate-700 bg-slate-900 text-slate-400'}`}>
          {fabricaStatus === 'conectada' ? 'Fábrica JM Conectada' : fabricaStatus === 'erro' ? fabricaErro : 'Conectando à Fábrica JM…'}
        </span>
      </div>
      <section className="space-y-4 lg:col-span-2 rounded-2xl border border-emerald-500/20 bg-slate-900/80 p-5 sm:p-6">
        <div>
          <h3 className="text-base font-bold text-white">Caixa de Giro / Contas a Pagar (2 Cofrinhos da Doceria)</h3>
          <p className="mt-1 text-xs text-slate-400">Caixas operacionais da JM Docinhos, separados do Cofrinho 110% CDI.</p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          {[
            ['picpayDiaADiaDoceria', 'PicPay Dia a Dia (Márcio) • 100% CDI', caixaPicPay],
            ['mercadoPagoDoceria', 'Mercado Pago (Joélia) • 105% CDI', caixaMercadoPago],
          ].map(([campo, titulo, saldo]) => (
            <div key={campo} className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <p className="text-xs font-semibold text-emerald-300">{titulo}</p>
              <p className="mt-2 text-2xl font-bold text-white">{mostrarSaldo(saldo)}</p>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={valoresGiro[campo]}
                onChange={(event) => setValoresGiro((prev) => ({ ...prev, [campo]: event.target.value }))}
                placeholder="Valor (R$)"
                aria-label={`Valor para movimentar ${titulo}`}
                className="mt-3 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
              />
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={() => ajustarCaixaGiro(campo, 1)} className="flex-1 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950">+ Colocar</button>
                <button type="button" onClick={() => ajustarCaixaGiro(campo, -1)} className="flex-1 rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300">- Retirar</button>
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
          <p className="text-xs text-amber-200">Total Disponível para Pagar Contas</p>
          <p className="mt-1 text-2xl font-bold text-white">{mostrarSaldo(caixaGiroTotal)}</p>
        </div>
      </section>

      <section className="space-y-4 lg:col-span-2 rounded-2xl border border-amber-500/20 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Contas a Pagar nos Cartões (JM Docinhos)</h3>
            <p className="mt-1 text-xs text-slate-400">Compras e parcelas em aberto da doceria, em todos os cartões.</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400">Total Devido nos Cartões (JM Docinhos)</p>
            <p className="mt-1 text-xl font-bold text-white">{mostrarSaldo(totalDevidoDoceria)}</p>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="rounded-lg bg-slate-950/60 p-3"><p className="text-[10px] text-slate-500">Cartões JM</p><p className="mt-1 text-sm font-bold text-white">{mostrarSaldo(totalDevidoDoceria)}</p></div>
          <div className="rounded-lg bg-slate-950/60 p-3"><p className="text-[10px] text-slate-500">Fábrica JM</p><p className="mt-1 text-sm font-bold text-white">{mostrarSaldo(totalPendenteFabrica)}</p></div>
          <div className="rounded-lg bg-amber-500/5 p-3"><p className="text-[10px] text-amber-200">Total Geral a Pagar</p><p className="mt-1 text-sm font-bold text-white">{mostrarSaldo(totalGeralPagar)}</p></div>
        </div>
        <p className={`rounded-lg px-3 py-2 text-xs font-semibold ${caixaGiroTotal >= totalGeralPagar ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'}`}>
          {caixaGiroTotal >= totalGeralPagar
            ? `Cobertura de Caixa: sobra estimada ${mostrarSaldo(caixaGiroTotal - totalGeralPagar)}`
            : `Cobertura de Caixa: falta juntar nas vendas ${mostrarSaldo(totalGeralPagar - caixaGiroTotal)}`}
        </p>
        {dividasDoceria.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-5 text-sm text-slate-400">Nenhuma compra da Doceria pendente nos cartões</p>
        ) : (
          <div className="space-y-3">
            {dividasDoceria.map(({ cartao, compras, total, competencia }) => {
              const estilo = ESTILOS_BANCO[cartao.modelo] || ESTILOS_BANCO.Outros;
              const tituloCartao = `${cartao.titular || 'Titular'} • ${cartao.modelo || 'Banco'}`;
              const apelidoExtra = nomeCartao(cartao);
              return (
              <details key={cartao.id} className={`rounded-xl border ${estilo.borda} bg-slate-950/70 p-4`}>
                <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-white">{tituloCartao}</p>
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${estilo.badge}`}>{estilo.banco}</span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{apelidoExtra && apelidoExtra !== tituloCartao ? `${apelidoExtra} • ` : ''}{cartao.diaVencimento ? `Venc. dia ${cartao.diaVencimento}` : 'Venc. não informado'}</p>
                  </div>
                  <span className="text-sm font-bold text-amber-300">{mostrarSaldo(total)}</span>
                </summary>
                <div className="mt-3 space-y-2 border-t border-slate-800 pt-3">
                  {compras.map((compra) => (
                    <div key={compra.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-300">{compra.descricao} • {compra.tipo === 'parcelada' ? `${compra.parcelaNaFatura}/${compra.totalParcelas}` : compra.dataISO}</span>
                      <span className="font-semibold text-white">{mostrarSaldo(compra.valorParcela)}</span>
                    </div>
                  ))}
                   <select defaultValue="combinado" onChange={(event) => pagarDividaDoceria({ cartao, total, competencia }, event.target.value)} className="mt-2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-slate-200">
                     <option value="combinado">Combinar os 2</option>
                     <option value="picpayDiaADiaDoceria">PicPay Dia a Dia</option>
                     <option value="mercadoPagoDoceria">Mercado Pago Joélia</option>
                   </select>
                   <button type="button" onClick={() => pagarDividaDoceria({ cartao, total, competencia }, 'combinado')} className="mt-2 flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-2 text-xs font-bold text-slate-950">
                    <ArrowRightLeft className="h-3.5 w-3.5" /> Pagar / Quitar da Doceria
                  </button>
                </div>
              </details>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-4 lg:col-span-2 rounded-2xl border border-sky-500/20 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Contas a Pagar da Fábrica JM</h3>
            <p className="mt-1 text-xs text-slate-400">Pendências lidas em tempo real do banco da fábrica.</p>
          </div>
          <label className="flex items-center gap-2 text-[11px] text-slate-300">
            <input type="checkbox" checked={ocultarCartoesFabrica} onChange={(event) => setOcultarCartoesFabrica(event.target.checked)} />
            Ocultar forma “Cartão” da Fábrica
          </label>
        </div>
        {contasPagarFabrica.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 text-xs text-slate-400">Nenhuma conta pendente encontrada.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {contasPagarFabrica.map((conta) => (
              <div key={conta.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                {seloVencimento(conta.dataVencimento) === 'Vencida' && <span className="mb-2 inline-block rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">Vencida</span>}
                {seloVencimento(conta.dataVencimento) === 'Vence em até 7 dias' && <span className="mb-2 inline-block rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">Vence em até 7 dias</span>}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-white">{conta.fornecedor || 'Fornecedor não informado'}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{conta.descricao || 'Conta da Fábrica JM'}</p>
                  </div>
                  <p className="shrink-0 text-sm font-bold text-amber-300">{mostrarSaldo(conta.saldo)}</p>
                </div>
                <p className="mt-2 text-[10px] text-slate-500">{conta.formaPagamento || 'Forma não informada'} • Vencimento: {dataFabricaISO(conta.dataVencimento) || 'não informado'}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-4 lg:col-span-2 rounded-2xl border border-amber-500/20 bg-slate-900/80 p-5 sm:p-6">
        <div>
          <h3 className="text-base font-bold text-white">Contador MJ — Balanço Mensal (DRE) & Divisão do Lucro</h3>
          <p className="mt-1 text-xs text-slate-400">Dados da Fábrica JM combinados com os compromissos da doceria.</p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-400">
            Mês
            <input type="month" value={mesSelecionado} onChange={(event) => setMesSelecionado(event.target.value || mesAtualISO())} className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white" />
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            Divisão para Cofrinho 110% (%):
            <input type="number" min="0" max="100" step="1" value={percentualDivisao} onChange={(event) => setPercentualDivisao(event.target.value)} className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white" />
          </label>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Faturamento Realizado', faturamentoFabrica],
            ['A Receber na Rua (Geral)', aReceberRua],
            ['Custo de Fabricação (CMV)', custoFabricacao],
            ['Despesas Operacionais Pagas', despesasFabrica],
            ['Retiradas de Lucro', retiradasLucro],
            ['Compromissos Pendentes', totalGeralPagar],
            ['Resultado Operacional do Mês', resultadoOperacional],
            ...(mesDRE === mesAtual ? [['Saldo Pós-Compromissos do Mês', resultadoPosCompromissos]] : []),
            ['Margem Bruta / Líquida', `${formatarPercentualBR(margemBruta)} / ${formatarPercentualBR(margemLiquida)}`],
          ].map(([rotulo, valor]) => (
            <div key={rotulo} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <p className="text-[10px] text-slate-500">{rotulo}</p>
              <p className="mt-1 text-sm font-bold text-white">{typeof valor === 'number' ? mostrarSaldo(valor) : valor}</p>
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
          <p className="text-xs font-bold text-emerald-200">Divisão do que Sobrou</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3 text-xs">
            <span className="text-slate-300">Cofrinho JM 110%: <strong className="text-emerald-300">{mostrarSaldo(valorCofrinho110)}</strong></span>
            <span className="text-slate-300">Pró-labore bruto: <strong className="text-amber-300">{mostrarSaldo(proLaboreBruto)}</strong></span>
            <span className="text-slate-300">Livre após retiradas: <strong className="text-white">{mostrarSaldo(proLaboreLivre)}</strong></span>
          </div>
          <p className="mt-2 text-[10px] text-slate-500">Já retirado no mês: {mostrarSaldo(retiradasLucro)}. O valor negativo do resultado não gera transferência automática.</p>
        </div>
        <details className="rounded-xl border border-slate-800 bg-slate-950/40 p-4">
          <summary className="cursor-pointer text-xs font-bold text-white">A Receber por local / cliente</summary>
          <div className="mt-3 space-y-2">
            {Object.entries(fabrica.devedores.reduce((grupos, devedor) => {
              const chave = devedor.local || devedor.cliente || 'Sem local informado';
              grupos[chave] = [...(grupos[chave] || []), devedor];
              return grupos;
            }, {})).map(([grupo, devedores]) => (
              <div key={grupo} className="rounded-lg bg-slate-900/70 p-3">
                <div className="flex justify-between gap-2 text-xs font-semibold text-slate-200"><span>{grupo}</span><span>{mostrarSaldo(devedores.reduce((total, item) => total + (Number(item.valor) || 0), 0))}</span></div>
                <div className="mt-2 space-y-1 text-[11px] text-slate-400">
                  {devedores.map((devedor) => <p key={devedor.id}>{devedor.produto || 'Venda'} • {devedor.quantidade || 1} un. • {devedor.data ? dataFabricaISO(devedor.data) : 'data não informada'}</p>)}
                </div>
              </div>
            ))}
            {fabrica.devedores.length === 0 && <p className="text-xs text-slate-500">Nenhum valor a receber encontrado.</p>}
          </div>
        </details>
      </section>

      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-6">
          <p className="text-xs font-medium text-amber-400">Cofrinho PicPay • 110% CDI</p>
          <p className="mt-1 text-3xl font-bold text-white">{mostrarSaldo(saldoDoceria)}</p>
          <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-amber-400"
               style={{ width: `${Math.min(100, (saldoDoceria / tetoDoceria) * 100)}%` }}
            />
          </div>
          <div className="mt-2 flex justify-between text-xs text-slate-400">
             <span>Livre: {mostrarSaldo(Math.max(0, tetoDoceria - saldoDoceria))}</span>
             <span>Teto: {mostrarSaldo(tetoDoceria)}</span>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div>
            <p className="text-xs text-slate-400">Fundo Obra / Casa</p>
            <p className="mt-0.5 text-xl font-bold text-white">{mostrarSaldo(dados.fundoObra)}</p>
          </div>
          <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-400">Protegido</span>
        </div>

        <button
          onClick={onAbrirLancamento}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
        >
          <Plus className="h-4 w-4" /> Lançar Venda ou Insumo
        </button>

        <form onSubmit={confirmarRetirada} className="space-y-3 rounded-2xl border border-emerald-500/20 bg-slate-900/80 p-5">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white">Retirada / Pró-labore</h3>
          </div>
          <p className="text-xs text-slate-400">Transfere do caixa da doceria para a reserva do casal.</p>
          <div className="flex gap-2">
            {[25, 50].map((percentual) => (
              <button
                key={percentual}
                type="button"
                onClick={() => escolherPercentual(percentual)}
                className="flex-1 cursor-pointer rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-300"
              >
                {percentual}% ({mostrarSaldo(saldoDoceria * percentual / 100)})
              </button>
            ))}
          </div>
          <input
            type="number"
            min="0.01"
            max={saldoDoceria}
            step="0.01"
            required
            value={valorRetirada}
            onChange={(event) => setValorRetirada(event.target.value)}
            placeholder="Valor livre (R$)"
            aria-label="Valor da retirada ou pró-labore"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white"
          />
          <select value={destinoProLabore} onChange={(event) => setDestinoProLabore(event.target.value)} className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white">
            <option value="nubankMarcio">Nubank Márcio</option>
            <option value="nubankJoelia">Nubank Joélia</option>
            <option value="mercadoPago">Mercado Pago</option>
            <option value="picpayMarcio121">PicPay 121%{Number(dados.contas?.picpayMarcio121?.saldo) >= 10000 ? ' (teto atingido)' : ''}</option>
          </select>
          <button
            type="submit"
            disabled={!retiradaNumerica || retiradaNumerica > saldoDoceria}
            className="w-full cursor-pointer rounded-lg bg-emerald-500 px-3 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Registrar retirada
          </button>
        </form>

        <details className="group rounded-2xl border border-slate-800 bg-slate-900/80">
          <summary className="cursor-pointer list-none p-5">
            <span className="text-sm font-bold text-white">Precificador de Receita / Encomenda</span>
            <span className="mt-1 block text-xs text-slate-400">Estime preço, lucro e divisão do resultado.</span>
          </summary>
          <div className="space-y-4 border-t border-slate-800 p-5">
            <label className="block text-xs text-slate-400">
              Produto / encomenda
              <input
                type="text"
                maxLength="80"
                value={produto}
                onChange={(event) => setProduto(event.target.value)}
                placeholder="Ex.: caixa de brigadeiros"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              {[
                ['Ingredientes', custoIngredientes, setCustoIngredientes],
                ['Embalagens', custoEmbalagens, setCustoEmbalagens],
                ['Gás / energia / fixos', custosFixos, setCustosFixos],
                ['Unidades', quantidadeUnidades, setQuantidadeUnidades],
              ].map(([label, valor, setter]) => (
                <label key={label} className="text-[11px] text-slate-400">
                  {label}
                  <input
                    type="number"
                    min={label === 'Unidades' ? '1' : '0'}
                    step={label === 'Unidades' ? '1' : '0.01'}
                    value={valor}
                    onChange={(event) => setter(event.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white"
                  />
                </label>
              ))}
              <label className="text-[11px] text-slate-400">
                Margem de lucro desejada (%)
                <input
                  type="number"
                  min="0"
                  max="99"
                  step="0.1"
                  value={margemDesejada}
                  onChange={(event) => setMargemDesejada(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white"
                />
              </label>
              <label className="text-[11px] text-slate-400">
                Cofrinho JM Docinhos (%) · Pró-labore no restante
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={percentualReinvestir}
                  onChange={(event) => setPercentualReinvestir(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm text-white"
                />
              </label>
            </div>
            <p className="text-[11px] text-slate-400">
              Divisão do lucro: {percentualReinvestirNumerico}% Cofrinho JM Docinhos · {100 - percentualReinvestirNumerico}% Pró-labore do Casal
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-950/70 p-3">
                <p className="text-slate-500">Custo Total{produto ? ` · ${produto}` : ''}</p>
                <p className="mt-1 font-bold text-white">{mostrarSaldo(custoTotal)}</p>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-3">
                <p className="text-slate-500">Custo por Unidade</p>
                <p className="mt-1 font-bold text-white">{mostrarSaldo(custoPorUnidade)}</p>
              </div>
              <div className="rounded-lg bg-emerald-500/10 p-3">
                <p className="text-emerald-200">Preço de Venda Sugerido · total</p>
                <p className="mt-1 font-bold text-emerald-300">{mostrarSaldo(precoVendaTotal)}</p>
              </div>
              <div className="rounded-lg bg-emerald-500/10 p-3">
                <p className="text-emerald-200">Preço de Venda Sugerido / unidade</p>
                <p className="mt-1 font-bold text-emerald-300">{mostrarSaldo(precoVendaSugerido)}</p>
              </div>
              <div className="rounded-lg bg-sky-500/10 p-3">
                <p className="text-sky-200">Lucro Líquido Total estimado</p>
                <p className="mt-1 font-bold text-sky-300">{mostrarSaldo(lucroTotalPrecificador)}</p>
              </div>
            </div>
            <div className="flex flex-wrap justify-between gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs">
              <span className="text-slate-300">Cofrinho JM Docinhos: {mostrarSaldo(lucroTotalPrecificador * percentualReinvestirNumerico / 100)}</span>
              <span className="text-amber-200">Pró-labore do Casal: {mostrarSaldo(lucroTotalPrecificador * (100 - percentualReinvestirNumerico) / 100)}</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={salvarReceita}
                disabled={!produto.trim()}
                className="cursor-pointer rounded-lg border border-emerald-500/40 px-3 py-2.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Salvar ficha precificada
              </button>
              <button
                type="button"
                onClick={confirmarVendaPrecificada}
                disabled={!produto.trim() || precoVendaTotal <= 0}
                className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Registrar esta venda no Caixa da Doceria
              </button>
            </div>
            <div className="space-y-2 border-t border-slate-800 pt-4">
              <h4 className="text-xs font-bold text-slate-200">Receitas Salvas</h4>
              {receitasSalvas.length === 0 ? (
                <p className="text-xs text-slate-500">Nenhuma ficha salva ainda.</p>
              ) : (
                receitasSalvas.map((receita) => (
                  <div key={receita.id} className="flex items-center justify-between gap-3 rounded-lg bg-slate-950/70 px-3 py-2">
                    <span className="min-w-0 truncate text-xs text-slate-300">{receita.nome}</span>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => carregarReceita(receita)}
                        className="cursor-pointer text-xs font-semibold text-emerald-300 hover:text-emerald-200"
                      >
                        Carregar
                      </button>
                      <button
                        type="button"
                        onClick={() => onExcluirReceita(receita.id)}
                        aria-label={`Excluir receita ${receita.nome}`}
                        className="cursor-pointer text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </details>
      </div>

      <details className="space-y-6 rounded-2xl border border-slate-800 bg-slate-950/30 p-4">
        <summary className="cursor-pointer text-sm font-bold text-white">Lançamentos Manuais / Legado (Extrato Local)</summary>
        <div className="space-y-6">
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Resultado mensal</h3>
              <p className="mt-1 text-xs text-slate-400">Resumo calculado pelas movimentações registradas no período.</p>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-400">
              Mês
              <input
                type="month"
                value={mesSelecionado}
                onChange={(event) => setMesSelecionado(event.target.value || mesAtualISO())}
                aria-label="Mês e ano do resultado da doceria"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Faturamento (Entradas)</p>
              <p className="mt-1 text-base font-bold text-emerald-300">{mostrarSaldo(faturamento)}</p>
            </div>
            <div className="rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Custos/Insumos (Saídas)</p>
              <p className="mt-1 text-base font-bold text-rose-300">{mostrarSaldo(custos)}</p>
            </div>
            <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Lucro Líquido (R$)</p>
              <p className={`mt-1 text-base font-bold ${lucroLiquido >= 0 ? 'text-sky-300' : 'text-rose-300'}`}>
                {mostrarSaldo(lucroLiquido)}
              </p>
            </div>
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Margem (%)</p>
              <p className={`mt-1 text-base font-bold ${margem >= 0 ? 'text-amber-300' : 'text-rose-300'}`}>
                {formatarPercentualBR(margem)}
              </p>
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-base font-bold text-white">Extrato JM Docinhos</h3>
            <span className="text-xs text-slate-400">{movimentosDoMes.length} lançamentos no mês</span>
          </div>
          {movimentosDoMes.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-700 px-4 py-6 text-center text-sm text-slate-500">
              Nenhuma movimentação neste mês.
            </p>
          ) : (
            <div className="space-y-2.5">
              {movimentosDoMes.map((movimento) => {
                const entrada = movimento.tipo === 'entrada';
                const retirada = movimento.tipo === 'retirada';
                return (
                  <div key={movimento.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/80 bg-slate-950/60 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-slate-200">{movimento.desc}</p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {movimento.dataISO || 'Data não informada'}
                        {retirada && ' · Pró-labore'}
                      </p>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className={`text-sm font-bold ${entrada ? 'text-emerald-400' : retirada ? 'text-amber-300' : 'text-rose-400'}`}>
                        {entrada ? '+' : '-'} {mostrarSaldo(movimento.valor)}
                      </span>
                      <button
                        onClick={() => onRemoverMovimento(movimento)}
                        title="Excluir lançamento"
                        aria-label={`Excluir ${movimento.desc}`}
                        className="cursor-pointer text-slate-500 transition hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
        </div>
      </details>
    </div>
  );
}
