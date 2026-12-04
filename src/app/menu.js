// Itens do menu (abas) — movido de App.jsx sem mudar valores.
import { Home, Activity, CreditCard, Store, TrendingUp, Sparkles } from 'lucide-react';

export const MENU_ITENS = [
  { id: 'inicio', label: 'Início', titulo: 'Visão Geral', icon: Home },
  { id: 'painel', label: 'Como estou', labelCurto: 'Painel', titulo: 'Como estou', icon: Activity },
  { id: 'cartoes', label: 'Cartões', titulo: 'Meus 4 Cartões', icon: CreditCard },
  { id: 'doceria', label: 'Doceria', titulo: 'JM Docinhos & Obra', icon: Store },
  { id: 'investir', label: 'Investir', titulo: 'Renda Futura e Simulador', icon: TrendingUp },
  { id: 'radar', label: 'Radar B3', titulo: 'Radar de Oportunidades (B3)', icon: Sparkles },
];
