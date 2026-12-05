export interface MaterialCatalogItem {
  id: string;
  code: string;
  name: string; // Always stored in UPPERCASE
  defaultUnit: string; // Always stored in UPPERCASE (UNIDAD, PAQUETE, CAJA, ROLLO, KIT, etc.)
  aliases: string[];
}

export interface ConduceItem {
  id: string;
  code: string;
  description: string; // Always UPPERCASE
  quantity: number;
  unit: string; // Always UPPERCASE
}

export interface ConduceDocument {
  number: string; // e.g. COND-0001
  date: string; // DD/MM/AAAA
  time: string; // HH:MM:SS
  destination: string;
  recipient: string;
  condition: string; // ENTREGA | DONACIÓN
  dispatcher: string;
  authorizer: string;
  notes: string;
  items: ConduceItem[];
}

export interface SavedConduce extends ConduceDocument {
  id: string;
  savedAt: string;
  printed?: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  badges?: string[];
  tone?: 'default' | 'success' | 'warning';
}

export interface ParseResult {
  updatedDoc: ConduceDocument;
  reply: string;
  badges: string[];
  tone: 'default' | 'success' | 'warning';
  triggerPrint: boolean;
  triggerNewConduce: boolean;
  didMutate: boolean;
}
