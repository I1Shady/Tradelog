export interface ChecklistItem {
  id: string;
  label: string;
  weight: number;
}

export interface Trade {
  id: number;
  date: string;
  symbol: string;
  exchange: string | null;
  timeframe: string | null;
  side: 'LONG' | 'SHORT';
  entryPrice: number | null;
  leverage: number | null;
  riskPercent: number | null;
  orderType: string | null;
  entryScreenshot?: string | null;
  mentalState: string | null;
  strategy: string | null;
  mistakes: string | null;
  checkItems: Record<string, boolean> | null;
  notes?: string | null;
  stopLoss: number | null;
  takeProfit: number | null;
  exitScreenshot?: string | null;
  positionToAcc: number | null;
  pnl: number | null;
  status: 'closed' | 'open';
  exitType?: string | null;
  customFields?: Record<string, string>;
}

export interface CustomTradeColumn {
  id: string;
  label: string;
}

export interface TradeColumnSettings {
  hidden: string[];
  custom: CustomTradeColumn[];
}

export const DEFAULT_TRADE_COLUMN_SETTINGS: TradeColumnSettings = { hidden: [], custom: [] };
