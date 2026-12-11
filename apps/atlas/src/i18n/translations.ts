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
  { es: string; en: string; shortEs: string; shortEn: string; unit: string }
> = {
  fwci: {
    es: 'Impacto FWCI',
    en: 'Impact FWCI',
    shortEs: 'FWCI',
    shortEn: 'FWCI',
    unit: '×'
  },
  top10: {
    es: 'Top 10% citas',
    en: 'Top 10% share',
    shortEs: 'Top 10%',
    shortEn: 'Top 10%',
    unit: '%'
  },
  momentum3y: {
    es: 'Impulso 3 años',
    en: 'Momentum 3y',
    shortEs: '3a',
    shortEn: '3y',
    unit: '%'
  },
  openScience: {
    es: 'Acceso abierto (OA)',
    en: 'Open access (OA)',
    shortEs: 'OA',
    shortEn: 'OA',
    unit: '%'
  },
  geoBreadth: {
    es: 'Amplitud geográfica',
    en: 'Geo breadth',
    shortEs: 'Lugares',
    shortEn: 'Places',
    unit: ''
  },
  perAuthor: {
    es: 'Impacto / autor',
    en: 'Impact / author',
    shortEs: '/aut',
    shortEn: '/auth',
    unit: ''
  },
  collabRate: {
    es: 'Centralidad colab.',
    en: 'Collab. centrality',
    shortEs: 'Colab.',
    shortEn: 'Collab',
    unit: '%'
  },
  alpha: {
    es: 'Orden A–Z',
    en: 'A–Z order',
    shortEs: 'A–Z',
    shortEn: 'A–Z',
    unit: ''
  }
};

export const PLACE_DENOMINATOR_LABELS: Record<PlaceDenominator, { es: string; en: string }> = {
  population: { es: 'vs. Población', en: 'vs. Population' },
  gdp: { es: 'vs. PIB', en: 'vs. GDP' },
  area: { es: 'vs. Área', en: 'vs. Area' },
  localShare: { es: 'Local vs. Paracaídas', en: 'Local vs. Parachute' }
};

export const PLACE_SORT_LABELS: Record<PlaceSortKey, { es: string; en: string }> = {
  attentionGap: { es: 'Brecha epistémica', en: 'Epistemic gap' },
  papers: { es: 'Artículos totales', en: 'Total papers' },
  localShare: { es: 'Autoría local', en: 'Local authorship' },
  externalShare: { es: 'Ciencia paracaídas', en: 'Parachute share' },
  groupsCount: { es: 'Grupos que estudian', en: 'Studying groups' },
  alpha: { es: 'Orden A–Z', en: 'A–Z order' }
};

export const VIEW_LABELS: Record<AtlasViewMode, { es: string; en: string }> = {
  groups: { es: 'Atlas de grupos', en: 'Groups atlas' },
  places: { es: 'Dónde mira la ciencia', en: 'Where science looks' },
  pulse: { es: 'Pulso mensual', en: 'Monthly pulse' }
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
    brandTitle: 'ScholarPulse',
    brandSubtitle: 'Atlas cartográfico de investigación',
    spin: 'Girar',
    spinning: 'Girando',
    soundOn: 'Sonido activo',
    soundOff: 'Silencio',
    zoomIn: 'Enfocar región',
    zoomGlobal: 'Vista global',
    allThemes: 'Todos los temas',
    allRegions: 'Todas las regiones',
    filterTheme: 'Tema',
    filterRegion: 'Región',
    sortBy: 'Ordenar',
    methodology: 'Metodología y datos',
    fullDossier: 'Expediente completo',
    close: 'Cerrar',
    articles: 'Artículos',
    preprints: 'Preprints',
    activePis: 'Autores núcleo',
    noCompositeNote: 'Siete criterios independientes, cada uno con su percentil en el campo. No se agregan en una puntuación única.',
    specializations: 'Especialización temática',
    studiedPlaces: 'Lugares más estudiados',
    studyingGroups: 'Grupos que estudian este lugar',
    partnerLabs: 'Laboratorios colaboradores',
    recentPapers: 'Publicaciones recientes',
    yearlyTrajectory: 'Evolución anual 2018–2026',
    localStudy: 'Estudio local',
    externalStudy: 'Estudio externo',
    collabLinks: 'Colaboración',
    odArcs: 'Arcos OD',
    epistemicDesert: 'Desierto epistémico',
    parity: 'Paridad 1.0×',
    overRepresented: 'Alta atención',
    populationM: 'Población (M)',
    gdpB: 'PIB (MM USD)',
    areaKm2: 'Superficie (mil km²)',
    localAuthorship: 'Autoría local',
    externalAuthorship: 'Autoría externa',
    papersStudied: 'Publicaciones sobre el lugar',
    groupsStudying: 'Grupos activos',
    attentionVsPop: 'Atención vs. población',
    attentionVsGdp: 'Atención vs. PIB',
    attentionVsArea: 'Atención vs. área',
    risingThisMonth: 'Mayor impulso (3 años)',
    newPlacesThisMonth: 'Desiertos epistémicos',
    monthlyVolume: 'Flujo mensual automatizado',
    allTypes: 'Todos',
    articlesOnly: 'Artículos',
    preprintsOnly: 'Preprints',
    openAccess: 'Acceso abierto',
    openCode: 'Código',
    typeToJump: 'Escribe para saltar',
    shortcutsTitle: 'Atajos de teclado',
    auditMetricsTitle: 'Auditoría de geoparser y atribución',
    precision: 'Precisión',
    recall: 'Cobertura',
    f1Score: 'F1',
    auditSample: 'Muestra auditada',
    rorCoverage: 'Cobertura ROR',
    downloadsTitle: 'Exportar tablas CSV',
    downloadGroups: 'Grupos (CSV)',
    downloadPlaces: 'Lugares (CSV)',
    downloadFlows: 'Flujos OD (CSV)',
    downloadPapers: 'Publicaciones (CSV)',
    liveDataBadge: 'Dataset del pipeline activo',
    sampleDataBadge: 'Dataset de referencia integrado',
    noResultsFilter: 'Ningún elemento coincide con los filtros activos.',
    resetFilters: 'Restablecer filtros',
    specialistTag: 'Especialista',
    monthActivity: 'Actividad mensual',
    openDoi: 'DOI'
  },
  en: {
    brandTitle: 'ScholarPulse',
    brandSubtitle: 'Cartographic research atlas',
    spin: 'Spin',
    spinning: 'Spinning',
    soundOn: 'Sound on',
    soundOff: 'Muted',
    zoomIn: 'Focus region',
    zoomGlobal: 'Global plate',
    allThemes: 'All themes',
    allRegions: 'All regions',
    filterTheme: 'Theme',
    filterRegion: 'Region',
    sortBy: 'Sort',
    methodology: 'Methodology & audit',
    fullDossier: 'Full dossier',
    close: 'Close',
    articles: 'Articles',
    preprints: 'Preprints',
    activePis: 'Core authors',
    noCompositeNote: 'Seven independent criteria, each with its field percentile. They are never folded into one score.',
    specializations: 'Thematic specialization',
    studiedPlaces: 'Top studied places',
    studyingGroups: 'Groups studying this place',
    partnerLabs: 'Partner laboratories',
    recentPapers: 'Recent publications',
    yearlyTrajectory: 'Yearly output 2018–2026',
    localStudy: 'Local study',
    externalStudy: 'External study',
    collabLinks: 'Collaborations',
    odArcs: 'OD arcs',
    epistemicDesert: 'Epistemic desert',
    parity: 'Parity 1.0×',
    overRepresented: 'High attention',
    populationM: 'Population (M)',
    gdpB: 'GDP ($B USD)',
    areaKm2: 'Area (k km²)',
    localAuthorship: 'Local authorship',
    externalAuthorship: 'External authorship',
    papersStudied: 'Papers on place',
    groupsStudying: 'Studying groups',
    attentionVsPop: 'Attention vs. pop.',
    attentionVsGdp: 'Attention vs. GDP',
    attentionVsArea: 'Attention vs. area',
    risingThisMonth: 'Fastest-growing (3y)',
    newPlacesThisMonth: 'Epistemic deserts',
    monthlyVolume: 'Automated monthly stream',
    allTypes: 'All',
    articlesOnly: 'Articles',
    preprintsOnly: 'Preprints',
    openAccess: 'Open access',
    openCode: 'Code',
    typeToJump: 'Type to jump',
    shortcutsTitle: 'Keyboard shortcuts',
    auditMetricsTitle: 'Geoparsing & attribution audit',
    precision: 'Precision',
    recall: 'Recall',
    f1Score: 'F1',
    auditSample: 'Audited sample',
    rorCoverage: 'ROR coverage',
    downloadsTitle: 'Download CSV tables',
    downloadGroups: 'Groups (CSV)',
    downloadPlaces: 'Places (CSV)',
    downloadFlows: 'OD flows (CSV)',
    downloadPapers: 'Papers (CSV)',
    liveDataBadge: 'Live pipeline dataset',
    sampleDataBadge: 'Built-in reference dataset',
    noResultsFilter: 'No entries match the current filters.',
    resetFilters: 'Reset filters',
    specialistTag: 'Specialist',
    monthActivity: 'Monthly activity',
    openDoi: 'DOI'
  }
};
