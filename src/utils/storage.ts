import { ConduceDocument, MaterialCatalogItem, SavedConduce } from '../types/conduce';
import { DEFAULT_CATALOG } from '../data/defaultCatalog';

const KEYS = {
  CATALOG: 'ism_conduces_catalog_v1',
  CORRELATIVE: 'ism_conduces_correlative_v1',
  CURRENT_DOC: 'ism_conduces_current_v1',
  HISTORY: 'ism_conduces_history_v1',
  CUSTOM_LOGO: 'ism_conduces_logo_v1',
};

export function getFormattedDate(date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function getFormattedTime(date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mi = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mi}:${ss}`;
}

export function formatConduceNumber(seq: number): string {
  return `COND-${String(Math.max(1, Math.floor(seq))).padStart(4, '0')}`;
}

export function extractCorrelativeNumber(code: string): number | null {
  const match = code.match(/(\d+)$/);
  if (!match) return null;
  const parsed = parseInt(match[1], 10);
  return Number.isNaN(parsed) ? null : parsed;
}

export function loadCorrelative(): number {
  try {
    const raw = localStorage.getItem(KEYS.CORRELATIVE);
    if (!raw) return 1;
    const parsed = parseInt(raw, 10);
    return Number.isNaN(parsed) || parsed < 1 ? 1 : parsed;
  } catch {
    return 1;
  }
}

export function saveCorrelative(seq: number): void {
  try {
    localStorage.setItem(KEYS.CORRELATIVE, String(Math.max(1, Math.floor(seq))));
  } catch {
    // Ignore storage quota errors
  }
}

export function createBlankConduce(seq?: number): ConduceDocument {
  const correlative = seq ?? loadCorrelative();
  const now = new Date();
  return {
    number: formatConduceNumber(correlative),
    date: getFormattedDate(now),
    time: getFormattedTime(now),
    destination: '',
    recipient: '',
    condition: 'ENTREGA',
    dispatcher: '',
    authorizer: '',
    notes: '',
    items: [],
  };
}

export function loadCatalog(): MaterialCatalogItem[] {
  try {
    const raw = localStorage.getItem(KEYS.CATALOG);
    if (!raw) {
      localStorage.setItem(KEYS.CATALOG, JSON.stringify(DEFAULT_CATALOG));
      return DEFAULT_CATALOG;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
    return DEFAULT_CATALOG;
  } catch {
    return DEFAULT_CATALOG;
  }
}

export function saveCatalog(items: MaterialCatalogItem[]): void {
  try {
    localStorage.setItem(KEYS.CATALOG, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

export function loadCurrentDoc(): ConduceDocument {
  try {
    const raw = localStorage.getItem(KEYS.CURRENT_DOC);
    if (!raw) return createBlankConduce();
    const parsed = JSON.parse(raw) as Partial<ConduceDocument>;
    if (parsed && typeof parsed.number === 'string' && Array.isArray(parsed.items)) {
      return {
        ...createBlankConduce(),
        ...parsed,
        condition: parsed.condition || 'ENTREGA',
      };
    }
    return createBlankConduce();
  } catch {
    return createBlankConduce();
  }
}

export function saveCurrentDoc(doc: ConduceDocument): void {
  try {
    localStorage.setItem(KEYS.CURRENT_DOC, JSON.stringify(doc));
  } catch {
    // Ignore storage errors
  }
}

export function loadHistory(): SavedConduce[] {
  try {
    const raw = localStorage.getItem(KEYS.HISTORY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(history: SavedConduce[]): void {
  try {
    localStorage.setItem(KEYS.HISTORY, JSON.stringify(history.slice(0, 100)));
  } catch {
    // Ignore storage errors
  }
}

export function loadCustomLogo(): string | null {
  try {
    return localStorage.getItem(KEYS.CUSTOM_LOGO);
  } catch {
    return null;
  }
}

export function saveCustomLogo(dataUrl: string | null): void {
  try {
    if (dataUrl) {
      localStorage.setItem(KEYS.CUSTOM_LOGO, dataUrl);
    } else {
      localStorage.removeItem(KEYS.CUSTOM_LOGO);
    }
  } catch {
    // Ignore storage errors
  }
}
