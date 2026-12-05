import React from 'react';
import { Clock, FileText, Printer, Trash2, X } from 'lucide-react';
import { SavedConduce } from '../types/conduce';

interface HistoryModalProps {
  isOpen: boolean;
  history: SavedConduce[];
  onClose: () => void;
  onLoadConduce: (saved: SavedConduce) => void;
  onDeleteConduce: (id: string) => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({
  isOpen,
  history,
  onClose,
  onLoadConduce,
  onDeleteConduce,
}) => {
  if (!isOpen) return null;

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div className="modal-card modal-md" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Historial de Conduces">
        <div className="modal-header">
          <div className="modal-title-group">
            <Clock size={18} />
            <div>
              <h3>Historial de Conduces Emitidos</h3>
              <p>Se guardan automáticamente al imprimir o iniciar un nuevo conduce.</p>
            </div>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {history.length === 0 ? (
            <div className="empty-history">
              <FileText size={32} />
              <p>Aún no hay conduces guardados en el historial.</p>
              <span>Cuando imprimas o crees un nuevo conduce, aparecerá aquí para consulta o reimpresión.</span>
            </div>
          ) : (
            <div className="history-list">
              {history.map((item) => {
                const totalQty = item.items.reduce((s, r) => s + r.quantity, 0);
                return (
                  <div key={item.id} className="history-card">
                    <div className="history-card-main">
                      <div className="history-card-top">
                        <span className="history-num">{item.number}</span>
                        <span className="history-date">
                          {item.date} · {item.time}
                        </span>
                        {item.printed && (
                          <span className="printed-pill">
                            <Printer size={11} /> Impreso
                          </span>
                        )}
                      </div>
                      <div className="history-meta">
                        <span>
                          <strong>Destino:</strong> {item.destination || 'Sin destino'}
                        </span>
                        <span>
                          <strong>Retira:</strong> {item.recipient || 'Sin especificar'}
                        </span>
                      </div>
                      <div className="history-items-summary">
                        {item.items.length} ítem(s) · Total: {totalQty} —{' '}
                        {item.items
                          .slice(0, 3)
                          .map((i) => `${i.quantity} ${i.description}`)
                          .join(', ')}
                        {item.items.length > 3 ? ` (+${item.items.length - 3} más)` : ''}
                      </div>
                    </div>

                    <div className="history-card-actions">
                      <button
                        type="button"
                        className="btn-secondary"
                        onClick={() => {
                          onLoadConduce(item);
                          onClose();
                        }}
                      >
                        Abrir
                      </button>
                      <button
                        type="button"
                        className="mini-btn mini-btn-danger"
                        onClick={() => onDeleteConduce(item.id)}
                        title="Eliminar del historial"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
