// Cotações ao vivo da Brapi.dev + token e filtro do Radar (movidos de App.jsx sem mudar lógica).
import { useEffect, useRef, useState } from 'react';
import {
  automaticaBloqueadaPorCota,
  formatarUsoBrapi,
  lerUsoBrapi,
  marcarBuscaAutomatica,
  podeBuscarAutomaticamente,
  registrarUsoBrapi,
  usoTotalBrapi,
} from '../../utils/brapiCota';
import { aplicarCotacoesNavegador, todosAtualizadosHojePeloJob } from './motor/precos';

// v3 (Fase 4): o cache passou a guardar só as consultas que deram certo (carimbadas como 'navegador').
const prefixoCache = 'brapi_cotacoes_map_v3_';

export default function useBrapi({ ativos, setAtivos, hoje, hidratado, usoJob = 0 }) {
  // Radar B3 & API Brapi
  const [brapiToken, setBrapiToken] = useState(() => localStorage.getItem('brapi_token_v1') || '');
  const atualizarCotacoesB3Ref = useRef(null);
  const brapiTokenAtualRef = useRef(brapiToken);
  const brapiRequestInFlightRef = useRef(false);
  const brapiAutoFetchRef = useRef(false);
  const [filtroRadar, setFiltroRadar] = useState('todos');
  const [carregandoB3, setCarregandoB3] = useState(false);
  const [ultimaSync, setUltimaSync] = useState(null);
  const [erroB3, setErroB3] = useState('');
  const [modalToken, setModalToken] = useState(false);
  const [tokenInput, setTokenInput] = useState('');

  // Busca cotações ao vivo na Brapi.dev
  // automatica = true: chamada ao abrir o app (no máximo 1x/dia e desligada a partir de 900 req/mês).
  const atualizarCotacoesB3 = async (tokenUsar = brapiToken, forcar = false, automatica = false) => {
    if (!tokenUsar) {
      setErroB3('Cole seu token gratuito da Brapi.dev para puxar preços ao vivo da B3.');
      return;
    }
    if (brapiRequestInFlightRef.current) return;
    // Fase 4: o job já gravou o fechamento de hoje em todos os ativos da B3 -> a automática não roda hoje.
    if (automatica && todosAtualizadosHojePeloJob(ativos, hoje)) return;
    const cacheKey = `${prefixoCache}${tokenUsar}`;
    try {
      const cache = JSON.parse(localStorage.getItem(cacheKey) || 'null');
      if (!forcar && cache && cache.precos && Number.isFinite(Number(cache.timestamp)) && Date.now() - Number(cache.timestamp) < 30 * 60 * 1000) {
        setAtivos((atuais) => aplicarCotacoesNavegador(atuais, cache.precos, new Date(Number(cache.timestamp)).toISOString()));
        setUltimaSync(cache.horario || new Date(Number(cache.timestamp)).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
        setErroB3('');
        return;
      }
    } catch {
      // Cache indisponível: usa os preços já salvos.
    }
    const mesUso = hoje.slice(0, 7);
    if (automatica) {
      if (!podeBuscarAutomaticamente(hoje, undefined, usoJob)) {
        const total = usoTotalBrapi(lerUsoBrapi(mesUso), usoJob);
        if (automaticaBloqueadaPorCota(total)) {
          setErroB3(`Uso da Brapi este mês: ${formatarUsoBrapi(total)}. A busca automática foi desligada para não estourar a cota — use o botão de atualizar.`);
        }
        return;
      }
      marcarBuscaAutomatica(hoje);
    }
    brapiRequestInFlightRef.current = true;
    setCarregandoB3(true);
    setErroB3('');
    try {
      const precos = {};
      let consultados = 0;
      for (const ativo of ativos) {
        if (consultados > 0) await new Promise((resolve) => window.setTimeout(resolve, 350));
        consultados += 1;
        const atualizado = await (async () => {
          try {
            registrarUsoBrapi(mesUso);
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
        })();
        // Só a consulta que deu certo entra (e ganha precoAtualizadoEm + fontePreco 'navegador').
        if (atualizado !== ativo) precos[ativo.ticker] = { preco: atualizado.preco, variacao: atualizado.variacao };
      }
      const horario = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const agoraISO = new Date().toISOString();
      setAtivos((atuais) => aplicarCotacoesNavegador(atuais, precos, agoraISO));
      setUltimaSync(horario);
      try {
        localStorage.setItem(cacheKey, JSON.stringify({ precos, timestamp: Date.now(), horario }));
      } catch {
        // Persistência do cache é opcional.
      }
    } catch {
      setErroB3('Não foi possível conectar na API agora. Verifique seu token ou internet.');
    } finally {
      brapiRequestInFlightRef.current = false;
      setCarregandoB3(false);
    }
  };

  useEffect(() => {
    atualizarCotacoesB3Ref.current = atualizarCotacoesB3;
    brapiTokenAtualRef.current = brapiToken;
  });

  useEffect(() => {
    if (!hidratado || !brapiTokenAtualRef.current) return undefined;
    if (brapiAutoFetchRef.current) return undefined;
    brapiAutoFetchRef.current = true;
    let ativo = true;
    const timer = window.setTimeout(() => {
      if (ativo) atualizarCotacoesB3Ref.current(brapiTokenAtualRef.current, false, true);
    }, 0);
    return () => {
      ativo = false;
      window.clearTimeout(timer);
    };
  }, [hidratado]);

  const salvarTokenBrapi = (e) => {
    e.preventDefault();
    const limpo = tokenInput.trim();
    localStorage.setItem('brapi_token_v1', limpo);
    setBrapiToken(limpo);
    setModalToken(false);
    if (limpo) atualizarCotacoesB3(limpo);
  };

  return {
    brapiToken,
    filtroRadar,
    setFiltroRadar,
    carregandoB3,
    ultimaSync,
    erroB3,
    modalToken,
    setModalToken,
    tokenInput,
    setTokenInput,
    atualizarCotacoesB3,
    salvarTokenBrapi,
  };
}
