import { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Globe, Lock, Plus, Save, ShoppingCart, Sliders, Sparkles, Target } from 'lucide-react';
import {
  Area, AreaChart, Cell, CartesianGrid, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import {
  calcularCDIBrutoEstimado,
  calcularSimulacao,
  calcularMetaReversa,
  arredondarBRL,
  formatarPercentualBR,
  calcularTaxaDiariaCDI,
  formatBRL as formatBRLOriginal,
} from '../utils/simulacao';
import { calcularOrdemEquilibrada, formatarInputBRL, mascaraMoedaDigitacao, parseInputBRL } from '../utils/bancos';


const SimulacaoTooltip = ({ active, payload, mensal = false, ocultarSaldos = true }) => {
  if (!active || !payload?.length) return null;

  const { ano, patrimonio, totalAportado, jurosAcumulados } = payload[0].payload;
  const mostrar = (valor) => ocultarSaldos ? 'R$ •••••' : formatBRLOriginal(valor);
  const itens = [
    { nome: 'Patrimônio Total', valor: patrimonio, cor: 'bg-emerald-400' },
    { nome: 'Total Aportado', valor: totalAportado, cor: 'bg-amber-400' },
    { nome: 'Juros Acumulados', valor: jurosAcumulados, cor: 'bg-sky-400' },
  ];

  return (
    <div className="min-w-52 rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-xl">
      <p className="mb-2 text-xs font-semibold text-slate-300">{mensal ? (ano === 0 ? 'Inicial' : `Mês ${ano}`) : `Ano ${ano}`}</p>
      <div className="space-y-1.5">
        {itens.map((item) => (
          <div key={item.nome} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-2 text-slate-400">
              <span className={`h-2 w-2 rounded-full ${item.cor}`} />
              {item.nome}
            </span>
            <span className="font-semibold text-white">{mostrar(item.valor)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

function SimulacaoChart({ serieAnual, mensal = false, ocultarSaldos = true }) {
  const serieSegura = useMemo(
    () => Array.isArray(serieAnual) ? serieAnual.filter((ponto) => ponto && typeof ponto === 'object') : [],
    [serieAnual]
  );
  const anoFinal = Number(serieSegura[serieSegura.length - 1]?.ano) || 0;

  return (
    <ResponsiveContainer width="100%" height={280} minWidth={0} debounce={80}>
      <AreaChart data={serieSegura} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
        <defs>
          <linearGradient id="corPatrimonio" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor="#10B981" stopOpacity={0.45} />
            <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
        <XAxis
          dataKey="ano"
          type="number"
          domain={[0, anoFinal]}
          ticks={serieSegura.map((ponto) => Number(ponto.ano) || 0)}
          tickFormatter={(ano) => mensal ? (ano === 0 ? 'Inicial' : `M${ano}`) : `${ano}a`}
          interval="preserveStartEnd"
          minTickGap={16}
          stroke="#64748b"
          fontSize={11}
          tickMargin={8}
        />
        <YAxis
          domain={[0, (maximo) => Math.max(maximo * 1.15, 1)]}
          stroke="#64748b"
          fontSize={11}
          tickFormatter={(valor) => `R$${Math.round(valor / 1000)}k`}
          width={52}
        />
        <Tooltip content={<SimulacaoTooltip mensal={mensal} ocultarSaldos={ocultarSaldos} />} />
        <Legend
          align="right"
          verticalAlign="top"
          height={32}
          iconType="circle"
          wrapperStyle={{ fontSize: '11px' }}
        />
        <Area
          type="monotone"
          dataKey="patrimonio"
          name="Com Juros Compostos + Reinvestimento"
          stroke="#10B981"
          strokeWidth={3}
          fill="url(#corPatrimonio)"
          activeDot={{ r: 4, strokeWidth: 0 }}
          isAnimationActive={false}
        />
        <Area
          type="monotone"
          dataKey="totalAportado"
          name="Total Aportado (Do Bolso)"
          stroke="#EAB308"
          strokeWidth={2}
          fill="transparent"
          strokeDasharray="6 5"
          activeDot={{ r: 3, strokeWidth: 0 }}
          isAnimationActive={false}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

const CRIPTO_IDS = { BTC: 'bitcoin', ETH: 'ethereum', SOL: 'solana', XRP: 'ripple', ADA: 'cardano', BNB: 'binancecoin', DOGE: 'dogecoin', USDT: 'tether' };
const formatarBRL2 = (valor) => `R$ ${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(valor) || 0)}`;
const formatarUSD = (valor) => `$ ${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(valor) || 0)}`;
const formatarVariacao = (valor) => `${Number(valor) >= 0 ? '+' : ''}${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(valor) || 0)}%`;
const corVariacao = (valor) => Number(valor) >= 0 ? 'text-emerald-400' : 'text-rose-400';

// Compra sempre o menor saldo projetado; o desempate pelo maior preço evita
// que ativos baratos consumam todo o troco antes dos ativos de maior valor.

export default function InvestirTab({ data = {}, actions = {} }) {
  const {
    dados: dadosBrutos = {},
    patrimonioPessoal: patrimonioBruto = 0,
    nivelRiqueza: nivelBruto = {},
    exteriorSaldo: exteriorBruto = 0,
    criptoSaldo: criptoBruto = 0,
    criptoValorMercado: criptoMercadoBruto = 0,
    criptos: criptosBrutos = [],
    extratoRendas: extratoBruto = [],
    ocultarSaldos: ocultarBruto = true,
    modoOportunidadeExtrema: modoExtremoBruto = false,
    selicAtual: selicBruta = 0,
    ipca12m: ipcaBruto = 0,
    fiisValorMercado: fiisBruto = 0,
    acoesValorMercado: acoesBruto = 0,
    alocacaoData: alocacaoBruta = [],
    simulacao: simulacaoBruta = {},
    aporteSimulador: aporteBruto = 0,
    prazoSimulador: prazoBruto = 0,
    tipoMeta: tipoMetaBruto = 'rendaVitalicia',
    valorMeta: valorMetaBruto = 0,
    rebalanceamento: rebalanceamentoBruto = {},
    brapiToken = '',
  } = data;
  const dados = dadosBrutos && typeof dadosBrutos === 'object' ? dadosBrutos : {};
  const ocultarSaldos = ocultarBruto !== false;
  const modoOportunidadeExtrema = modoExtremoBruto === true;
  const aporteSimulador = Number.isFinite(Number(aporteBruto)) ? Number(aporteBruto) : 0;
  const prazoSimulador = Number.isFinite(Number(prazoBruto)) ? Number(prazoBruto) : 0;
  const tipoMeta = typeof tipoMetaBruto === 'string' ? tipoMetaBruto : 'rendaVitalicia';
  const valorMeta = Number.isFinite(Number(valorMetaBruto)) ? Number(valorMetaBruto) : 0;
  const exteriorSaldo = Number.isFinite(Number(exteriorBruto)) ? Number(exteriorBruto) : 0;
  const criptoSaldo = Number.isFinite(Number(criptoBruto)) ? Number(criptoBruto) : 0;
  const criptoValorMercado = Number.isFinite(Number(criptoMercadoBruto)) ? Number(criptoMercadoBruto) : 0;
  const selicAtual = Number.isFinite(Number(selicBruta)) ? Number(selicBruta) : 0;
  const ipca12m = Number.isFinite(Number(ipcaBruto)) ? Number(ipcaBruto) : 0;
  const fiisValorMercado = Number.isFinite(Number(fiisBruto)) ? Number(fiisBruto) : 0;
  const acoesValorMercado = Number.isFinite(Number(acoesBruto)) ? Number(acoesBruto) : 0;
  const alocacaoData = useMemo(
    () => Array.isArray(alocacaoBruta) ? alocacaoBruta.filter((item) => item && typeof item === 'object') : [],
    [alocacaoBruta]
  );
  const patrimonioPessoal = Number.isFinite(Number(patrimonioBruto)) ? Number(patrimonioBruto) : 0;
  const nivelRiqueza = nivelBruto && typeof nivelBruto === 'object' ? {
    nivel: Number(nivelBruto.nivel) || 1, nome: String(nivelBruto.nome || 'Construção'), marco: String(nivelBruto.marco || ''),
    percentualProgresso: Number(nivelBruto.percentualProgresso) || 0, faltante: Number(nivelBruto.faltante) || 0, proximoDesbloqueio: String(nivelBruto.proximoDesbloqueio || ''),
  } : { nivel: 1, nome: 'Construção', marco: '', percentualProgresso: 0, faltante: 0, proximoDesbloqueio: '' };
  const simulacaoCarteira = simulacaoBruta && typeof simulacaoBruta === 'object' ? { ...simulacaoBruta, patrimonioFinal: Number(simulacaoBruta.patrimonioFinal) || 0, jurosAcumulados: Number(simulacaoBruta.jurosAcumulados) || 0, aporteMensal: Number(simulacaoBruta.aporteMensal) || 0, prazoAnos: Number(simulacaoBruta.prazoAnos) || 0, totalAportado: Number(simulacaoBruta.totalAportado) || 0, rendaVitaliciaMensal: Number(simulacaoBruta.rendaVitaliciaMensal) || 0, rendaMaisMensal: Number(simulacaoBruta.rendaMaisMensal) || 0, serieAnual: Array.isArray(simulacaoBruta.serieAnual) ? simulacaoBruta.serieAnual : [], meta: simulacaoBruta.meta && typeof simulacaoBruta.meta === 'object' ? { patrimonioAlvo: Number(simulacaoBruta.meta.patrimonioAlvo) || 0, aporteNecessario: Number(simulacaoBruta.meta.aporteNecessario) || 0, prazoComAporteAtual: String(simulacaoBruta.meta.prazoComAporteAtual || '') } : { patrimonioAlvo: 0, aporteNecessario: 0, prazoComAporteAtual: '' } } : { patrimonioFinal: 0, jurosAcumulados: 0, aporteMensal: 0, prazoAnos: 0, totalAportado: 0, rendaVitaliciaMensal: 0, rendaMaisMensal: 0, serieAnual: [], meta: { patrimonioAlvo: 0, aporteNecessario: 0, prazoComAporteAtual: '' } };
  const criptos = Array.isArray(criptosBrutos) ? criptosBrutos.filter((item) => item && typeof item === 'object').map((item) => ({ ...item, quantidade: Number(item.quantidade) || 0, precoMedio: Number(item.precoMedio) || 0, totalInvestido: Number(item.totalInvestido) || 0, precoAtual: Number(item.precoAtual) || 0 })) : [];
  const extratoRendas = Array.isArray(extratoBruto) ? extratoBruto.filter((item) => item && typeof item === 'object').map((item) => ({ ...item, valor: Number(item.valor) || 0 })) : [];
  const classesPadrao = ['tesouro', 'fiis', 'acoes', 'exterior', 'cripto'].map((id) => ({ id, nome: id, metaPercentual: 0, valorAtual: 0, percentualAtual: 0, aporteSugerido: 0, ativa: false, nivelDesbloqueio: 1 }));
  const rebalanceamento = useMemo(() => rebalanceamentoBruto && typeof rebalanceamentoBruto === 'object' ? {
    aporteMensal: Number(rebalanceamentoBruto.aporteMensal) || 0,
    metas: rebalanceamentoBruto.metas && typeof rebalanceamentoBruto.metas === 'object' ? { tesouro: Number(rebalanceamentoBruto.metas.tesouro) || 0, fiis: Number(rebalanceamentoBruto.metas.fiis) || 0, acoes: Number(rebalanceamentoBruto.metas.acoes) || 0, exterior: Number(rebalanceamentoBruto.metas.exterior) || 0, cripto: Number(rebalanceamentoBruto.metas.cripto) || 0 } : { tesouro: 50, fiis: 50, acoes: 0, exterior: 0, cripto: 0 },
    classes: Array.isArray(rebalanceamentoBruto.classes) ? rebalanceamentoBruto.classes.filter((item) => item && typeof item === 'object') : classesPadrao,
    melhoresOportunidades: { fiis: Array.isArray(rebalanceamentoBruto.melhoresOportunidades?.fiis) ? rebalanceamentoBruto.melhoresOportunidades.fiis.filter(Boolean) : [], acoes: Array.isArray(rebalanceamentoBruto.melhoresOportunidades?.acoes) ? rebalanceamentoBruto.melhoresOportunidades.acoes.filter(Boolean) : [], exterior: Array.isArray(rebalanceamentoBruto.melhoresOportunidades?.exterior) ? rebalanceamentoBruto.melhoresOportunidades.exterior.filter(Boolean) : [] },
  } : { aporteMensal: 0, metas: { tesouro: 50, fiis: 50, acoes: 0, exterior: 0, cripto: 0 }, classes: classesPadrao, melhoresOportunidades: { fiis: [], acoes: [], exterior: [] } }, [rebalanceamentoBruto]);
  const noop = () => {};
  const {
    onAbrirAporte = noop, setAporteSimulador = noop, setPrazoSimulador = noop, setTipoMeta = noop, setValorMeta = noop,
    onAporteDiaChange = noop, onSalvarAportePadrao = () => false, onSalvarMetasAlocacao = () => false, onRegistrarCompras = noop,
    onAtualizarSaldoPilar = noop, onAtualizarTaxaEconomica = noop, onAtualizarModoOportunidadeExtrema = noop,
    onSincronizarMetasNivel = noop, onSalvarCriptos = noop, onAtualizarCotacoesCripto = noop, onAdicionarExtratoRenda = () => false,
    onRemoverExtratoRenda = noop,
  } = actions || {};
  const [aporteDiaInput, setAporteDiaInput] = useState(formatarInputBRL(rebalanceamento.aporteMensal));
  const [modoRebalanceamento, setModoRebalanceamento] = useState('equilibrar');
  const [mensagemRegistro, setMensagemRegistro] = useState('');
  const [mensagemRobo, setMensagemRobo] = useState('');
  const [metasDraft, setMetasDraft] = useState(rebalanceamento.metas);
  const [erroMetas, setErroMetas] = useState('');
  const [pilarInputs, setPilarInputs] = useState({
    exterior: String(exteriorSaldo),
    cripto: String(criptoSaldo),
  });
  const [selicInput, setSelicInput] = useState(String(selicAtual));
  const [ipcaInput, setIpcaInput] = useState(String(ipca12m));
  const [ativosSelecionados, setAtivosSelecionados] = useState(() => new Set([
    rebalanceamento.melhoresOportunidades.fiis[0]?.ticker,
    rebalanceamento.melhoresOportunidades.acoes[0]?.ticker,
  ].filter(Boolean)));
  const [cotacaoAtualizadaEm, setCotacaoAtualizadaEm] = useState(() => {
    try { return localStorage.getItem('financas_casal_cripto_sync') || ''; } catch { return ''; }
  });
  const [carregandoCripto, setCarregandoCripto] = useState(false);
  const [mercadoAoVivo, setMercadoAoVivo] = useState({ dolar: null, criptos: {} });
  const [mercadoAtualizadoEm, setMercadoAtualizadoEm] = useState('');
  const [carregandoMercado, setCarregandoMercado] = useState(false);
  const [consultaTicker, setConsultaTicker] = useState('');
  const [resultadoTicker, setResultadoTicker] = useState(null);
  const [consultandoTicker, setConsultandoTicker] = useState(false);
  const [dolarConversao, setDolarConversao] = useState({ usd: '', brl: '' });
  const cotacaoEmAndamento = useRef(false);
  const [criptoEditando, setCriptoEditando] = useState(null);
  const [novoCripto, setNovoCripto] = useState({ ticker: '', nome: '', quantidade: '', precoMedio: '', totalInvestido: '', precoAtual: '' });
  const [extratoFiltro, setExtratoFiltro] = useState('todos');
  const [graficoModo, setGraficoModo] = useState('dia');
  const [graficoSaldoModo, setGraficoSaldoModo] = useState('carteira');
  const [simulacaoModo, setSimulacaoModo] = useState('carteira');
  const [modoTaxaSimulador, setModoTaxaSimulador] = useState('carteira');
  const [taxaManualInput, setTaxaManualInput] = useState('12');
  const [usarReajusteAnual, setUsarReajusteAnual] = useState(false);
  const [reajusteAnualInput, setReajusteAnualInput] = useState('10');
  const [lancamento, setLancamento] = useState({ tipo: 'aporte', origem: 'FIIs', valor: '', observacao: '' });
  const mostrarValor = (valor) => ocultarSaldos ? 'R$ •••••' : formatBRLOriginal(valor);
  const formatBRL = mostrarValor;
  const valorCripto = (cripto) => (Number(cripto.quantidade) || 0) * (Number(cripto.precoAtual) || 0);
  const totalCriptoInvestido = criptos.reduce((total, cripto) => total + (Number(cripto.totalInvestido) || 0), 0);
  const lucroCripto = (criptoValorMercado ?? criptos.reduce((total, cripto) => total + valorCripto(cripto), 0)) - totalCriptoInvestido;
  const lucroCriptoPercentual = totalCriptoInvestido > 0 ? lucroCripto / totalCriptoInvestido * 100 : 0;
  const atualizarCotacoesCripto = async () => {
    if (cotacaoEmAndamento.current) return;
    cotacaoEmAndamento.current = true;
    setCarregandoCripto(true);
    try {
      const ids = [...new Set(['BTC', 'ETH', 'SOL', 'XRP', ...criptos.map((cripto) => String(cripto.ticker || '').toUpperCase())].map((ticker) => CRIPTO_IDS[ticker]).filter(Boolean))].join(',');
      const resposta = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=brl,usd&include_24hr_change=true`);
      if (!resposta.ok) throw new Error('cotacao');
      const json = await resposta.json();
      const agora = new Date().toISOString();
      onAtualizarCotacoesCripto(json);
      setCotacaoAtualizadaEm(agora);
      try { localStorage.setItem('financas_casal_cripto_cache', JSON.stringify({ json, agora })); localStorage.setItem('financas_casal_cripto_sync', agora); } catch { /* cache opcional */ }
    } catch {
      try {
        const cache = JSON.parse(localStorage.getItem('financas_casal_cripto_cache') || 'null');
        if (cache?.json) onAtualizarCotacoesCripto(cache.json);
      } catch { /* fallback silencioso para o precoAtual salvo */ }
    } finally {
      cotacaoEmAndamento.current = false;
      setCarregandoCripto(false);
    }
  };
  useEffect(() => {
    let ultima = 0;
    try {
      ultima = new Date(localStorage.getItem('financas_casal_cripto_sync') || 0).getTime();
      const cache = JSON.parse(localStorage.getItem('financas_casal_cripto_cache') || 'null');
      if (cache?.json && ultima && Date.now() - ultima <= 5 * 60 * 1000) onAtualizarCotacoesCripto(cache.json);
      else atualizarCotacoesCripto();
    } catch { atualizarCotacoesCripto(); }
  }, []);

  const atualizarMercadoAoVivo = async (forcar = false) => {
    if (carregandoMercado) return;
    const cacheKey = 'financas_casal_mercado_ao_vivo_v1';
    if (!forcar) {
      try {
        const cache = JSON.parse(localStorage.getItem(cacheKey) || 'null');
        if (cache?.dados && Date.now() - Number(cache.timestamp) < 5 * 60 * 1000) {
          setMercadoAoVivo(cache.dados); setMercadoAtualizadoEm(cache.atualizadoEm || ''); return;
        }
      } catch { /* cache opcional */ }
    }
    setCarregandoMercado(true);
    try {
      const ids = [...new Set(['BTC', 'ETH', 'SOL', 'XRP', ...criptos.map((cripto) => String(cripto.ticker || '').toUpperCase())].map((ticker) => CRIPTO_IDS[ticker]).filter(Boolean))].join(',');
      const criptoUrl = `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=brl,usd&include_24hr_change=true`;
      const [dolarResultado, criptoResultado] = await Promise.allSettled([
        fetch('https://economia.awesomeapi.com.br/json/last/USD-BRL'),
        fetch(criptoUrl),
      ]);
      const dolarResposta = dolarResultado.status === 'fulfilled' ? dolarResultado.value : null;
      const criptoResposta = criptoResultado.status === 'fulfilled' ? criptoResultado.value : null;
      const criptoJson = criptoResposta?.ok ? await criptoResposta.json() : {};
      let dolar = dolarResposta?.ok ? await dolarResposta.json() : null;
      const btc = criptoJson.bitcoin;
      if (!dolar?.USDBRL && btc?.brl && btc?.usd) {
        dolar = { USDBRL: { bid: Number(btc.brl) / Number(btc.usd), pctChange: btc.usd_24h_change || 0 } };
      }
      const dadosMercado = { dolar: dolar?.USDBRL || null, criptos: criptoJson };
      const atualizadoEm = new Date().toISOString();
      setMercadoAoVivo(dadosMercado); setMercadoAtualizadoEm(atualizadoEm);
      try { localStorage.setItem(cacheKey, JSON.stringify({ dados: dadosMercado, timestamp: Date.now(), atualizadoEm })); } catch { /* cache opcional */ }
    } catch {
      try {
        const cache = JSON.parse(localStorage.getItem(cacheKey) || 'null');
        if (cache?.dados) { setMercadoAoVivo(cache.dados); setMercadoAtualizadoEm(cache.atualizadoEm || ''); }
      } catch { /* fallback silencioso */ }
    } finally { setCarregandoMercado(false); }
  };

  useEffect(() => { atualizarMercadoAoVivo(); }, []);

  const consultarAtivo = async (event) => {
    event?.preventDefault();
    const ticker = consultaTicker.trim().toUpperCase();
    if (!ticker) return;
    setConsultandoTicker(true); setResultadoTicker(null);
    const cacheKey = `financas_casal_consulta_ativo_${ticker}`;
    try {
      const cache = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (cache?.resultado && Date.now() - Number(cache.timestamp) < 15 * 60 * 1000) { setResultadoTicker(cache.resultado); return; }
    } catch { /* cache opcional */ }
    try {
      let resultado;
      if (CRIPTO_IDS[ticker]) {
        const resposta = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${CRIPTO_IDS[ticker]}&vs_currencies=brl,usd&include_24hr_change=true`);
        const json = await resposta.json(); const cotacao = json?.[CRIPTO_IDS[ticker]];
        resultado = { ticker, nome: ticker, preco: cotacao?.brl, usd: cotacao?.usd, variacao: cotacao?.brl_24h_change };
      } else if (/^[A-Z]{4}\d{1,2}$/.test(ticker) && brapiToken) {
        const resposta = await fetch(`https://brapi.dev/api/quote/${ticker}?token=${encodeURIComponent(brapiToken)}`);
        const cotacao = (await resposta.json())?.results?.[0];
        resultado = { ticker, nome: cotacao?.longName || cotacao?.shortName || ticker, preco: cotacao?.regularMarketPrice, variacao: cotacao?.regularMarketChangePercent };
      } else throw new Error('ticker');
      if (!Number.isFinite(Number(resultado?.preco))) throw new Error('preco');
      setResultadoTicker(resultado);
      try { localStorage.setItem(cacheKey, JSON.stringify({ resultado, timestamp: Date.now() })); } catch { /* cache opcional */ }
    } catch { setResultadoTicker({ ticker, erro: brapiToken ? 'Ativo não encontrado ou consulta indisponível.' : 'Configure o token brapi.dev para consultar ativos da B3.' }); }
    finally { setConsultandoTicker(false); }
  };
  const metasAssinatura = JSON.stringify(rebalanceamento.metas);
  useEffect(() => {
    setMetasDraft((atual) => {
      const metas = rebalanceamento.metas;
      const mesmasMetas = Object.keys(metas).every((chave) => String(atual?.[chave]) === String(metas[chave])) &&
        Object.keys(atual || {}).every((chave) => Object.prototype.hasOwnProperty.call(metas, chave));
      return mesmasMetas ? atual : metas;
    });
  }, [metasAssinatura]);
  useEffect(() => {
    const valor = String(selicAtual);
    setSelicInput((atual) => atual === valor ? atual : valor);
  }, [selicAtual]);
  useEffect(() => {
    const valor = String(ipca12m);
    setIpcaInput((atual) => atual === valor ? atual : valor);
  }, [ipca12m]);
  const forcaDosJuros = simulacaoCarteira.patrimonioFinal > 0
    ? simulacaoCarteira.jurosAcumulados / simulacaoCarteira.patrimonioFinal
    : 0;
  const limiteAporteSimulador = Math.max(6000, Number(aporteSimulador) || 0);
  const formatarPercentual = formatarPercentualBR;
  const aporteDiaNumerico = parseInputBRL(aporteDiaInput);
  const taxaCarteiraAnual = useMemo(() => {
    const selic = Math.max(0, Number(selicAtual) || 0);
    const sPic121 = Number(dados.contas?.picpayMarcio121?.saldo) || 0;
    const sPic110 = Number(dados.contas?.picpayJoelia110?.saldo) || 0;
    const sNub = (Number(dados.contas?.nubankMarcio?.saldo) || 0) + (Number(dados.contas?.nubankJoelia?.saldo) || 0);
    const sMp = Number(dados.contas?.mercadoPago?.saldo) || 0;
    const regra121 = dados.contas?.picpayMarcio121?.regra121CumpridaMes === true || dados.regra121CumpridaMes === true;
    const extrasP = (Array.isArray(dados.cofrinhosExtras) ? dados.cofrinhosExtras : [])
      .filter((i) => i?.categoria !== 'doceria' && i?.ativo !== false);

    const ativosLista = Array.isArray(data.ativosAnalisados) ? data.ativosAnalisados : [];
    const mediaDY = (tipo, fallback) => {
      const comCotas = ativosLista.filter((a) => a.tipo === tipo && (Number(a.cotas) || 0) > 0);
      const base = comCotas.length ? comCotas : ativosLista.filter((a) => a.tipo === tipo);
      if (!base.length) return fallback;
      const soma = base.reduce((acc, a) => acc + (Number(a.dyAnual) || 0), 0);
      return soma > 0 ? soma / base.length : fallback;
    };

    const dyFiis = mediaDY('fiis', 11.5);
    const retAcoes = Math.max(10, mediaDY('acoes', 8) + 4);
    const sTesouro = Number(dados.tesouroSaldo) || 0;
    const sFiis = Number(fiisValorMercado) || 0;
    const sAcoes = Number(acoesValorMercado) || 0;
    const sExt = Number(exteriorSaldo) || 0;
    const sCripto = Number(criptoSaldo) || 0;

    const parcelas = [
      { v: sPic121, t: selic * (regra121 ? 1.21 : 1.02) },
      { v: sPic110, t: selic * 1.10 },
      { v: sNub, t: selic * 1.00 },
      { v: Math.min(sMp, 20000), t: selic * 1.05 },
      { v: Math.max(0, sMp - 20000), t: selic * 1.00 },
      ...extrasP.map((i) => ({ v: Number(i.saldo) || 0, t: selic * ((Number(i.percentualCDI) || 100) / 100) })),
      { v: sTesouro, t: Math.max(selic, (Number(ipca12m) || 4.8) + 6.5) },
      { v: sFiis, t: dyFiis },
      { v: sAcoes, t: retAcoes },
      { v: sExt, t: 10.5 },
      { v: sCripto, t: 12.0 },
    ];
    const total = parcelas.reduce((s, p) => s + p.v, 0);
    if (total <= 0) return Math.max(6.8, selic || 12);
    const ponderada = parcelas.reduce((s, p) => s + p.v * p.t, 0) / total;
    return Number(Math.max(1, Math.min(40, ponderada)).toFixed(2));
  }, [dados, selicAtual, ipca12m, fiisValorMercado, acoesValorMercado, exteriorSaldo, criptoSaldo, data.ativosAnalisados]);

  const taxaAnualSimulador = useMemo(() => {
    if (modoTaxaSimulador === 'real') return 6.8;
    if (modoTaxaSimulador === 'manual') {
      const n = Number(String(taxaManualInput).replace(',', '.'));
      return Number.isFinite(n) && n >= 0 ? Math.min(50, n) : 12;
    }
    return taxaCarteiraAnual;
  }, [modoTaxaSimulador, taxaManualInput, taxaCarteiraAnual]);

  const percentualReajusteAnual = useMemo(() => {
    if (!usarReajusteAnual) return 0;
    const n = Number(String(reajusteAnualInput).replace(',', '.'));
    return Number.isFinite(n) && n >= 0 ? Math.min(100, n) : 0;
  }, [usarReajusteAnual, reajusteAnualInput]);

  const simulacaoExibida = useMemo(() => {
    const patrimonioInicial = simulacaoModo === 'carteira' ? patrimonioPessoal : 0;
    const prazoAnos = Math.max(1, Math.min(30, Math.round(Number(prazoSimulador) || 1)));
    const meses = prazoAnos * 12;
    const taxaMensal = Math.pow(1 + taxaAnualSimulador / 100, 1 / 12) - 1;
    const fatorReajuste = 1 + percentualReajusteAnual / 100;

    let saldo = patrimonioInicial;
    let totalAportado = patrimonioInicial;
    let aporteCorrente = Math.max(0, Number(aporteSimulador) || 0);
    const serieAnual = [{ ano: 'Inicial', patrimonio: arredondarBRL(saldo), totalAportado: arredondarBRL(totalAportado), jurosAcumulados: 0 }];
    const serieMensal = [];

    for (let m = 1; m <= meses; m += 1) {
      if (m > 1 && (m - 1) % 12 === 0 && fatorReajuste > 1) {
        aporteCorrente = arredondarBRL(aporteCorrente * fatorReajuste);
      }
      const rendimentoMes = arredondarBRL(saldo * taxaMensal);
      saldo = arredondarBRL(saldo + rendimentoMes + aporteCorrente);
      totalAportado = arredondarBRL(totalAportado + aporteCorrente);
      if (m <= 12) {
        serieMensal.push({ mes: m, aporte: aporteCorrente, rendimento: rendimentoMes, saldo });
      }
      if (prazoAnos === 1) {
        serieAnual.push({ ano: `M${m}`, patrimonio: saldo, totalAportado, jurosAcumulados: arredondarBRL(Math.max(0, saldo - totalAportado)) });
      } else if (m % 12 === 0) {
        const ano = m / 12;
        serieAnual.push({ ano: `Ano ${ano}`, patrimonio: saldo, totalAportado, jurosAcumulados: arredondarBRL(Math.max(0, saldo - totalAportado)) });
      }
    }

    const jurosAcumulados = arredondarBRL(Math.max(0, saldo - totalAportado));
    const rendaVitaliciaMensal = arredondarBRL(saldo * taxaMensal);
    const rendaMaisMensal = arredondarBRL((saldo / 240) + (saldo * taxaMensal * 0.45));
    const meta = calcularMetaReversa({
      patrimonioInicial,
      aporteMensal: Math.max(0, Number(aporteSimulador) || 0),
      prazoAnos,
      taxaReal: taxaAnualSimulador,
      tipoMeta,
      valorMeta,
    });

    return {
      patrimonioFinal: saldo,
      jurosAcumulados,
      aporteMensal: Math.max(0, Number(aporteSimulador) || 0),
      aporteFinalMensal: aporteCorrente,
      prazoAnos,
      totalAportado,
      rendaVitaliciaMensal,
      rendaMaisMensal,
      serieAnual,
      serieMensal,
      meta,
    };
  }, [simulacaoModo, patrimonioPessoal, aporteSimulador, prazoSimulador, taxaAnualSimulador, percentualReajusteAnual, tipoMeta, valorMeta]);
  const simulacao = simulacaoExibida;
  const aporteDiaValido = aporteDiaInput.trim() !== '' &&
    Number.isFinite(aporteDiaNumerico) && aporteDiaNumerico >= 0;
  const classesRebalanceadas = (() => {
    if (modoRebalanceamento !== 'proporcaoFixa') return rebalanceamento.classes;
    const totalCentavos = Math.round(rebalanceamento.aporteMensal * 100);
    const valoresCentavos = rebalanceamento.classes.map((classe) => (
      Math.round(totalCentavos * classe.metaPercentual / 100)
    ));
    const indicesComMeta = rebalanceamento.classes
      .map((classe, index) => classe.metaPercentual > 0 ? index : -1)
      .filter((index) => index >= 0);
    const ultimoIndice = indicesComMeta[indicesComMeta.length - 1];
    if (ultimoIndice !== undefined) {
      valoresCentavos[ultimoIndice] += totalCentavos - valoresCentavos.reduce((total, valor) => total + valor, 0);
    }
    return rebalanceamento.classes.map((classe, index) => ({
      ...classe,
      aporteSugerido: valoresCentavos[index] / 100,
    }));
  })();
  const classesPorId = Object.fromEntries(classesRebalanceadas.map((classe) => [classe.id, classe]));
  const classesComCompras = ['fiis', 'acoes', 'exterior'];
  const comprasSugeridas = classesComCompras.flatMap((classeId) => {
    const oportunidades = rebalanceamento.melhoresOportunidades[classeId] || [];
    const ativosExterior = classeId === 'exterior' && !oportunidades.length
      ? (Array.isArray(data.ativosAnalisados) ? data.ativosAnalisados.filter((ativo) => ativo.tipo === 'exterior') : [])
      : oportunidades;
    const selecionados = ativosExterior.filter((ativo) => ativosSelecionados.has(ativo.ticker));
    const ordem = calcularOrdemEquilibrada(
      selecionados.map((ativo) => ({ ...ativo, cotas: ativo.cotas ?? ativo.qtdAtual, preco: ativo.preco ?? ativo.precoAtual })),
      classesPorId[classeId]?.aporteSugerido || 0
    );
    const itens = ordem.lista.filter((item) => item.cotasComprar > 0).map((item) => {
      const ativo = selecionados.find((candidato) => candidato.ticker === item.ticker) || {};
      const preco = arredondarBRL(item.precoAtual);
      return { id: `${classeId}-${item.ticker}`, classeId, ativo, preco, quantidade: item.cotasComprar, subtotal: arredondarBRL(item.totalGasto), troco: 0 };
    });
    if (itens.length) itens[itens.length - 1].troco = arredondarBRL(ordem.trocoRestante);
    return itens;
  });
  const valorSemAtivoSelecionado = classesComCompras.reduce((total, classeId) => (
    total + (!(rebalanceamento.melhoresOportunidades[classeId] || []).some(
      (ativo) => ativo.tipo === classeId && ativosSelecionados.has(ativo.ticker)
    ) ? classesPorId[classeId]?.aporteSugerido || 0 : 0)
  ), 0);
  const trocoCompras = arredondarBRL(comprasSugeridas.reduce((total, compra) => total + compra.troco, 0));
  const tesouroAlocado = classesPorId.tesouro?.aporteSugerido || 0;
  const exteriorAlocado = classesPorId.exterior?.aporteSugerido || 0;
  const criptoAlocado = classesPorId.cripto?.aporteSugerido || 0;
  const tesouroParaRegistro = arredondarBRL(tesouroAlocado + valorSemAtivoSelecionado + trocoCompras);
  const valorEconomicoSelic = Number(selicInput.replace(',', '.'));
  const selicValida = selicInput.trim() !== '' && Number.isFinite(valorEconomicoSelic) && valorEconomicoSelic >= 0;
  const valorEconomicoIpca = Number(ipcaInput.replace(',', '.'));
  const ipcaValido = ipcaInput.trim() !== '' && Number.isFinite(valorEconomicoIpca) && valorEconomicoIpca >= 0;
  const selicParaExibir = selicValida ? valorEconomicoSelic : Number(selicAtual);
  const ipcaParaExibir = ipcaValido ? valorEconomicoIpca : Number(ipca12m);
  const zonaSelic = selicParaExibir > 11.5
    ? {
      titulo: 'Modo Colheita no CDI + Compras Baratas',
      descricao: 'Aproveitar cofrinhos 121%/110% para reserva/obra, travar IPCA+/Renda+ alto e acumular FIIs/Ações descontados no Radar B3.',
      classe: 'border-amber-500/30 bg-amber-500/10 text-amber-100',
    }
    : selicParaExibir >= 9
      ? {
        titulo: 'Hora de Virar a Chave',
        descricao: 'Cofrinhos rendem menos; travar IPCA+ longo e subir peso dos aportes em FIIs de Tijolo e Ações.',
        classe: 'border-sky-500/30 bg-sky-500/10 text-sky-100',
      }
      : {
        titulo: 'Modo Aceleração em Renda Variável',
        descricao: 'Manter só reserva nos cofrinhos e acelerar em Ações, FIIs, Exterior e IPCA+.',
        classe: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-100',
      };

  const alterarAporteDia = (valor) => {
    setAporteDiaInput(valor);
    const numero = parseInputBRL(valor);
    if (valor === '') {
      onAporteDiaChange(0);
    } else if (Number.isFinite(numero) && numero >= 0) {
      onAporteDiaChange(numero);
    }
  };

  const salvarAportePadrao = () => {
    if (!aporteDiaValido) return;
    if (onSalvarAportePadrao(aporteDiaNumerico)) {
      setMensagemRegistro('Aporte padrão atualizado.');
    }
  };

  const salvarSaldoPilar = (classe) => {
    const valor = pilarInputs[classe].trim();
    const saldo = Number(valor.replace(',', '.'));
    if (valor && Number.isFinite(saldo) && saldo >= 0) {
      onAtualizarSaldoPilar(`${classe}Saldo`, saldo);
    } else {
      setPilarInputs((atuais) => ({
        ...atuais,
        [classe]: String(classe === 'exterior' ? exteriorSaldo : criptoSaldo),
      }));
    }
  };

  const salvarTaxa = (campo, valor) => {
    const limpo = String(valor).trim();
    const taxa = Number(limpo.replace(',', '.'));
    if (limpo && Number.isFinite(taxa) && taxa >= 0) {
      onAtualizarTaxaEconomica(campo, taxa);
    } else {
      if (campo === 'selicAtual') setSelicInput(String(selicAtual));
      else setIpcaInput(String(ipca12m));
    }
  };

  const salvarMetas = () => {
    const valoresAtivos = rebalanceamento.classes
      .filter((classe) => classe.ativa)
      .map((classe) => Number(metasDraft[classe.id]));
    const soma = valoresAtivos.reduce((total, valor) => total + valor, 0);
    if (Math.round(soma * 100) !== 10000) {
      setErroMetas('A soma das metas precisa ser exatamente 100%.');
      return;
    }
    if (onSalvarMetasAlocacao(metasDraft)) {
      setErroMetas('');
      setMensagemRegistro('Metas de alocação salvas.');
    } else {
      setErroMetas('Informe percentuais válidos entre 0% e 100%.');
    }
  };

  const alternarAtivo = (ticker) => {
    setAtivosSelecionados((atuais) => {
      const novos = new Set(atuais);
      if (novos.has(ticker)) novos.delete(ticker);
      else novos.add(ticker);
      return novos;
    });
  };

  const registrarComprasSugeridas = () => {
    if (!window.confirm('Registrar estas compras e atualizar Tesouro, cotas e preço médio?')) return;
    onRegistrarCompras({
      tesouro: tesouroParaRegistro,
      exterior: exteriorAlocado,
      cripto: criptoAlocado,
      compras: comprasSugeridas.map((compra) => ({
        ticker: compra.ativo?.ticker,
        quantidade: compra.quantidade,
        preco: compra.preco,
      })),
    });
    setMensagemRegistro('Compras registradas. O troco e as classes sem ativo selecionado foram somados ao Tesouro.');
  };
  const saldoPicpay = Number(dados.contas?.picpayMarcio121?.saldo) || 0;
  const saldoPicpayJoelia = Number(dados.contas?.picpayJoelia110?.saldo) || 0;
  const saldoNubankMarcio = Number(dados.contas?.nubankMarcio?.saldo) || 0;
  const saldoNubankJoelia = Number(dados.contas?.nubankJoelia?.saldo) || 0;
  const saldoMercadoPago = Number(dados.contas?.mercadoPago?.saldo) || 0;
  const extrasPessoaisCofrinhos = (Array.isArray(dados.cofrinhosExtras) ? dados.cofrinhosExtras : [])
    .filter((item) => item?.categoria !== 'doceria' && item?.ativo !== false);
  const totalCofrinhosPessoais = arredondarBRL(
    saldoPicpay + saldoPicpayJoelia + saldoNubankMarcio + saldoNubankJoelia + saldoMercadoPago +
    extrasPessoaisCofrinhos.reduce((soma, item) => soma + (Number(item.saldo) || 0), 0)
  );
  const regra121CumpridaMes = dados.contas?.picpayMarcio121?.regra121CumpridaMes === true || dados.regra121CumpridaMes === true;
  const rendimentoExtrasDiario = extrasPessoaisCofrinhos.reduce(
    (soma, item) => soma + (Number(item.saldo) || 0) * calcularTaxaDiariaCDI(selicAtual, Number(item.percentualCDI) || 100),
    0
  );
  const rendimentoDiarioEstimado = saldoPicpay * calcularTaxaDiariaCDI(selicAtual, regra121CumpridaMes ? 121 : 102) +
    saldoPicpayJoelia * calcularTaxaDiariaCDI(selicAtual, 110) +
    saldoNubankMarcio * calcularTaxaDiariaCDI(selicAtual, 100) +
    saldoNubankJoelia * calcularTaxaDiariaCDI(selicAtual, 100) +
    Math.min(saldoMercadoPago, 20000) * calcularTaxaDiariaCDI(selicAtual, 105) +
    Math.max(0, saldoMercadoPago - 20000) * calcularTaxaDiariaCDI(selicAtual, 100) +
    rendimentoExtrasDiario;
  const totalGanhosRegistrados = arredondarBRL(
    extratoRendas
      .filter((item) => ['rendimento', 'dividendo'].includes(item.tipo))
      .reduce((soma, item) => soma + (Number(item.valor) || 0), 0)
  );
  const extratoFiltrado = useMemo(() => extratoRendas.filter((item) => extratoFiltro === 'todos' || (extratoFiltro === 'aportes' ? item.tipo === 'aporte' : ['rendimento', 'dividendo'].includes(item.tipo))), [extratoRendas, extratoFiltro]);
  const aportesLiquidosExtrato = extratoRendas.reduce((soma, item) => soma + (item.tipo === 'retirada' ? -Number(item.valor || 0) : item.tipo === 'aporte' ? Number(item.valor || 0) : 0), 0);
  const baseCarteiraExtrato = Math.max(0, patrimonioPessoal - aportesLiquidosExtrato);
  const graficoEvolucao = useMemo(() => {
    const dias = graficoModo === 'dia' ? 30 : 12;
    const hoje = new Date();
    return Array.from({ length: dias }, (_, indice) => {
      const data = new Date(hoje);
      if (graficoModo === 'dia') data.setDate(hoje.getDate() - (dias - 1 - indice));
      else data.setMonth(hoje.getMonth() - (dias - 1 - indice));
      const chave = graficoModo === 'dia'
        ? `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
        : `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
      const registros = extratoRendas.filter((item) => String(item.data || '').startsWith(chave));
      const aportes = extratoRendas.filter((item) => item.tipo === 'aporte' && String(item.data || '') <= `${chave}-31`).reduce((soma, item) => soma + Number(item.valor || 0), 0);
      const retiradas = extratoRendas.filter((item) => item.tipo === 'retirada' && String(item.data || '') <= `${chave}-31`).reduce((soma, item) => soma + Number(item.valor || 0), 0);
      const aportado = arredondarBRL(Math.max(0, aportes - retiradas));
      const ganhos = extratoRendas.filter((item) => ['rendimento', 'dividendo'].includes(item.tipo) && String(item.data || '') <= `${chave}-31`).reduce((soma, item) => soma + Number(item.valor || 0), 0);
      return { nome: graficoModo === 'dia' ? chave.slice(5) : chave, aportado, ganhos, patrimonio: (graficoSaldoModo === 'carteira' ? baseCarteiraExtrato : 0) + aportado + ganhos, registros: registros.length };
    });
  }, [extratoRendas, graficoModo, patrimonioPessoal, graficoSaldoModo, baseCarteiraExtrato]);

  const roboCarteira = useMemo(() => {
    const nivel = Math.max(1, Math.min(5, Number(nivelRiqueza.nivel) || 1));
    const trilhas = {
      1: {
        titulo: 'Nível 1 • Fundação (A Cara da Riqueza)',
        metasQtd: { fiis: 2, acoes: 1, exterior: 0 },
        nucleo: { fiis: ['GARE11', 'MXRF11'], acoes: ['EGIE3'], exterior: [] },
        proximoPasso: 'Ao atingir o Nível 2 (R$ 10k): sobe para 3 FIIs (+VGIR11) e 2 Ações pagadoras de dividendos (EGIE3 + BBSE3).',
        sugestoesExpansao: ['VGIR11', 'BBSE3'],
      },
      2: {
        titulo: 'Nível 2 • Aceleração (Base Forte PF)',
        metasQtd: { fiis: 3, acoes: 2, exterior: 0 },
        nucleo: { fiis: ['GARE11', 'VGIR11', 'MXRF11'], acoes: ['EGIE3', 'BBSE3'], exterior: [] },
        proximoPasso: 'Ao atingir o Nível 3 (R$ 20k): entram +2 FIIs de Tijolo (BTLG11, HGLG11), +2 Ações (ITSA3, SAPR3) e Exterior (IVVB11, WRLD11).',
        sugestoesExpansao: ['BTLG11', 'HGLG11', 'ITSA3', 'SAPR3', 'IVVB11', 'WRLD11'],
      },
      3: {
        titulo: 'Nível 3 • Expansão & Dolarização',
        metasQtd: { fiis: 5, acoes: 4, exterior: 2 },
        nucleo: { fiis: ['GARE11', 'VGIR11', 'MXRF11', 'BTLG11', 'HGLG11'], acoes: ['EGIE3', 'BBSE3', 'ITSA3', 'SAPR3'], exterior: ['IVVB11', 'WRLD11'] },
        proximoPasso: 'Ao atingir o Nível 4 (R$ 50k): diversifique para 6 a 7 FIIs e 6 Ações perenes (XPML11, KNCR11, TAEE11, BBAS3) + Cripto até 5%.',
        sugestoesExpansao: ['XPML11', 'KNCR11', 'TAEE11', 'BBAS3'],
      },
      4: {
        titulo: 'Nível 4 • Consolidação de Dividendos',
        metasQtd: { fiis: 7, acoes: 6, exterior: 2 },
        nucleo: { fiis: ['GARE11', 'VGIR11', 'MXRF11', 'BTLG11', 'HGLG11'], acoes: ['EGIE3', 'BBSE3', 'ITSA3', 'SAPR3'], exterior: ['IVVB11', 'WRLD11'] },
        proximoPasso: 'Ao atingir o Nível 5 (R$ 150k+): carteira plena com 8 a 10 FIIs, 8 Ações líderes e 3 a 4 ETFs/Stocks globais.',
        sugestoesExpansao: ['XPML11', 'KNCR11', 'HGRU11', 'TAEE11', 'BBAS3', 'WEGE3'],
      },
      5: {
        titulo: 'Nível 5 • Liberdade & Renda Perene',
        metasQtd: { fiis: 8, acoes: 8, exterior: 3 },
        nucleo: { fiis: ['GARE11', 'VGIR11', 'MXRF11', 'BTLG11', 'HGLG11'], acoes: ['EGIE3', 'BBSE3', 'ITSA3', 'SAPR3'], exterior: ['IVVB11', 'WRLD11'] },
        proximoPasso: 'Foco total em manter pesos equilibrados, aproveitar os maiores descontos do Radar B3 e reinvestir 100% dos proventos.',
        sugestoesExpansao: ['XPML11', 'KNCR11', 'TAEE11', 'BBAS3', 'WEGE3', 'SCHD'],
      },
    };
    const planoNivel = trilhas[nivel];
    const analisarClasse = (classeId, rotulo) => {
      const listaBruta = rebalanceamento.melhoresOportunidades[classeId] || [];
      const lista = listaBruta.length
        ? listaBruta
        : (classeId === 'exterior' && Array.isArray(data.ativosAnalisados) ? data.ativosAnalisados.filter((a) => a.tipo === 'exterior') : []);
      const metaQtd = modoOportunidadeExtrema && classeId === 'exterior' && planoNivel.metasQtd[classeId] === 0
        ? 1
        : planoNivel.metasQtd[classeId];
      const jaPossui = lista.filter((a) => (Number(a.cotas) || 0) > 0);
      const totalClasse = jaPossui.reduce((s, a) => s + (Number(a.cotas) || 0) * (Number(a.preco) || 0), 0);
      const pesoMedio = jaPossui.length > 0 ? totalClasse / Math.max(jaPossui.length, metaQtd || 1) : 0;
      const nucleoSet = new Set(planoNivel.nucleo[classeId] || []);

      const ranqueados = lista.map((ativo) => {
        const valorPosicao = (Number(ativo.cotas) || 0) * (Number(ativo.preco) || 0);
        const margem = Number(ativo.margemSeguranca) || 0;
        const score = Number(ativo.score) || 0;
        const dy = Number(ativo.dyAnual) || 0;
        const noNucleo = nucleoSet.has(ativo.ticker);
        const faltaNaCarteira = valorPosicao <= 0 && jaPossui.length < metaQtd;
        const abaixoDoPeso = valorPosicao > 0 && valorPosicao < pesoMedio * 0.9;
        const pontuacao =
          score * 0.6 +
          Math.max(-20, Math.min(40, margem)) * 1.1 +
          Math.min(15, dy) * 0.6 +
          (noNucleo ? 14 : 0) +
          (faltaNaCarteira ? 22 : 0) +
          (abaixoDoPeso ? 12 : 0);

        let motivo = 'Bom equilíbrio de preço e qualidade';
        if (faltaNaCarteira && margem > 0) motivo = `Falta no Nível ${nivel} • ${formatarPercentual(margem)} abaixo do teto`;
        else if (faltaNaCarteira) motivo = `Completa a trilha do Nível ${nivel}`;
        else if (abaixoDoPeso && margem > 0) motivo = `Abaixo do peso ideal • ${formatarPercentual(margem)} de margem`;
        else if (margem >= 10) motivo = `Desconto forte no mercado (${formatarPercentual(margem)} vs. teto)`;
        else if (valorPosicao > 0) motivo = `Equilibra posição atual (${mostrarValor(valorPosicao)})`;

        return { ...ativo, valorPosicao, pontuacao, motivo, faltaNaCarteira, noNucleo };
      }).sort((a, b) => b.pontuacao - a.pontuacao);

      const aporteClasse = Number(classesPorId[classeId]?.aporteSugerido) || 0;
      const qtdEscolher = aporteClasse > 0 && metaQtd > 0
        ? Math.min(ranqueados.length, Math.max(1, Math.min(metaQtd, aporteClasse >= 1500 ? 3 : 2)))
        : 0;
      const recomendados = ranqueados.slice(0, qtdEscolher);
      const faltamNoNivel = Math.max(0, metaQtd - jaPossui.length);

      return { classeId, rotulo, metaQtd, jaPossuiCount: jaPossui.length, faltamNoNivel, aporteClasse, recomendados };
    };

    const resumoClasses = [
      analisarClasse('fiis', 'FIIs'),
      analisarClasse('acoes', 'Ações'),
      analisarClasse('exterior', 'Exterior'),
    ];
    const tickersRecomendados = resumoClasses.flatMap((c) => c.recomendados.map((a) => a.ticker));
    const existentes = new Set([
      ...(rebalanceamento.melhoresOportunidades.fiis || []),
      ...(rebalanceamento.melhoresOportunidades.acoes || []),
      ...(rebalanceamento.melhoresOportunidades.exterior || []),
    ].map((a) => a.ticker));
    const cadastrarNoRadar = planoNivel.sugestoesExpansao.filter((ticker) => !existentes.has(ticker));

    return { nivel, ...planoNivel, resumoClasses, tickersRecomendados, cadastrarNoRadar };
  }, [nivelRiqueza.nivel, rebalanceamento.melhoresOportunidades, data.ativosAnalisados, classesPorId, modoOportunidadeExtrema, ocultarSaldos]);

  return (
    <>
      <section className="space-y-4 rounded-2xl border border-amber-500/25 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <Target className="mt-1 h-6 w-6 shrink-0 text-amber-300" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">Jogo da Riqueza</p>
              <h2 className="mt-1 text-2xl font-bold text-white">
                Nível {nivelRiqueza.nivel} — {nivelRiqueza.nome}
              </h2>
              <p className="mt-1 text-sm text-slate-300">Patrimônio Pessoal Total: {formatBRL(patrimonioPessoal)}</p>
              <p className="mt-1 text-xs text-slate-400">Marco: {nivelRiqueza.marco}</p>
            </div>
          </div>
          <div className="flex max-w-sm items-start gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 text-xs text-violet-100">
            <span>
              <span className="flex items-center gap-1.5 font-semibold">
                <Sparkles className="h-3.5 w-3.5" />
                ⚡ Oportunidade Extrema (desbloqueio excepcional)
              </span>
              <span className="mt-1 block text-[10px] text-violet-200/80">
                Permite testar saldos e aportes simbólicos antes de atingir os marcos.
              </span>
            </span>
          </div>
        </div>

        <div
          role="progressbar"
          aria-label="Progresso até o próximo nível ou marco de um milhão"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(nivelRiqueza.percentualProgresso)}
          className="h-3 w-full overflow-hidden rounded-full bg-slate-800"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
            style={{ width: `${nivelRiqueza.percentualProgresso}%` }}
          />
        </div>
        <div className="flex flex-wrap justify-between gap-2 text-xs">
          <span className="text-slate-300">
            {nivelRiqueza.nivel < 4 ? `Faltam ${formatBRL(nivelRiqueza.faltante)} para o próximo nível` : `Faltam ${formatBRL(nivelRiqueza.faltante)} para R$ 1 Milhão`}
          </span>
          <span className="font-semibold text-emerald-300">{formatarPercentual(nivelRiqueza.percentualProgresso)} concluído</span>
        </div>
        <p className="text-xs text-slate-400">
          {modoOportunidadeExtrema
            ? 'Oportunidade Extrema: desbloqueio excepcional de Exterior e Cripto para testar alocações.'
            : nivelRiqueza.nivel === 1
              ? 'A Cara da Riqueza — Nível 1: 50% Tesouro · 50% FIIs.'
              : nivelRiqueza.nivel === 2
                ? 'A Cara da Riqueza — Nível 2: 35% Tesouro · 35% FIIs · 30% Ações.'
                : nivelRiqueza.nivel === 3
                  ? 'A Cara da Riqueza — Nível 3: 25% em cada um dos 4 pilares.'
                  : 'A Cara da Riqueza — Nível 4: 25/25/25/20/5.'}
          {' '}Próximo desbloqueio/marco: {nivelRiqueza.proximoDesbloqueio}.
          {!modoOportunidadeExtrema && nivelRiqueza.nivel < 3 && ' Use Oportunidade Extrema para testar Exterior e Cripto antes dos marcos.'}
        </p>
      </section>

      <section className="space-y-4 rounded-2xl border border-cyan-500/25 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-base font-bold text-white">Mercado ao Vivo — Dólar, Cripto & Consulta Rápida</h2><p className="mt-1 text-xs text-slate-400">Estilo Google Finanças · cache de 5 minutos</p></div>
          <button type="button" onClick={() => atualizarMercadoAoVivo(true)} disabled={carregandoMercado} className="rounded-lg border border-cyan-500/40 px-3 py-2 text-xs font-bold text-cyan-200 disabled:opacity-50">{carregandoMercado ? 'Atualizando…' : 'Atualizar Agora'}</button>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 lg:col-span-1">
            <p className="text-xs font-bold text-white">Dólar (USD/BRL)</p><p className="mt-2 text-lg font-bold text-cyan-300">{formatarBRL2(mercadoAoVivo.dolar?.bid)}</p><p className={`text-xs font-semibold ${corVariacao(mercadoAoVivo.dolar?.pctChange)}`}>{formatarVariacao(mercadoAoVivo.dolar?.pctChange)}</p>
            <div className="mt-3 grid grid-cols-2 gap-2"><input aria-label="Valor em dólar" type="number" min="0" step="0.01" placeholder="US$" value={dolarConversao.usd} onChange={(e) => { const usd = e.target.value; setDolarConversao({ usd, brl: usd === '' ? '' : (Number(usd) * Number(mercadoAoVivo.dolar?.bid || 0)).toFixed(2) }); }} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs text-white" /><input aria-label="Valor em reais" type="number" min="0" step="0.01" placeholder="R$" value={dolarConversao.brl} onChange={(e) => { const brl = e.target.value; setDolarConversao({ brl, usd: brl === '' ? '' : (Number(brl) / Number(mercadoAoVivo.dolar?.bid || 1)).toFixed(2) }); }} className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-2 text-xs text-white" /></div>
          </div>
          {['BTC', 'ETH', 'SOL', 'XRP'].map((ticker) => { const cotacao = mercadoAoVivo.criptos[CRIPTO_IDS[ticker]] || {}; return <div key={ticker} className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"><p className="text-xs font-bold text-white">{ticker}</p><p className="mt-2 text-sm font-bold text-violet-300">{formatarBRL2(cotacao.brl)}</p><p className="text-[10px] text-slate-400">{formatarUSD(cotacao.usd)}</p><p className={`mt-1 text-xs font-semibold ${corVariacao(cotacao.brl_24h_change)}`}>{formatarVariacao(cotacao.brl_24h_change)} (24h)</p></div>; })}
        </div>
        <form onSubmit={consultarAtivo} className="flex flex-wrap gap-2"><input value={consultaTicker} onChange={(e) => setConsultaTicker(e.target.value.toUpperCase())} placeholder="Consultar Ativo no Momento (MXRF11, BBSE3, BTC, SOL)" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" /><button type="submit" disabled={consultandoTicker} className="rounded-lg bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950">{consultandoTicker ? 'Consultando…' : 'Consultar'}</button></form>
        {resultadoTicker && <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3 text-xs"><div><span className="font-bold text-white">{resultadoTicker.ticker}</span><span className="ml-2 text-slate-400">{resultadoTicker.nome}</span></div>{resultadoTicker.erro ? <span className="text-rose-300">{resultadoTicker.erro}</span> : <div className="flex items-center gap-3"><span className="font-bold text-cyan-300">{formatarBRL2(resultadoTicker.preco)}</span><span className={corVariacao(resultadoTicker.variacao)}>{formatarVariacao(resultadoTicker.variacao)}</span></div>}</div>}
        {mercadoAtualizadoEm && <p className="text-[10px] text-slate-500">Atualizado em {new Date(mercadoAtualizadoEm).toLocaleString('pt-BR')}</p>}
      </section>

      <section className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {[
          {
            id: 'exterior',
            label: 'Exterior / Dólar',
            description: 'IVVB11 / WRLD11 / Inter Global',
            ativo: rebalanceamento.classes.find((classe) => classe.id === 'exterior')?.ativa === true,
            icone: <Globe className="h-5 w-5 text-sky-300" />,
          },
          {
            id: 'cripto',
            label: 'Criptomoedas',
            description: 'Bitcoin • trava recomendada de até 5%',
            ativo: rebalanceamento.classes.find((classe) => classe.id === 'cripto')?.ativa === true,
            icone: <Sparkles className="h-5 w-5 text-violet-300" />,
          },
        ].map((pilar) => (
          <div key={pilar.id} className={`rounded-2xl border bg-slate-900/80 p-5 ${
            pilar.ativo ? 'border-slate-800' : 'border-slate-800/70 opacity-75'
          }`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">{pilar.icone}<h3 className="text-sm font-bold text-white">{pilar.label}</h3></div>
              {!pilar.ativo && <Lock className="h-4 w-4 text-slate-500" />}
            </div>
            <p className="mt-1 text-[10px] text-slate-400">{pilar.description}</p>
            <label htmlFor={`saldo-pilar-${pilar.id}`} className="mt-3 block text-[10px] text-slate-400">
              Saldo atual
            </label>
            <input
              id={`saldo-pilar-${pilar.id}`}
              type="number"
              min="0"
              step="0.01"
              disabled={!pilar.ativo}
              value={pilarInputs[pilar.id]}
              onChange={(event) => setPilarInputs((atual) => ({ ...atual, [pilar.id]: event.target.value }))}
              onBlur={() => salvarSaldoPilar(pilar.id)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-lg font-bold text-white disabled:cursor-not-allowed disabled:opacity-60"
            />
            <p className="mt-2 text-[10px] text-slate-500">
              {pilar.ativo ? 'Saldo salvo no Firestore.' : 'Desbloqueia ao atingir o nível correspondente ou ativar Oportunidade Extrema.'}
            </p>
          </div>
        ))}

        <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-amber-300" />
            <h3 className="text-sm font-bold text-white">Termômetro do Ciclo Econômico</h3>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label htmlFor="selic-atual" className="text-[10px] text-slate-400">
              Selic atual (% a.a.)
              <input
                id="selic-atual"
                type="number"
                min="0"
                step="0.01"
                value={selicInput}
                aria-invalid={!selicValida}
                onChange={(event) => setSelicInput(event.target.value)}
                onBlur={() => salvarTaxa('selicAtual', selicInput)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm font-bold text-white"
              />
            </label>
            <label htmlFor="ipca-12m" className="text-[10px] text-slate-400">
              IPCA 12m (% a.a.)
              <input
                id="ipca-12m"
                type="number"
                min="0"
                step="0.01"
                value={ipcaInput}
                aria-invalid={!ipcaValido}
                onChange={(event) => setIpcaInput(event.target.value)}
                onBlur={() => salvarTaxa('ipca12m', ipcaInput)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-sm font-bold text-white"
              />
            </label>
          </div>
          <div className={`rounded-xl border p-3 ${zonaSelic.classe}`}>
            <p className="text-xs font-bold">{zonaSelic.titulo}</p>
            <p className="mt-1 text-[10px] leading-relaxed">{zonaSelic.descricao}</p>
          </div>
          <p className="text-[10px] text-slate-500">Rendimento bruto anual estimado (Selic como referência CDI)</p>
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: '121% CDI', valor: calcularCDIBrutoEstimado(selicParaExibir, 1.21) },
              { label: '110% CDI', valor: calcularCDIBrutoEstimado(selicParaExibir, 1.10) },
              { label: '100% CDI', valor: calcularCDIBrutoEstimado(selicParaExibir, 1) },
            ].map((rendimento) => (
              <div key={rendimento.label} className="rounded-lg bg-slate-950/70 p-2">
                <p className="text-[9px] text-slate-500">{rendimento.label}</p>
                <p className="mt-0.5 text-xs font-bold text-emerald-300">{formatarPercentual(rendimento.valor)}</p>
              </div>
            ))}
          </div>
          <p className="text-[10px] text-slate-500">
            Taxa real indicativa Selic − IPCA: {formatarPercentual(selicParaExibir - ipcaParaExibir)} a.a.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900/80 border border-emerald-500/30 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-xs text-slate-400 uppercase tracking-wider">Patrimônio Total Pessoal</p>
              <p className="text-4xl font-bold text-white mt-1">{formatBRL(patrimonioPessoal)}</p>
            </div>
            <button
              onClick={onAbrirAporte}
              className="text-xs px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Aportar
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-6 pt-4 border-t border-slate-800 text-center">
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">Reserva 121%</p>
              <p className="text-xs font-bold text-white mt-0.5">{formatBRL(dados.reservaPicPay)}</p>
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">Nubank Márcio + Joélia</p>
              <p className="text-xs font-bold text-white mt-0.5">{formatBRL(
                (Number(dados.contas?.nubankMarcio?.saldo) || 0) +
                (Number(dados.contas?.nubankJoelia?.saldo) || 0)
              )}</p>
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">FIIs (B3)</p>
              <p className="text-xs font-bold text-emerald-400 mt-0.5">{formatBRL(fiisValorMercado)}</p>
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">Ações (B3)</p>
              <p className="text-xs font-bold text-amber-400 mt-0.5">{formatBRL(acoesValorMercado)}</p>
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">Tesouro</p>
              <p className="text-xs font-bold text-teal-300 mt-0.5">{formatBRL(dados.tesouroSaldo)}</p>
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">Exterior</p>
              <p className="text-xs font-bold text-sky-300 mt-0.5">{formatBRL(exteriorSaldo)}</p>
            </div>
            <div className="bg-slate-950/60 rounded-xl p-2.5">
              <p className="text-[10px] text-slate-400">Cripto</p>
              <p className="text-[10px] text-slate-400 mt-0.5">Saldo Total em Reais (4 criptos • sincronizado automaticamente com a Carteira Inter)</p>
              <p className="text-xs font-bold text-violet-300 mt-0.5">{formatarBRL2(criptoSaldo)}</p>
            </div>
          </div>
        </div>



        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
          <div className="flex justify-between items-center mb-3">
            <p className="text-sm font-semibold text-white">Alocação do Aporte Mensal ({formatBRL(dados.aporteMensalBase)})</p>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400">100% Reinvestido</span>
          </div>
          <div className="flex items-center gap-6">
            <div className="w-36 h-36 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={alocacaoData} dataKey="value" innerRadius={38} outerRadius={60} paddingAngle={3} isAnimationActive={false}>
                    {alocacaoData.map((item, index) => (
                      <Cell key={index} fill={item.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-3 text-sm">
              {alocacaoData.map((item) => (
                <div key={item.name} className="flex justify-between items-center">
                  <span className="flex items-center gap-2 text-slate-300">
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }} />
                    {item.value}% {item.name}
                  </span>
                  <span className="font-bold text-white">{formatBRL(item.valorMes)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <section className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2">
            <Target className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
            <div>
              <h3 className="text-base font-bold text-white">Rebalanceamento e Assistente do Dia do Aporte</h3>
              <p className="mt-1 text-xs text-slate-400">
                Percentuais calculados somente sobre Tesouro, FIIs, Ações, Exterior e Cripto — sem reservas ou JM Docinhos.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => { const novoEstado = !modoOportunidadeExtrema; if (novoEstado && !window.confirm('Liberar temporariamente as classes travadas para aporte excepcional?')) return; onAtualizarModoOportunidadeExtrema(novoEstado); }} className={`rounded-xl border px-3 py-2 text-xs font-bold ${modoOportunidadeExtrema ? 'border-amber-300 bg-amber-400 text-slate-950' : 'border-amber-500/40 bg-amber-500/10 text-amber-200'}`}>⚡ Oportunidade Extrema {modoOportunidadeExtrema ? 'Ativa' : 'Desativada'}</button>
            <button type="button" onClick={onSincronizarMetasNivel} className="rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200">Sincronizar Metas com meu Nível</button>
          </div>
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3">
            <label htmlFor="aporte-do-dia" className="text-[10px] uppercase tracking-wide text-emerald-200">
              Aporte do Dia / Mensal
            </label>
            <div className="mt-1 flex items-center gap-2">
              <span className="text-sm text-emerald-300">R$</span>
              <input
                id="aporte-do-dia"
                type="text"
                inputMode="decimal"
                min="0"
                step="0.01"
                aria-label="Valor editável do aporte para hoje"
                value={aporteDiaInput}
                onChange={(event) => alterarAporteDia(mascaraMoedaDigitacao(event.target.value))}
                className="w-32 rounded-md border border-emerald-500/30 bg-slate-950 px-2 py-1 text-sm font-bold text-white"
              />
              <button
                type="button"
                disabled={!aporteDiaValido}
                onClick={salvarAportePadrao}
                className="flex cursor-pointer items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-2 text-[10px] font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" /> Salvar como padrão mensal
              </button>
            </div>
          </div>
        </div>
        {modoOportunidadeExtrema && <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs font-semibold text-amber-100">⚡ Modo Oportunidade Extrema Ativo — Classes destravadas para aporte excepcional</div>}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'equilibrar', label: 'Equilibrar Carteira' },
              { id: 'proporcaoFixa', label: 'Proporção Fixa' },
            ].map((modo) => (
              <button
                key={modo.id}
                type="button"
                onClick={() => setModoRebalanceamento(modo.id)}
                className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition ${
                  modoRebalanceamento === modo.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'border border-slate-700 bg-slate-950 text-slate-300'
                }`}
              >
                {modo.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            {rebalanceamento.classes.map((meta) => (
              <label key={meta.id} className="text-[10px] text-slate-400">
                {meta.id === 'tesouro' ? 'Tesouro' : meta.id === 'fiis' ? 'FIIs' : meta.id === 'acoes' ? 'Ações' : meta.id === 'exterior' ? 'Exterior' : 'Cripto'} %
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  disabled={!meta.ativa}
                  value={metasDraft[meta.id]}
                  onChange={(event) => setMetasDraft((atuais) => ({
                    ...atuais,
                    [meta.id]: event.target.value === '' ? '' : Number(event.target.value),
                  }))}
                  className="mt-1 block w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-white disabled:cursor-not-allowed disabled:opacity-50"
                />
              </label>
            ))}
            <button
              type="button"
              onClick={salvarMetas}
              className="flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-emerald-500/50"
            >
              <Save className="h-3.5 w-3.5" /> Salvar metas
            </button>
          </div>
        </div>
        {erroMetas && <p role="alert" className="text-xs text-rose-300">{erroMetas}</p>}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {rebalanceamento.classes.map((classe) => (
            <div key={classe.id} className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-white">{classe.nome}</p>
                {classe.ativa
                  ? <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: classe.cor }} />
                  : <span className="flex items-center gap-1 text-[9px] text-slate-500"><Lock className="h-3 w-3" /> Destrava no Nível {classe.nivelDesbloqueio}</span>}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-500">Meta</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-200">{formatarPercentual(classe.metaPercentual)}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wide text-slate-500">Atual real</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-200">{formatarPercentual(classe.percentualAtual)}</p>
                </div>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">Posição atual: {formatBRL(classe.valorAtual)}</p>
              <div className="mt-3 border-t border-slate-800 pt-3">
                <p className="text-[10px] uppercase tracking-wide text-slate-500">Direcionar do aporte</p>
                <p className="mt-0.5 text-lg font-bold text-emerald-300">{formatBRL(classe.ativa ? classe.aporteSugerido : 0)}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="space-y-4 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/40 via-slate-950/80 to-sky-950/30 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <Sparkles className="h-4 w-4 text-emerald-400" /> Robô Inteligente da Carteira • {roboCarteira.titulo}
              </p>
              <p className="mt-1 text-xs text-slate-300">
                Cruza o que você já possui, o que falta para blindar o seu nível (A Cara da Riqueza + carteiras previdenciárias/ETFs) e os maiores descontos de hoje no mercado.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!roboCarteira.tickersRecomendados.length) return;
                setAtivosSelecionados(new Set(roboCarteira.tickersRecomendados));
                setMensagemRobo(`Robô aplicou ${roboCarteira.tickersRecomendados.join(', ')} na Lista de Compras abaixo.`);
              }}
              className="cursor-pointer rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              ⚡ Aplicar Sugestão do Robô
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {roboCarteira.resumoClasses.map((classe) => (
              <div key={classe.classeId} className="rounded-xl border border-slate-800 bg-slate-950/75 p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{classe.rotulo}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${classe.metaQtd === 0 ? 'bg-slate-800 text-slate-400' : classe.faltamNoNivel === 0 ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}`}>
                    {classe.metaQtd === 0 ? 'Próximo nível' : `Carteira ${classe.jaPossuiCount}/${classe.metaQtd}${classe.recomendados.length ? ` • Comprar ${classe.recomendados.length}` : ''}`}
                  </span>
                </div>
                {classe.recomendados.length > 0 ? (
                  <div className="mt-2 space-y-1.5">
                    {classe.recomendados.map((item) => (
                      <div key={item.ticker} className="rounded-lg bg-slate-900/90 px-2.5 py-1.5 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-emerald-300">{item.ticker}</span>
                          <span className="text-[10px] text-slate-400">Nota {item.score}/100</span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-slate-400">{item.motivo}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-[10px] text-slate-400">
                    {classe.classeId === 'exterior' && classe.aporteClasse <= 0
                      ? 'Aguardando Nível 3 (R$ 20k) ou ativação de Oportunidade Extrema.'
                      : 'Sem aporte direcionado para esta classe hoje.'}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-300">
            <span><strong>Evolução por nível:</strong> {roboCarteira.proximoPasso}</span>
            {roboCarteira.cadastrarNoRadar.length > 0 && (
              <span className="text-[10px] text-sky-300">Sugestões futuras para o Radar B3: {roboCarteira.cadastrarNoRadar.join(', ')}</span>
            )}
          </div>
          {mensagemRobo && <p className="text-xs font-semibold text-emerald-300">{mensagemRobo}</p>}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[
            { id: 'fiis', title: 'Escolher FIIs para o aporte' },
            { id: 'acoes', title: 'Escolher Ações para o aporte' },
            { id: 'exterior', title: 'Escolher Exterior para o aporte' },
          ].map((grupo) => {
            const listaGrupo = (rebalanceamento.melhoresOportunidades[grupo.id]?.length
              ? rebalanceamento.melhoresOportunidades[grupo.id]
              : (grupo.id === 'exterior' ? (data.ativosAnalisados || []).filter((ativo) => ativo.tipo === 'exterior') : []));
            return (
              <div key={grupo.id} className="space-y-2 rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5">
                <p className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                  <Sparkles className="h-4 w-4 text-amber-400" /> {grupo.title}
                </p>
                {grupo.id === 'exterior' && (classesPorId.exterior?.aporteSugerido || 0) <= 0 && (
                  <p className="rounded-lg border border-sky-500/25 bg-sky-500/10 p-2 text-[10px] text-sky-200">
                    No Nível {nivelRiqueza.nivel}, a meta de Exterior é 0% (entra no Nível 3 — R$ 20k). Ative <strong>Oportunidade Extrema</strong> acima para alocar em ETFs globais hoje.
                  </p>
                )}
                {listaGrupo.length === 0 ? (
                  <p className="rounded-lg bg-slate-950/60 p-2.5 text-[11px] text-slate-400">Nenhum ativo cadastrado nesta classe no Radar B3.</p>
                ) : listaGrupo.map((ativo) => (
                  <label key={ativo.ticker} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg bg-slate-950/60 p-2.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={ativosSelecionados.has(ativo.ticker)}
                        onChange={() => alternarAtivo(ativo.ticker)}
                        className="accent-emerald-500"
                      />
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-bold text-white">
                          {ativo.ticker} {Number(ativo.cotas) > 0 ? <span className="ml-1 text-[10px] font-normal text-emerald-400">({ativo.cotas} cotas)</span> : null}
                        </span>
                        <span className="block text-[10px] text-slate-500">
                          Margem vs. teto {formatarPercentual(ativo.margemSeguranca)} • Nota {ativo.score}/100
                        </span>
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-amber-300">{formatBRL(ativo.preco)}</span>
                  </label>
                ))}
              </div>
            );
          })}
        </div>


        <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white">Lista de Compras do Dia (em Cotas Inteiras)</h4>
              <p className="mt-1 text-[11px] text-slate-400">
                Tesouro Renda+ / IPCA+: {formatBRL(tesouroAlocado)}. Considere dividir entre os CPFs de Márcio e Joélia (isenção de taxa B3 até 6 salários mínimos/CPF).
                {' '}Exterior: {formatBRL(exteriorAlocado)} • Cripto: {formatBRL(criptoAlocado)}.
                {' '}Troco de cotas: {formatBRL(trocoCompras)}; sobras sem ativo selecionado: {formatBRL(valorSemAtivoSelecionado)}.
                {' '}Total efetivamente somado ao Tesouro: {formatBRL(tesouroParaRegistro)}.
              </p>
            </div>
            <button
              type="button"
              onClick={registrarComprasSugeridas}
              disabled={!aporteDiaValido}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShoppingCart className="h-4 w-4" /> Registrar Compras na Carteira
            </button>
          </div>
          {comprasSugeridas.length === 0 ? (
            <p className="text-xs text-slate-500">Selecione ativos de FIIs ou Ações para gerar a lista; classes sem ativo selecionado são somadas ao Tesouro.</p>
          ) : (
            <div className="space-y-2">
              {comprasSugeridas.map((compra) => (
                <div key={compra.id} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 p-3 text-xs sm:grid-cols-5">
                  <span className="font-bold text-white">{compra.ativo.ticker}</span>
                  <span className="text-slate-400">Preço: {formatBRL(compra.preco)}</span>
                  <span className="text-slate-400">Quantidade: {compra.quantidade}</span>
                  <span className="text-emerald-300">Subtotal: {formatBRL(compra.subtotal)}</span>
                  <span className="text-amber-300">Troco: {formatBRL(compra.troco)}</span>
                </div>
              ))}
            </div>
          )}
          {mensagemRegistro && <p role="status" className="text-xs text-emerald-300">{mensagemRegistro}</p>}
        </div>
      </section>

      <section className="space-y-5 rounded-2xl border border-violet-500/25 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="text-base font-bold text-white">Carteira de Criptomoedas — Banco Inter</h3><p className="mt-1 text-xs text-slate-400">Cotação automática em BRL, com fallback seguro para o último preço salvo.</p></div>
          <button type="button" onClick={atualizarCotacoesCripto} disabled={carregandoCripto} className="rounded-lg bg-violet-500/20 px-3 py-2 text-xs font-bold text-violet-200 disabled:opacity-50">{carregandoCripto ? 'Atualizando…' : 'Atualizar Cotações'}</button>
        </div>
        {cotacaoAtualizadaEm && <p className="text-[10px] text-slate-500">Última atualização: {new Date(cotacaoAtualizadaEm).toLocaleString('pt-BR')}</p>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4"><div className="rounded-lg bg-slate-950/60 p-3"><p className="text-[10px] text-slate-400">Saldo total</p><p className="font-bold text-white">{mostrarValor(criptoValorMercado)}</p></div><div className="rounded-lg bg-slate-950/60 p-3"><p className="text-[10px] text-slate-400">Lucro/prejuízo</p><p className={`font-bold ${lucroCripto >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{mostrarValor(lucroCripto)}</p></div><div className="rounded-lg bg-slate-950/60 p-3"><p className="text-[10px] text-slate-400">Resultado</p><p className="font-bold text-violet-300">{ocultarSaldos ? '•••••' : formatarPercentualBR(lucroCriptoPercentual)}</p></div><div className="rounded-lg bg-slate-950/60 p-3"><p className="text-[10px] text-slate-400">Posições</p><p className="font-bold text-white">{criptos.length}</p></div></div>
        <div className="space-y-2">{criptos.map((cripto) => {
          const cotacaoPublica = mercadoAoVivo.criptos[CRIPTO_IDS[cripto.ticker]]?.brl || cripto.precoAtual;
          const saldoAtual = (Number(cripto.quantidade) || 0) * (Number(cotacaoPublica) || 0);
          const lucroIndividual = saldoAtual - (Number(cripto.totalInvestido) || 0);
          const lucroIndividualPct = Number(cripto.totalInvestido) > 0 ? lucroIndividual / Number(cripto.totalInvestido) * 100 : 0;
          const variacao24h = mercadoAoVivo.criptos[CRIPTO_IDS[cripto.ticker]]?.brl_24h_change;
          return <div key={cripto.id} className="rounded-xl border border-slate-800 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-bold text-white">{cripto.ticker}<small className="ml-1 text-slate-500">{cripto.nome}</small></span><span className={`rounded-full bg-slate-950 px-2 py-1 font-semibold ${corVariacao(variacao24h)}`}>{formatarVariacao(variacao24h)} 24h</span><span className="flex gap-2"><button type="button" onClick={() => { setCriptoEditando(cripto); setNovoCripto({ ...cripto, quantidade: String(cripto.quantidade), precoMedio: String(cripto.precoMedio), totalInvestido: String(cripto.totalInvestido), precoAtual: String(cripto.precoAtual) }); }} className="text-emerald-300">Editar</button><button type="button" onClick={() => onSalvarCriptos(criptos.filter((item) => item.id !== cripto.id))} className="text-rose-300">Remover</button></span></div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-slate-400 sm:grid-cols-5"><span>Qtd: {Number(cripto.quantidade).toFixed(8)}</span><span>Cotação atual: {formatarBRL2(cotacaoPublica)}</span><span>Base: {Number(cripto.quantidade).toFixed(8)} × {formatarBRL2(cotacaoPublica)} = {mostrarValor(saldoAtual)}</span><span>Total investido: {mostrarValor(cripto.totalInvestido)}</span><span className={lucroIndividual >= 0 ? 'text-emerald-300' : 'text-rose-300'}>Lucro/Prejuízo: {mostrarValor(lucroIndividual)} ({ocultarSaldos ? '•••••' : formatarVariacao(lucroIndividualPct)})</span></div>
          </div>;
        })}</div>
        <form className="grid grid-cols-2 gap-2 sm:grid-cols-6" onSubmit={(event) => { event.preventDefault(); const ticker = novoCripto.ticker.trim().toUpperCase(); if (!ticker || !(Number(novoCripto.quantidade) > 0)) return; const item = { ...novoCripto, id: criptoEditando?.id || ticker.toLowerCase(), ticker, nome: novoCripto.nome || ticker, quantidade: Number(novoCripto.quantidade).toFixed(8), precoMedio: Number(novoCripto.precoMedio) || 0, totalInvestido: Number(novoCripto.totalInvestido) || 0, precoAtual: Number(novoCripto.precoAtual) || 0, corretora: 'Banco Inter' }; onSalvarCriptos([...criptos.filter((cripto) => cripto.id !== item.id), item]); setCriptoEditando(null); setNovoCripto({ ticker: '', nome: '', quantidade: '', precoMedio: '', totalInvestido: '', precoAtual: '' }); }}>
          {['ticker', 'nome', 'quantidade', 'precoMedio', 'totalInvestido', 'precoAtual'].map((campo) => <input key={campo} value={novoCripto[campo]} onChange={(event) => setNovoCripto((atual) => ({ ...atual, [campo]: event.target.value }))} placeholder={campo === 'precoMedio' ? 'PM' : campo === 'totalInvestido' ? 'Investido' : campo === 'precoAtual' ? 'Cotação BRL' : campo} step={campo === 'quantidade' ? '0.00000001' : '0.01'} type={['quantidade', 'precoMedio', 'totalInvestido', 'precoAtual'].includes(campo) ? 'number' : 'text'} className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white" />)}
          <button type="submit" className="rounded-lg bg-violet-500 px-3 py-2 text-xs font-bold text-slate-950">{criptoEditando ? 'Salvar moeda' : 'Adicionar moeda'}</button>
        </form>
      </section>

      <section className="space-y-5 rounded-2xl border border-sky-500/25 bg-slate-900/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Extrato de Rendas & Evolução Diária</h3>
            <p className="mt-1 text-xs text-slate-400">
              Motor CDI 252 dias úteis ativo • última marcação: {dados.ultimaAtualizacaoCDI || 'hoje'} (credita automaticamente na virada de cada dia útil).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setGraficoSaldoModo('carteira')} className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${graficoSaldoModo === 'carteira' ? 'bg-emerald-500 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>Com saldo já aplicado</button>
            <button type="button" onClick={() => setGraficoSaldoModo('novos')} className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${graficoSaldoModo === 'novos' ? 'bg-sky-400 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>Somente novos lançamentos</button>
            <button type="button" onClick={() => setGraficoModo('dia')} className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] ${graficoModo === 'dia' ? 'bg-sky-400 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>30 dias</button>
            <button type="button" onClick={() => setGraficoModo('mes')} className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] ${graficoModo === 'mes' ? 'bg-sky-400 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>12 meses</button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
            <p className="text-[10px] uppercase tracking-wide text-emerald-300">Saldo Aplicado Hoje</p>
            <p className="mt-1 text-lg font-black text-white">{mostrarValor(patrimonioPessoal)}</p>
            <p className="mt-0.5 text-[10px] text-slate-300">Cofrinhos: {mostrarValor(totalCofrinhosPessoais)}</p>
          </div>
          <div className="rounded-xl border border-sky-500/25 bg-slate-950/70 p-3.5">
            <p className="text-[10px] uppercase tracking-wide text-sky-300">Rendimento Cofrinhos / Dia</p>
            <p className="mt-1 text-lg font-bold text-sky-300">{mostrarValor(rendimentoDiarioEstimado)}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">Estimado por dia útil (Selic {formatarPercentual(selicAtual)})</p>
          </div>
          <div className="rounded-xl border border-amber-500/25 bg-slate-950/70 p-3.5">
            <p className="text-[10px] uppercase tracking-wide text-amber-300">Projeção Cofrinhos / Mês</p>
            <p className="mt-1 text-lg font-bold text-amber-300">{mostrarValor(rendimentoDiarioEstimado * 21)}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">Em 12 meses: ~{mostrarValor(rendimentoDiarioEstimado * 252)}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Ganhos no Extrato</p>
            <p className="mt-1 text-lg font-bold text-emerald-300">{mostrarValor(totalGanhosRegistrados)}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">{extratoRendas.length} lançamento(s) registrado(s)</p>
          </div>
        </div>
        <div className="h-64 w-full min-w-0"><ResponsiveContainer width="100%" height={256} minWidth={0}><AreaChart data={graficoEvolucao}><CartesianGrid stroke="#1e293b" strokeDasharray="3 3" /><XAxis dataKey="nome" stroke="#64748b" fontSize={10} /><YAxis stroke="#64748b" fontSize={10} tickFormatter={(valor) => ocultarSaldos ? '•••' : Math.abs(Number(valor)) < 1000 ? `R$ ${Math.round(Number(valor))}` : `R$ ${(Number(valor) / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}k`} /><Tooltip formatter={(valor) => ocultarSaldos ? 'R$ •••••' : formatBRL(valor)} /><Legend /><Area type="monotone" dataKey="patrimonio" name={graficoSaldoModo === 'carteira' ? 'Saldo Total (c/ Carteira)' : 'Evolução dos Lançamentos'} stroke="#10B981" strokeWidth={2.5} fill="#10B981" fillOpacity={0.18} isAnimationActive={false} /><Area type="monotone" dataKey="aportado" name="Aportado (Do Bolso)" stroke="#EAB308" fill="transparent" isAnimationActive={false} /><Area type="monotone" dataKey="ganhos" name="Rendimentos + Crescimento" stroke="#38BDF8" fill="#38BDF8" fillOpacity={0.15} isAnimationActive={false} /></AreaChart></ResponsiveContainer></div>
        <form className="grid grid-cols-2 gap-2 sm:grid-cols-5" onSubmit={(event) => { event.preventDefault(); if (onAdicionarExtratoRenda({ ...lancamento, valor: Number(lancamento.valor) })) setLancamento({ ...lancamento, valor: '', observacao: '' }); }}><select value={lancamento.tipo} onChange={(event) => setLancamento((atual) => ({ ...atual, tipo: event.target.value }))} className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white"><option value="aporte">Aporte</option><option value="dividendo">Dividendo</option><option value="rendimento">Rendimento</option></select><input value={lancamento.origem} onChange={(event) => setLancamento((atual) => ({ ...atual, origem: event.target.value }))} placeholder="Origem" className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white" /><input type="number" min="0.01" step="0.01" value={lancamento.valor} onChange={(event) => setLancamento((atual) => ({ ...atual, valor: event.target.value }))} placeholder="Valor R$" className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white" /><input value={lancamento.observacao} onChange={(event) => setLancamento((atual) => ({ ...atual, observacao: event.target.value }))} placeholder="Observação" className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white" /><button type="submit" className="rounded-lg bg-sky-400 px-3 py-2 text-xs font-bold text-slate-950">+ Lançar</button></form>
        <div className="flex gap-2"><select value={extratoFiltro} onChange={(event) => setExtratoFiltro(event.target.value)} className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-white"><option value="todos">Todos</option><option value="aportes">Aportes</option><option value="ganhos">Rendimentos & Dividendos</option></select></div>
        <div className="space-y-2">{extratoFiltrado.slice(0, 20).map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 px-3 py-2 text-xs"><span className="text-slate-300">{item.data} • {item.tipo} • {item.origem}</span><span className="flex items-center gap-2 font-bold text-emerald-300">{mostrarValor(item.valor)}<button type="button" onClick={() => onRemoverExtratoRenda(item.id)} className="text-rose-300">Excluir</button></span></div>)}</div>
      </section>

      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
        <div className="flex items-center gap-2 mb-5">
          <Sliders className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-bold text-white">Simulador de Renda Futura (Poder de Compra Real)</h3>
        </div>
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setSimulacaoModo('carteira')} className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold ${simulacaoModo === 'carteira' ? 'bg-emerald-500 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>Com carteira atual</button>
            <button type="button" onClick={() => setSimulacaoModo('novos')} className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold ${simulacaoModo === 'novos' ? 'bg-emerald-500 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>Apenas novos aportes (do zero)</button>
          </div>
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Taxa de Juros Anual da Simulação</p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" onClick={() => setModoTaxaSimulador('carteira')} className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${modoTaxaSimulador === 'carteira' ? 'bg-emerald-500 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>Minha Carteira ({formatarPercentual(taxaCarteiraAnual)} a.a.)</button>
                <button type="button" onClick={() => setModoTaxaSimulador('real')} className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${modoTaxaSimulador === 'real' ? 'bg-sky-400 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>Real 6,8% a.a.</button>
                <button type="button" onClick={() => setModoTaxaSimulador('manual')} className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${modoTaxaSimulador === 'manual' ? 'bg-amber-400 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>Personalizada</button>
                {modoTaxaSimulador === 'manual' && (
                  <input type="number" min="0" max="50" step="0.1" value={taxaManualInput} onChange={(e) => setTaxaManualInput(e.target.value)} aria-label="Taxa anual personalizada" className="w-20 rounded-lg border border-amber-500/40 bg-slate-900 px-2 py-1 text-right text-xs text-white" />
                )}
              </div>
              <p className="text-[10px] text-slate-500">Taxa ativa: <strong className="text-emerald-300">{formatarPercentual(taxaAnualSimulador)} a.a.</strong> (ponderada pelos seus ativos reais hoje; oscila conforme a carteira muda).</p>
            </div>
            <div className="space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Plano de Carreira (Reajuste Anual do Aporte)</p>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setUsarReajusteAnual(false)} className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${!usarReajusteAnual ? 'bg-slate-200 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>Sem reajuste (fixo)</button>
                <button type="button" onClick={() => setUsarReajusteAnual(true)} className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11px] font-semibold ${usarReajusteAnual ? 'bg-emerald-500 text-slate-950' : 'border border-slate-700 text-slate-300'}`}>Com reajuste anual</button>
                {usarReajusteAnual && (
                  <label className="flex items-center gap-1 text-xs text-slate-300">
                    +<input type="number" min="0" max="100" step="0.5" value={reajusteAnualInput} onChange={(e) => setReajusteAnualInput(e.target.value)} aria-label="Percentual de reajuste anual do aporte" className="w-16 rounded-lg border border-emerald-500/40 bg-slate-900 px-2 py-1 text-right text-xs text-white" />%/ano
                  </label>
                )}
              </div>
              <p className="text-[10px] text-slate-500">
                {usarReajusteAnual
                  ? `Aporte sobe ${formatarPercentual(percentualReajusteAnual)} a cada 12 meses (chega a ${formatBRL(simulacao.aporteFinalMensal)}/mês no último ano).`
                  : 'Aporte mensal constante durante todo o prazo selecionado.'}
              </p>
            </div>
          </div>
        </div>
        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5">
            <p className="text-[10px] uppercase tracking-wide text-emerald-300">Saldo Inicial na Simulação</p>
            <p className="mt-1 text-xl font-black text-white">{mostrarValor(simulacaoModo === 'carteira' ? patrimonioPessoal : 0)}</p>
            <p className="mt-0.5 text-[10px] text-slate-300">{simulacaoModo === 'carteira' ? 'Sua carteira + cofrinhos hoje' : 'Simulando partindo do zero'}</p>
          </div>
          <div className="rounded-xl border border-sky-500/25 bg-slate-950/70 p-3.5">
            <p className="text-[10px] uppercase tracking-wide text-sky-300">Rendimento Atual (Cofrinhos)</p>
            <p className="mt-1 text-xl font-bold text-sky-300">{mostrarValor(rendimentoDiarioEstimado * 21)}<span className="text-xs font-normal text-slate-400">/mês</span></p>
            <p className="mt-0.5 text-[10px] text-slate-400">{mostrarValor(rendimentoDiarioEstimado)}/dia útil • estimado no CDI</p>
          </div>
          <div className="rounded-xl border border-amber-500/25 bg-slate-950/70 p-3.5">
            <p className="text-[10px] uppercase tracking-wide text-amber-300">Total Investido ({simulacao.prazoAnos}a)</p>
            <p className="mt-1 text-xl font-bold text-amber-300">{formatBRL(simulacao.totalAportado)}</p>
            <p className="mt-0.5 text-[10px] text-slate-400">Base hoje + {simulacao.prazoAnos * 12} aportes de {formatBRL(simulacao.aporteMensal)}</p>
          </div>
        </div>


        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
          <div className="space-y-5">
            <div className="space-y-4 text-sm">
              <div>
                <div className="flex justify-between mb-1.5">
                  <label htmlFor="aporte-simulador" className="text-slate-400">Aporte Mensal</label>
                  <span className="font-bold text-emerald-400">{formatBRL(simulacao.aporteMensal)}/mês</span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="0"
                    max={limiteAporteSimulador}
                    step="1"
                    aria-label="Aporte mensal do simulador"
                    value={aporteSimulador}
                    onChange={(event) => setAporteSimulador(Number(event.target.value))}
                    className="min-w-0 flex-1 accent-emerald-500 cursor-pointer"
                  />
                  <input
                    id="aporte-simulador"
                    type="text"
                    inputMode="decimal"
                    min="0"
                    max={limiteAporteSimulador}
                    step="1"
                    value={formatarInputBRL(aporteSimulador)}
                    onChange={(event) => setAporteSimulador(Math.max(0, Math.min(limiteAporteSimulador, parseInputBRL(event.target.value))))}
                    onInput={(event) => { event.currentTarget.value = mascaraMoedaDigitacao(event.currentTarget.value); }}
                    className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-right text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-1.5">
                  <label htmlFor="prazo-simulador" className="text-slate-400">Prazo de Acumulação</label>
                  <span className="font-bold text-amber-400">{simulacao.prazoAnos} {simulacao.prazoAnos === 1 ? 'ano' : 'anos'}</span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="1"
                    max="30"
                    step="1"
                    aria-label="Prazo de acumulação do simulador"
                    value={prazoSimulador}
                    onChange={(event) => setPrazoSimulador(Number(event.target.value))}
                    className="min-w-0 flex-1 accent-amber-400 cursor-pointer"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 3, 5, 10, 20].map((prazo) => <button key={prazo} type="button" onClick={() => setPrazoSimulador(prazo)} className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${Number(prazoSimulador) === prazo ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>{prazo === 1 ? '1 Ano (12 meses)' : `${prazo} anos`}</button>)}
                  </div>
                  <input
                    id="prazo-simulador"
                    type="number"
                    min="1"
                    max="30"
                    step="1"
                    value={prazoSimulador}
                    onChange={(event) => setPrazoSimulador(Math.max(1, Math.min(30, Number(event.target.value))))}
                    className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-right text-sm text-white"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800">
                <p className="text-[11px] text-slate-400">Patrimônio em {simulacao.prazoAnos}a</p>
                <p className="text-lg font-bold text-emerald-400 mt-0.5">{formatBRL(simulacao.patrimonioFinal)}</p>
                <p className="text-[11px] text-slate-500 mt-1">Só juros: {formatBRL(simulacao.jurosAcumulados)}</p>
              </div>
              <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800">
                <p className="text-[11px] text-slate-400">Renda Vitalícia/mês</p>
                <p className="text-lg font-bold text-amber-400 mt-0.5">{formatBRL(simulacao.rendaVitaliciaMensal)}</p>
                <p className="text-[11px] text-slate-500 mt-1">Renda+: ~{formatBRL(simulacao.rendaMaisMensal)}</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 h-72 w-full min-w-0">
            <SimulacaoChart serieAnual={simulacao.serieAnual} mensal={Number(prazoSimulador) === 1} ocultarSaldos={ocultarSaldos} />
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-violet-500/20 bg-violet-500/5 p-4">
          <p className="text-xs font-bold text-violet-200">Bola de Neve (Reinvestindo 100% dos Rendimentos + Aporte Fixo) versus Só Dinheiro do Bolso (Sem Reinvestir)</p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div><p className="text-[10px] text-slate-400">Sai do seu bolso</p><p className="font-bold text-white">{mostrarValor(simulacao.totalAportado)}</p></div>
            <div><p className="text-[10px] text-slate-400">Lucro extra dos juros</p><p className="font-bold text-sky-300">{mostrarValor(simulacao.jurosAcumulados)}</p></div>
            <div><p className="text-[10px] text-slate-400">Patrimônio final</p><p className="font-bold text-emerald-300">{mostrarValor(simulacao.patrimonioFinal)}</p></div>
            <div><p className="text-[10px] text-slate-400">Renda passiva final</p><p className="font-bold text-amber-300">{mostrarValor(simulacao.rendaVitaliciaMensal)}</p></div>
          </div>
          {Number(prazoSimulador) === 1 && <details className="mt-4"><summary className="cursor-pointer text-xs font-semibold text-slate-300">Ver mês a mês (12 meses)</summary><div className="mt-2 overflow-auto"><table className="w-full text-left text-xs"><thead><tr className="text-slate-500"><th className="p-2">Mês</th><th className="p-2">Aporte do Mês</th><th className="p-2">Rendimento reinvestido</th><th className="p-2">Saldo acumulado</th></tr></thead><tbody>{simulacao.serieAnual.slice(1).map((ponto) => { const mes = ponto.mes ?? ponto.ano; const anterior = simulacao.serieAnual[(Number(mes) || 0) - 1]?.jurosAcumulados || 0; return <tr key={mes} className="border-t border-slate-800 text-slate-300"><td className="p-2">{mes}</td><td className="p-2">{mostrarValor(simulacao.aporteMensal)}</td><td className="p-2">{mostrarValor(arredondarBRL(Math.max(0, ponto.jurosAcumulados - anterior)))}</td><td className="p-2 font-semibold text-emerald-300">{mostrarValor(ponto.patrimonio)}</td></tr>; })}</tbody></table></div></details>}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Contribuição Considerada</p>
            <p className="mt-1 text-sm font-bold text-emerald-300">{formatBRL(simulacao.aporteMensal)}/mês</p>
          </div>
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Prazo Considerado</p>
            <p className="mt-1 text-sm font-bold text-amber-300">{simulacao.prazoAnos} {simulacao.prazoAnos === 1 ? 'ano' : 'anos'}</p>
          </div>
          <div className="rounded-xl border border-slate-700 bg-slate-950/50 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Total do Bolso</p>
            <p className="mt-1 text-sm font-bold text-white">{formatBRL(simulacao.totalAportado)}</p>
            <p className="mt-0.5 text-[10px] text-slate-500">Saldo inicial + aportes</p>
          </div>
          <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Juros Acumulados</p>
            <p className="mt-1 text-sm font-bold text-sky-300">{formatBRL(simulacao.jurosAcumulados)}</p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">Patrimônio Final</p>
            <p className="mt-1 text-sm font-bold text-emerald-300">{formatBRL(simulacao.patrimonioFinal)}</p>
          </div>
          <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-3">
            <p className="text-[10px] uppercase tracking-wide text-slate-400">FORÇA DOS JUROS</p>
            <p className="mt-1 text-sm font-bold text-violet-300">
              {new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 }).format(forcaDosJuros)}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
        <div className="mb-5">
          <h3 className="text-base font-bold text-white">Calculadora Reversa de Meta</h3>
          <p className="mt-1 text-xs text-slate-400">
            Descubra o aporte necessário no prazo selecionado ou quanto tempo levaria com o aporte atual.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
            <div>
              <label htmlFor="tipo-meta" className="mb-1.5 block text-xs text-slate-400">Tipo de meta</label>
              <select
                id="tipo-meta"
                value={tipoMeta}
                onChange={(event) => setTipoMeta(event.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                <option value="rendaVitalicia">Renda mensal vitalícia</option>
                <option value="rendaMais">Renda mensal Renda+</option>
                <option value="patrimonio">Patrimônio alvo</option>
              </select>
            </div>
            <div>
              <label htmlFor="valor-meta" className="mb-1.5 block text-xs text-slate-400">
                {tipoMeta === 'patrimonio' ? 'Patrimônio Alvo' : 'Renda Mensal Desejada'}
              </label>
              <input
                id="valor-meta"
                type="text"
                inputMode="decimal"
                min="0"
                step="100"
                value={formatarInputBRL(valorMeta)}
                onChange={(event) => setValorMeta(Math.max(0, parseInputBRL(event.target.value)))}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
              />
            </div>
            <p className="text-[11px] text-slate-500">
              Patrimônio necessário: {formatBRL(simulacao.meta.patrimonioAlvo)}
            </p>
          </div>

          <div className="flex flex-col justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
            <p className="text-xs text-slate-400">
              Aporte mensal necessário em {simulacao.prazoAnos} {simulacao.prazoAnos === 1 ? 'ano' : 'anos'}
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-300">
              {formatBRL(simulacao.meta.aporteNecessario)}
            </p>
          </div>

          <div className="flex flex-col justify-center rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
            <p className="text-xs text-slate-400">
              Prazo com aporte atual de {formatBRL(simulacao.aporteMensal)}/mês
            </p>
            <p className="mt-1 text-lg font-bold text-amber-300">
              {simulacao.meta.prazoComAporteAtual}
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
