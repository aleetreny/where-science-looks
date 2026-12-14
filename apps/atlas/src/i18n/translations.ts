import type {
  AtlasViewMode,
  GroupCriterionKey,
  Locale,
  PlaceDenominator,
  PlaceSortKey,
  ThematicPillarId
} from '../types/atlas';

// Pillars are told apart by name, not hue: eight graphite tones for the rare place a mark is needed.
export const PILLAR_COLORS: Record<ThematicPillarId, string> = {
  urban_mobility: '#2B2D2A',
  spatial_economics: '#3E403C',
  demography_migration: '#51534E',
  complex_networks: '#5E605A',
  geoai_sensing: '#6C6E68',
  urban_planning: '#7B7D76',
  climate_resilience: '#8A8B84',
  housing_inequality: '#999A93'
};

export const PILLAR_LABELS: Record<ThematicPillarId, { es: string; en: string }> = {
  urban_mobility: { es: 'Movilidad y transporte', en: 'Mobility & transport' },
  spatial_economics: { es: 'Economía urbana y vivienda', en: 'Urban econ & housing' },
  demography_migration: { es: 'Demografía y migración', en: 'Demography & migration' },
  complex_networks: { es: 'Redes y complejidad espacial', en: 'Spatial networks & complexity' },
  geoai_sensing: { es: 'SIG, GeoIA y teledetección', en: 'GIS, GeoAI & sensing' },
  urban_planning: { es: 'Planificación y sostenibilidad', en: 'Urban planning & sustainability' },
  climate_resilience: { es: 'Clima urbano y resiliencia', en: 'Urban climate & hazards' },
  housing_inequality: { es: 'Desigualdad y salud espacial', en: 'Spatial inequality & health' }
};

export const GROUP_CRITERIA_LABELS: Record<
  GroupCriterionKey,
  { es: string; en: string; hintEs: string; hintEn: string }
> = {
  fwci: {
    es: 'Impacto de citas',
    en: 'Citation impact',
    hintEs:
      'Cuántas veces se citan sus artículos frente a la media mundial de su campo y año (1× = media mundial). Mediana de sus artículos 2018–2025.',
    hintEn:
      'How often its articles are cited versus the world average for their field and year (1× = world average). Median of its 2018–2025 articles.'
  },
  top10: {
    es: 'Entre los más citados',
    en: 'Among most cited',
    hintEs: 'Porcentaje de sus artículos que están en el 10% más citado del atlas cada año.',
    hintEn: 'Share of its articles that land in the atlas top 10% most cited each year.'
  },
  momentum3y: {
    es: 'Crecimiento reciente',
    en: 'Recent growth',
    hintEs:
      'Cambio anual de su producción en 2024–2026 frente a 2021–2023 (suavizado para que los grupos pequeños no oscilen).',
    hintEn:
      'Yearly change in output, 2024–2026 vs. 2021–2023 (smoothed so small groups do not swing wildly).'
  },
  openScience: {
    es: 'Acceso abierto',
    en: 'Open access',
    hintEs: 'Porcentaje de sus trabajos que cualquiera puede leer gratis.',
    hintEn: 'Share of its works that anyone can read for free.'
  },
  geoBreadth: {
    es: 'Reparto entre países',
    en: 'Country spread',
    hintEs:
      'Número efectivo de países (índice de Hill): a cuántos países estudiados a partes iguales equivale su reparto. Siempre es menor o igual que el total de países estudiados.',
    hintEn:
      'Effective number of countries (Hill diversity): how many equally studied countries its attention is worth. Always less than or equal to total countries studied.'
  },
  perAuthor: {
    es: 'Impacto por autor',
    en: 'Impact per author',
    hintEs: 'Producción ponderada por citas dividida entre autores núcleo.',
    hintEn: 'Citation-weighted output divided by core authors.'
  },
  collabRate: {
    es: 'Colaboración entre grupos',
    en: 'Cross-group collaboration',
    hintEs: 'Con cuántos de los otros grupos del atlas ha firmado al menos un trabajo.',
    hintEn: 'How many of the other atlas groups it has co-authored at least one work with.'
  },
  alpha: {
    es: 'Nombre (A–Z)',
    en: 'Name (A–Z)',
    hintEs: '',
    hintEn: ''
  }
};

export const PLACE_DENOMINATOR_LABELS: Record<PlaceDenominator, { es: string; en: string }> = {
  population: { es: 'Por población', en: 'By population' },
  gdp: { es: 'Por PIB', en: 'By GDP' },
  area: { es: 'Por superficie', en: 'By area' },
  localShare: { es: 'Autoría local', en: 'Local authorship' }
};

export const PLACE_SORT_LABELS: Record<PlaceSortKey, { es: string; en: string }> = {
  attentionGap: { es: 'Menos estudiados primero', en: 'Least studied first' },
  papers: { es: 'Más trabajos', en: 'Most works' },
  localShare: { es: 'Más autoría local', en: 'Most local authorship' },
  externalShare: { es: 'Más estudiado desde fuera', en: 'Most studied from abroad' },
  groupsCount: { es: 'Más grupos estudiándolo', en: 'Most groups studying it' },
  alpha: { es: 'Nombre (A–Z)', en: 'Name (A–Z)' }
};

export const VIEW_LABELS: Record<
  AtlasViewMode,
  { es: string; en: string; questionEs: string; questionEn: string }
> = {
  groups: { es: 'Grupos', en: 'Groups', questionEs: 'quién investiga', questionEn: 'who leads' },
  places: { es: 'Lugares', en: 'Places', questionEs: 'qué se estudia', questionEn: 'what is studied' },
  pulse: { es: 'Publicaciones', en: 'Publications', questionEs: 'qué se publica', questionEn: 'what is published' }
};

export interface UiCopy {
  brandTitle: string;
  brandSubtitle: string;
  spin: string;
  spinning: string;
  soundOn: string;
  soundOff: string;
  zoomIn: string;
  zoomGlobal: string;
  allThemes: string;
  allRegions: string;
  filterTheme: string;
  filterRegion: string;
  sortBy: string;
  methodology: string;
  fullDossier: string;
  close: string;
  articles: string;
  preprints: string;
  activePis: string;
  noCompositeNote: string;
  specializations: string;
  studiedPlaces: string;
  studyingGroups: string;
  partnerLabs: string;
  recentPapers: string;
  yearlyTrajectory: string;
  localStudy: string;
  externalStudy: string;
  collabLinks: string;
  odArcs: string;
  epistemicDesert: string;
  parity: string;
  overRepresented: string;
  populationM: string;
  gdpB: string;
  areaKm2: string;
  localAuthorship: string;
  externalAuthorship: string;
  papersStudied: string;
  groupsStudying: string;
  attentionVsPop: string;
  attentionVsGdp: string;
  attentionVsArea: string;
  risingThisMonth: string;
  newPlacesThisMonth: string;
  monthlyVolume: string;
  allTypes: string;
  articlesOnly: string;
  preprintsOnly: string;
  openAccess: string;
  openCode: string;
  typeToJump: string;
  shortcutsTitle: string;
  auditMetricsTitle: string;
  precision: string;
  recall: string;
  f1Score: string;
  auditSample: string;
  rorCoverage: string;
  downloadsTitle: string;
  downloadGroups: string;
  downloadPlaces: string;
  downloadFlows: string;
  downloadPapers: string;
  liveDataBadge: string;
  sampleDataBadge: string;
  noResultsFilter: string;
  resetFilters: string;
  specialistTag: string;
  monthActivity: string;
  openDoi: string;
}

export const COPY: Record<Locale, UiCopy> = {
  es: {
    brandTitle: 'Dónde mira la ciencia',
    brandSubtitle: 'Ciencia espacial · 2018–2026',
    spin: 'Girar',
    spinning: 'Girando',
    soundOn: 'Sonido activo',
    soundOff: 'Silencio',
    zoomIn: 'Enfocar selección',
    zoomGlobal: 'Ver mundo',
    allThemes: 'Todos los temas',
    allRegions: 'Todas las regiones',
    filterTheme: 'Tema',
    filterRegion: 'Región',
    sortBy: 'Ordenar',
    methodology: 'Cómo se calcula',
    fullDossier: 'Ficha completa',
    close: 'Cerrar',
    articles: 'Artículos',
    preprints: 'Preprints',
    activePis: 'Autores',
    noCompositeNote: 'Puesto = posición entre todos los grupos del atlas (1.º = el más alto). Cada criterio se mide por separado; no hay nota global.',
    specializations: 'Temas',
    studiedPlaces: 'Países que más estudia',
    studyingGroups: 'Grupos que más lo estudian',
    partnerLabs: 'Grupos con los que coescribe',
    recentPapers: 'Trabajos recientes y más citados',
    yearlyTrajectory: 'Trabajos por año, 2018–2026',
    localStudy: 'Por grupos locales',
    externalStudy: 'Por grupos de fuera',
    collabLinks: 'Colaboración',
    odArcs: 'Países estudiados',
    epistemicDesert: 'Muy poco estudiado',
    parity: 'Paridad 1.0×',
    overRepresented: 'Muy estudiado',
    populationM: 'Población (M)',
    gdpB: 'PIB (MM USD)',
    areaKm2: 'Superficie (mil km²)',
    localAuthorship: 'Firmado por grupos locales',
    externalAuthorship: 'Firmado desde fuera',
    papersStudied: 'Trabajos sobre el país',
    groupsStudying: 'Grupos que lo estudian',
    attentionVsPop: 'Atención según población',
    attentionVsGdp: 'Atención según PIB',
    attentionVsArea: 'Atención según superficie',
    risingThisMonth: 'Grupos que más crecen',
    newPlacesThisMonth: 'Países casi sin estudiar',
    monthlyVolume: 'Trabajos publicados cada mes',
    allTypes: 'Todos',
    articlesOnly: 'Artículos',
    preprintsOnly: 'Preprints',
    openAccess: 'Acceso abierto',
    openCode: 'Código',
    typeToJump: 'Escribe para saltar',
    shortcutsTitle: 'Atajos de teclado',
    auditMetricsTitle: 'Fiabilidad de los datos',
    precision: 'Lugares detectados correctos',
    recall: 'Resúmenes con lugar detectado',
    f1Score: 'F1',
    auditSample: 'Trabajos revisados a mano',
    rorCoverage: 'Grupos con identificador ROR',
    downloadsTitle: 'Descargar los datos (CSV)',
    downloadGroups: 'Grupos (CSV)',
    downloadPlaces: 'Lugares (CSV)',
    downloadFlows: 'Grupo → país estudiado (CSV)',
    downloadPapers: 'Publicaciones (CSV)',
    liveDataBadge: 'Datos reales de OpenAlex',
    sampleDataBadge: 'Datos de ejemplo (sin conexión)',
    noResultsFilter: 'Ningún elemento coincide con los filtros activos.',
    resetFilters: 'Restablecer filtros',
    specialistTag: 'Especialidad',
    monthActivity: 'Ordenado por',
    openDoi: 'DOI'
  },
  en: {
    brandTitle: 'Where Science Looks',
    brandSubtitle: 'Spatial science · 2018–2026',
    spin: 'Spin',
    spinning: 'Spinning',
    soundOn: 'Sound on',
    soundOff: 'Muted',
    zoomIn: 'Focus selection',
    zoomGlobal: 'World view',
    allThemes: 'All themes',
    allRegions: 'All regions',
    filterTheme: 'Theme',
    filterRegion: 'Region',
    sortBy: 'Sort',
    methodology: 'How it is computed',
    fullDossier: 'Full profile',
    close: 'Close',
    articles: 'Articles',
    preprints: 'Preprints',
    activePis: 'Authors',
    noCompositeNote: 'Rank = position among all atlas groups (1st = highest). Each criterion stands alone; there is no overall score.',
    specializations: 'Topics',
    studiedPlaces: 'Countries it studies most',
    studyingGroups: 'Groups studying it most',
    partnerLabs: 'Groups it co-authors with',
    recentPapers: 'Recent & most-cited works',
    yearlyTrajectory: 'Works per year, 2018–2026',
    localStudy: 'By local groups',
    externalStudy: 'By groups abroad',
    collabLinks: 'Collaborations',
    odArcs: 'Countries studied',
    epistemicDesert: 'Barely studied',
    parity: 'Parity 1.0×',
    overRepresented: 'Heavily studied',
    populationM: 'Population (M)',
    gdpB: 'GDP ($B USD)',
    areaKm2: 'Area (k km²)',
    localAuthorship: 'Written by local groups',
    externalAuthorship: 'Written from abroad',
    papersStudied: 'Works on the country',
    groupsStudying: 'Groups studying it',
    attentionVsPop: 'Attention by population',
    attentionVsGdp: 'Attention by GDP',
    attentionVsArea: 'Attention by area',
    risingThisMonth: 'Fastest-growing groups',
    newPlacesThisMonth: 'Barely studied countries',
    monthlyVolume: 'Works published each month',
    allTypes: 'All',
    articlesOnly: 'Articles',
    preprintsOnly: 'Preprints',
    openAccess: 'Open access',
    openCode: 'Code',
    typeToJump: 'Type to jump',
    shortcutsTitle: 'Keyboard shortcuts',
    auditMetricsTitle: 'How reliable the data is',
    precision: 'Detected places that are correct',
    recall: 'Abstracts with a detected place',
    f1Score: 'F1',
    auditSample: 'Works checked by hand',
    rorCoverage: 'Groups with a ROR identifier',
    downloadsTitle: 'Download the data (CSV)',
    downloadGroups: 'Groups (CSV)',
    downloadPlaces: 'Places (CSV)',
    downloadFlows: 'Group → studied country (CSV)',
    downloadPapers: 'Papers (CSV)',
    liveDataBadge: 'Real OpenAlex data',
    sampleDataBadge: 'Sample data (offline)',
    noResultsFilter: 'No entries match the current filters.',
    resetFilters: 'Reset filters',
    specialistTag: 'Specialty',
    monthActivity: 'Sorted by',
    openDoi: 'DOI'
  }
};
