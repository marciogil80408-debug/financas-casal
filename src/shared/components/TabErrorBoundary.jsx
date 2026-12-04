// Moldura de erro das abas (movida de App.jsx).
// Erro de chunk dinâmico (deploy novo apagou o arquivo antigo): 'Recarregar aba' recarrega a página,
// porque só limpar o estado repetiria o fetch do arquivo inexistente.
import { Component } from 'react';
import { ehErroDeChunk } from '../erroDeChunk';

export default class TabErrorBoundary extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error) { console.error('Falha ao carregar aba.', error); }
  recarregar = () => {
    if (ehErroDeChunk(this.state.error)) window.location.reload();
    else this.setState({ error: null });
  };
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="rounded-2xl border border-rose-500/30 bg-slate-900 p-8 text-center"><p className="text-sm font-bold text-rose-300">Não foi possível carregar esta aba.</p><p className="mt-2 text-xs text-slate-400">{this.state.error?.message || 'Erro inesperado.'}</p><button type="button" onClick={this.recarregar} className="mt-5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950">Recarregar aba</button></div>;
  }
}
