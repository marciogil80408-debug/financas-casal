import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Home, CreditCard, Store, TrendingUp, Sparkles, Plus, Sliders, X,
  CheckCircle2, RefreshCw, ExternalLink, KeyRound, Cloud, ShoppingCart,
  LogOut, LoaderCircle
} from 'lucide-react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import {
  getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut
} from 'firebase/auth';
import { auth, db, googleProvider } from './firebase';
import { calcularMetaReversa, calcularSimulacao, formatBRL } from './utils/simulacao';
import InicioTab from './components/InicioTab';
import CartoesTab from './components/CartoesTab';
import DoceriaTab from './components/DoceriaTab';
import {
  PieChart, Pie, Cell, ResponsiveContainer, AreaChart, Area,
  XAxis, YAxis, Tooltip, CartesianGrid, Legend
} from 'recharts';

const COUPLE_DOC_ID = 'marcio_joelia_v2';
const ALLOWED_EMAILS = ['marciogil80408@gmail.com', 'joeliasoares16@gmail.com'];
const LOCAL_DATA_KEY = `${COUPLE_DOC_ID}_dados`;
const LOCAL_ASSETS_KEY = `${COUPLE_DOC_ID}_ativos`;

const loadLocalState = () => {
  const load = (key, fallback) => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : fallback;
    } catch (error) {
      console.error(`Não foi possível carregar ${key} do armazenamento local.`, error);
      return fallback;
    }
  };

  return {
    dados: normalizarDados(load(LOCAL_DATA_KEY, INITIAL_DATA)),
    ativos: load(LOCAL_ASSETS_KEY, INITIAL_ATIVOS),
  };
};

const saveLocalState = ({ dados, ativos }) => {
  try {
    localStorage.setItem(LOCAL_DATA_KEY, JSON.stringify(dados));
    localStorage.setItem(LOCAL_ASSETS_KEY, JSON.stringify(ativos));
  } catch (error) {
    console.error('Não foi possível salvar os dados no armazenamento local.', error);
  }
};

const INITIAL_DATA = {
  rendaMensal: 14000,
  metaCasa: 8000,
  reservaPicPay: 10010.09,
  tesouroSaldo: 0,
  aporteMensalBase: 2123.5,
  doceriaSaldo: 3908.53,
  doceriaTeto: 50000,
  fundoObra: 1200,
  cartoes: [
    { id: 1, nome: 'Cartão 1 • Márcio', tag: 'Casa & Família', gasto: 5200, meta: 8000, diaFechamento: 1, diaVencimento: 10, cor: 'from-emerald-500 to-amber-400' },
    { id: 2, nome: 'Cartão 2 • Márcio', tag: 'Pessoal Márcio', gasto: 320, meta: 500, diaFechamento: 1, diaVencimento: 10, cor: 'from-emerald-500 to-teal-400' },
    { id: 3, nome: 'Cartão 3 • Joelia', tag: 'Pessoal Joelia', gasto: 280, meta: 500, diaFechamento: 1, diaVencimento: 10, cor: 'from-emerald-500 to-teal-400' },
    { id: 4, nome: 'Cartão 4 • Joelia', tag: 'Exclusivo JM Docinhos', gasto: 1450, meta: 3000, diaFechamento: 1, diaVencimento: 10, cor: 'from-amber-400 to-emerald-500' },
  ],
  movimentosDoceria: [
    { id: 1, tipo: 'entrada', desc: 'Entradas da Doceria (Semana)', valor: 2850 },
    { id: 2, tipo: 'saida', desc: 'Insumos e Embalagens', valor: 980 },
  ],
  comprasParceladas: [],
};

const dataAtualISO = () => {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mes = String(hoje.getMonth() + 1).padStart(2, '0');
  const dia = String(hoje.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
};

const dataIsoValida = (valor) => {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const [ano, mes, dia] = valor.split('-').map(Number);
  const data = new Date(Date.UTC(ano, mes - 1, dia));
  return data.getUTCFullYear() === ano && data.getUTCMonth() === mes - 1 && data.getUTCDate() === dia;
};

const normalizarDados = (dados) => {
  const dadosComPadrao = { ...INITIAL_DATA, ...(dados || {}) };
  const cartoes = Array.isArray(dadosComPadrao.cartoes) ? dadosComPadrao.cartoes : INITIAL_DATA.cartoes;
  const movimentos = Array.isArray(dadosComPadrao.movimentosDoceria) ? dadosComPadrao.movimentosDoceria : [];
  const hoje = dataAtualISO();

  return {
    ...dadosComPadrao,
    cartoes: cartoes.map((cartao, indice) => {
      const padrao = INITIAL_DATA.cartoes[indice] || {};
      const cartaoSeguro = cartao && typeof cartao === 'object' ? cartao : {};
      const diaSeguro = (valor, fallback) => (
        Number.isInteger(Number(valor)) && Number(valor) >= 1 && Number(valor) <= 31
          ? Number(valor)
          : fallback
      );
      return {
        ...padrao,
        ...cartaoSeguro,
        diaFechamento: diaSeguro(cartaoSeguro.diaFechamento, padrao.diaFechamento || 1),
        diaVencimento: diaSeguro(cartaoSeguro.diaVencimento, padrao.diaVencimento || 10),
      };
    }),
    movimentosDoceria: movimentos.map((movimento) => {
      const movimentoSeguro = movimento && typeof movimento === 'object' ? movimento : {};
      return {
        ...movimentoSeguro,
        dataISO: dataIsoValida(movimentoSeguro.dataISO) ? movimentoSeguro.dataISO : hoje,
      };
    }),
    comprasParceladas: Array.isArray(dadosComPadrao.comprasParceladas)
      ? dadosComPadrao.comprasParceladas
      : [],
  };
};

// Carteira monitorada no Radar B3 (posição inicial real + ativos-alvo da estratégia)
const INITIAL_ATIVOS = [
  { ticker: 'VGIR11', tipo: 'fiis', setor: 'Papel (CDI)', cotas: 43, pm: 8.70, preco: 7.95, variacao: -0.45, vp: 9.65, dyAnual: 13.8, teto: 9.65 },
  { ticker: 'MXRF11', tipo: 'fiis', setor: 'Híbrido', cotas: 29, pm: 9.12, preco: 8.32, variacao: 0.24, vp: 9.75, dyAnual: 12.1, teto: 9.75 },
  { ticker: 'GARE11', tipo: 'fiis', setor: 'Logística/Renda', cotas: 25, pm: 8.28, preco: 7.84, variacao: 0.62, vp: 9.15, dyAnual: 11.4, teto: 9.15 },
  { ticker: 'BTLG11', tipo: 'fiis', setor: 'Logística', cotas: 0, pm: 0, preco: 96.40, variacao: -0.30, vp: 103.20, dyAnual: 9.6, teto: 103.00 },
  { ticker: 'HGLG11', tipo: 'fiis', setor: 'Logística', cotas: 0, pm: 0, preco: 154.80, variacao: 0.15, vp: 158.50, dyAnual: 8.7, teto: 158.00 },
  { ticker: 'BBSE3', tipo: 'acoes', setor: 'Seguros', cotas: 0, pm: 0, preco: 35.20, variacao: 0.85, vp: 0, dyAnual: 9.8, teto: 40.00 },
  { ticker: 'EGIE3', tipo: 'acoes', setor: 'Energia', cotas: 0, pm: 0, preco: 38.90, variacao: -0.40, vp: 0, dyAnual: 7.4, teto: 43.00 },
  { ticker: 'ITSA3', tipo: 'acoes', setor: 'Bancos', cotas: 0, pm: 0, preco: 9.45, variacao: 0.53, vp: 0, dyAnual: 8.9, teto: 10.80 },
  { ticker: 'SAPR3', tipo: 'acoes', setor: 'Saneamento', cotas: 0, pm: 0, preco: 5.80, variacao: 0.18, vp: 0, dyAnual: 7.8, teto: 6.50 },
];

const MENU_ITENS = [
  { id: 'inicio', label: 'Início', titulo: 'Visão Geral', icon: Home },
  { id: 'cartoes', label: 'Cartões', titulo: 'Meus 4 Cartões', icon: CreditCard },
  { id: 'doceria', label: 'Doceria', titulo: 'JM Docinhos & Obra', icon: Store },
  { id: 'investir', label: 'Investir', titulo: 'Renda Futura e Simulador', icon: TrendingUp },
  { id: 'radar', label: 'Radar B3', titulo: 'Radar de Oportunidades (B3)', icon: Sparkles },
];

const SimulacaoTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;

  const { ano, patrimonio, totalAportado, jurosAcumulados } = payload[0].payload;
  const itens = [
    { nome: 'Patrimônio Total', valor: patrimonio, cor: 'bg-emerald-400' },
    { nome: 'Total Aportado', valor: totalAportado, cor: 'bg-amber-400' },
    { nome: 'Juros Acumulados', valor: jurosAcumulados, cor: 'bg-sky-400' },
  ];

  return (
    <div className="min-w-52 rounded-xl border border-slate-700 bg-slate-950/95 p-3 shadow-xl">
      <p className="mb-2 text-xs font-semibold text-slate-300">Ano {ano}</p>
      <div className="space-y-1.5">
        {itens.map((item) => (
          <div key={item.nome} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-2 text-slate-400">
              <span className={`h-2 w-2 rounded-full ${item.cor}`} />
              {item.nome}
            </span>
            <span className="font-semibold text-white">{formatBRL(item.valor)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const SimulacaoChart = React.memo(function SimulacaoChart({ data }) {
  const anoFinal = data[data.length - 1]?.ano ?? 0;

  return (
    <ResponsiveContainer width="100%" height="100%" debounce={80}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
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
          ticks={data.map((ponto) => ponto.ano)}
          tickFormatter={(ano) => `${ano}a`}
          interval="preserveStartEnd"
          minTickGap={16}
          stroke="#64748b"
          fontSize={11}
          tickMargin={8}
        />
        <YAxis
          domain={[0, 'auto']}
          stroke="#64748b"
          fontSize={11}
          tickFormatter={(valor) => `R$${Math.round(valor / 1000)}k`}
          width={52}
        />
        <Tooltip content={<SimulacaoTooltip />} />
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
          name="Patrimônio Total"
          stroke="#10B981"
          strokeWidth={3}
          fill="url(#corPatrimonio)"
          activeDot={{ r: 4, strokeWidth: 0 }}
          isAnimationActive={false}
        />
        <Area
          type="monotone"
          dataKey="totalAportado"
          name="Total Aportado"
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
});

export default function App() {
  const [aba, setAba] = useState('inicio');
  const [usuario, setUsuario] = useState(null);
  const [authCarregando, setAuthCarregando] = useState(true);
  const [entrando, setEntrando] = useState(false);
  const [erroAuth, setErroAuth] = useState('');
  const [hidratado, setHidratado] = useState(false);
  const [uidDadosCarregados, setUidDadosCarregados] = useState(null);
  const [firebaseConectado, setFirebaseConectado] = useState(false);
  const [dados, setDados] = useState(INITIAL_DATA);
  const [ativos, setAtivos] = useState(INITIAL_ATIVOS);
  const estadoSincronizado = useRef(null);

  // Radar B3 & API Brapi
  const [brapiToken, setBrapiToken] = useState(() => localStorage.getItem('brapi_token_v1') || '');
  const [filtroRadar, setFiltroRadar] = useState('todos');
  const [carregandoB3, setCarregandoB3] = useState(false);
  const [ultimaSync, setUltimaSync] = useState(null);
  const [erroB3, setErroB3] = useState('');
  const [modalToken, setModalToken] = useState(false);
  const [tokenInput, setTokenInput] = useState('');

  // Modais gerais
  const [modalCartao, setModalCartao] = useState(null);
  const [modalAcerto, setModalAcerto] = useState(false);
  const [modalDoceria, setModalDoceria] = useState(false);
  const [modalAporte, setModalAporte] = useState(false);

  // Formulário do Modal de Aporte / Compra no Radar B3
  const [modoAporte, setModoAporte] = useState('ativo'); // 'ativo' | 'tesouro'
  const [tickerCompra, setTickerCompra] = useState('VGIR11');
  const [qtdCompra, setQtdCompra] = useState('');
  const [precoCompra, setPrecoCompra] = useState('');

  // Formulários gerais
  const [valorInput, setValorInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [tipoDoceria, setTipoDoceria] = useState('entrada');
  const [cartaoOrigemAcerto, setCartaoOrigemAcerto] = useState(1);

  // Simulador Renda Futura
  const [aporteSimulador, setAporteSimulador] = useState(2123);
  const [prazoSimulador, setPrazoSimulador] = useState(20);
  const taxaReal = 6.8;
  const [tipoMeta, setTipoMeta] = useState('rendaVitalicia');
  const [valorMeta, setValorMeta] = useState(10000);
  const usuarioAutorizado = Boolean(
    usuario?.email && ALLOWED_EMAILS.includes(usuario.email.toLowerCase())
  );
  const usuarioUid = usuario?.uid ?? null;

  useEffect(() => {
    let ativo = true;
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        if (!ativo) return;
        setUsuario(user);
        setAuthCarregando(false);
        if (user) setErroAuth('');
      },
      (error) => {
        console.error('Não foi possível validar a sessão do Firebase.', error);
        if (!ativo) return;
        setErroAuth('Não foi possível validar sua sessão. Tente novamente.');
        setAuthCarregando(false);
      }
    );

    getRedirectResult(auth).catch((error) => {
      console.error('Não foi possível concluir o login com redirecionamento.', error);
      if (ativo) setErroAuth('Não foi possível concluir o login com Google. Tente novamente.');
    });

    return () => {
      ativo = false;
      unsubscribe();
    };
  }, []);

  const entrarComGoogle = async () => {
    setEntrando(true);
    setErroAuth('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      if (error.code === 'auth/popup-blocked') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectError) {
          console.error('Não foi possível iniciar o login com redirecionamento.', redirectError);
          setErroAuth('Não foi possível abrir o login do Google. Verifique a conexão e tente novamente.');
        }
      } else {
        console.error('Não foi possível entrar com Google.', error);
        setErroAuth('Não foi possível entrar com Google. Tente novamente.');
      }
    } finally {
      setEntrando(false);
    }
  };

  const encerrarSessao = () => {
    signOut(auth).catch((error) => {
      console.error('Não foi possível encerrar a sessão do Firebase.', error);
      setErroAuth('Não foi possível sair da conta. Tente novamente.');
    });
  };

  // Carregamento inicial e sincronização em tempo real com fallback local.
  useEffect(() => {
    if (!usuarioAutorizado || !usuarioUid) {
      return undefined;
    }

    const referencia = doc(db, 'casal', 'financas_principais');
    let ativo = true;

    const aplicarEstadoLocal = () => {
      const local = loadLocalState();
      estadoSincronizado.current = JSON.stringify(local);
      setDados(local.dados);
      setAtivos(local.ativos);
      setFirebaseConectado(false);
      setUidDadosCarregados(usuarioUid);
      setHidratado(true);
    };

    const unsubscribe = onSnapshot(
      referencia,
      (snapshot) => {
        if (!ativo) return;
        if (snapshot.exists()) {
          const remoto = snapshot.data();
          const estado = {
            dados: normalizarDados(remoto.dados),
            ativos: remoto.ativos || INITIAL_ATIVOS,
          };
          estadoSincronizado.current = JSON.stringify(estado);
          saveLocalState(estado);
          setDados(estado.dados);
          setAtivos(estado.ativos);
          setFirebaseConectado(true);
          setUidDadosCarregados(usuarioUid);
          setHidratado(true);
          return;
        }

        const local = loadLocalState();
        estadoSincronizado.current = null;
        setDados(local.dados);
        setAtivos(local.ativos);
        setFirebaseConectado(true);
        setUidDadosCarregados(usuarioUid);
        setHidratado(true);
      },
      (error) => {
        console.error('Não foi possível sincronizar com o Firestore; usando dados locais.', error);
        if (ativo) aplicarEstadoLocal();
      }
    );

    const listenerLocal = (event) => {
      if (event.key !== LOCAL_DATA_KEY && event.key !== LOCAL_ASSETS_KEY) return;
      const local = loadLocalState();
      estadoSincronizado.current = JSON.stringify(local);
      setDados(local.dados);
      setAtivos(local.ativos);
    };
    window.addEventListener('storage', listenerLocal);

    return () => {
      ativo = false;
      unsubscribe();
      window.removeEventListener('storage', listenerLocal);
    };
  }, [usuarioAutorizado, usuarioUid]);

  // Persiste alterações no Firestore e mantém uma cópia local de contingência.
  useEffect(() => {
    if (!usuarioAutorizado || !usuarioUid || uidDadosCarregados !== usuarioUid || !hidratado) return;
    const estado = { dados, ativos };
    const serializado = JSON.stringify(estado);
    if (estadoSincronizado.current === serializado) return;

    estadoSincronizado.current = serializado;
    saveLocalState(estado);
    if (!firebaseConectado) return;

    setDoc(doc(db, 'casal', 'financas_principais'), estado).catch((error) => {
      console.error('Não foi possível salvar no Firestore; os dados locais foram mantidos.', error);
      setFirebaseConectado(false);
    });
  }, [dados, ativos, hidratado, firebaseConectado, usuarioAutorizado, usuarioUid, uidDadosCarregados]);

  // Busca cotações ao vivo na Brapi.dev
  const atualizarCotacoesB3 = async (tokenUsar = brapiToken) => {
    if (!tokenUsar) {
      setErroB3('Cole seu token gratuito da Brapi.dev para puxar preços ao vivo da B3.');
      return;
    }
    setCarregandoB3(true);
    setErroB3('');
    try {
      const listaAtualizada = await Promise.all(
        ativos.map(async (ativo) => {
          try {
            const resp = await fetch(
              `https://brapi.dev/api/quote/${ativo.ticker}?token=${encodeURIComponent(tokenUsar)}`
            );
            if (!resp.ok) return ativo;
            const json = await resp.json();
            const q = json?.results?.[0];
            if (!q || !q.regularMarketPrice) return ativo;
            return {
              ...ativo,
              preco: Number(q.regularMarketPrice),
              variacao: Number(q.regularMarketChangePercent || 0),
            };
          } catch {
            return ativo;
          }
        })
      );
      setAtivos(listaAtualizada);
      setUltimaSync(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    } catch {
      setErroB3('Não foi possível conectar na API agora. Verifique seu token ou internet.');
    } finally {
      setCarregandoB3(false);
    }
  };

  useEffect(() => {
    if (hidratado && brapiToken) {
      atualizarCotacoesB3(brapiToken);
    }
  }, [hidratado]);

  // Abre modal de aporte já preenchido com o ativo escolhido no Radar B3
  const abrirCompraAtivo = (ativo) => {
    setModoAporte('ativo');
    setTickerCompra(ativo.ticker);
    setPrecoCompra(ativo.preco.toFixed(2));
    setQtdCompra('');
    setModalAporte(true);
  };

  const abrirModalAporteGeral = () => {
    const primeiro = ativos.find((a) => a.ticker === tickerCompra) || ativos[0];
    setModoAporte('ativo');
    setTickerCompra(primeiro.ticker);
    setPrecoCompra(primeiro.preco.toFixed(2));
    setQtdCompra('');
    setValorInput('');
    setModalAporte(true);
  };

  // Prévia em tempo real do novo Preço Médio (PM) no modal de compra
  const ativoSelecionado = useMemo(
    () => ativos.find((a) => a.ticker === tickerCompra) || ativos[0],
    [ativos, tickerCompra]
  );

  const previaCompra = useMemo(() => {
    const qtd = parseInt(qtdCompra, 10);
    const preco = parseFloat(String(precoCompra).replace(',', '.'));
    if (!ativoSelecionado || !qtd || qtd <= 0 || !preco || preco <= 0) return null;
    const totalCompra = qtd * preco;
    const novasCotas = ativoSelecionado.cotas + qtd;
    const novoPM =
      (ativoSelecionado.cotas * ativoSelecionado.pm + totalCompra) / novasCotas;
    return { totalCompra, novasCotas, novoPM };
  }, [ativoSelecionado, qtdCompra, precoCompra]);

  // Motor de Análise (Estilo Investidor10)
  const ativosAnalisados = useMemo(() => {
    return ativos
      .map((a) => {
        const pvp = a.tipo === 'fiis' && a.vp > 0 ? a.preco / a.vp : null;
        const margemSeguranca = a.teto > 0 ? ((a.teto - a.preco) / a.teto) * 100 : 0;
        const abaixoDoPM = a.pm > 0 && a.preco < a.pm;

        let score = 50;
        if (margemSeguranca >= 12) score += 30;
        else if (margemSeguranca >= 5) score += 18;
        else if (margemSeguranca < 0) score -= 25;

        if (a.dyAnual >= 11) score += 15;
        else if (a.dyAnual >= 8) score += 10;

        if (abaixoDoPM) score += 10;
        score = Math.max(10, Math.min(99, Math.round(score)));

        let veredito = { label: 'PREÇO JUSTO', cor: 'bg-amber-500/15 text-amber-400 border-amber-500/30' };
        if (score >= 78) {
          veredito = { label: 'COMPRA FORTE', cor: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40' };
        } else if (score < 50) {
          veredito = { label: 'AGUARDAR (CARO)', cor: 'bg-rose-500/15 text-rose-400 border-rose-500/30' };
        }

        const valorAporteCategoria = a.tipo === 'fiis' ? dados.aporteMensalBase * 0.25 : dados.aporteMensalBase * 0.15;
        const cotasComAporte = a.preco > 0 ? Math.floor(valorAporteCategoria / a.preco) : 0;

        return {
          ...a,
          pvp,
          margemSeguranca,
          abaixoDoPM,
          score,
          veredito,
          cotasComAporte,
          valorPosicao: a.cotas * a.preco,
          linkInvestidor10: `https://investidor10.com.br/${a.tipo}/${a.ticker.toLowerCase()}/`,
        };
      })
      .sort((x, y) => y.score - x.score);
  }, [ativos, dados.aporteMensalBase]);

  const ativosFiltrados = ativosAnalisados.filter((a) =>
    filtroRadar === 'todos' ? true : a.tipo === filtroRadar
  );

  // Patrimônio calculado em tempo real com base nas cotas + cotações atuais
  const fiisValorMercado = useMemo(
    () => ativos.filter((a) => a.tipo === 'fiis' && a.cotas > 0).reduce((acc, a) => acc + a.cotas * a.preco, 0),
    [ativos]
  );

  const acoesValorMercado = useMemo(
    () => ativos.filter((a) => a.tipo === 'acoes' && a.cotas > 0).reduce((acc, a) => acc + a.cotas * a.preco, 0),
    [ativos]
  );

  const gastoCasaTotal = dados.cartoes[0].gasto + dados.cartoes[1].gasto + dados.cartoes[2].gasto;
  const patrimonioPessoal = dados.reservaPicPay + fiisValorMercado + acoesValorMercado + dados.tesouroSaldo;
  const abaAtual = MENU_ITENS.find((m) => m.id === aba);

  // Cards, gráfico e meta reversa compartilham um único resultado.
  const simulacao = useMemo(() => {
    const resultado = calcularSimulacao({
      patrimonioInicial: patrimonioPessoal,
      aporteMensal: aporteSimulador,
      prazoAnos: prazoSimulador,
      taxaReal,
    });
    const meta = calcularMetaReversa({
      patrimonioInicial: resultado.patrimonioInicial,
      aporteMensal: resultado.aporteMensal,
      prazoAnos: resultado.prazoAnos,
      taxaReal,
      tipoMeta,
      valorMeta,
    });
    return { ...resultado, meta };
  }, [patrimonioPessoal, aporteSimulador, prazoSimulador, taxaReal, tipoMeta, valorMeta]);

  const alocacaoData = [
    { name: 'Tesouro Renda+', value: 60, valorMes: Math.round(dados.aporteMensalBase * 0.6), color: '#10B981' },
    { name: 'FIIs (VGIR/MXRF/GARE)', value: 25, valorMes: Math.round(dados.aporteMensalBase * 0.25), color: '#34D399' },
    { name: 'Ações Perenes', value: 15, valorMes: Math.round(dados.aporteMensalBase * 0.15), color: '#EAB308' },
  ];

  // Ações
  const salvarTokenBrapi = (e) => {
    e.preventDefault();
    const limpo = tokenInput.trim();
    localStorage.setItem('brapi_token_v1', limpo);
    setBrapiToken(limpo);
    setModalToken(false);
    if (limpo) atualizarCotacoesB3(limpo);
  };

  const confirmarAporteOuCompra = (e) => {
    e.preventDefault();
    if (modoAporte === 'ativo') {
      const qtd = parseInt(qtdCompra, 10);
      const preco = parseFloat(String(precoCompra).replace(',', '.'));
      if (!qtd || qtd <= 0 || !preco || preco <= 0) return;

      setAtivos((prev) =>
        prev.map((a) => {
          if (a.ticker !== tickerCompra) return a;
          const novasCotas = a.cotas + qtd;
          const novoPM = (a.cotas * a.pm + qtd * preco) / novasCotas;
          return {
            ...a,
            cotas: novasCotas,
            pm: Number(novoPM.toFixed(2)),
          };
        })
      );
      setQtdCompra('');
      setModalAporte(false);
    } else {
      const v = parseFloat(valorInput.replace(',', '.'));
      if (!v || v <= 0) return;
      setDados((prev) => ({
        ...prev,
        tesouroSaldo: prev.tesouroSaldo + v,
      }));
      setValorInput('');
      setModalAporte(false);
    }
  };

  const lancarGastoCartao = (e) => {
    e.preventDefault();
    const v = parseFloat(valorInput.replace(',', '.'));
    if (!v || v <= 0) return;
    setDados((prev) => ({
      ...prev,
      cartoes: prev.cartoes.map((c) => (c.id === modalCartao.id ? { ...c, gasto: c.gasto + v } : c)),
    }));
    setValorInput('');
    setModalCartao(null);
  };

  const zerarFaturas = () => {
    if (!window.confirm('Deseja zerar o gasto atual dos 4 cartões para iniciar um novo mês?')) return;
    setDados((prev) => ({ ...prev, cartoes: prev.cartoes.map((c) => ({ ...c, gasto: 0 })) }));
  };

  const atualizarDiaCartao = (cartaoId, campo, valor) => {
    const dia = Math.max(1, Math.min(31, Math.trunc(Number(valor) || 1)));
    setDados((prev) => ({
      ...prev,
      cartoes: prev.cartoes.map((cartao) => (
        cartao.id === cartaoId ? { ...cartao, [campo]: dia } : cartao
      )),
    }));
  };

  const adicionarCompraParcelada = (compra) => {
    const descricao = String(compra?.descricao || '').trim();
    const cartaoId = Number(compra.cartaoId);
    const valorParcela = Number(compra.valorParcela);
    const parcelaAtual = Number(compra.parcelaAtual);
    const totalParcelas = Number(compra.totalParcelas);
    if (
      !descricao || !dados.cartoes.some((cartao) => cartao.id === cartaoId) ||
      !Number.isFinite(valorParcela) || valorParcela <= 0 ||
      !Number.isInteger(parcelaAtual) || parcelaAtual < 1 ||
      !Number.isInteger(totalParcelas) || totalParcelas < parcelaAtual
    ) return;

    setDados((prev) => ({
      ...prev,
      comprasParceladas: [
        ...(prev.comprasParceladas || []),
        { id: Date.now(), descricao, cartaoId, valorParcela, parcelaAtual, totalParcelas },
      ],
    }));
  };

  const avancarParcela = (compraId) => {
    setDados((prev) => ({
      ...prev,
      comprasParceladas: (prev.comprasParceladas || [])
        .flatMap((compra) => {
          if (compra.id !== compraId) return [compra];
          const atual = Number(compra.parcelaAtual) || 1;
          const total = Number(compra.totalParcelas) || atual;
          return atual >= total ? [] : [{ ...compra, parcelaAtual: atual + 1 }];
        }),
    }));
  };

  const removerCompraParcelada = (compraId) => {
    setDados((prev) => ({
      ...prev,
      comprasParceladas: (prev.comprasParceladas || []).filter((compra) => compra.id !== compraId),
    }));
  };

  const fazerAcertoDoceria = (e) => {
    e.preventDefault();
    const v = parseFloat(valorInput.replace(',', '.'));
    if (!v || v <= 0) return;
    setDados((prev) => ({
      ...prev,
      doceriaSaldo: Math.max(0, prev.doceriaSaldo - v),
      cartoes: prev.cartoes.map((c) =>
        c.id === Number(cartaoOrigemAcerto) ? { ...c, gasto: Math.max(0, c.gasto - v) } : c
      ),
      movimentosDoceria: [
        { id: Date.now(), tipo: 'saida', desc: `Acerto Interno → Cartão ${cartaoOrigemAcerto}`, valor: v, dataISO: dataAtualISO() },
        ...prev.movimentosDoceria,
      ],
    }));
    setValorInput('');
    setModalAcerto(false);
  };

  const lancarMovimentoDoceria = (e) => {
    e.preventDefault();
    const v = parseFloat(valorInput.replace(',', '.'));
    if (!v || v <= 0) return;
    setDados((prev) => ({
      ...prev,
      doceriaSaldo: tipoDoceria === 'entrada' ? prev.doceriaSaldo + v : Math.max(0, prev.doceriaSaldo - v),
      movimentosDoceria: [
        { id: Date.now(), tipo: tipoDoceria, desc: descInput || (tipoDoceria === 'entrada' ? 'Venda JM Docinhos' : 'Insumo / Despesa'), valor: v, dataISO: dataAtualISO() },
        ...prev.movimentosDoceria,
      ],
    }));
    setValorInput('');
    setDescInput('');
    setModalDoceria(false);
  };

  const retirarProLabore = (valor) => {
    const valorRetirada = Number(valor);
    if (
      !Number.isFinite(valorRetirada) || valorRetirada <= 0 ||
      valorRetirada > dados.doceriaSaldo
    ) return false;

    setDados((prev) => ({
      ...prev,
      doceriaSaldo: Math.max(0, prev.doceriaSaldo - valorRetirada),
      reservaPicPay: prev.reservaPicPay + valorRetirada,
      movimentosDoceria: [
        { id: Date.now(), tipo: 'retirada', desc: 'Retirada / Pró-labore', valor: valorRetirada, dataISO: dataAtualISO() },
        ...prev.movimentosDoceria,
      ],
    }));
    return true;
  };

  const removerMovimentoDoceria = (item) => {
    setDados((prev) => ({
      ...prev,
      doceriaSaldo: item.tipo === 'entrada' ? Math.max(0, prev.doceriaSaldo - item.valor) : prev.doceriaSaldo + item.valor,
      reservaPicPay: item.tipo === 'retirada' ? Math.max(0, prev.reservaPicPay - item.valor) : prev.reservaPicPay,
      movimentosDoceria: prev.movimentosDoceria.filter((m) => m.id !== item.id),
    }));
  };

  if (authCarregando || (usuarioAutorizado && (uidDadosCarregados !== usuarioUid || !hidratado))) {
    return (
      <div className="min-h-screen bg-[#070D19] text-slate-100 flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-300">
          <LoaderCircle className="h-5 w-5 animate-spin text-emerald-400" />
          {authCarregando ? 'Validando sessão...' : 'Carregando suas finanças...'}
        </div>
      </div>
    );
  }

  if (!usuarioAutorizado) {
    return (
      <div className="min-h-screen bg-[#070D19] px-5 text-slate-100 flex items-center justify-center">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0B1221] p-8 text-center shadow-2xl">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-lg font-bold text-emerald-400">
            MJ
          </div>
          <h1 className="text-xl font-bold text-white">Finanças Casal • Márcio e Joélia</h1>
          <p className="mt-2 text-sm text-slate-400">
            {usuario ? 'Acesso restrito a Márcio e Joélia' : 'Entre com uma das contas Google autorizadas.'}
          </p>
          {erroAuth && <p role="alert" className="mt-4 text-sm text-rose-300">{erroAuth}</p>}
          {usuario ? (
            <button
              onClick={encerrarSessao}
              className="mt-6 w-full rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              Trocar conta
            </button>
          ) : (
            <button
              onClick={entrarComGoogle}
              disabled={entrando}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-wait disabled:opacity-60"
            >
              {entrando && <LoaderCircle className="h-4 w-4 animate-spin" />}
              {entrando ? 'Conectando...' : 'Entrar com Google'}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[#070D19] text-slate-100 flex font-sans">
      {/* MENU LATERAL (COMPUTADOR - TELA CHEIA) */}
      <aside className="hidden lg:flex flex-col w-64 bg-[#0B1221] border-r border-slate-800/80 p-5 shrink-0 sticky top-0 h-screen">
        <div className="flex items-center gap-3 pb-6 border-b border-slate-800/80">
          <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold">
            MJ
          </div>
          <div>
            <h1 className="text-base font-bold text-white leading-tight">Márcio & Joelia</h1>
            <p className="text-xs text-slate-400">Banco de Negócios & Finanças</p>
          </div>
        </div>

        <nav className="flex-1 py-6 space-y-2">
          {MENU_ITENS.map((item) => {
            const Icon = item.icon;
            const ativo = aba === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setAba(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition cursor-pointer ${
                  ativo
                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-100'
                }`}
              >
                <Icon className="w-5 h-5" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-1.5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] text-slate-400 uppercase tracking-wider">Patrimônio Pessoal</p>
            <Cloud className={`w-3.5 h-3.5 ${firebaseConectado ? 'text-emerald-400' : 'text-amber-400'}`} />
          </div>
          <p className="text-lg font-bold text-emerald-400">{formatBRL(patrimonioPessoal)}</p>
          <p className="text-[11px] text-slate-500">JM Docinhos: {formatBRL(dados.doceriaSaldo)}</p>
        </div>
      </aside>

      {/* ÁREA PRINCIPAL */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topo Mobile */}
        <header className="lg:hidden px-5 pt-5 pb-4 bg-[#0B1221] flex items-center justify-between border-b border-slate-800/70 sticky top-0 z-20">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400 font-bold text-sm">
              MJ
            </div>
            <div>
              <h1 className="text-base font-semibold text-white">Márcio & Joelia</h1>
              <p className="text-xs text-slate-400">{abaAtual?.titulo}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className={`text-[11px] px-2.5 py-1 rounded-full border font-medium ${firebaseConectado ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-amber-500/10 text-amber-300 border-amber-500/30'}`}>
              {firebaseConectado ? 'Nuvem OK' : 'Offline'}
            </span>
            <button
              onClick={encerrarSessao}
              aria-label="Sair da conta"
              className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Topo Desktop */}
        <header className="hidden lg:flex items-center justify-between px-8 py-5 bg-[#0B1221]/70 backdrop-blur border-b border-slate-800/70 sticky top-0 z-20">
          <div>
            <h2 className="text-2xl font-bold text-white">{abaAtual?.titulo}</h2>
            <p className="text-xs text-slate-400">
              {ultimaSync
                ? `Cotações B3 sincronizadas às ${ultimaSync}`
                : 'Camada de dados pronta para Firebase Firestore • Gestão unificada'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setAba('radar')}
              className="px-4 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-2 transition cursor-pointer"
            >
              <Sparkles className="w-4 h-4" /> Top Compra Hoje: {ativosAnalisados[0]?.ticker}
            </button>
            <button
              onClick={abrirModalAporteGeral}
              className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center gap-2 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Atribuir
            </button>
            <button
              onClick={encerrarSessao}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white"
            >
              <LogOut className="h-4 w-4" /> Sair
            </button>
          </div>
        </header>

        {/* Conteúdo das Abas */}
        <main className="flex-1 p-5 lg:p-8 pb-32 lg:pb-10 max-w-7xl w-full mx-auto space-y-6">
          {aba === 'inicio' && (
            <InicioTab
              dados={dados}
              gastoCasaTotal={gastoCasaTotal}
              ativosAnalisados={ativosAnalisados}
              onAbrirAba={setAba}
            />
          )}

          {aba === 'cartoes' && (
            <CartoesTab
              dados={dados}
              onZerarFaturas={zerarFaturas}
              onAbrirAcerto={() => setModalAcerto(true)}
              onSelecionarCartao={setModalCartao}
              onAtualizarDiaCartao={atualizarDiaCartao}
              onAdicionarCompraParcelada={adicionarCompraParcelada}
              onAvancarParcela={avancarParcela}
              onRemoverCompraParcelada={removerCompraParcelada}
            />
          )}

          {aba === 'doceria' && (
            <DoceriaTab
              dados={dados}
              onAbrirLancamento={() => setModalDoceria(true)}
              onRemoverMovimento={removerMovimentoDoceria}
              onRetirada={retirarProLabore}
            />
          )}

          {/* ABA 4: RENDA FUTURA + SIMULADOR */}
          {aba === 'investir' && (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-slate-900/80 border border-emerald-500/30 rounded-2xl p-6 flex flex-col justify-between">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="text-xs text-slate-400 uppercase tracking-wider">Patrimônio Total Pessoal</p>
                      <p className="text-4xl font-bold text-white mt-1">{formatBRL(patrimonioPessoal)}</p>
                    </div>
                    <button
                      onClick={abrirModalAporteGeral}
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
                          <Pie data={alocacaoData} dataKey="value" innerRadius={38} outerRadius={60} paddingAngle={3}>
                            {alocacaoData.map((entry, idx) => (
                              <Cell key={idx} fill={entry.color} />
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

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6">
                <div className="flex items-center gap-2 mb-5">
                  <Sliders className="w-5 h-5 text-emerald-400" />
                  <h3 className="text-base font-bold text-white">Simulador de Renda Futura (Poder de Compra Real)</h3>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
                  <div className="space-y-5">
                    <div className="space-y-4 text-sm">
                      <div>
                        <div className="flex justify-between mb-1.5">
                          <span className="text-slate-400">Aporte Mensal</span>
                          <span className="font-bold text-emerald-400">{formatBRL(simulacao.aporteMensal)}/mês</span>
                        </div>
                        <input
                          type="range" min="500" max="6000" step="1"
                          value={aporteSimulador} onChange={(e) => setAporteSimulador(Number(e.target.value))}
                          className="w-full accent-emerald-500 cursor-pointer"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between mb-1.5">
                          <span className="text-slate-400">Prazo de Acumulação</span>
                          <span className="font-bold text-amber-400">{simulacao.prazoAnos} anos</span>
                        </div>
                        <input
                          type="range" min="5" max="30" step="1"
                          value={prazoSimulador} onChange={(e) => setPrazoSimulador(Number(e.target.value))}
                          className="w-full accent-amber-400 cursor-pointer"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800">
                        <p className="text-[11px] text-slate-400">Patrimônio em {simulacao.prazoAnos}a</p>
                        <p className="text-lg font-bold text-emerald-400 mt-0.5">{formatBRL(simulacao.patrimonioFinal)}</p>
                        <p className="text-[11px] text-slate-500 mt-1">Juros Acumulados: {formatBRL(simulacao.jurosAcumulados)}</p>
                      </div>
                      <div className="bg-slate-950/70 rounded-xl p-3.5 border border-slate-800">
                        <p className="text-[11px] text-slate-400">Renda Vitalícia/mês</p>
                        <p className="text-lg font-bold text-amber-400 mt-0.5">{formatBRL(simulacao.rendaVitaliciaMensal)}</p>
                        <p className="text-[11px] text-slate-500 mt-1">Renda+: ~{formatBRL(simulacao.rendaMaisMensal)}</p>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-2 h-72 w-full min-w-0">
                    <SimulacaoChart data={simulacao.serieAnual} />
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">Aporte considerado</p>
                    <p className="mt-1 text-sm font-bold text-emerald-300">{formatBRL(simulacao.aporteMensal)}/mês</p>
                  </div>
                  <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">Prazo considerado</p>
                    <p className="mt-1 text-sm font-bold text-amber-300">{simulacao.prazoAnos} anos</p>
                  </div>
                  <div className="rounded-xl border border-slate-700 bg-slate-950/50 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">Total do bolso</p>
                    <p className="mt-1 text-sm font-bold text-white">{formatBRL(simulacao.totalAportado)}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">Saldo atual + aportes</p>
                  </div>
                  <div className="rounded-xl border border-sky-500/20 bg-sky-500/5 p-3">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">Juros acumulados</p>
                    <p className="mt-1 text-sm font-bold text-sky-300">{formatBRL(simulacao.jurosAcumulados)}</p>
                  </div>
                  <div className="col-span-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 sm:col-span-1">
                    <p className="text-[10px] uppercase tracking-wide text-slate-400">Patrimônio final</p>
                    <p className="mt-1 text-sm font-bold text-emerald-300">{formatBRL(simulacao.patrimonioFinal)}</p>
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
                        {tipoMeta === 'patrimonio' ? 'Patrimônio Alvo' : 'Renda Mensal Alvo'}
                      </label>
                      <input
                        id="valor-meta"
                        type="number"
                        min="0"
                        step="100"
                        value={valorMeta}
                        onChange={(event) => setValorMeta(Number(event.target.value))}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white"
                      />
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Patrimônio necessário: {formatBRL(simulacao.meta.patrimonioAlvo)}
                    </p>
                  </div>

                  <div className="flex flex-col justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                    <p className="text-xs text-slate-400">
                      Aporte mensal necessário em {simulacao.prazoAnos} anos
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
          )}

          {/* ABA 5: RADAR B3 (COTAÇÕES + COMPRA COM RECÁLCULO AUTOMÁTICO DE PM) */}
          {aba === 'radar' && (
            <>
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-emerald-400" />
                    Radar Inteligente B3 — O que vale a pena comprar hoje
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Registre suas compras direto no ativo para recalcular automaticamente o Preço Médio (PM) e o Patrimônio Total.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => { setTokenInput(brapiToken); setModalToken(true); }}
                    className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4 text-amber-400" />
                    {brapiToken ? 'Token B3 Ativo' : 'Ativar Cotações Ao Vivo (Grátis)'}
                  </button>
                  <button
                    onClick={() => atualizarCotacoesB3()}
                    disabled={carregandoB3}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${carregandoB3 ? 'animate-spin' : ''}`} />
                    {carregandoB3 ? 'Buscando B3...' : 'Atualizar Preços'}
                  </button>
                </div>
              </div>

              {erroB3 && (
                <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs rounded-xl px-4 py-3 flex justify-between items-center">
                  <span>{erroB3}</span>
                  <button onClick={() => setModalToken(true)} className="underline font-bold cursor-pointer">Configurar agora</button>
                </div>
              )}

              {/* Filtros */}
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'todos', label: 'Todos os Ativos' },
                  { id: 'fiis', label: 'Fundos Imobiliários (25%)' },
                  { id: 'acoes', label: 'Ações Perenes (15%)' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFiltroRadar(f.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      filtroRadar === f.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Cards de Ativos */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {ativosFiltrados.map((a) => (
                  <div key={a.ticker} className="bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-5 flex flex-col justify-between gap-4 transition">
                    <div>
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-lg font-bold text-white">{a.ticker}</span>
                            <span className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300">{a.setor}</span>
                          </div>
                          <div className="flex items-baseline gap-2 mt-1">
                            <span className="text-2xl font-bold text-white">{formatBRL(a.preco)}</span>
                            <span className={`text-xs font-semibold ${a.variacao >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {a.variacao >= 0 ? '+' : ''}{a.variacao.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                        <span className={`text-[10px] px-2.5 py-1 rounded-full border font-bold ${a.veredito.cor}`}>
                          {a.veredito.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 mt-4 text-center">
                        <div className="bg-slate-950/70 rounded-xl p-2 border border-slate-800/80">
                          <p className="text-[10px] text-slate-400">{a.tipo === 'fiis' ? 'P/VP' : 'Preço Teto'}</p>
                          <p className="text-xs font-bold text-white mt-0.5">
                            {a.tipo === 'fiis' && a.pvp ? a.pvp.toFixed(2) : formatBRL(a.teto)}
                          </p>
                        </div>
                        <div className="bg-slate-950/70 rounded-xl p-2 border border-slate-800/80">
                          <p className="text-[10px] text-slate-400">DY (12m)</p>
                          <p className="text-xs font-bold text-emerald-400 mt-0.5">{a.dyAnual}%</p>
                        </div>
                        <div className="bg-slate-950/70 rounded-xl p-2 border border-slate-800/80">
                          <p className="text-[10px] text-slate-400">Nota Radar</p>
                          <p className="text-xs font-bold text-amber-400 mt-0.5">{a.score}/100</p>
                        </div>
                      </div>

                      <div className="mt-3 space-y-1 text-xs text-slate-400">
                        <p>
                          Margem de segurança:{' '}
                          <span className={a.margemSeguranca >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold'}>
                            {a.margemSeguranca >= 0 ? '+' : ''}{a.margemSeguranca.toFixed(1)}%
                          </span>
                        </p>
                        {a.cotas > 0 ? (
                          <p>
                            Carteira: <span className="text-white font-medium">{a.cotas} cotas</span> • PM {formatBRL(a.pm)} ({formatBRL(a.valorPosicao)})
                            {a.abaixoDoPM && <span className="text-emerald-400 font-semibold"> • Abaixa PM!</span>}
                          </p>
                        ) : (
                          <p>Carteira: <span className="text-slate-500">Sem posição ainda</span></p>
                        )}
                        <p>
                          Aporte do mês compra: <span className="text-white font-semibold">~{a.cotasComAporte} cotas</span>
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => abrirCompraAtivo(a)}
                        className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" /> + Comprar
                      </button>
                      <a
                        href={a.linkInvestidor10}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition"
                      >
                        Investidor10 <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </main>

        {/* Menu Inferior Fixo (Celular) */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-[#0B1221]/95 backdrop-blur border-t border-slate-800 px-2 py-2 flex justify-around z-30">
          {MENU_ITENS.map((item) => {
            const Icon = item.icon;
            const ativo = aba === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setAba(item.id)}
                className={`flex flex-col items-center gap-1 px-2 py-1 rounded-xl transition ${ativo ? 'text-emerald-400' : 'text-slate-400'}`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* MODAL: REGISTRAR COMPRA NO RADAR B3 (COM RECÁLCULO DE PM) OU TESOURO */}
      {modalAporte && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4">
          <form onSubmit={confirmarAporteOuCompra} className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white">Registrar Aporte / Compra</h3>
              <button type="button" onClick={() => setModalAporte(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setModoAporte('ativo')}
                className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer transition ${modoAporte === 'ativo' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
              >
                Ativo B3 (Cotas + PM)
              </button>
              <button
                type="button"
                onClick={() => setModoAporte('tesouro')}
                className={`py-2.5 rounded-xl text-xs font-bold cursor-pointer transition ${modoAporte === 'tesouro' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}
              >
                Tesouro Renda+ (R$)
              </button>
            </div>

            {modoAporte === 'ativo' ? (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-400">Escolha o Ativo</label>
                  <select
                    value={tickerCompra}
                    onChange={(e) => {
                      const novoTicker = e.target.value;
                      setTickerCompra(novoTicker);
                      const encontrado = ativos.find((x) => x.ticker === novoTicker);
                      if (encontrado) setPrecoCompra(encontrado.preco.toFixed(2));
                    }}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-white text-sm outline-none focus:border-emerald-500"
                  >
                    {ativos.map((a) => (
                      <option key={a.ticker} value={a.ticker}>
                        {a.ticker} ({a.setor}) • Atual: {a.cotas} cotas
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-400">Qtd. de Cotas</label>
                    <input
                      type="number" min="1" step="1" required placeholder="Ex: 20"
                      value={qtdCompra} onChange={(e) => setQtdCompra(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs text-slate-400">Preço Pago (R$)</label>
                    <input
                      type="number" min="0.01" step="0.01" required placeholder="Ex: 7.95"
                      value={precoCompra} onChange={(e) => setPrecoCompra(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                </div>

                {previaCompra && (
                  <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-300">Total desta compra:</span>
                      <span className="font-bold text-white">{formatBRL(previaCompra.totalCompra)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-300">Nova posição:</span>
                      <span className="font-bold text-emerald-400">{previaCompra.novasCotas} cotas</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-300">Novo Preço Médio (PM):</span>
                      <span className="font-bold text-amber-400">{formatBRL(previaCompra.novoPM)}</span>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-slate-400">Informe o valor aplicado no Tesouro Renda+ ou IPCA+ para somar ao seu Patrimônio Total:</p>
                <input
                  type="number" step="0.01" required placeholder="Valor aplicado (ex: 1275.00)"
                  value={valorInput} onChange={(e) => setValorInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold flex items-center justify-center gap-2 cursor-pointer">
              <CheckCircle2 className="w-4 h-4" /> Confirmar e Atualizar Carteira
            </button>
          </form>
        </div>
      )}

      {/* MODAL: TOKEN BRAPI.DEV */}
      {modalToken && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <form onSubmit={salvarTokenBrapi} className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white">Conectar Cotações Ao Vivo da B3</h3>
              <button type="button" onClick={() => setModalToken(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <ol className="text-xs text-slate-300 space-y-1.5 list-decimal list-inside">
              <li>Acesse <a href="https://brapi.dev/dashboard" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline font-semibold">brapi.dev/dashboard</a> e crie sua conta gratuita.</li>
              <li>Copie o seu <strong>Token da API</strong>.</li>
              <li>Cole aqui — o app busca o preço real do dia toda vez que abrir.</li>
            </ol>
            <input
              type="text" placeholder="Cole seu token da Brapi aqui..."
              value={tokenInput} onChange={(e) => setTokenInput(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white text-sm outline-none focus:border-emerald-500"
            />
            <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer">
              Salvar e Sincronizar B3 Agora
            </button>
          </form>
        </div>
      )}

      {/* MODAL: LANÇAR NO CARTÃO */}
      {modalCartao && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <form onSubmit={lancarGastoCartao} className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white">Lançar em {modalCartao.nome}</h3>
              <button type="button" onClick={() => setModalCartao(null)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <input
              type="number" step="0.01" required placeholder="Valor (ex: 150.00)"
              value={valorInput} onChange={(e) => setValorInput(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
            />
            <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer">
              Adicionar Gasto
            </button>
          </form>
        </div>
      )}

      {/* MODAL: ACERTO INTERNO JM DOCINHOS */}
      {modalAcerto && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <form onSubmit={fazerAcertoDoceria} className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white">Acerto Interno JM Docinhos</h3>
              <button type="button" onClick={() => setModalAcerto(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <p className="text-xs text-slate-400">Abate o gasto do cartão escolhido usando o saldo do cofrinho da JM Docinhos:</p>
            <select
              value={cartaoOrigemAcerto} onChange={(e) => setCartaoOrigemAcerto(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-3 text-white text-sm"
            >
              {dados.cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome} ({c.tag})</option>)}
            </select>
            <input
              type="number" step="0.01" required placeholder="Valor do reembolso (R$)"
              value={valorInput} onChange={(e) => setValorInput(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
            />
            <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer">
              Confirmar Acerto
            </button>
          </form>
        </div>
      )}

      {/* MODAL: CAIXA JM DOCINHOS */}
      {modalDoceria && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <form onSubmit={lancarMovimentoDoceria} className="w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-white">Caixa JM Docinhos</h3>
              <button type="button" onClick={() => setModalDoceria(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setTipoDoceria('entrada')} className={`py-2.5 rounded-xl text-sm font-bold cursor-pointer ${tipoDoceria === 'entrada' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-300'}`}>+ Entrada</button>
              <button type="button" onClick={() => setTipoDoceria('saida')} className={`py-2.5 rounded-xl text-sm font-bold cursor-pointer ${tipoDoceria === 'saida' ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-300'}`}>- Insumo/Saída</button>
            </div>
            <input
              type="text" placeholder="Descrição (ex: Encomenda Festa)"
              value={descInput} onChange={(e) => setDescInput(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
            />
            <input
              type="number" step="0.01" required placeholder="Valor (R$)"
              value={valorInput} onChange={(e) => setValorInput(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white outline-none focus:border-emerald-500"
            />
            <button type="submit" className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer">
              Salvar no Cofrinho
            </button>
          </form>
        </div>
      )}
    </div>
  );
}