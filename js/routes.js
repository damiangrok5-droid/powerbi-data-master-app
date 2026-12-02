export const GROUPS = [{ id: 'dane', label: 'Dane' }, { id: 'analiza', label: 'Analiza' }, { id: 'model', label: 'Model' }, { id: 'wdrozenie', label: 'Wdrożenie' }];
export const ROUTES = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', group: 'dane', module: 'dashboard' },
  { id: 'import', label: 'Import danych', icon: 'upload', group: 'dane', module: 'importer' },
  { id: 'sources', label: 'Lista źródeł', icon: 'folder', group: 'dane', module: 'sources' },
  { id: 'preview', label: 'Podgląd danych', icon: 'table', group: 'dane', module: 'preview' },
  { id: 'profiling', label: 'Profilowanie danych', icon: 'activity', group: 'analiza', module: 'profiling' },
  { id: 'quality', label: 'Jakość danych', icon: 'shield', group: 'analiza', module: 'qualityView' },
  { id: 'mapping', label: 'Mapowanie kolumn', icon: 'merge', group: 'analiza', module: 'mappingView' },
  { id: 'grain', label: 'Poziom szczegółowości', icon: 'layers', group: 'analiza', module: 'grainView' },
  { id: 'relations', label: 'Relacje', icon: 'link', group: 'analiza', module: 'relationsView' },
  { id: 'model', label: 'Projekt modelu', icon: 'box', group: 'model', module: 'modelView' },
  { id: 'diagram', label: 'Diagram modelu', icon: 'diagram', group: 'model', module: 'diagram' },
  { id: 'powerquery', label: 'Transformacje Power Query', icon: 'code', group: 'model', module: 'pqView' },
  { id: 'dax', label: 'Miary DAX', icon: 'sigma', group: 'model', module: 'daxView' },
  { id: 'performance', label: 'Wydajność', icon: 'gauge', group: 'model', module: 'perfView' },
  { id: 'architecture', label: 'Rekomendowana architektura', icon: 'building', group: 'model', module: 'archView' },
  { id: 'questions', label: 'Pytania i decyzje', icon: 'help', group: 'wdrozenie', module: 'questionsView' },
  { id: 'plan', label: 'Plan wdrożenia', icon: 'checklist', group: 'wdrozenie', module: 'planView' },
  { id: 'export', label: 'Eksport dokumentacji', icon: 'download', group: 'wdrozenie', module: 'exportView' }
];
