import React, { useState } from 'react';
import { BookOpen, Plus, RotateCcw, Search, Trash2, X, Check } from 'lucide-react';
import { MaterialCatalogItem } from '../types/conduce';
import { DEFAULT_CATALOG, STANDARD_UNITS } from '../data/defaultCatalog';

interface CatalogModalProps {
  isOpen: boolean;
  catalog: MaterialCatalogItem[];
  onClose: () => void;
  onSaveCatalog: (next: MaterialCatalogItem[]) => void;
  onQuickAddToConduce: (item: MaterialCatalogItem) => void;
}

export const CatalogModal: React.FC<CatalogModalProps> = ({
  isOpen,
  catalog,
  onClose,
  onSaveCatalog,
  onQuickAddToConduce,
}) => {
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [defaultUnit, setDefaultUnit] = useState('UNIDAD');
  const [aliasesText, setAliasesText] = useState('');

  if (!isOpen) return null;

  const resetForm = () => {
    setEditingId(null);
    setCode('');
    setName('');
    setDefaultUnit('UNIDAD');
    setAliasesText('');
  };

  const handleEdit = (item: MaterialCatalogItem) => {
    setEditingId(item.id);
    setCode(item.code);
    setName(item.name);
    setDefaultUnit(item.defaultUnit);
    setAliasesText(item.aliases.join(', '));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim().toUpperCase();
    if (!cleanName) return;

    const cleanCode = code.trim().toUpperCase() || `ISM-${String(catalog.length + 1).padStart(3, '0')}`;
    const cleanUnit = defaultUnit.trim().toUpperCase() || 'UNIDAD';
    const parsedAliases = aliasesText
      .split(',')
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean);

    if (editingId) {
      const updated = catalog.map((item) =>
        item.id === editingId
          ? { ...item, code: cleanCode, name: cleanName, defaultUnit: cleanUnit, aliases: parsedAliases }
          : item
      );
      onSaveCatalog(updated);
    } else {
      const created: MaterialCatalogItem = {
        id: `cat-${Date.now()}`,
        code: cleanCode,
        name: cleanName,
        defaultUnit: cleanUnit,
        aliases: parsedAliases,
      };
      onSaveCatalog([created, ...catalog]);
    }

    resetForm();
  };

  const handleDelete = (id: string) => {
    onSaveCatalog(catalog.filter((item) => item.id !== id));
    if (editingId === id) resetForm();
  };

  const handleResetDefaults = () => {
    if (window.confirm('¿Restaurar el catálogo precargado de materiales ISM?')) {
      onSaveCatalog(DEFAULT_CATALOG);
      resetForm();
    }
  };

  const filtered = catalog.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.code.toLowerCase().includes(q) ||
      item.aliases.some((a) => a.toLowerCase().includes(q))
    );
  });

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div className="modal-card modal-lg" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Catálogo de Materiales">
        <div className="modal-header">
          <div className="modal-title-group">
            <BookOpen size={18} />
            <div>
              <h3>Base de Datos Local de Materiales</h3>
              <p>El asistente usa este catálogo para estandarizar nombres en MAYÚSCULAS, códigos y unidades.</p>
            </div>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* Add / Edit Form */}
          <form className="catalog-form" onSubmit={handleSubmit}>
            <div className="catalog-form-grid catalog-form-grid-no-code">
              <div className="form-field form-field-wide">
                <label>Nombre Oficial del Material (MAYÚSCULAS) *</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value.toUpperCase())}
                  placeholder="EJ. RACKS METÁLICOS DE EXHIBICIÓN"
                  required
                />
              </div>

              <div className="form-field">
                <label>Unidad por Defecto</label>
                <select value={defaultUnit} onChange={(e) => setDefaultUnit(e.target.value)}>
                  {STANDARD_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="catalog-form-bottom">
              <div className="form-field form-field-grow">
                <label>Sinónimos / Palabras clave de dictado (separados por coma)</label>
                <input
                  type="text"
                  value={aliasesText}
                  onChange={(e) => setAliasesText(e.target.value)}
                  placeholder="ej. rack, racks, estante, estanteria"
                />
              </div>
              <div className="catalog-form-actions">
                {editingId && (
                  <button type="button" className="btn-secondary" onClick={resetForm}>
                    Cancelar
                  </button>
                )}
                <button type="submit" className="btn-primary">
                  {editingId ? <Check size={15} /> : <Plus size={15} />}
                  {editingId ? 'Guardar cambios' : 'Agregar al catálogo'}
                </button>
              </div>
            </div>
          </form>

          {/* Search & Reset bar */}
          <div className="catalog-toolbar">
            <div className="search-input-wrap">
              <Search size={14} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nombre, código o sinónimo..."
              />
            </div>
            <button type="button" className="btn-ghost" onClick={handleResetDefaults}>
              <RotateCcw size={14} />
              Restaurar precargados
            </button>
          </div>

          {/* Catalog Table */}
          <div className="catalog-list-wrap">
            <table className="catalog-table">
              <thead>
                <tr>
                  <th>Material</th>
                  <th>Unidad</th>
                  <th>Sinónimos de voz</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td className="bold-cell">{item.name}</td>
                    <td>
                      <span className="unit-pill">{item.defaultUnit}</span>
                    </td>
                    <td className="aliases-cell">{item.aliases.join(', ') || '—'}</td>
                    <td className="catalog-row-actions">
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => onQuickAddToConduce(item)}
                        title="Agregar 1 al conduce actual"
                      >
                        + Conduce
                      </button>
                      <button
                        type="button"
                        className="mini-btn"
                        onClick={() => handleEdit(item)}
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        className="mini-btn mini-btn-danger"
                        onClick={() => handleDelete(item.id)}
                        aria-label={`Eliminar ${item.name}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={4} className="empty-table-cell">
                      No hay materiales que coincidan con "{search}".
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
