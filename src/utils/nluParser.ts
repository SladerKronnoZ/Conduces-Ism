import { ConduceDocument, ConduceItem, MaterialCatalogItem, ParseResult } from '../types/conduce';
import { COMMON_DESTINATIONS } from '../data/defaultCatalog';
import { getFormattedDate, getFormattedTime, formatConduceNumber } from './storage';

export function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const UNIT_MAP: Record<string, string> = {
  unidad: 'UNIDAD',
  unidades: 'UNIDAD',
  ud: 'UNIDAD',
  uds: 'UNIDAD',
  und: 'UNIDAD',
  unds: 'UNIDAD',
  u: 'UNIDAD',
  pieza: 'UNIDAD',
  piezas: 'UNIDAD',
  pza: 'UNIDAD',
  pzas: 'UNIDAD',
  paquete: 'PAQUETE',
  paquetes: 'PAQUETE',
  pqt: 'PAQUETE',
  pqts: 'PAQUETE',
  paq: 'PAQUETE',
  caja: 'CAJA',
  cajas: 'CAJA',
  cj: 'CAJA',
  cjs: 'CAJA',
  rollo: 'ROLLO',
  rollos: 'ROLLO',
  kit: 'KIT',
  kits: 'KIT',
  juego: 'JUEGO',
  juegos: 'JUEGO',
  par: 'PAR',
  pares: 'PAR',
  docena: 'DOCENA',
  docenas: 'DOCENA',
  bolsa: 'BOLSA',
  bolsas: 'BOLSA',
  funda: 'BOLSA',
  fundas: 'BOLSA',
  bulto: 'BULTO',
  bultos: 'BULTO',
  paleta: 'PALETA',
  paletas: 'PALETA',
  pallet: 'PALETA',
  pallets: 'PALETA',
  metro: 'METRO',
  metros: 'METRO',
  litro: 'LITRO',
  litros: 'LITRO',
  galon: 'GALÓN',
  galones: 'GALÓN',
};

const SPANISH_NUMBERS: Record<string, number> = {
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiuno: 21,
  veintiun: 21,
  veintiuna: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  doscientas: 200,
  trescientos: 300,
  trescientas: 300,
  cuatrocientos: 400,
  quinientos: 500,
  mil: 1000,
};

function convertSpokenNumbers(input: string): string {
  // Handle compound tens like "treinta y cinco"
  let out = input.replace(
    /\b(treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)\s+y\s+(uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\b/gi,
    (_, tens: string, ones: string) => {
      const t = SPANISH_NUMBERS[normalizeText(tens)] ?? 0;
      const o = SPANISH_NUMBERS[normalizeText(ones)] ?? 0;
      return String(t + o);
    }
  );

  // Convert standalone number words unless followed by non-quantity nouns like "conduce", "nuevo", "vez"
  const keys = Object.keys(SPANISH_NUMBERS)
    .sort((a, b) => b.length - a.length)
    .join('|');
  const wordRegex = new RegExp(
    `\\b(${keys})\\b(?!\\s+(?:conduce|nuevo|nueva|vez|veces|fila|item|ítem|destino|sucursal))`,
    'gi'
  );

  out = out.replace(wordRegex, (match) => {
    const val = SPANISH_NUMBERS[normalizeText(match)];
    return val !== undefined ? String(val) : match;
  });

  // Special case: "un <unit/material>" right after an add verb or separator
  out = out.replace(
    /(\b(?:agrega|anade|añade|pon|incluye|mete|y|,)\s+)un\b(?!\s+(?:conduce|nuevo|destino|item|ítem))/gi,
    '$11'
  );

  return out;
}

function titleCaseName(raw: string): string {
  return raw
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return '';
      const lower = word.toLowerCase();
      if (['de', 'del', 'la', 'las', 'los', 'y'].includes(lower)) return lower;
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    })
    .join(' ')
    .replace(/^[a-z]/, (c) => c.toUpperCase());
}

const STOPWORDS = new Set([
  'de', 'del', 'la', 'las', 'el', 'los', 'un', 'una', 'unos', 'unas', 'en', 'con', 'para', 'por', 'a', 'y', 'o',
]);

function significantTokens(text: string): string[] {
  return normalizeText(text)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

function singularizeToken(t: string): string {
  if (t.length > 4 && t.endsWith('es')) return t.slice(0, -2);
  if (t.length > 3 && t.endsWith('s')) return t.slice(0, -1);
  return t;
}

export function findCatalogMatch(
  query: string,
  catalog: MaterialCatalogItem[]
): MaterialCatalogItem | null {
  const normQuery = normalizeText(query).replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normQuery) return null;

  // 1. Exact match on name or alias
  for (const item of catalog) {
    const normName = normalizeText(item.name);
    if (normName === normQuery) return item;
    for (const alias of item.aliases) {
      if (normalizeText(alias) === normQuery) return item;
    }
  }

  // 2. Token overlap scoring — only standardize when EVERY significant word dictated
  // by the user matches the catalog item (prevents overwriting new custom materials
  // like "AFICHES DE NAVIDAD" or "SILLA EJECUTIVA" with an unrelated catalog item)
  const qTokens = significantTokens(normQuery);
  if (qTokens.length === 0) return null;
  const qStems = qTokens.map(singularizeToken);

  let bestItem: MaterialCatalogItem | null = null;
  let bestScore = 0;

  for (const item of catalog) {
    const candidates = [item.name, ...item.aliases];
    for (const cand of candidates) {
      const cNorm = normalizeText(cand);
      if (!cNorm) continue;

      const cTokens = significantTokens(cNorm);
      if (cTokens.length === 0) continue;
      const cStems = cTokens.map(singularizeToken);

      let matchedQueryTokens = 0;
      for (const qs of qStems) {
        if (
          cStems.some(
            (cs) =>
              cs === qs ||
              (qs.length >= 4 && cs.startsWith(qs)) ||
              (cs.length >= 4 && qs.startsWith(cs))
          )
        ) {
          matchedQueryTokens++;
        }
      }

      // If the user included extra specific words not present in this candidate,
      // treat it as a distinct/new material rather than forcing a catalog match
      if (matchedQueryTokens < qStems.length) continue;

      let matchedCandTokens = 0;
      for (const cs of cStems) {
        if (
          qStems.some(
            (qs) =>
              cs === qs ||
              (qs.length >= 4 && cs.startsWith(qs)) ||
              (cs.length >= 4 && qs.startsWith(cs))
          )
        ) {
          matchedCandTokens++;
        }
      }

      const recall = matchedCandTokens / cStems.length;
      let score = 0.65 + recall * 0.35;

      if (normalizeText(item.name).includes(normQuery)) {
        score += 0.1;
      }

      if (score > bestScore) {
        bestScore = score;
        bestItem = item;
      }
    }
  }

  return bestScore >= 0.72 ? bestItem : null;
}

function findExistingItemIndex(
  query: string,
  items: ConduceItem[],
  catalog: MaterialCatalogItem[]
): number {
  if (items.length === 0) return -1;

  // Check if user referred to catalog alias that resolves to an existing item
  const catMatch = findCatalogMatch(query, catalog);
  if (catMatch) {
    const exactByCatalog = items.findIndex(
      (it) => normalizeText(it.description) === normalizeText(catMatch.name)
    );
    if (exactByCatalog !== -1) return exactByCatalog;
  }

  const qTokens = significantTokens(query).map(singularizeToken);
  if (qTokens.length === 0) return -1;

  let bestIdx = -1;
  let bestScore = 0;

  items.forEach((it, idx) => {
    const iTokens = significantTokens(it.description).map(singularizeToken);
    if (iTokens.length === 0) return;

    let matches = 0;
    for (const qt of qTokens) {
      if (iTokens.some((itok) => itok === qt || (qt.length >= 4 && itok.includes(qt)) || (itok.length >= 4 && qt.includes(itok)))) {
        matches++;
      }
    }

    const score = matches / qTokens.length;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });

  return bestScore >= 0.5 ? bestIdx : -1;
}

function cleanMaterialName(raw: string): string {
  return raw
    .replace(/^(?:de\s+|del\s+|la\s+|las\s+|el\s+|los\s+)/i, '')
    .replace(/[.,;!?]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseSingleItemSegment(
  segment: string,
  catalog: MaterialCatalogItem[],
  allowImplicitQty = false
): { quantity: number; unit: string; description: string; code: string; matchedCatalog: boolean } | null {
  let text = segment.trim();
  if (!text) return null;

  // Detect and strip leading action verbs (e.g., "agrega ...", "añade ...", "pon ...")
  const leadingVerbRegex =
    /^(?:y\s+|e\s+|tambi[eé]n\s+|adem[aá]s\s+)?(?:agrega|agregar|agr[eé]game|agregame|a[nñ]ade|a[nñ]adir|a[nñ][aá]deme|pon|poner|ponme|incluye|incluir|mete|meter|suma|sumar|carga|cargar|lleva|llevar|con)\s+/i;
  const hadAddVerb = leadingVerbRegex.test(text);
  text = text.replace(leadingVerbRegex, '').trim();

  // Handle "un <material>" at the start of a segment
  text = text.replace(/^un\s+(?!(?:conduce|nuevo|destino|sucursal)\b)/i, '1 ');

  // Strip "más" at end ("5 afiches más")
  text = text.replace(/\s+m[aá]s$/i, '').trim();

  // Pattern: <qty> [unit] [de] <material> OR (when an add verb was used) <material> with default qty = 1
  let quantity = 1;
  let rest = text;
  const qtyMatch = text.match(/^(\d+(?:[.,]\d+)?)\s+(.+)$/);

  if (qtyMatch) {
    quantity = parseFloat(qtyMatch[1].replace(',', '.'));
    if (Number.isNaN(quantity) || quantity <= 0) return null;
    rest = qtyMatch[2].trim();
  } else if (!hadAddVerb && !allowImplicitQty) {
    return null;
  }

  // Check if first word is a unit
  let explicitUnit: string | null = null;
  const words = rest.split(/\s+/);
  if (words.length >= 2) {
    const firstNorm = normalizeText(words[0]).replace(/[.,]/g, '');
    if (UNIT_MAP[firstNorm]) {
      explicitUnit = UNIT_MAP[firstNorm];
      rest = words.slice(1).join(' ');
      rest = rest.replace(/^de\s+/i, '').trim();
    }
  }

  const cleanedName = cleanMaterialName(rest);
  if (!cleanedName || cleanedName.length < 2) return null;

  // Ignore false captures that look like metadata clauses
  const normCleaned = normalizeText(cleanedName);
  if (/^(?:imprimir|imprime|conduce|destino|retira|sucursal|condicion|entrega|donacion)$/.test(normCleaned)) {
    return null;
  }

  const catalogHit = findCatalogMatch(cleanedName, catalog);
  if (catalogHit) {
    return {
      quantity,
      unit: explicitUnit ?? catalogHit.defaultUnit,
      description: catalogHit.name.toUpperCase(),
      code: catalogHit.code,
      matchedCatalog: true,
    };
  }

  return {
    quantity,
    unit: explicitUnit ?? 'UNIDAD',
    description: cleanedName.toUpperCase(),
    code: '',
    matchedCatalog: false,
  };
}

function makeItemId(): string {
  return `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function processAssistantCommand(
  rawInput: string,
  currentDoc: ConduceDocument,
  catalog: MaterialCatalogItem[]
): ParseResult {
  const trimmed = rawInput.trim();
  const norm = normalizeText(trimmed);

  // Clone document for immutable updates
  const doc: ConduceDocument = {
    ...currentDoc,
    items: currentDoc.items.map((it) => ({ ...it })),
  };

  const badges: string[] = [];
  const summaryParts: string[] = [];
  let triggerPrint = false;
  let triggerNewConduce = false;
  let didMutate = false;

  if (!trimmed) {
    return {
      updatedDoc: currentDoc,
      reply: 'Escribe o dicta una instrucción para actualizar el conduce.',
      badges: [],
      tone: 'default',
      triggerPrint: false,
      triggerNewConduce: false,
      didMutate: false,
    };
  }

  // 1. Help command
  if (/^(?:ayuda|help|comandos|que puedes hacer|como funciona|\?)$/.test(norm)) {
    return {
      updatedDoc: currentDoc,
      reply:
        'Puedes escribir o dictar órdenes naturales como:\n' +
        '• "Crea un conduce para el destino Sur, retira Jeison, agrega 12 unidades de islas de exhibición y 50 afiches KR precio"\n' +
        '• "Cambia la cantidad de islas a 15"\n' +
        '• "Quita los afiches" o "Borra la fila 1"\n' +
        '• "Destino Norte, retira María Gómez"\n' +
        '• "Imprimir conduce" o "Nuevo conduce"',
      badges: ['Guía rápida'],
      tone: 'default',
      triggerPrint: false,
      triggerNewConduce: false,
      didMutate: false,
    };
  }

  // 2. Check for pure "New / Clean conduce" command
  const isPureNew =
    /^(?:nuevo\s+conduce|crear\s+nuevo\s+conduce|limpiar\s+conduce|limpia\s+(?:el\s+)?conduce|limpiar\s+todo|limpiar|empezar\s+de\s+(?:cero|nuevo)|siguiente\s+conduce|reiniciar(?:\s+conduce)?|borrar\s+todo)$/.test(
      norm
    );

  if (isPureNew) {
    return {
      updatedDoc: currentDoc,
      reply: 'Listo. Guardé el conduce anterior (si tenía datos) e inicié un conduce nuevo con el siguiente correlativo.',
      badges: ['Nuevo conduce'],
      tone: 'success',
      triggerPrint: false,
      triggerNewConduce: true,
      didMutate: true,
    };
  }

  // 3. Clear only items table
  if (/^(?:limpiar\s+tabla|vaciar\s+tabla|limpiar\s+materiales|quitar\s+todos\s+los\s+materiales|borrar\s+materiales|quitar\s+todo)$/.test(norm)) {
    const count = doc.items.length;
    doc.items = [];
    doc.time = getFormattedTime();
    return {
      updatedDoc: doc,
      reply: count > 0
        ? `Se eliminaron los ${count} materiales de la tabla. Los datos de cabecera se mantuvieron intactos.`
        : 'La tabla de materiales ya estaba vacía.',
      badges: ['Tabla limpiada'],
      tone: 'success',
      triggerPrint: false,
      triggerNewConduce: false,
      didMutate: count > 0,
    };
  }

  // 4. Detect print intent (standalone OR combined with other instructions)
  const printClauseRegex =
    /(?:^|\b(?:y\s+|e\s+|luego\s+|despu[eé]s\s+|ahora\s+)?)(?:(?:quiero|puedes|podr[ií]as|necesito|favor\s+de|por\s+favor)\s+)?(?:m[aá]nda(?:lo|me|r)?\s+a\s+imprimir|env[ií]a(?:lo|me|r)?\s+a\s+imprimir|pon(?:lo)?\s+a\s+imprimir|sacar\s+(?:una\s+)?(?:impresi[oó]n|copia)|impr[ií]me(?:lo|me)?|imprimir|print)(?:\s+(?:el\s+|este\s+|la\s+|esta\s+)?(?:conduce|documento|hoja|formulario|esto))?(?:\s+(?:ahora|ya|por\s+favor|porfa))*\s*[.!?]*$/i;

  const standalonePrintRegex =
    /^(?:(?:por\s+favor|porfa|oye|asistente)\s*,?\s*)?(?:(?:quiero|puedes|podr[ií]as|necesito|vamos\s+a|favor\s+de)\s+)?(?:m[aá]nda(?:lo|me|r)?\s+a\s+imprimir|env[ií]a(?:lo|me|r)?\s+a\s+imprimir|pon(?:lo)?\s+a\s+imprimir|sacar\s+(?:una\s+)?(?:impresi[oó]n|copia)|impr[ií]me(?:lo|me)?|imprimir|print)(?:\s+(?:el\s+|este\s+|la\s+|esta\s+)?(?:conduce|documento|hoja|formulario|esto))?(?:\s+(?:ahora|ya|por\s+favor|porfa))*\s*[.!?]*$/i;

  let workingText = trimmed;
  if (standalonePrintRegex.test(workingText)) {
    triggerPrint = true;
    workingText = '';
    badges.push('Imprimir');
  } else if (printClauseRegex.test(workingText)) {
    triggerPrint = true;
    workingText = workingText.replace(printClauseRegex, '').replace(/[,\s;]+$/, '').trim();
    badges.push('Imprimir');
  }

  // If it was ONLY a print command
  if (triggerPrint && !workingText) {
    return {
      updatedDoc: doc,
      reply: `Abriendo el diálogo de impresión del sistema para el conduce **${doc.number}**.`,
      badges: ['Imprimiendo'],
      tone: 'success',
      triggerPrint: true,
      triggerNewConduce: false,
      didMutate: false,
    };
  }

  // Convert spoken Spanish numbers to digits for easier parsing
  let parseText = convertSpokenNumbers(workingText);

  // 5. Extract Conduce Number if explicitly modified
  const numRegex =
    /(?:cambia(?:r)?\s+(?:el\s+)?)?(?:n[uú]mero\s+(?:de\s+conduce\s+)?|conduce\s+(?:n[uú]mero|#)\s*)(?:a|es|:)?\s*([A-Za-z]{2,6}-?\d+|\d{1,6})/i;
  const numMatch = parseText.match(numRegex);
  if (numMatch) {
    const rawNum = numMatch[1].toUpperCase();
    doc.number = /^\d+$/.test(rawNum) ? formatConduceNumber(parseInt(rawNum, 10)) : rawNum;
    didMutate = true;
    badges.push(`Nº ${doc.number}`);
    summaryParts.push(`número de conduce actualizado a **${doc.number}**`);
    parseText = parseText.replace(numMatch[0], ' , ').trim();
  }

  // 6. Extract Condition ("ENTREGA" | "DONACIÓN")
  const condRegex =
    /(?:(?:cambia(?:r)?\s+(?:la\s+)?)?condici[oó]n\s*(?::|es|a|de)?\s*(?:una\s+)?(entrega|donaci[oó]n)|(?:es\s+una|como|tipo|en\s+calidad\s+de|para)\s+(entrega|donaci[oó]n)|\b(donaci[oó]n)\b)/i;
  const condMatch = parseText.match(condRegex);
  if (condMatch) {
    const rawCond = normalizeText(condMatch[1] || condMatch[2] || condMatch[3] || '');
    const resolved = rawCond.startsWith('donac') ? 'DONACIÓN' : 'ENTREGA';
    doc.condition = resolved;
    didMutate = true;
    badges.push(`Condición: ${resolved}`);
    summaryParts.push(`condición **${resolved}**`);
    parseText = parseText.replace(condMatch[0], ' , ').trim();
  }

  // 7. Extract Dispatcher ("Despachado por")
  const dispRegex =
    /(?:despachado\s+por|despacha|almacenista)\s*(?::|es|a)?\s*([A-Za-zÁÉÍÓÚáéíóúÑñ\s]{2,40}?)(?=\s*(?:,|;|autoriza|autorizado|retira|recibe|destino|sucursal|agrega|a[nñ]ade|pon|incluye|y\s+\d|$))/i;
  const dispMatch = parseText.match(dispRegex);
  if (dispMatch && dispMatch[1].trim()) {
    doc.dispatcher = titleCaseName(dispMatch[1]);
    didMutate = true;
    badges.push(`Despacha: ${doc.dispatcher}`);
    summaryParts.push(`despachado por **${doc.dispatcher}**`);
    parseText = parseText.replace(dispMatch[0], ' , ').trim();
  }

  // 8. Extract Authorizer ("Autorizado por")
  const authRegex =
    /(?:autorizado\s+por|autoriza)\s*(?::|es|a)?\s*([A-Za-zÁÉÍÓÚáéíóúÑñ\s]{2,40}?)(?=\s*(?:,|;|despacha|despachado|retira|recibe|destino|sucursal|agrega|a[nñ]ade|pon|incluye|y\s+\d|$))/i;
  const authMatch = parseText.match(authRegex);
  if (authMatch && authMatch[1].trim()) {
    doc.authorizer = titleCaseName(authMatch[1]);
    didMutate = true;
    badges.push(`Autoriza: ${doc.authorizer}`);
    summaryParts.push(`autorizado por **${doc.authorizer}**`);
    parseText = parseText.replace(authMatch[0], ' , ').trim();
  }

  // 9. Extract Destination
  const destRegex =
    /(?:(?:cambia(?:r)?|modifica(?:r)?|actualiza(?:r)?)\s+(?:el\s+|la\s+)?)?(?:para\s+(?:el\s+|la\s+)?)?(?:destino|sucursal|zona|regi[oó]n)\s*(?::|es|a|para|hacia)?\s*([A-Za-zÁÉÍÓÚáéíóúÑñ0-9\s.-]{2,45}?)(?=\s*(?:,|;|retira|lo\s+retira|recibe|chofer|transportista|entregar\s+a|quien\s+retira|agrega|agr[eé]game|a[nñ]ade|pon|incluye|mete|con\s+\d|y\s+(?:retira|agrega|a[nñ]ade|pon|\d)|$))/i;
  const destMatch = parseText.match(destRegex);
  if (destMatch && destMatch[1].trim()) {
    const cleanDest = destMatch[1].trim().replace(/^(?:el|la)\s+/i, '').trim();
    if (cleanDest) {
      doc.destination = cleanDest.toUpperCase();
      didMutate = true;
      badges.push(`Destino: ${doc.destination}`);
      summaryParts.push(`destino **${doc.destination}**`);
      parseText = parseText.replace(destMatch[0], ' , ').trim();
    }
  } else {
    // Secondary destination check: "para Sur", "va para Santo Domingo", etc.
    const knownDestPattern = COMMON_DESTINATIONS.map((d) =>
      d.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    ).join('|');
    const implicitDestRegex = new RegExp(
      `\\b(?:para|hacia|va\\s+para|env[ií]o\\s+a)\\s+(?:el\\s+|la\\s+)?(${knownDestPattern})\\b`,
      'i'
    );
    const impMatch = parseText.match(implicitDestRegex);
    if (impMatch && impMatch[1]) {
      doc.destination = impMatch[1].toUpperCase();
      didMutate = true;
      badges.push(`Destino: ${doc.destination}`);
      summaryParts.push(`destino **${doc.destination}**`);
      parseText = parseText.replace(impMatch[0], ' , ').trim();
    }
  }

  // 10. Extract Recipient ("Quien retira")
  const recRegex =
    /(?:(?:cambia(?:r)?|modifica(?:r)?|actualiza(?:r)?)\s+(?:a\s+)?(?:quien|qui[eé]n)\s+retira\s+(?:a|por)|(?:lo\s+|la\s+)?retira|recibe|chofer|transportista|entregar\s+a|(?:quien|qui[eé]n)\s+retira\s*:?)\s*(?::|es|a|por)?\s*([A-Za-zÁÉÍÓÚáéíóúÑñ\s.]{2,45}?)(?=\s*(?:,|;|destino|sucursal|agrega|agr[eé]game|a[nñ]ade|pon|incluye|mete|con\s+\d|y\s+(?:destino|agrega|a[nñ]ade|pon|\d)|$))/i;
  const recMatch = parseText.match(recRegex);
  if (recMatch && recMatch[1].trim()) {
    const cleanRec = recMatch[1].trim().replace(/^(?:el\s+sr\.?|la\s+sra\.?|por)\s+/i, '').trim();
    if (cleanRec) {
      doc.recipient = titleCaseName(cleanRec);
      didMutate = true;
      badges.push(`Retira: ${doc.recipient}`);
      summaryParts.push(`retira **${doc.recipient}**`);
      parseText = parseText.replace(recMatch[0], ' , ').trim();
    }
  }

  // Strip generic intro phrases like "Crea un conduce", "Hazme un conduce", "Genera un conduce"
  parseText = parseText
    .replace(/^(?:crea|crear|haz|hazme|genera|generar|prepara|preparar|nuevo|nueva)\s+(?:un\s+)?conduce\b/i, '')
    .replace(/^[\s,;]+|[\s,;]+$/g, '')
    .trim();

  // 11. Check for DELETE / REMOVE item commands
  const deleteByIndexRegex =
    /^(?:quita|quitar|elimina|eliminar|borra|borrar|remueve|saca)\s+(?:el\s+|la\s+)?(?:fila|linea|l[ií]nea|[ií]tem|articulo|art[ií]culo|material|n[uú]mero|#)?\s*(\d+|ultimo|[uú]ltimo|primero|primera)$/i;
  const delIdxMatch = parseText.match(deleteByIndexRegex);
  if (delIdxMatch) {
    const ref = normalizeText(delIdxMatch[1]);
    let targetIdx = -1;
    if (ref === 'ultimo') targetIdx = doc.items.length - 1;
    else if (ref === 'primero' || ref === 'primera') targetIdx = 0;
    else targetIdx = parseInt(ref, 10) - 1;

    if (targetIdx >= 0 && targetIdx < doc.items.length) {
      const removed = doc.items.splice(targetIdx, 1)[0];
      didMutate = true;
      badges.push(`Eliminado: ${removed.description}`);
      summaryParts.push(`eliminé **${removed.description}** (ítem #${targetIdx + 1})`);
    } else {
      return {
        updatedDoc: doc,
        reply: `No encontré la fila solicitada. Actualmente hay ${doc.items.length} ítem(s) en el conduce.`,
        badges: ['No encontrado'],
        tone: 'warning',
        triggerPrint,
        triggerNewConduce: false,
        didMutate,
      };
    }
    parseText = '';
  }

  // Check for relative subtract ("quita 5 afiches" / "resta 2 a las islas")
  const subQtyRegex =
    /^(?:quita|quitar|resta|restar|baja|bajar|descuenta)\s+(\d+(?:[.,]\d+)?)\s+(?:unidades\s+de\s+|a\s+(?:los\s+|las\s+|el\s+|la\s+)?)?(.+)$/i;
  const subQtyMatch = parseText.match(subQtyRegex);
  if (subQtyMatch) {
    const delta = parseFloat(subQtyMatch[1].replace(',', '.'));
    const targetName = subQtyMatch[2].trim();
    const idx = findExistingItemIndex(targetName, doc.items, catalog);
    if (idx !== -1) {
      const item = doc.items[idx];
      const nextQty = item.quantity - delta;
      if (nextQty <= 0) {
        doc.items.splice(idx, 1);
        badges.push(`Eliminado: ${item.description}`);
        summaryParts.push(`eliminé **${item.description}** al quedar en 0`);
      } else {
        item.quantity = nextQty;
        badges.push(`${item.description}: ${nextQty}`);
        summaryParts.push(`reduje **${item.description}** a **${nextQty} ${item.unit}**`);
      }
      didMutate = true;
      parseText = '';
    }
  }

  // Delete by material name ("quita los afiches", "elimina islas y cintas")
  const deleteByNameRegex =
    /^(?:quita|quitar|elimina|eliminar|borra|borrar|remueve|saca)\s+(?:los\s+|las\s+|el\s+|la\s+)?(.+)$/i;
  const delNameMatch = parseText.match(deleteByNameRegex);
  if (delNameMatch) {
    const rawTargets = delNameMatch[1].split(/\s*(?:,|\by\b|\be\b)\s*/i).filter(Boolean);
    const removedNames: string[] = [];
    const notFound: string[] = [];

    for (const target of rawTargets) {
      const idx = findExistingItemIndex(target, doc.items, catalog);
      if (idx !== -1) {
        const [removed] = doc.items.splice(idx, 1);
        removedNames.push(removed.description);
        badges.push(`Eliminado: ${removed.description}`);
        didMutate = true;
      } else {
        notFound.push(target.trim());
      }
    }

    if (removedNames.length > 0) {
      summaryParts.push(`eliminé **${removedNames.join(', ')}**`);
    }
    if (notFound.length > 0 && removedNames.length === 0) {
      return {
        updatedDoc: doc,
        reply: `No encontré "${notFound.join(', ')}" en la tabla actual para eliminar.`,
        badges: ['No encontrado'],
        tone: 'warning',
        triggerPrint,
        triggerNewConduce: false,
        didMutate,
      };
    }
    parseText = '';
  }

  // 12. Check for MODIFY / UPDATE existing item quantity or unit
  // Pattern A: "cambia la cantidad de islas a 15" / "cambia islas a 15" / "actualiza afiches a 100" / "cambia la fila 1 a 25"
  const updateQtyRegex =
    /^(?:cambia|cambiar|modifica|modificar|actualiza|actualizar|ajusta|ajustar|corrige|corregir|pon|poner)\s+(?:la\s+cantidad\s+de\s+|el\s+n[uú]mero\s+de\s+)?(?:los\s+|las\s+|el\s+|la\s+)?(.+?)\s+(?:a|por|en)\s+(\d+(?:[.,]\d+)?)(?:\s+([a-zA-ZáéíóúñÁÉÍÓÚÑ]+))?$/i;
  const updMatch = parseText.match(updateQtyRegex);

  // Pattern B: "pon 15 en islas" / "en vez de 12 islas pon 15"
  const updateQtyAltRegex =
    /^(?:en\s+vez\s+de\s+\d+\s+(.+?)\s+(?:pon|son|ponle)\s+(\d+(?:[.,]\d+)?)|(?:pon|ponle|deja|dejar)\s+(\d+(?:[.,]\d+)?)\s+(?:unidades\s+)?(?:en|a|de)\s+(?:los\s+|las\s+|el\s+|la\s+)?(.+))$/i;
  const updAltMatch = !updMatch ? parseText.match(updateQtyAltRegex) : null;

  // Pattern C: Change unit ("cambia la unidad de etiquetas a cajas")
  const updateUnitRegex =
    /^(?:cambia|cambiar|modifica|pon)\s+(?:la\s+unidad\s+(?:de\s+medida\s+)?de\s+)?(?:los\s+|las\s+|el\s+|la\s+)?(.+?)\s+(?:a|en)\s+([a-zA-ZáéíóúñÁÉÍÓÚÑ]+)$/i;
  const updUnitMatch = !updMatch && !updAltMatch ? parseText.match(updateUnitRegex) : null;

  if (updMatch) {
    const targetRef = updMatch[1].trim();
    const newQty = parseFloat(updMatch[2].replace(',', '.'));
    const maybeUnit = updMatch[3] ? UNIT_MAP[normalizeText(updMatch[3])] : undefined;

    let idx = -1;
    const rowMatch = targetRef.match(/^(?:fila|l[ií]nea|[ií]tem|#)\s*(\d+)$/i);
    if (rowMatch) {
      idx = parseInt(rowMatch[1], 10) - 1;
    } else {
      idx = findExistingItemIndex(targetRef, doc.items, catalog);
    }

    if (idx >= 0 && idx < doc.items.length && !Number.isNaN(newQty) && newQty > 0) {
      doc.items[idx].quantity = newQty;
      if (maybeUnit) doc.items[idx].unit = maybeUnit;
      didMutate = true;
      badges.push(`${doc.items[idx].description}: ${newQty}`);
      summaryParts.push(
        `actualicé **${doc.items[idx].description}** a **${newQty} ${doc.items[idx].unit}**`
      );
      parseText = '';
    } else {
      return {
        updatedDoc: doc,
        reply: `No encontré "${targetRef}" en el conduce actual. Si quieres agregarlo, dime por ejemplo: "Agrega ${newQty} ${targetRef}".`,
        badges: ['No encontrado'],
        tone: 'warning',
        triggerPrint,
        triggerNewConduce: false,
        didMutate,
      };
    }
  } else if (updAltMatch) {
    const targetRef = (updAltMatch[1] || updAltMatch[4] || '').trim();
    const newQty = parseFloat((updAltMatch[2] || updAltMatch[3] || '0').replace(',', '.'));
    const idx = findExistingItemIndex(targetRef, doc.items, catalog);
    if (idx !== -1 && newQty > 0) {
      doc.items[idx].quantity = newQty;
      didMutate = true;
      badges.push(`${doc.items[idx].description}: ${newQty}`);
      summaryParts.push(
        `actualicé **${doc.items[idx].description}** a **${newQty} ${doc.items[idx].unit}**`
      );
      parseText = '';
    }
  } else if (updUnitMatch) {
    const targetRef = updUnitMatch[1].trim();
    const mappedUnit = UNIT_MAP[normalizeText(updUnitMatch[2])];
    if (mappedUnit) {
      const idx = findExistingItemIndex(targetRef, doc.items, catalog);
      if (idx !== -1) {
        doc.items[idx].unit = mappedUnit;
        didMutate = true;
        badges.push(`Unidad: ${mappedUnit}`);
        summaryParts.push(`cambié la unidad de **${doc.items[idx].description}** a **${mappedUnit}**`);
        parseText = '';
      }
    }
  }

  // 13. Parse ADD items (one or multiple items in the remaining text — never limited to catalog)
  if (parseText) {
    const startsWithAddVerb =
      /^(?:agrega|agregar|agr[eé]game|agregame|a[nñ]ade|a[nñ]adir|a[nñ][aá]deme|pon|poner|ponme|incluye|incluir|mete|meter|suma|sumar|carga|cargar|lleva|llevar)\b/i.test(
        parseText
      );

    // Split segments carefully on commas, semicolons, newlines, "+", or " y " / " e "
    const splitRegex = startsWithAddVerb
      ? /(?:[,;\n+]+|\s+(?:y|e)\s+)/i
      : /(?:[,;\n+]+|\s+(?:y|e)\s+(?=(?:agrega|a[nñ]ade|pon|incluye|mete|un\s|\d)))/i;

    const segments = parseText
      .split(splitRegex)
      .map((s) => s.trim())
      .filter(Boolean);

    const addedDescriptions: string[] = [];
    let hasNewCustomItems = false;

    for (const seg of segments) {
      const parsed = parseSingleItemSegment(seg, catalog, startsWithAddVerb);
      if (!parsed) continue;

      if (!parsed.matchedCatalog) {
        hasNewCustomItems = true;
      }

      // Check if an identical item already exists — if so, sum quantities smoothly
      const existingIdx = doc.items.findIndex(
        (it) =>
          normalizeText(it.description) === normalizeText(parsed.description) &&
          normalizeText(it.unit) === normalizeText(parsed.unit)
      );

      if (existingIdx !== -1) {
        doc.items[existingIdx].quantity += parsed.quantity;
        const updated = doc.items[existingIdx];
        addedDescriptions.push(
          `+${parsed.quantity} ${updated.description} (total: ${updated.quantity} ${updated.unit})`
        );
        badges.push(`+${parsed.quantity} ${updated.description}`);
      } else {
        doc.items.push({
          id: makeItemId(),
          code: parsed.code,
          description: parsed.description,
          quantity: parsed.quantity,
          unit: parsed.unit,
        });
        addedDescriptions.push(`${parsed.quantity} ${parsed.unit} de **${parsed.description}**`);
        badges.push(
          parsed.matchedCatalog
            ? `${parsed.quantity} ${parsed.description}`
            : `Nuevo: ${parsed.quantity} ${parsed.description}`
        );
      }
      didMutate = true;
    }

    if (addedDescriptions.length > 0) {
      summaryParts.push(`agregué ${addedDescriptions.join(' y ')}`);
      if (hasNewCustomItems) {
        summaryParts.push(
          'los materiales nuevos se guardarán automáticamente en tu catálogo local cuando imprimas el conduce'
        );
      }
    }
  }

  // Update date/time whenever the document changes
  if (didMutate) {
    doc.date = doc.date || getFormattedDate();
    doc.time = getFormattedTime();
  }

  // Build assistant reply
  if (didMutate || triggerPrint) {
    const sentences: string[] = [];
    if (summaryParts.length > 0) {
      const joined = summaryParts.join('; ');
      sentences.push(`Listo, actualicé el conduce: ${joined}.`);
    }
    if (triggerPrint) {
      sentences.push(`Abriendo el diálogo de impresión para ${doc.number}.`);
    }
    return {
      updatedDoc: doc,
      reply: sentences.join(' '),
      badges,
      tone: 'success',
      triggerPrint,
      triggerNewConduce,
      didMutate,
    };
  }

  return {
    updatedDoc: currentDoc,
    reply:
      'No pude identificar una acción concreta en ese mensaje. Prueba indicando una cantidad y material (ej. "Agrega 12 islas de exhibición"), un campo ("Destino Sur, retira Jeison"), o un comando ("Cambia islas a 15", "Quita afiches", "Imprimir conduce").',
    badges: ['Sin cambios'],
    tone: 'warning',
    triggerPrint: false,
    triggerNewConduce: false,
    didMutate: false,
  };
}
