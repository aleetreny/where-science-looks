import type {
  AtlasData,
  AuditMetadata,
  CollabEdge,
  MonthlyBucket,
  MonthlyPulseData,
  OdFlow,
  PaperRecord,
  PublicationHistory,
  PublicationHistoryEntry,
  ResearchGroup,
  StudiedPlace,
  ThematicPillarId,
  ThemeSpecialization,
  YearlyPoint
} from '../types/atlas';
import { enrichGroupPercentiles } from '../utils/wheelMath';
import { COUNTRY_NAME_ES, ISO3_TO_NUMERIC, toIso3 } from './countryIso';
import { SAMPLE_ATLAS_DATA } from './sample-atlas';

type RawObj = Record<string, unknown>;

const VALID_PILLARS: Set<ThematicPillarId> = new Set([
  'urban_mobility',
  'spatial_economics',
  'demography_migration',
  'complex_networks',
  'geoai_sensing',
  'urban_planning',
  'climate_resilience',
  'housing_inequality'
]);

const PIPELINE_THEME_TO_PILLAR: Record<string, ThematicPillarId> = {
  urban_economics_housing: 'spatial_economics',
  human_mobility_transport: 'urban_mobility',
  demography_migration: 'demography_migration',
  spatial_complexity_networks: 'complex_networks',
  gis_geoai_remote_sensing: 'geoai_sensing',
  urban_planning_sustainability: 'urban_planning',
  climate_hazards_resilience: 'climate_resilience',
  social_inequality_health: 'housing_inequality'
};

const PIPELINE_THEME_LABELS_ES: Record<string, string> = {
  urban_economics_housing: 'Economía urbana y vivienda',
  human_mobility_transport: 'Movilidad y transporte',
  demography_migration: 'Demografía y migración',
  spatial_complexity_networks: 'Complejidad y redes espaciales',
  gis_geoai_remote_sensing: 'SIG, GeoIA y teledetección',
  urban_planning_sustainability: 'Planificación y sostenibilidad',
  climate_hazards_resilience: 'Clima urbano y riesgos',
  social_inequality_health: 'Desigualdad espacial y salud'
};

const MONTH_NAMES_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MONTH_NAMES_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' && v.length > 0 ? v : fallback;
}

function num(v: unknown, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const parsed = Number(v);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function optionalNum(v: unknown): number | undefined {
  const n = num(v, Number.NaN);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : undefined;
}

function bool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function pickPillar(v: unknown): ThematicPillarId {
  const s = str(v, 'urban_mobility');
  if (VALID_PILLARS.has(s as ThematicPillarId)) return s as ThematicPillarId;
  return PIPELINE_THEME_TO_PILLAR[s] ?? 'urban_mobility';
}

function formatMonthLabel(ym: string, locale: 'es' | 'en'): string {
  const parts = ym.split('-');
  if (parts.length < 2) return ym;
  const monthIdx = Number(parts[1]) - 1;
  const yy = parts[0].slice(-2);
  if (monthIdx < 0 || monthIdx > 11) return ym;
  return `${(locale === 'es' ? MONTH_NAMES_ES : MONTH_NAMES_EN)[monthIdx]} ${yy}`;
}

function normalizeRatePct(val: unknown, fallback: number): number {
  const n = num(val, fallback);
  // Backend pipeline exports all percentage rates explicitly in 0..100 percentage points
  // (never multiply <= 1.0 by 100, which corrupts small nonzero percentages like 0.56% -> 56.0% when N > 100 groups!).
  return Number(Math.max(0, Math.min(100, n)).toFixed(1));
}

function buildThemesFromPipeline(
  raw: RawObj,
  themeLabelMap: Map<string, string>
): ThemeSpecialization[] {
  if (Array.isArray(raw.themes) && raw.themes.length > 0) {
    return (raw.themes as RawObj[]).map((t, tIdx) => ({
      id: str(t.id, `theme-${tIdx}`),
      labelEs: str(t.labelEs ?? t.label_es ?? t.label, `Tema ${tIdx + 1}`),
      labelEn: str(t.labelEn ?? t.label_en ?? t.label, `Theme ${tIdx + 1}`),
      pillar: pickPillar(t.pillar ?? t.id),
      sharePct: num(t.sharePct ?? t.share_pct ?? t.share, 0),
      rca: num(t.rca, 1.0)
    }));
  }

  const shares = raw.theme_shares as Record<string, number> | undefined;
  const rcas = (raw.theme_rca as Record<string, number> | undefined) ?? {};
  if (shares && typeof shares === 'object') {
    return Object.entries(shares)
      .map(([tid, shareVal]) => {
        const pct = shareVal <= 1 ? Math.round(shareVal * 100) : Math.round(shareVal);
        const labelEn = themeLabelMap.get(tid) ?? tid.replace(/_/g, ' ');
        const labelEs = PIPELINE_THEME_LABELS_ES[tid] ?? labelEn;
        return {
          id: tid,
          labelEs,
          labelEn,
          pillar: pickPillar(tid),
          sharePct: pct,
          rca: Number(num(rcas[tid], 1.0).toFixed(2))
        };
      })
      .filter((t) => t.sharePct > 0)
      .sort((a, b) => b.sharePct - a.sharePct)
      .slice(0, 5);
  }
  return [];
}

function buildYearlyFromPipeline(raw: RawObj): YearlyPoint[] {
  if (Array.isArray(raw.yearly)) {
    return (raw.yearly as RawObj[]).map((y) => ({
      year: Math.round(num(y.year, 2024)),
      articles: Math.round(num(y.articles, 0)),
      preprints: Math.round(num(y.preprints, 0))
    }));
  }
  const yc = raw.yearly_counts as Record<string, number> | undefined;
  if (yc && typeof yc === 'object') {
    return Object.entries(yc)
      .map(([yr, cnt]) => ({
        year: Number(yr),
        articles: Math.round(num(cnt, 0)),
        preprints: 0
      }))
      .filter((p) => Number.isFinite(p.year))
      .sort((a, b) => a.year - b.year);
  }
  return [];
}

function normalizeGroup(
  raw: RawObj,
  idx: number,
  themeLabelMap: Map<string, string>
): ResearchGroup {
  const countsRaw = (raw.counts as RawObj | undefined) ?? {};
  const metricsRaw = (raw.metrics as RawObj | undefined) ?? raw;
  const name = str(raw.name, `Group ${idx + 1}`);
  const shortName = str(raw.shortName ?? raw.short_name, name.slice(0, 24));
  const id = str(raw.id ?? raw.group_id, `group-${idx + 1}`);

  const attrRaw = str(raw.attribution ?? raw.attribution_tier, '');
  const rorStr = str(raw.rorId ?? raw.ror_id ?? raw.ror, '');
  const entityType = str(raw.entity_type, '');
  const attribution: ResearchGroup['attribution'] =
    attrRaw === 'ROR' ||
    (attrRaw === '' &&
      (entityType === 'standalone_institute' || entityType === 'ror_institution'))
      ? 'ROR'
      : 'Affiliation + PIs';

  const iso3 = toIso3(
    str(raw.countryIso3 ?? raw.country_iso3 ?? raw.iso3 ?? raw.country_code, 'UNK')
  );

  // Pipeline v2 exports momentum_3y directly in percentage points (e.g. +20.08 or -0.86).
  const rawMom = metricsRaw.momentum3yPct ?? metricsRaw.momentum_3y_pct ?? metricsRaw.momentum_3y;
  const momentum3yPct = Number(num(rawMom, 0).toFixed(1));

  const articlesCount = Math.round(
    num(countsRaw.articles ?? raw.articlesCount ?? raw.articles_count ?? raw.articles, 0)
  );
  const preprintsCount = Math.round(
    num(
      countsRaw.standalone_preprints ??
        raw.preprintsCount ??
        raw.preprints_count ??
        raw.preprints,
      0
    )
  );
  const activePis = Math.max(
    1,
    Math.round(
      num(
        countsRaw.active_core_authors ??
          countsRaw.verified_pis ??
          raw.activePis ??
          raw.active_pis ??
          raw.pis,
        1
      )
    )
  );

  const yearly = buildYearlyFromPipeline(raw);
  const lastYearVal = yearly.length > 0 ? yearly[yearly.length - 1].articles : 0;
  const monthlyPapers = Math.round(
    num(raw.monthlyPapers ?? raw.monthly_papers, Math.max(1, Math.round(lastYearVal / 4)))
  );
  const monthlyDeltaPct = Math.round(
    num(raw.monthlyDeltaPct ?? raw.monthly_delta_pct, momentum3yPct)
  );

  const institution = str(raw.institution ?? raw.institution_name, '');
  const city = str(raw.city, '');
  const country = str(raw.country, iso3);
  const countriesStudied = Math.round(
    num(countsRaw.distinct_countries_studied, 0)
  );
  const collabPartners = Math.round(
    num(countsRaw.collab_partners, 0)
  );
  const defaultSummaryEs = `${name}${institution && institution !== name ? ` (${institution})` : ''} en ${city || country}. Reúne ${articlesCount.toLocaleString('es-ES')} artículos revisados por pares${preprintsCount > 0 ? ` y ${preprintsCount.toLocaleString('es-ES')} preprints` : ''}${countriesStudied > 0 ? `, con evidencia empírica en ${countriesStudied} países` : ''}${collabPartners > 0 ? ` y coautorías con ${collabPartners} grupos del atlas` : ''}.`;
  const defaultSummaryEn = `${name}${institution && institution !== name ? ` (${institution})` : ''} in ${city || country}. Indexes ${articlesCount.toLocaleString('en-US')} peer-reviewed articles${preprintsCount > 0 ? ` and ${preprintsCount.toLocaleString('en-US')} preprints` : ''}${countriesStudied > 0 ? `, studying ${countriesStudied} countries` : ''}${collabPartners > 0 ? ` with co-authorships across ${collabPartners} atlas groups` : ''}.`;

  const domesticSharePct = optionalNum(
    metricsRaw.domesticSharePct ?? metricsRaw.domestic_study_share
  );

  return {
    id,
    name,
    shortName,
    institution,
    city,
    country,
    countryIso3: iso3,
    region: str(raw.region, 'Global'),
    lon: num(raw.lon ?? raw.lng ?? raw.longitude, 0),
    lat: num(raw.lat ?? raw.latitude, 0),
    attribution,
    rorId: rorStr || undefined,
    articlesCount,
    preprintsCount,
    activePis,
    monthlyPapers,
    monthlyDeltaPct,
    domesticSharePct,
    dominantPillar: pickPillar(
      raw.dominantPillar ?? raw.dominant_pillar ?? raw.primary_theme ?? raw.pillar
    ),
    metrics: {
      fwci: Number(num(metricsRaw.fwci ?? metricsRaw.fwci_median ?? metricsRaw.fwci_trimmed_mean ?? metricsRaw.fwci_mean, 1.0).toFixed(2)),
      top10Pct: normalizeRatePct(metricsRaw.top10Pct ?? metricsRaw.top10_pct ?? metricsRaw.top10_share, 10),
      momentum3yPct,
      openSciencePct: normalizeRatePct(
        metricsRaw.openSciencePct ?? metricsRaw.open_science_pct ?? metricsRaw.open_science_rate ?? metricsRaw.open_science,
        50
      ),
      geoBreadth: Number(
        num(
          metricsRaw.geoBreadth ??
            metricsRaw.geo_breadth_countries ??
            metricsRaw.geo_breadth ??
            countsRaw.distinct_countries_studied,
          1
        ).toFixed(1)
      ),
      perAuthor: Number(
        num(metricsRaw.perAuthor ?? metricsRaw.efficiency_per_author ?? metricsRaw.per_author, 1.0).toFixed(2)
      ),
      collabRatePct: normalizeRatePct(
        metricsRaw.collabRatePct ?? metricsRaw.collab_centrality ?? metricsRaw.collab_rate_pct ?? metricsRaw.collab_rate,
        30
      )
    },
    percentiles: {
      fwci: 50,
      top10Pct: 50,
      momentum3yPct: 50,
      openSciencePct: 50,
      geoBreadth: 50,
      perAuthor: 50,
      collabRatePct: 50
    },
    themes: buildThemesFromPipeline(raw, themeLabelMap),
    yearly,
    summaryEs: str(
      raw.summaryEs ?? raw.summary_es ?? raw.summary,
      defaultSummaryEs
    ),
    summaryEn: str(
      raw.summaryEn ?? raw.summary_en ?? raw.summary,
      defaultSummaryEn
    )
  };
}

function normalizePlace(raw: RawObj, idx: number, defaultKind: 'country' | 'city' = 'country'): StudiedPlace {
  const papersStudied = Math.round(
    num(raw.papersStudied ?? raw.papers_studied ?? raw.paper_count ?? raw.papers, 0)
  );
  const localPapers = Math.round(num(raw.localPapers ?? raw.local_papers, 0));
  const externalPapers = Math.round(
    num(raw.externalPapers ?? raw.external_papers, Math.max(0, papersStudied - localPapers))
  );
  const localSharePct = normalizeRatePct(
    raw.localSharePct ?? raw.local_share_pct ?? raw.local_authorship_share,
    papersStudied > 0 ? (localPapers / papersStudied) * 100 : 0
  );

  // Pipeline v2 stores raw population (persons), gdp_usd (USD), area_km2 (km2)
  const rawPop = num(raw.populationM ?? raw.population_m, 0);
  const populationM =
    rawPop > 0 ? rawPop : Number((num(raw.population, 1_000_000) / 1_000_000).toFixed(2));

  const rawGdp = num(raw.gdpB ?? raw.gdp_b, 0);
  const gdpB = rawGdp > 0 ? rawGdp : Number((num(raw.gdp_usd, 1_000_000_000) / 1_000_000_000).toFixed(1));

  const rawArea = num(raw.areaKm2 ?? raw.area_km2, 1000);
  const areaKm2 = raw.areaKm2 !== undefined ? rawArea : Number((rawArea / 1000).toFixed(1));

  const iso3 = toIso3(
    str(raw.countryIso3 ?? raw.country_iso3 ?? raw.iso3 ?? raw.iso2 ?? raw.country_iso2, 'UNK')
  );
  const id = str(raw.id ?? raw.city_id ?? raw.iso2, `place-${idx + 1}`);
  const name = str(raw.name, `Place ${idx + 1}`);

  const topGroupsRaw = Array.isArray(raw.top_groups) ? (raw.top_groups as RawObj[]) : [];
  const activeGroupsCount = Math.round(
    num(raw.activeGroupsCount ?? raw.active_groups_count, topGroupsRaw.length)
  );

  const topThemesRaw = (raw.topThemes ?? raw.top_themes) as unknown[] | undefined;
  const topThemes = Array.isArray(topThemesRaw)
    ? topThemesRaw.map((x) => {
        if (typeof x === 'string') return x;
        if (x && typeof x === 'object' && 'theme' in x) {
          const tid = String((x as RawObj).theme);
          return PIPELINE_THEME_LABELS_ES[tid] ?? tid.replace(/_/g, ' ');
        }
        return String(x);
      })
    : [];

  return {
    id,
    name,
    nameEs: str(raw.nameEs ?? raw.name_es, COUNTRY_NAME_ES[iso3] ?? name),
    kind: raw.kind === 'city' || defaultKind === 'city' ? 'city' : 'country',
    countryName: str(raw.countryName ?? raw.country_name ?? raw.country, name),
    countryIso3: iso3,
    region: str(raw.region, 'Global'),
    lon: num(raw.lon ?? raw.lng ?? raw.longitude, 0),
    lat: num(raw.lat ?? raw.latitude, 0),
    populationM,
    gdpB,
    areaKm2,
    papersStudied,
    weightedPapers: optionalNum(raw.weightedPapers ?? raw.weighted_papers),
    localPapers,
    externalPapers,
    localSharePct: Number(localSharePct.toFixed(1)),
    activeGroupsCount,
    attentionPerPop: Number(
      num(raw.attentionPerPop ?? raw.attention_per_pop ?? raw.attention_ratio_pop, 0).toFixed(2)
    ),
    attentionPerGdp: Number(
      num(raw.attentionPerGdp ?? raw.attention_per_gdp ?? raw.attention_ratio_gdp, 0).toFixed(2)
    ),
    attentionPerArea: Number(
      num(raw.attentionPerArea ?? raw.attention_per_area ?? raw.attention_ratio_area, 0).toFixed(2)
    ),
    expectedPop: optionalNum(raw.expectedPop ?? raw.expected_pop),
    expectedGdp: optionalNum(raw.expectedGdp ?? raw.expected_gdp),
    expectedArea: optionalNum(raw.expectedArea ?? raw.expected_area),
    isNewThisMonth: bool(raw.isNewThisMonth ?? raw.is_new_this_month, false),
    topThemes,
    yearly: buildYearlyFromPipeline(raw)
  };
}

export function parseAtlasPayload(raw: unknown): AtlasData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as RawObj;
  const rawGroups = Array.isArray(obj.groups) ? (obj.groups as RawObj[]) : null;

  // Support both flat `places: []` and v2 `places: { countries: [], cities: [] }`
  let rawCountries: RawObj[] = [];
  if (Array.isArray(obj.places)) {
    rawCountries = obj.places as RawObj[];
  } else if (obj.places && typeof obj.places === 'object') {
    const placesObj = obj.places as RawObj;
    if (Array.isArray(placesObj.countries)) {
      rawCountries = placesObj.countries as RawObj[];
    }
  }

  if (!rawGroups || rawGroups.length === 0 || rawCountries.length === 0) {
    return null;
  }

  // Theme metadata dictionary if provided by pipeline v2
  const themeLabelMap = new Map<string, string>();
  if (Array.isArray(obj.themes)) {
    for (const th of obj.themes as RawObj[]) {
      const tid = str(th.id, '');
      const label = str(th.short_label ?? th.label, '');
      if (tid && label) themeLabelMap.set(tid, label);
    }
  }

  const groups = enrichGroupPercentiles(
    rawGroups.map((g, idx) => normalizeGroup(g, idx, themeLabelMap))
  );

  // Keep all studied countries plus any unstudied countries represented on the Natural Earth world plate
  const placesAll = rawCountries.map((p, idx) => normalizePlace(p, idx, 'country'));
  const places =
    placesAll.length > 80
      ? placesAll.filter(
          (p) => p.papersStudied > 0 || p.populationM >= 15 || Boolean(ISO3_TO_NUMERIC[p.countryIso3])
        )
      : placesAll;

  // Lookup maps for ISO2 -> placeId/iso3
  const placeByIso2 = new Map<string, StudiedPlace>();
  for (const rawC of rawCountries) {
    const iso2 = str(rawC.iso2, '').toUpperCase();
    const id = str(rawC.id ?? rawC.iso2, '');
    const found = places.find((p) => p.id === id);
    if (iso2 && found) placeByIso2.set(iso2, found);
  }

  // OD flows: support both flat array and v2 `{ group_to_country: [] }`
  let rawFlows: RawObj[] = [];
  const flowsContainer = obj.odFlows ?? obj.od_flows;
  if (Array.isArray(flowsContainer)) {
    rawFlows = flowsContainer as RawObj[];
  } else if (flowsContainer && typeof flowsContainer === 'object') {
    const fc = flowsContainer as RawObj;
    if (Array.isArray(fc.group_to_country)) {
      rawFlows = fc.group_to_country as RawObj[];
    }
  }

  const odFlows: OdFlow[] = rawFlows.map((f, idx) => {
    const targetIso2 = str(f.target_country, '').toUpperCase();
    const matchedPlace = targetIso2 ? placeByIso2.get(targetIso2) : undefined;
    return {
      id: str(f.id, `flow-${idx}`),
      groupId: str(f.groupId ?? f.group_id ?? f.origin_group_id, ''),
      placeId: str(f.placeId ?? f.place_id, matchedPlace?.id ?? targetIso2),
      placeIso3: toIso3(str(f.placeIso3 ?? f.place_iso3 ?? f.target_country, matchedPlace?.countryIso3 ?? 'UNK')),
      papers: Math.round(num(f.papers ?? f.count, 0)),
      isLocal: bool(f.isLocal ?? f.is_local ?? f.is_domestic, false)
    };
  });

  // Backfill accurate distinct activeGroupsCount per place from odFlows (top_groups is truncated to 5)
  const groupsByPlaceIso3 = new Map<string, Set<string>>();
  for (const flow of odFlows) {
    if (!flow.groupId || !flow.placeIso3) continue;
    let set = groupsByPlaceIso3.get(flow.placeIso3);
    if (!set) {
      set = new Set<string>();
      groupsByPlaceIso3.set(flow.placeIso3, set);
    }
    set.add(flow.groupId);
  }
  for (const place of places) {
    const distinctFromFlows = groupsByPlaceIso3.get(place.countryIso3)?.size ?? 0;
    if (distinctFromFlows > place.activeGroupsCount) {
      place.activeGroupsCount = distinctFromFlows;
    }
  }

  // Collaboration edges: support `collabEdges`, `collab_edges`, or v2 `group_edges`
  const rawCollabs = Array.isArray(obj.collabEdges ?? obj.collab_edges ?? obj.group_edges)
    ? ((obj.collabEdges ?? obj.collab_edges ?? obj.group_edges) as RawObj[])
    : [];
  const collabEdges: CollabEdge[] = rawCollabs.map((e) => ({
    sourceGroupId: str(e.sourceGroupId ?? e.source_group_id ?? e.source, ''),
    targetGroupId: str(e.targetGroupId ?? e.target_group_id ?? e.target, ''),
    sharedPapers: Math.round(num(e.sharedPapers ?? e.shared_papers ?? e.weight, 1))
  }));

  // Papers: support top-level `papers` OR extract from v2 `groups[].top_papers`
  const papers: PaperRecord[] = [];
  const rawPapers = Array.isArray(obj.papers) ? (obj.papers as RawObj[]) : [];
  if (rawPapers.length > 0) {
    rawPapers.forEach((p, idx) => {
      papers.push({
        id: str(p.id, `paper-${idx}`),
        title: str(p.title, 'Untitled publication'),
        groupId: str(p.groupId ?? p.group_id, ''),
        groupShortName: str(p.groupShortName ?? p.group_short_name, ''),
        authorsLabel: str(p.authorsLabel ?? p.authors_label ?? p.authors, ''),
        venue: str(p.venue, ''),
        month: str(p.month, str(p.date, '2026-04').slice(0, 7)),
        date: str(p.date, '2026-04-01'),
        kind: p.kind === 'preprint' ? 'preprint' : 'article',
        fwci: num(p.fwci, 1.0),
        isOpenAccess: bool(p.isOpenAccess ?? p.is_open_access ?? p.is_oa, false),
        hasCode: bool(p.hasCode ?? p.has_code, false),
        doi: str(p.doi, '').replace(/^https?:\/\/doi\.org\//i, ''),
        studiedPlaceIds: Array.isArray(p.studiedPlaceIds ?? p.studied_place_ids)
          ? ((p.studiedPlaceIds ?? p.studied_place_ids) as unknown[]).map(String)
          : [],
        studiedPlaceLabels: Array.isArray(p.studiedPlaceLabels ?? p.studied_place_labels)
          ? ((p.studiedPlaceLabels ?? p.studied_place_labels) as unknown[]).map(String)
          : [],
        pillar: pickPillar(p.pillar ?? p.theme)
      });
    });
  } else {
    // Extract from pipeline v2 groups[].recent_papers + groups[].top_papers
    // Scope seenPaperIds PER GROUP so co-authored flagship papers are never stripped from 2nd+ collaborating groups
    const dedupByGroupTitle = new Map<string, PaperRecord>();
    rawGroups.forEach((g, gIdx) => {
      const grp = groups[gIdx];
      const seenPaperIds = new Set<string>();
      const combined = [
        ...(Array.isArray(g.recent_papers) ? (g.recent_papers as RawObj[]) : []),
        ...(Array.isArray(g.top_papers) ? (g.top_papers as RawObj[]) : [])
      ];
      combined.forEach((p, pIdx) => {
        const pid = str(p.id, `${grp.id}-p-${pIdx}`);
        if (seenPaperIds.has(pid)) return;
        seenPaperIds.add(pid);
        const yr = Math.round(num(p.year, 2025));
        const pdate = str(p.date, `${yr}-01-01`);
        const pmonth = str(p.month, pdate.slice(0, 7));
        const sc = Array.isArray(p.study_countries) ? (p.study_countries as unknown[]).map(String) : [];
        const title = str(p.title, 'Untitled publication');
        const record: PaperRecord = {
          id: pid,
          title,
          groupId: grp.id,
          groupShortName: grp.shortName,
          authorsLabel: str(p.authors_label, grp.institution || grp.shortName),
          venue: str(p.venue, p.kind === 'preprint' ? 'Preprint' : 'OpenAlex'),
          month: pmonth,
          date: pdate,
          kind: p.kind === 'preprint' ? 'preprint' : 'article',
          fwci: num(p.fwci, 0),
          isOpenAccess: bool(p.is_oa, false),
          hasCode: bool(p.has_code, false),
          doi: str(p.doi, '').replace(/^https?:\/\/doi\.org\//i, ''),
          studiedPlaceIds: sc,
          studiedPlaceLabels: sc,
          pillar: pickPillar(p.theme ?? grp.dominantPillar)
        };
        const normTitleKey = `${grp.id}::${title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
        const existing = dedupByGroupTitle.get(normTitleKey);
        if (
          !existing ||
          (existing.kind === 'preprint' && record.kind === 'article') ||
          (existing.kind === record.kind && record.fwci > existing.fwci)
        ) {
          dedupByGroupTitle.set(normTitleKey, record);
        }
      });
    });
    papers.push(...dedupByGroupTitle.values());
    papers.sort((a, b) => b.date.localeCompare(a.date) || b.fwci - a.fwci);
  }

  // Monthly Pulse: support both `pulse.series` and v2 `monthly_pulse` array
  let pulseSeries: MonthlyBucket[] = [];
  const pulseRaw = obj.pulse as RawObj | undefined;
  const v2Monthly = Array.isArray(obj.monthly_pulse) ? (obj.monthly_pulse as RawObj[]) : [];

  if (pulseRaw && Array.isArray(pulseRaw.series) && pulseRaw.series.length > 0) {
    pulseSeries = (pulseRaw.series as RawObj[]).map((s) => ({
      month: str(s.month, ''),
      labelEs: str(s.labelEs ?? s.label_es ?? s.label, formatMonthLabel(str(s.month, ''), 'es')),
      labelEn: str(s.labelEn ?? s.label_en ?? s.label, formatMonthLabel(str(s.month, ''), 'en')),
      articles: Math.round(num(s.articles, 0)),
      preprints: Math.round(num(s.preprints, 0)),
      newPlacesCount: Math.round(num(s.newPlacesCount ?? s.new_places_count, 0))
    }));
  } else if (v2Monthly.length > 0) {
    // Keep last 12 months for crisp chart readability
    pulseSeries = v2Monthly.slice(-12).map((s) => {
      const m = str(s.month, '');
      return {
        month: m,
        labelEs: formatMonthLabel(m, 'es'),
        labelEn: formatMonthLabel(m, 'en'),
        articles: Math.round(num(s.articles, 0)),
        preprints: Math.round(num(s.preprints, 0)),
        newPlacesCount: Math.round(num(s.geo_tagged_works, 0))
      };
    });
  }

  const risingDefault = [...groups]
    .sort((a, b) => b.metrics.momentum3yPct - a.metrics.momentum3yPct)
    .slice(0, 6)
    .map((g) => g.id);

  const desertHighlights = [...places]
    .filter((p) => p.papersStudied > 0 && p.populationM >= 10)
    .sort((a, b) => a.attentionPerPop - b.attentionPerPop || b.populationM - a.populationM)
    .slice(0, 5)
    .map((p) => p.id);

  const pulse: MonthlyPulseData =
    pulseSeries.length > 0
      ? {
          latestMonth: str(
            pulseRaw?.latestMonth ?? pulseRaw?.latest_month,
            pulseSeries[pulseSeries.length - 1]?.month ?? '2026-04'
          ),
          series: pulseSeries,
          risingGroupIds: Array.isArray(pulseRaw?.risingGroupIds ?? pulseRaw?.rising_group_ids)
            ? ((pulseRaw?.risingGroupIds ?? pulseRaw?.rising_group_ids) as unknown[]).map(String)
            : risingDefault,
          newlyStudiedPlaceIds: Array.isArray(
            pulseRaw?.newlyStudiedPlaceIds ?? pulseRaw?.newly_studied_place_ids
          )
            ? ((pulseRaw?.newlyStudiedPlaceIds ?? pulseRaw?.newly_studied_place_ids) as unknown[]).map(
                String
              )
            : desertHighlights
        }
      : SAMPLE_ATLAS_DATA.pulse;

  // Publication history per scope (corpus, group, country) for the Publications view
  let history: PublicationHistory | undefined;
  const histRaw = obj.publication_history as RawObj | undefined;
  if (histRaw && Array.isArray(histRaw.months) && Array.isArray(histRaw.years)) {
    const years = (histRaw.years as unknown[]).map((y) => Math.round(num(y, 0)));
    const fields = Array.isArray(histRaw.year_fields) ? (histRaw.year_fields as unknown[]).map(String) : [];
    const themeFields = fields.slice(3);
    const parseEntry = (e: unknown): PublicationHistoryEntry => {
      const raw = (e ?? {}) as RawObj;
      const m = Array.isArray(raw.m) ? (raw.m as unknown[][]) : [];
      const y = Array.isArray(raw.y) ? (raw.y as unknown[][]) : [];
      return {
        monthly: m.map((row) => ({ articles: num(row?.[0], 0), preprints: num(row?.[1], 0) })),
        yearly: y.map((row, i) => {
          const themes: Partial<Record<ThematicPillarId, number>> = {};
          themeFields.forEach((tid, ti) => {
            const pillar = pickPillar(tid);
            themes[pillar] = (themes[pillar] ?? 0) + num(row?.[3 + ti], 0);
          });
          return {
            year: years[i] ?? 0,
            works: num(row?.[0], 0),
            preprints: num(row?.[1], 0),
            openAccess: num(row?.[2], 0),
            themes
          };
        })
      };
    };
    const mapEntries = (src: unknown) =>
      Object.fromEntries(
        Object.entries((src ?? {}) as RawObj).map(([k, v]) => [k, parseEntry(v)])
      ) as Record<string, PublicationHistoryEntry>;
    history = {
      months: (histRaw.months as unknown[]).map(String),
      corpus: parseEntry(histRaw.corpus),
      groups: mapEntries(histRaw.groups),
      places: mapEntries(histRaw.countries)
    };
    // Backfill true articles vs preprints yearly breakdown on each group from publication_history
    for (const grp of groups) {
      const histG = history.groups[grp.id];
      if (histG && histG.yearly.length > 0) {
        grp.yearly = histG.yearly.map((y) => ({
          year: y.year,
          articles: Math.max(0, Math.round(y.works - y.preprints)),
          preprints: Math.max(0, Math.round(y.preprints))
        }));
      }
    }
  }

  // Audit metadata: support `audit` or v2 `meta`
  const metaRaw = (obj.meta as RawObj | undefined) ?? {};
  const breakdownRaw = (metaRaw.corpus_breakdown as RawObj | undefined) ?? {};
  const dateRangeRaw = (metaRaw.date_range as RawObj | undefined) ?? {};
  const auditRaw = (obj.audit as RawObj | undefined) ?? {};

  const rorCount = groups.filter((g) => g.attribution === 'ROR').length;
  const computedRorPct = Number(((rorCount / Math.max(1, groups.length)) * 100).toFixed(1));

  const recentSinceIso = str(
    auditRaw.recentSinceIso ?? auditRaw.recent_90d_cutoff ?? metaRaw.recent_90d_cutoff,
    ''
  );

  const audit: AuditMetadata = {
    generatedAt: str(
      auditRaw.generatedAt ?? auditRaw.generated_at ?? metaRaw.generated_at_utc,
      new Date().toISOString()
    ),
    windowLabel: str(
      auditRaw.windowLabel ?? auditRaw.window_label,
      dateRangeRaw.min && dateRangeRaw.max
        ? `${String(dateRangeRaw.min).slice(0, 4)}–${String(dateRangeRaw.max).slice(0, 4)}`
        : '2018–2026'
    ),
    recentSinceIso: recentSinceIso || undefined,
    corpusArticles: Math.round(
      num(
        auditRaw.corpusArticles ??
          auditRaw.corpus_articles ??
          breakdownRaw.published_articles ??
          breakdownRaw.canonical_articles,
        groups.reduce((acc, g) => acc + g.articlesCount, 0)
      )
    ),
    corpusPreprints: Math.round(
      num(
        auditRaw.corpusPreprints ??
          auditRaw.corpus_preprints ??
          breakdownRaw.standalone_preprints,
        groups.reduce((acc, g) => acc + g.preprintsCount, 0)
      )
    ),
    geoparsingPrecision: num(auditRaw.geoparsingPrecision ?? auditRaw.geoparsing_precision, 0.941),
    geoparsingRecall: num(
      auditRaw.abstract_geo_tagging_rate ?? auditRaw.geoparsingRecall ?? auditRaw.geoparsing_recall,
      0.85
    ),
    geoparsingF1: num(auditRaw.geoparsingF1 ?? auditRaw.geoparsing_f1, 0.893),
    auditSampleSize: Math.round(num(auditRaw.auditSampleSize ?? auditRaw.audit_sample_size, 100)),
    rorCoveragePct: num(auditRaw.rorCoveragePct ?? auditRaw.ror_coverage_pct, computedRorPct),
    dataSources: Array.isArray(auditRaw.dataSources ?? auditRaw.data_sources)
      ? ((auditRaw.dataSources ?? auditRaw.data_sources) as unknown[]).map(String)
      : SAMPLE_ATLAS_DATA.audit.dataSources,
    notesEs: str(auditRaw.notesEs ?? auditRaw.notes_es, SAMPLE_ATLAS_DATA.audit.notesEs),
    notesEn: str(auditRaw.notesEn ?? auditRaw.notes_en, SAMPLE_ATLAS_DATA.audit.notesEn)
  };

  return {
    version: str(obj.version ?? metaRaw.schema_version, '2.0.0'),
    source: 'live',
    groups,
    places,
    odFlows,
    collabEdges,
    papers,
    pulse,
    history,
    audit
  };
}

export async function loadAtlasData(url = './data/atlas-data.json'): Promise<AtlasData> {
  try {
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) return SAMPLE_ATLAS_DATA;
    const contentType = response.headers.get('content-type') ?? '';
    if (contentType.includes('text/html')) return SAMPLE_ATLAS_DATA;
    const json = (await response.json()) as unknown;
    const parsed = parseAtlasPayload(json);
    return parsed ?? SAMPLE_ATLAS_DATA;
  } catch {
    return SAMPLE_ATLAS_DATA;
  }
}
