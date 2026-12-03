// Modal "Registrar Aporte / Compra" (ativo B3 com recálculo de PM ou Tesouro) — movido de App.jsx sem mudar lógica.
// `valorInput` é compartilhado com o modal Caixa JM Docinhos, como era no App.
import { useMemo, useState } from 'react';
import { arredondarBRL } from '../../utils/simulacao';

export default function useModalAporte({ ativos, setAtivos, setDados, valorInput, setValorInput, adicionarExtratoRenda }) {
  const [modalAporte, setModalAporte] = useState(false);
  // Formulário do Modal de Aporte / Compra no Radar B3
  const [modoAporte, setModoAporte] = useState('ativo'); // 'ativo' | 'tesouro'
  const [tickerCompra, setTickerCompra] = useState('VGIR11');
  const [qtdCompra, setQtdCompra] = useState('');
  const [precoCompra, setPrecoCompra] = useState('');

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

  const confirmarAporteOuCompra = (e) => {
    e.preventDefault();
    if (modoAporte === 'ativo') {
      const qtd = parseInt(qtdCompra, 10);
      const preco = parseFloat(String(precoCompra).replace(',', '.'));
      if (!qtd || qtd <= 0 || !preco || preco <= 0) return;

      setAtivos((prev) =>
        prev.map((a) => {
          if (a.ticker !== tickerCompra) return a;
          const novasCotas = arredondarBRL(a.cotas + qtd);
          const novoPM = (a.cotas * a.pm + qtd * preco) / novasCotas;
          return {
            ...a,
            cotas: novasCotas,
            pm: arredondarBRL(novoPM),
          };
        })
      );
      adicionarExtratoRenda({ tipo: 'aporte', origem: `Compra ${tickerCompra}`, valor: arredondarBRL(qtd * preco), observacao: `${qtd} cota(s) a R$ ${arredondarBRL(preco).toFixed(2)}` });
      setQtdCompra('');
      setModalAporte(false);
    } else {
      const v = parseFloat(valorInput.replace(',', '.'));
      if (!v || v <= 0) return;
      setDados((prev) => ({
        ...prev,
        tesouroSaldo: arredondarBRL((Number(prev.tesouroSaldo) || 0) + v),
      }));
      adicionarExtratoRenda({ tipo: 'aporte', origem: 'Tesouro / Reserva de Oportunidade', valor: arredondarBRL(v) });
      setValorInput('');
      setModalAporte(false);
    }
  };

  return {
    modalAporte,
    setModalAporte,
    modoAporte,
    setModoAporte,
    tickerCompra,
    setTickerCompra,
    qtdCompra,
    setQtdCompra,
    precoCompra,
    setPrecoCompra,
    abrirCompraAtivo,
    abrirModalAporteGeral,
    previaCompra,
    confirmarAporteOuCompra,
  };
}
