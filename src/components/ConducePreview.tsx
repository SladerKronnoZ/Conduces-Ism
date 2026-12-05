import React, { useEffect, useRef } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ConduceDocument, ConduceItem, MaterialCatalogItem } from '../types/conduce';
import { COMMON_DESTINATIONS, STANDARD_UNITS } from '../data/defaultCatalog';
import { ISMLogo } from './ISMLogo';
import { findCatalogMatch } from '../utils/nluParser';

interface ConducePreviewProps {
  doc: ConduceDocument;
  catalog: MaterialCatalogItem[];
  customLogo: string | null;
  printPreviewMode: boolean;
  onRequestChangeLogo: () => void;
  onUpdateField: <K extends keyof ConduceDocument>(field: K, value: ConduceDocument[K]) => void;
  onUpdateItem: (id: string, patch: Partial<ConduceItem>) => void;
  onAddEmptyItem: () => void;
  onQuickCreateItem: (item: ConduceItem) => void;
  onDeleteItem: (id: string) => void;
}

export const ConducePreview: React.FC<ConducePreviewProps> = ({
  doc,
  catalog,
  customLogo,
  printPreviewMode,
  onRequestChangeLogo,
  onUpdateField,
  onUpdateItem,
  onAddEmptyItem,
  onQuickCreateItem,
  onDeleteItem,
}) => {
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingFocusRef = useRef<{ key: string } | null>(null);
  const autoRowDescRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!pendingFocusRef.current) return;
    const { key } = pendingFocusRef.current;
    pendingFocusRef.current = null;
    const el = inputRefs.current[key];
    if (el) {
      el.focus();
      if (el.type === 'text') {
        const len = el.value.length;
        try {
          el.setSelectionRange(len, len);
        } catch {
          // Ignore selection range errors on unsupported input types
        }
      }
    }
  }, [doc.items.length]);

  const activeItemCount = doc.items.filter((i) => i.description.trim().length > 0).length;
  const totalQuantity = doc.items.reduce(
    (sum, item) => sum + (Number.isFinite(item.quantity) ? item.quantity : 0),
    0
  );

  // Keep a minimum of 6 ruled lines for short conduces; when filled, always keep 1 auto-expanding row on screen
  const minVisualRows = 6;
  const showAutoAppendRow = !printPreviewMode;
  const staticFillerCount = Math.max(
    0,
    minVisualRows - doc.items.length - (showAutoAppendRow ? 1 : 0)
  );
  const autoRowIsExtraBeyondMin = doc.items.length >= minVisualRows;

  const createRowFromDraft = (
    field: 'desc' | 'qty' | 'unit',
    rawValue: string
  ) => {
    const newId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    let description = '';
    let quantity = 1;
    let unit = 'UNIDAD';
    let code = '';

    if (field === 'desc') {
      const upper = rawValue.toUpperCase();
      const exactMatch = catalog.find((c) => c.name.toUpperCase() === upper.trim());
      if (exactMatch) {
        description = exactMatch.name.toUpperCase();
        code = exactMatch.code;
        unit = exactMatch.defaultUnit;
      } else {
        description = upper;
      }
    } else if (field === 'qty') {
      const parsed = parseFloat(rawValue);
      quantity = Number.isNaN(parsed) ? 0 : parsed;
    } else if (field === 'unit') {
      unit = rawValue.toUpperCase();
    }

    pendingFocusRef.current = { key: `${newId}-${field}` };
    onQuickCreateItem({
      id: newId,
      code,
      description,
      quantity,
      unit,
    });
  };

  const handleDescriptionChange = (item: ConduceItem, rawValue: string) => {
    const upper = rawValue.toUpperCase();
    // If the user picks an exact catalog entry from the datalist, auto-fill code & unit smoothly
    const exactMatch = catalog.find((c) => c.name.toUpperCase() === upper.trim());
    if (exactMatch) {
      onUpdateItem(item.id, {
        description: exactMatch.name.toUpperCase(),
        code: item.code || exactMatch.code,
        unit: exactMatch.defaultUnit,
      });
    } else {
      onUpdateItem(item.id, { description: upper });
    }
  };

  const handleDescriptionBlur = (item: ConduceItem) => {
    const trimmed = item.description.trim().toUpperCase();
    if (!trimmed) return;
    const match = findCatalogMatch(trimmed, catalog);
    if (match && !item.code) {
      onUpdateItem(item.id, {
        description: trimmed,
        code: match.code,
        unit: item.unit || match.defaultUnit,
      });
    } else if (trimmed !== item.description) {
      onUpdateItem(item.id, { description: trimmed });
    }
  };

  return (
    <div className={`conduce-sheet ${printPreviewMode ? 'is-print-preview' : ''}`} id="conduce-printable-sheet">
      {/* Shared datalists for quick inline manual editing */}
      <datalist id="conduce-destinations-list">
        {COMMON_DESTINATIONS.map((dest) => (
          <option key={dest} value={dest} />
        ))}
      </datalist>
      <datalist id="conduce-catalog-list">
        {catalog.map((cat) => (
          <option key={cat.id} value={cat.name}>
            {cat.defaultUnit}
          </option>
        ))}
      </datalist>
      <datalist id="conduce-units-list">
        {STANDARD_UNITS.map((unit) => (
          <option key={unit} value={unit} />
        ))}
      </datalist>

      {/* HEADER: Logo + Title + Document Number Box */}
      <header className="conduce-header">
        <div className="conduce-header-brand">
          <ISMLogo
            customLogo={customLogo}
            interactive={!printPreviewMode}
            onClickLogo={onRequestChangeLogo}
          />
          <div className="conduce-header-titles">
            <h1 className="conduce-doc-title">CONDUCE DE SALIDA DE ALMACÉN</h1>
            <p className="conduce-doc-subtitle">
              CONTROL DE DESPACHO Y MOVIMIENTO DE MATERIALES
            </p>
          </div>
        </div>

        <div className="conduce-number-box">
          <span className="conduce-box-label">CONDUCE N.º</span>
          <input
            type="text"
            className="conduce-editable conduce-number-input"
            value={doc.number}
            onChange={(e) => onUpdateField('number', e.target.value.toUpperCase())}
            aria-label="Número de Conduce"
            title="Haz clic para editar el número de conduce"
          />
        </div>
      </header>

      {/* METADATA GRID: Strict 1px solid #000000 boxes */}
      <section className="conduce-meta-grid" aria-label="Datos de Cabecera">
        <div className="conduce-meta-cell">
          <label className="conduce-meta-label" htmlFor="conduce-destination">
            DESTINO / SUCURSAL
          </label>
          <input
            id="conduce-destination"
            type="text"
            list="conduce-destinations-list"
            className="conduce-editable conduce-meta-input conduce-uppercase"
            value={doc.destination}
            onChange={(e) => onUpdateField('destination', e.target.value.toUpperCase())}
            placeholder="EJ. SUR, NORTE, CIBAO, SANTO DOMINGO..."
          />
        </div>

        <div className="conduce-meta-cell">
          <label className="conduce-meta-label" htmlFor="conduce-date">
            FECHA
          </label>
          <input
            id="conduce-date"
            type="text"
            className="conduce-editable conduce-meta-input"
            value={doc.date}
            onChange={(e) => onUpdateField('date', e.target.value)}
            placeholder="DD/MM/AAAA"
          />
        </div>

        <div className="conduce-meta-cell">
          <label className="conduce-meta-label" htmlFor="conduce-recipient">
            NOMBRE DE QUIEN RETIRA (EMPLEADO / TRANSPORTISTA)
          </label>
          <input
            id="conduce-recipient"
            type="text"
            className="conduce-editable conduce-meta-input"
            value={doc.recipient}
            onChange={(e) => onUpdateField('recipient', e.target.value)}
            placeholder="Nombre completo de quien retira"
          />
        </div>

        <div className="conduce-meta-cell">
          <label className="conduce-meta-label" htmlFor="conduce-condition">
            CONDICIÓN
          </label>
          <select
            id="conduce-condition"
            className="conduce-editable conduce-meta-input conduce-select conduce-uppercase"
            value={doc.condition || 'ENTREGA'}
            onChange={(e) => onUpdateField('condition', e.target.value)}
          >
            <option value="ENTREGA">ENTREGA</option>
            <option value="DONACIÓN">DONACIÓN</option>
          </select>
        </div>
      </section>

      {/* MATERIALS TABLE */}
      <section className="conduce-table-section" aria-label="Detalle de Materiales">
        <table className="conduce-table">
          <thead>
            <tr>
              <th className="col-item">ÍTEM #</th>
              <th className="col-desc">DESCRIPCIÓN DEL MATERIAL</th>
              <th className="col-qty">CANTIDAD</th>
              <th className="col-unit">UNIDAD DE MEDIDA</th>
              <th className="col-actions no-print" aria-label="Acciones"></th>
            </tr>
          </thead>
          <tbody>
            {doc.items.map((item, index) => (
              <tr key={item.id}>
                <td className="col-item cell-center">{index + 1}</td>
                <td className="col-desc">
                  <input
                    ref={(el) => {
                      inputRefs.current[`${item.id}-desc`] = el;
                    }}
                    type="text"
                    list="conduce-catalog-list"
                    className="conduce-editable cell-input conduce-uppercase cell-bold"
                    value={item.description}
                    onChange={(e) => handleDescriptionChange(item, e.target.value)}
                    onBlur={() => handleDescriptionBlur(item)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && index === doc.items.length - 1) {
                        e.preventDefault();
                        autoRowDescRef.current?.focus();
                      }
                    }}
                    placeholder="DESCRIPCIÓN EN MAYÚSCULAS"
                    aria-label={`Descripción ítem ${index + 1}`}
                  />
                </td>
                <td className="col-qty">
                  <input
                    ref={(el) => {
                      inputRefs.current[`${item.id}-qty`] = el;
                    }}
                    type="number"
                    min="0"
                    step="any"
                    className="conduce-editable cell-input cell-right cell-bold"
                    value={item.quantity === 0 ? '' : item.quantity}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      onUpdateItem(item.id, { quantity: Number.isNaN(val) ? 0 : val });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && index === doc.items.length - 1) {
                        e.preventDefault();
                        autoRowDescRef.current?.focus();
                      }
                    }}
                    aria-label={`Cantidad ítem ${index + 1}`}
                  />
                </td>
                <td className="col-unit">
                  <input
                    ref={(el) => {
                      inputRefs.current[`${item.id}-unit`] = el;
                    }}
                    type="text"
                    list="conduce-units-list"
                    className="conduce-editable cell-input cell-center conduce-uppercase"
                    value={item.unit}
                    onChange={(e) => onUpdateItem(item.id, { unit: e.target.value.toUpperCase() })}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && index === doc.items.length - 1) {
                        e.preventDefault();
                        autoRowDescRef.current?.focus();
                      }
                    }}
                    placeholder="UNIDAD"
                    aria-label={`Unidad de medida ítem ${index + 1}`}
                  />
                </td>
                <td className="col-actions no-print">
                  <button
                    type="button"
                    className="row-delete-btn"
                    onClick={() => onDeleteItem(item.id)}
                    title="Eliminar fila"
                    aria-label={`Eliminar fila ${index + 1}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}

            {/* Auto-expanding editable row: typing here automatically adds the material and appends a new row below */}
            {showAutoAppendRow && (
              <tr
                key="auto-append-row"
                className={`conduce-auto-row ${autoRowIsExtraBeyondMin ? 'no-print' : ''}`}
              >
                <td className="col-item cell-center auto-row-index">
                  <span className="no-print">{doc.items.length + 1}</span>
                </td>
                <td className="col-desc">
                  <input
                    ref={autoRowDescRef}
                    type="text"
                    list="conduce-catalog-list"
                    className="conduce-editable cell-input conduce-uppercase"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) createRowFromDraft('desc', e.target.value);
                    }}
                    placeholder="Escribe aquí para agregar otro material..."
                    aria-label="Agregar nuevo material"
                  />
                </td>
                <td className="col-qty">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    className="conduce-editable cell-input cell-right"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) createRowFromDraft('qty', e.target.value);
                    }}
                    placeholder=""
                    aria-label="Cantidad nuevo material"
                  />
                </td>
                <td className="col-unit">
                  <input
                    type="text"
                    list="conduce-units-list"
                    className="conduce-editable cell-input cell-center conduce-uppercase"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) createRowFromDraft('unit', e.target.value);
                    }}
                    placeholder=""
                    aria-label="Unidad nuevo material"
                  />
                </td>
                <td className="col-actions no-print">&nbsp;</td>
              </tr>
            )}

            {/* Remaining ruled lines when fewer than 6 rows exist (clicking focuses the editable row) */}
            {Array.from({ length: staticFillerCount }).map((_, idx) => (
              <tr
                key={`filler-${idx}`}
                className="conduce-filler-row"
                onClick={() => autoRowDescRef.current?.focus()}
                aria-hidden="true"
              >
                <td className="col-item cell-center">&nbsp;</td>
                <td className="col-desc">&nbsp;</td>
                <td className="col-qty">&nbsp;</td>
                <td className="col-unit">&nbsp;</td>
                <td className="col-actions no-print">&nbsp;</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="conduce-totals-row">
              <td colSpan={2} className="totals-label">
                TOTAL DE ÍTEMS REGISTRADOS: {activeItemCount}
              </td>
              <td className="cell-right cell-bold">
                {Number.isInteger(totalQuantity) ? totalQuantity : totalQuantity.toFixed(2)}
              </td>
              <td className="cell-center">CANT. TOTAL</td>
              <td className="col-actions no-print"></td>
            </tr>
          </tfoot>
        </table>

        {!printPreviewMode && (
          <div className="conduce-table-toolbar no-print">
            <button
              type="button"
              className="manual-add-row-btn"
              onClick={onAddEmptyItem}
            >
              <Plus size={14} />
              Agregar fila manualmente
            </button>
            <span className="inline-edit-hint">
              Haz clic en cualquier campo o celda para editar directamente
            </span>
          </div>
        )}
      </section>

      {/* SIGNATURES FOOTER */}
      <footer className="conduce-signatures" aria-label="Firmas de Conformidad">
        <div className="signature-block">
          <div className="signature-space" />
          <div className="signature-line" />
          <div className="signature-role">Despachado</div>
          <input
            type="text"
            className="conduce-editable signature-name-input"
            value={doc.dispatcher}
            onChange={(e) => onUpdateField('dispatcher', e.target.value)}
            placeholder="Nombre y firma"
            aria-label="Firma de despachado"
          />
        </div>

        <div className="signature-block">
          <div className="signature-space" />
          <div className="signature-line" />
          <div className="signature-role">Recibido</div>
          <input
            type="text"
            className="conduce-editable signature-name-input"
            value={doc.recipient}
            onChange={(e) => onUpdateField('recipient', e.target.value)}
            placeholder="Nombre y firma"
            aria-label="Firma de recibido"
          />
        </div>
      </footer>

      <div className="conduce-print-footer">
        <span>DOCUMENTO INTERNO DE CONTROL DE SALIDA DE ALMACÉN — ISM</span>
        <span>
          {doc.number} | {doc.date}
        </span>
      </div>
    </div>
  );
};
