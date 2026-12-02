// Stan projektu + zdarzenia zmiany.
import { uid } from './util.js';
const listeners = new Set();
export function newProject(name = 'Nowy projekt') {
  return {
    id: uid('prj'), name, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), demo: false, version: 1,
    files: [],        // {id, name, ext, size, source, options, status, sheets:[...], error}
    analysis: null,   // wynik workera: {tables, pairs, analyzedAt}
    overrides: { tableRole: {}, tableSubtype: {}, grain: {}, columnMeaning: {}, mappings: {}, relationships: null, decisions: {}, diagramPos: {}, excludedColumns: {} },
    settings: { refresh: null, users: null }
  };
}
export const state = { project: newProject(), derived: null, busy: null, route: 'dashboard', ui: { previewTable: null, profileTable: null, selectedEdge: null } };
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function emit(reason) { state.project.updatedAt = new Date().toISOString(); for (const fn of listeners) fn(reason); }
