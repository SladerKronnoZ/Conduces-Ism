import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  BookOpen,
  Clock,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  ImagePlus,
  Printer,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import {
  ChatMessage,
  ConduceDocument,
  ConduceItem,
  MaterialCatalogItem,
  SavedConduce,
} from './types/conduce';
import {
  createBlankConduce,
  extractCorrelativeNumber,
  formatConduceNumber,
  getFormattedDate,
  getFormattedTime,
  loadCatalog,
  loadCorrelative,
  loadCurrentDoc,
  loadCustomLogo,
  loadHistory,
  saveCatalog,
  saveCorrelative,
  saveCurrentDoc,
  saveCustomLogo,
  saveHistory,
} from './utils/storage';
import { normalizeText, processAssistantCommand } from './utils/nluParser';
import { downloadDirectPrintLauncher } from './utils/kioskLauncher';
import { ConducePreview } from './components/ConducePreview';
import { AssistantPanel } from './components/AssistantPanel';
import { CatalogModal } from './components/CatalogModal';
import { HistoryModal } from './components/HistoryModal';
import defaultIsmLogo from './assets/ism-logo.png';

function makeChatTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function createWelcomeMessages(docNumber: string): ChatMessage[] {
  return [
    {
      id: 'welcome-1',
      role: 'assistant',
      text:
        `¡Hola! Soy tu **Asistente de Conduces ISM** (${docNumber}).\n` +
        'Escríbeme o usa el micrófono para dictar el despacho en lenguaje natural. Por ejemplo:\n' +
        '**"Crea un conduce para el destino Sur, retira Jeison, agrega 12 unidades de ISLAS DE EXHIBICIÓN y 50 AFICHES KR PRECIO"**.',
      timestamp: makeChatTime(),
      badges: ['Dictado por voz', 'Catálogo ISM activo', 'Impresión B/N'],
      tone: 'default',
    },
  ];
}

function hasConduceContent(doc: ConduceDocument): boolean {
  return Boolean(
    doc.items.length > 0 ||
      doc.destination.trim() ||
      doc.recipient.trim() ||
      doc.notes.trim()
  );
}

export const App: React.FC = () => {
  const [catalog, setCatalog] = useState<MaterialCatalogItem[]>(() => loadCatalog());
  const [doc, setDoc] = useState<ConduceDocument>(() => loadCurrentDoc());
  const [history, setHistory] = useState<SavedConduce[]>(() => loadHistory());
  const [customLogo, setCustomLogo] = useState<string | null>(() => loadCustomLogo());
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    createWelcomeMessages(loadCurrentDoc().number)
  );
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [printPreviewMode, setPrintPreviewMode] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const pendingPrintDocRef = useRef<ConduceDocument | null>(null);
  const justAdvancedAfterPrintRef = useRef<string | null>(null);
  const catalogRef = useRef<MaterialCatalogItem[]>(catalog);

  useEffect(() => {
    catalogRef.current = catalog;
  }, [catalog]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  // After printing: (1) persist new materials to local catalog, and (2) advance conduce number progressively
  const commitAfterPrint = useCallback(() => {
    const printedDoc = pendingPrintDocRef.current;
    if (!printedDoc) return;
    pendingPrintDocRef.current = null;

    // 1. Save any new custom materials to local catalog
    const existingCatalog = catalogRef.current;
    const existingNormNames = new Set(existingCatalog.map((c) => normalizeText(c.name)));
    const newEntries: MaterialCatalogItem[] = [];

    for (const item of printedDoc.items) {
      const cleanName = item.description.trim().toUpperCase();
      if (!cleanName) continue;
      const normName = normalizeText(cleanName);
      if (!normName || existingNormNames.has(normName)) continue;

      existingNormNames.add(normName);
      newEntries.push({
        id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code: item.code.trim().toUpperCase(),
        name: cleanName,
        defaultUnit: (item.unit || 'UNIDAD').trim().toUpperCase(),
        aliases: [normName],
      });
    }

    if (newEntries.length > 0) {
      const updatedCatalog = [...newEntries, ...existingCatalog];
      catalogRef.current = updatedCatalog;
      setCatalog(updatedCatalog);
      saveCatalog(updatedCatalog);
    }

    // 2. Advance the conduce correlative progressively to the next number
    const printedSeq = extractCorrelativeNumber(printedDoc.number) ?? loadCorrelative();
    const nextSeq = Math.max(loadCorrelative(), printedSeq) + 1;
    saveCorrelative(nextSeq);
    const nextNumber = formatConduceNumber(nextSeq);
    justAdvancedAfterPrintRef.current = nextNumber;

    setDoc((prev) => ({
      ...prev,
      number: nextNumber,
      date: getFormattedDate(),
      time: getFormattedTime(),
    }));

    if (newEntries.length > 0) {
      showToast(
        `Impreso ${printedDoc.number} → siguiente: ${nextNumber}. ${newEntries.length} material(es) nuevo(s) guardado(s) en catálogo.`
      );
    } else {
      showToast(`Impreso ${printedDoc.number} → siguiente número listo: ${nextNumber}`);
    }
  }, [showToast]);

  useEffect(() => {
    window.addEventListener('afterprint', commitAfterPrint);
    return () => window.removeEventListener('afterprint', commitAfterPrint);
  }, [commitAfterPrint]);

  const handleTriggerLogoUpload = useCallback(() => {
    logoInputRef.current?.click();
  }, []);

  const handleLogoFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!file.type.startsWith('image/')) {
        showToast('Selecciona un archivo de imagen válido (PNG, JPG, SVG o WEBP).');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : null;
        if (result) {
          setCustomLogo(result);
          saveCustomLogo(result);
          showToast('Logotipo actualizado y adaptado automáticamente a blanco y negro.');
        }
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    },
    [showToast]
  );

  const handleResetLogo = useCallback(() => {
    setCustomLogo(null);
    saveCustomLogo(null);
    showToast('Logotipo restaurado al formato ISM predeterminado.');
  }, [showToast]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Persist current document automatically
  useEffect(() => {
    saveCurrentDoc(doc);
  }, [doc]);

  // Persist catalog
  const handleSaveCatalog = useCallback(
    (next: MaterialCatalogItem[]) => {
      setCatalog(next);
      saveCatalog(next);
      showToast('Catálogo de materiales actualizado en almacenamiento local.');
    },
    [showToast]
  );

  // Save/update a conduce snapshot in history
  const upsertHistory = useCallback((snapshot: ConduceDocument, markPrinted = false) => {
    if (!hasConduceContent(snapshot)) return;
    setHistory((prev) => {
      const existingIdx = prev.findIndex((h) => h.number === snapshot.number);
      const entry: SavedConduce = {
        ...snapshot,
        items: snapshot.items.map((i) => ({ ...i })),
        id: existingIdx !== -1 ? prev[existingIdx].id : `hist-${Date.now()}`,
        savedAt: new Date().toISOString(),
        printed: markPrinted || (existingIdx !== -1 ? prev[existingIdx].printed : false),
      };
      const next =
        existingIdx !== -1
          ? [entry, ...prev.filter((_, i) => i !== existingIdx)]
          : [entry, ...prev];
      saveHistory(next);
      return next;
    });
  }, []);

  // Print handler (native OS print dialog via window.print(), synchronous to preserve user gesture)
  const triggerSystemPrint = useCallback(
    (docToPrint: ConduceDocument) => {
      upsertHistory(docToPrint, true);
      // Sync correlative if user manually bumped number
      const numSeq = extractCorrelativeNumber(docToPrint.number);
      const storedSeq = loadCorrelative();
      if (numSeq && numSeq >= storedSeq) {
        saveCorrelative(numSeq);
      }
      // Stage document so catalog save + progressive number increment run ONLY after printing
      pendingPrintDocRef.current = {
        ...docToPrint,
        items: docToPrint.items.map((i) => ({ ...i })),
      };
      justAdvancedAfterPrintRef.current = null;
      window.print();
      // Fallback in case the browser finishes synchronous window.print() without firing afterprint
      setTimeout(() => {
        commitAfterPrint();
      }, 500);
    },
    [upsertHistory, commitAfterPrint]
  );

  const handlePrint = useCallback(() => {
    triggerSystemPrint(doc);
  }, [doc, triggerSystemPrint]);

  // Ctrl+P / Cmd+P shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        handlePrint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePrint]);

  // Start new conduce keeping correlative progressive without skipping a just-advanced number
  const handleNewConduce = useCallback(() => {
    const alreadyAdvanced = justAdvancedAfterPrintRef.current === doc.number;
    justAdvancedAfterPrintRef.current = null;

    if (alreadyAdvanced) {
      const seq = extractCorrelativeNumber(doc.number) ?? loadCorrelative();
      saveCorrelative(seq);
      const fresh = createBlankConduce(seq);
      setDoc(fresh);
      showToast(`Conduce limpio listo para usar: ${fresh.number}`);
      return fresh;
    }

    if (hasConduceContent(doc)) {
      upsertHistory(doc, false);
    }
    const currentNum = extractCorrelativeNumber(doc.number) ?? loadCorrelative();
    const nextSeq = Math.max(loadCorrelative(), currentNum) + 1;
    saveCorrelative(nextSeq);
    const fresh = createBlankConduce(nextSeq);
    setDoc(fresh);
    showToast(`Nuevo conduce iniciado: ${fresh.number}`);
    return fresh;
  }, [doc, upsertHistory, showToast]);

  // Manual field updates
  const handleUpdateField = useCallback(
    <K extends keyof ConduceDocument>(field: K, value: ConduceDocument[K]) => {
      setDoc((prev) => ({
        ...prev,
        [field]: value,
        time: field === 'time' ? (value as string) : getFormattedTime(),
      }));
    },
    []
  );

  const handleUpdateItem = useCallback((id: string, patch: Partial<ConduceItem>) => {
    setDoc((prev) => ({
      ...prev,
      time: getFormattedTime(),
      items: prev.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  }, []);

  const handleAddEmptyItem = useCallback(() => {
    setDoc((prev) => ({
      ...prev,
      time: getFormattedTime(),
      items: [
        ...prev.items,
        {
          id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          code: '',
          description: '',
          quantity: 1,
          unit: 'UNIDAD',
        },
      ],
    }));
  }, []);

  const handleQuickCreateItem = useCallback((newItem: ConduceItem) => {
    setDoc((prev) => ({
      ...prev,
      time: getFormattedTime(),
      items: [...prev.items, newItem],
    }));
  }, []);

  const handleDeleteItem = useCallback((id: string) => {
    setDoc((prev) => ({
      ...prev,
      time: getFormattedTime(),
      items: prev.items.filter((it) => it.id !== id),
    }));
  }, []);

  const handleQuickAddFromCatalog = useCallback(
    (item: MaterialCatalogItem) => {
      setDoc((prev) => {
        const existingIdx = prev.items.findIndex(
          (i) => i.description.toUpperCase() === item.name.toUpperCase()
        );
        if (existingIdx !== -1) {
          const updated = prev.items.map((row, idx) =>
            idx === existingIdx ? { ...row, quantity: row.quantity + 1 } : row
          );
          return { ...prev, time: getFormattedTime(), items: updated };
        }
        return {
          ...prev,
          time: getFormattedTime(),
          items: [
            ...prev.items,
            {
              id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              code: item.code,
              description: item.name.toUpperCase(),
              quantity: 1,
              unit: item.defaultUnit.toUpperCase(),
            },
          ],
        };
      });
      showToast(`Agregado: 1 ${item.defaultUnit} de ${item.name}`);
    },
    [showToast]
  );

  // Conversational command execution
  const handleSendCommand = useCallback(
    (text: string) => {
      const userMsg: ChatMessage = {
        id: `usr-${Date.now()}`,
        role: 'user',
        text,
        timestamp: makeChatTime(),
      };

      const result = processAssistantCommand(text, doc, catalog);

      if (result.triggerNewConduce) {
        const fresh = handleNewConduce();
        const botMsg: ChatMessage = {
          id: `bot-${Date.now() + 1}`,
          role: 'assistant',
          text: `Conduce limpiado. Se inició el correlativo **${fresh.number}** con la fecha y hora actuales.`,
          timestamp: makeChatTime(),
          badges: [`Nuevo: ${fresh.number}`],
          tone: 'success',
        };
        setMessages((prev) => [...prev, userMsg, botMsg]);
        return;
      }

      const botMsg: ChatMessage = {
        id: `bot-${Date.now() + 1}`,
        role: 'assistant',
        text: result.reply,
        timestamp: makeChatTime(),
        badges: result.badges,
        tone: result.tone,
      };

      if (result.triggerPrint) {
        // Flush DOM synchronously so updated Conduce data is rendered before calling window.print()
        // within the exact same user click/Enter gesture (prevents browser print blocking)
        flushSync(() => {
          if (result.didMutate) {
            setDoc(result.updatedDoc);
          }
          setMessages((prev) => [...prev, userMsg, botMsg]);
        });
        triggerSystemPrint(result.updatedDoc);
        return;
      }

      if (result.didMutate) {
        setDoc(result.updatedDoc);
      }

      setMessages((prev) => [...prev, userMsg, botMsg]);
    },
    [doc, catalog, handleNewConduce, triggerSystemPrint]
  );

  const handleLoadFromHistory = useCallback(
    (saved: SavedConduce) => {
      setDoc({
        number: saved.number,
        date: saved.date,
        time: saved.time,
        destination: saved.destination,
        recipient: saved.recipient,
        condition: saved.condition || 'ENTREGA',
        dispatcher: saved.dispatcher,
        authorizer: saved.authorizer,
        notes: saved.notes,
        items: saved.items.map((i) => ({ ...i })),
      });
      showToast(`Conduce ${saved.number} cargado en el editor.`);
    },
    [showToast]
  );

  const handleDeleteFromHistory = useCallback((id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveHistory(next);
      return next;
    });
  }, []);

  return (
    <div className="app-shell">
      {/* Top Application Toolbar (hidden in print) */}
      <header className="app-topbar no-print">
        <div className="topbar-brand">
          <img
            src={customLogo || defaultIsmLogo}
            alt="ISM República Dominicana"
            className="topbar-logo-img"
          />
          <div>
            <h1 className="topbar-title">Generador Inteligente de Conduces</h1>
            <span className="topbar-sub">
              Despacho asistido por lenguaje natural · Formato optimizado B/N
            </span>
          </div>
        </div>

        <div className="topbar-actions">
          <input
            ref={logoInputRef}
            type="file"
            accept="image/*"
            onChange={handleLogoFileChange}
            style={{ display: 'none' }}
            aria-label="Subir logotipo personalizado"
          />

          <button
            type="button"
            className="btn-secondary"
            onClick={handleTriggerLogoUpload}
            title="Subir logotipo personalizado (PNG, JPG o SVG, se adapta a B/N)"
          >
            <ImagePlus size={15} />
            <span>Cambiar Logo</span>
          </button>

          {customLogo && (
            <button
              type="button"
              className="btn-secondary"
              onClick={handleResetLogo}
              title="Restaurar logotipo ISM predeterminado"
            >
              <RotateCcw size={14} />
            </button>
          )}

          <button
            type="button"
            className="btn-secondary"
            onClick={() => setIsCatalogOpen(true)}
            title="Administrar base de datos local de materiales"
          >
            <BookOpen size={15} />
            <span>Catálogo ({catalog.length})</span>
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => setIsHistoryOpen(true)}
            title="Ver conduces emitidos"
          >
            <Clock size={15} />
            <span>Historial ({history.length})</span>
          </button>

          <button
            type="button"
            className={`btn-secondary ${printPreviewMode ? 'is-active' : ''}`}
            onClick={() => setPrintPreviewMode((v) => !v)}
            title="Alternar vista previa exacta de impresión"
          >
            {printPreviewMode ? <EyeOff size={15} /> : <Eye size={15} />}
            <span>{printPreviewMode ? 'Editar' : 'Vista B/N'}</span>
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={handleNewConduce}
            title="Guardar actual e iniciar siguiente correlativo"
          >
            <FilePlus2 size={15} />
            <span>Nuevo Conduce</span>
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              downloadDirectPrintLauncher();
              showToast('Lanzador descargado. Ábrelo en la PC del almacén para imprimir directo sin cuadro.');
            }}
            title="Descargar acceso directo para Windows que imprime automáticamente sin cuadro de confirmación"
          >
            <Download size={15} />
            <span>Impresión Directa</span>
          </button>

          <button
            type="button"
            className="btn-print-primary"
            onClick={handlePrint}
            title="Imprimir conduce directamente en la impresora del sistema (Ctrl+P)"
          >
            <Printer size={16} />
            <span>Imprimir Conduce</span>
            <kbd className="kbd-hint">Ctrl+P</kbd>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <main className="app-workspace">
        <section className="preview-pane" aria-label="Vista previa del conduce">
          <ConducePreview
            doc={doc}
            catalog={catalog}
            customLogo={customLogo}
            printPreviewMode={printPreviewMode}
            onRequestChangeLogo={handleTriggerLogoUpload}
            onUpdateField={handleUpdateField}
            onUpdateItem={handleUpdateItem}
            onAddEmptyItem={handleAddEmptyItem}
            onQuickCreateItem={handleQuickCreateItem}
            onDeleteItem={handleDeleteItem}
          />
        </section>

        <AssistantPanel
          messages={messages}
          onSendCommand={handleSendCommand}
          onQuickPrint={handlePrint}
          onQuickNew={() => handleSendCommand('Nuevo conduce')}
        />
      </main>

      {/* Modals */}
      <CatalogModal
        isOpen={isCatalogOpen}
        catalog={catalog}
        onClose={() => setIsCatalogOpen(false)}
        onSaveCatalog={handleSaveCatalog}
        onQuickAddToConduce={handleQuickAddFromCatalog}
      />

      <HistoryModal
        isOpen={isHistoryOpen}
        history={history}
        onClose={() => setIsHistoryOpen(false)}
        onLoadConduce={handleLoadFromHistory}
        onDeleteConduce={handleDeleteFromHistory}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="toast-banner no-print" role="status">
          <CheckCircle2 size={15} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
};

export default App;
