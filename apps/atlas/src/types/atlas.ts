export type Locale = 'es' | 'en';

export type AtlasViewMode = 'groups' | 'places' | 'pulse';

export type GroupCriterionKey =
  | 'fwci'
  | 'top10'
  | 'momentum3y'
  | 'openScience'
  | 'geoBreadth'
  | 'perAuthor'
  | 'collabRate'
  | 'alpha';

export type PlaceDenominator = 'population' | 'gdp' | 'area' | 'localShare';

export type PlaceSortKey =
  | 'attentionGap'
  | 'papers'
  | 'localShare'
  | 'externalShare'
  | 'groupsCount'
  | 'alpha';

export type AttributionTier = 'ROR' | 'Affiliation + PIs';

export type ThematicPillarId =
  | 'urban_mobility'
  | 'spatial_economics'
  | 'demography_migration'
  | 'complex_networks'
  | 'geoai_sensing'
  | 'urban_planning'
  | 'climate_resilience'
  | 'housing_inequality';

export interface ThemeSpecialization {
  id: string;
  labelEs: string;
  labelEn: string;
  pillar: ThematicPillarId;
  sharePct: number; // 0-100
  rca: number; // Revealed Comparative Advantage (>= 1.5 = specialist)
}

export interface YearlyPoint {
  year: number;
  articles: number;
  preprints: number;
}

export interface GroupMetrics {
  fwci: number; // Field-Weighted Citation Impact
  top10Pct: number; // % papers in global top 10%
  momentum3yPct: number; // 3-year output growth %
  openSciencePct: number; // % OA + open code/data
  geoBreadth: number; // distinct countries/cities studied
  perAuthor: number; // annual fractionalized output per active PI
  collabRatePct: number; // % international inter-group collaboration
}

export interface GroupPercentiles {
  fwci: number;
  top10Pct: number;
  momentum3yPct: number;
  openSciencePct: number;
  geoBreadth: number;
  perAuthor: number;
  collabRatePct: number;
}

export interface ResearchGroup {
  id: string;
  name: string;
  shortName: string;
  institution: string;
  city: string;
  country: string;
  countryIso3: string;
  region: string;
  lon: number;
  lat: number;
  attribution: AttributionTier;
  rorId?: string;
  articlesCount: number;
  preprintsCount: number;
  activePis: number;
  monthlyPapers: number;
  monthlyDeltaPct: number;
  /** Backend share (0–100) of geo-tagged papers by this group that study its own country */
  domesticSharePct?: number;
  dominantPillar: ThematicPillarId;
  metrics: GroupMetrics;
  percentiles: GroupPercentiles;
  themes: ThemeSpecialization[];
  yearly: YearlyPoint[];
  summaryEs: string;
  summaryEn: string;
}

export interface StudiedPlace {
  id: string;
  name: string;
  nameEs: string;
  kind: 'country' | 'city';
  countryName: string;
  countryIso3: string;
  region: string;
  lon: number;
  lat: number;
  populationM: number; // millions
  gdpB: number; // USD billions
  areaKm2: number; // thousands km2
  papersStudied: number;
  /** Fractionalized paper count (1/k per paper studying k countries), aligned with expectedPop/Gdp/Area */
  weightedPapers?: number;
  localPapers: number;
  externalPapers: number;
  localSharePct: number; // 0-100
  activeGroupsCount: number;
  /** Ratio of scientific attention share to denominator share (1.0 = parity; <0.4 = epistemic desert) */
  attentionPerPop: number;
  attentionPerGdp: number;
  attentionPerArea: number;
  /** Papers this place would receive if attention matched its share of world population / GDP / area */
  expectedPop?: number;
  expectedGdp?: number;
  expectedArea?: number;
  isNewThisMonth?: boolean;
  topThemes: string[];
  yearly: YearlyPoint[];
}

export interface OdFlow {
  id: string;
  groupId: string;
  placeId: string;
  placeIso3: string;
  papers: number;
  isLocal: boolean;
}

export interface CollabEdge {
  sourceGroupId: string;
  targetGroupId: string;
  sharedPapers: number;
}

export interface PaperRecord {
  id: string;
  title: string;
  groupId: string;
  groupShortName: string;
  authorsLabel: string;
  venue: string;
  month: string; // YYYY-MM
  date: string; // YYYY-MM-DD
  kind: 'article' | 'preprint';
  fwci: number;
  isOpenAccess: boolean;
  hasCode: boolean;
  doi: string;
  studiedPlaceIds: string[];
  studiedPlaceLabels: string[];
  pillar: ThematicPillarId;
}

export interface MonthlyBucket {
  month: string; // YYYY-MM
  labelEs: string;
  labelEn: string;
  articles: number;
  preprints: number;
  newPlacesCount: number;
}

export interface MonthlyPulseData {
  latestMonth: string;
  series: MonthlyBucket[];
  risingGroupIds: string[];
  newlyStudiedPlaceIds: string[];
}

export interface AuditMetadata {
  generatedAt: string;
  windowLabel: string;
  recentSinceIso?: string;
  corpusArticles: number;
  corpusPreprints: number;
  geoparsingPrecision: number; // 0-1
  geoparsingRecall: number; // 0-1
  geoparsingF1: number; // 0-1
  auditSampleSize: number;
  rorCoveragePct: number;
  dataSources: string[];
  notesEs: string;
  notesEn: string;
}

export interface HistoryYear {
  year: number;
  works: number;
  preprints: number;
  openAccess: number;
  themes: Partial<Record<ThematicPillarId, number>>;
}

/** Publication history of one scope: the corpus, a group or a studied country. */
export interface PublicationHistoryEntry {
  /** Aligned with PublicationHistory.months */
  monthly: { articles: number; preprints: number }[];
  yearly: HistoryYear[];
}

export interface PublicationHistory {
  months: string[];
  corpus: PublicationHistoryEntry;
  groups: Record<string, PublicationHistoryEntry>;
  places: Record<string, PublicationHistoryEntry>;
}

export interface AtlasData {
  version: string;
  source: 'live' | 'sample';
  groups: ResearchGroup[];
  places: StudiedPlace[];
  odFlows: OdFlow[];
  collabEdges: CollabEdge[];
  papers: PaperRecord[];
  pulse: MonthlyPulseData;
  history?: PublicationHistory;
  audit: AuditMetadata;
}
