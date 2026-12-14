/// <reference types="vite/client" />
import { describe, expect, it } from 'vitest';
import { fmtOrdinal, groupGeography, placeSynthesis, recentSinceLabel, regionLabel } from '../utils/narrative';
import { parseAtlasPayload } from './parseAtlas';

describe('parseAtlasPayload schema normalization', () => {
  it('parses snake_case live pipeline JSON and enriches group percentiles', () => {
    const raw = {
      version: '2026.05-live',
      groups: [
        {
          id: 'lab-a',
          name: 'Alpha Spatial Lab',
          short_name: 'Alpha Lab',
          institution: 'Alpha Univ',
          city: 'Oslo',
          country: 'Norway',
          country_iso3: 'NOR',
          region: 'Europe',
          lon: 10.75,
          lat: 59.91,
          attribution_tier: 'ROR',
          articles_count: 140,
          preprints_count: 22,
          active_pis: 8,
          dominant_pillar: 'urban_mobility',
          metrics: {
            fwci_mean: 2.5,
            top10_pct: 31,
            momentum_3y_pct: 25,
            open_science_pct: 90,
            geo_breadth: 20,
            per_author: 3.1,
            collab_rate_pct: 64
          }
        },
        {
          id: 'lab-b',
          name: 'Beta Urban Group',
          short_name: 'Beta Group',
          institution: 'Beta Univ',
          city: 'Lima',
          country: 'Peru',
          country_iso3: 'PER',
          region: 'Latin America',
          lon: -77.04,
          lat: -12.04,
          attribution_tier: 'Affiliation + PIs',
          articles_count: 85,
          preprints_count: 10,
          active_pis: 6,
          dominant_pillar: 'housing_inequality',
          metrics: {
            fwci_mean: 1.4,
            top10_pct: 14,
            momentum_3y_pct: 12,
            open_science_pct: 70,
            geo_breadth: 9,
            per_author: 1.9,
            collab_rate_pct: 48
          }
        }
      ],
      places: [
        {
          id: 'nor-oslo',
          name: 'Norway',
          name_es: 'Noruega',
          country_iso3: 'NOR',
          region: 'Europe',
          lon: 10.75,
          lat: 59.91,
          population_m: 5.5,
          gdp_b: 485,
          area_km2: 385,
          papers_studied: 110,
          local_papers: 82,
          attention_per_pop: 4.1,
          attention_per_gdp: 1.8,
          attention_per_area: 1.2
        }
      ],
      od_flows: [
        { id: 'od-1', group_id: 'lab-a', place_id: 'nor-oslo', place_iso3: 'NOR', papers: 82, is_local: true }
      ]
    };

    const parsed = parseAtlasPayload(raw);
    expect(parsed).not.toBeNull();
    expect(parsed?.source).toBe('live');
    expect(parsed?.groups).toHaveLength(2);
    expect(parsed?.groups[0].percentiles.fwci).toBe(100);
    expect(parsed?.groups[1].percentiles.fwci).toBe(0);
    expect(parsed?.places[0].externalPapers).toBe(28);
    expect(parsed?.odFlows[0].groupId).toBe('lab-a');
  });

  it('parses exact atlas_pipeline v2.0.0 schema (nested places, od_flows, group_edges, monthly_pulse)', () => {
    const v2Payload = {
      meta: {
        generated_at_utc: '2026-04-08T12:00:00Z',
        schema_version: '2.0.0',
        date_range: { min: '2018-01-01', max: '2026-04-01' },
        corpus_breakdown: { canonical_articles: 4200, standalone_preprints: 610 }
      },
      themes: [
        { id: 'human_mobility_transport', label: 'Human Mobility & Transport', short_label: 'Mobility & Transport' }
      ],
      groups: [
        {
          group_id: 'casa-ucl',
          name: 'CASA UCL',
          short_name: 'CASA UCL',
          institution_name: 'University College London',
          entity_type: 'ror_institution',
          region: 'Europe',
          city: 'London',
          country_code: 'GB',
          lat: 51.52,
          lon: -0.13,
          ror: 'https://ror.org/02jx3x895',
          counts: {
            total_works: 320,
            articles: 280,
            standalone_preprints: 40,
            distinct_countries_studied: 34,
            active_core_authors: 16
          },
          metrics: {
            fwci_median: 2.35,
            top10_share: 28.0,
            momentum_3y: 24.0,
            open_science_rate: 86.0,
            geo_breadth_countries: 18.4,
            efficiency_per_author: 3.1,
            collab_centrality: 54.0
          },
          primary_theme: 'human_mobility_transport',
          theme_shares: { human_mobility_transport: 0.42 },
          theme_rca: { human_mobility_transport: 2.3 },
          yearly_counts: { '2024': 44, '2025': 52 },
          top_papers: [
            {
              id: 'W123',
              title: 'Commuting networks in London',
              year: 2025,
              kind: 'article',
              fwci: 3.1,
              doi: 'https://doi.org/10.1000/test',
              theme: 'human_mobility_transport',
              study_countries: ['GB'],
              is_oa: true
            }
          ]
        }
      ],
      places: {
        countries: [
          {
            iso2: 'GB',
            iso3: 'GBR',
            name: 'United Kingdom',
            region: 'Europe',
            lat: 54.0,
            lon: -2.0,
            population: 68_000_000,
            gdp_usd: 3_300_000_000_000,
            area_km2: 243_000,
            paper_count: 240,
            local_papers: 180,
            local_authorship_share: 75.0,
            attention_ratio_pop: 4.5,
            attention_ratio_gdp: 1.9,
            attention_ratio_area: 6.1,
            top_groups: [{ group_id: 'casa-ucl', count: 180 }],
            top_themes: [{ theme: 'human_mobility_transport', count: 90 }]
          }
        ],
        cities: []
      },
      od_flows: {
        group_to_country: [
          { origin_group_id: 'casa-ucl', target_country: 'GB', count: 180, is_domestic: true }
        ],
        group_to_city: [],
        country_to_country: []
      },
      group_edges: [{ source: 'casa-ucl', target: 'mit-senseable', shared_papers: 14 }],
      monthly_pulse: [
        { month: '2026-03', articles: 120, preprints: 32, geo_tagged_works: 80 },
        { month: '2026-04', articles: 134, preprints: 41, geo_tagged_works: 95 }
      ]
    };

    const parsed = parseAtlasPayload(v2Payload);
    expect(parsed).not.toBeNull();
    expect(parsed?.version).toBe('2.0.0');
    expect(parsed?.groups[0].countryIso3).toBe('GBR');
    expect(parsed?.groups[0].metrics.top10Pct).toBe(28);
    expect(parsed?.groups[0].metrics.momentum3yPct).toBe(24);
    expect(parsed?.places[0].populationM).toBe(68);
    expect(parsed?.odFlows[0].placeIso3).toBe('GBR');
    expect(parsed?.papers[0].doi).toBe('10.1000/test');
    expect(parsed?.pulse.latestMonth).toBe('2026-04');
  });

  it('returns null for empty or invalid payloads so sample fallback engages cleanly', () => {
    expect(parseAtlasPayload(null)).toBeNull();
    expect(parseAtlasPayload({})).toBeNull();
    expect(parseAtlasPayload({ groups: [], places: [] })).toBeNull();
  });

  it('parses the live downloaded public/data/atlas-data.json with zero NaN or broken links', () => {
    const modules = import.meta.glob('../../public/data/atlas-data.json', { eager: true }) as Record<
      string,
      { default?: unknown } | unknown
    >;
    const entry = Object.values(modules)[0];
    if (!entry) return;
    const raw =
      typeof entry === 'object' && entry !== null && 'default' in entry
        ? (entry as { default: unknown }).default
        : entry;
    const parsed = parseAtlasPayload(raw);
    expect(parsed).not.toBeNull();
    expect(parsed!.source).toBe('live');
    expect(parsed!.groups.length).toBe(266);
    expect(parsed!.places.length).toBeGreaterThanOrEqual(150);
    expect(parsed!.odFlows.length).toBeGreaterThan(5000);
    expect(parsed!.collabEdges.length).toBeGreaterThan(4000);
    expect(parsed!.papers.length).toBeGreaterThan(1000);
    const groupIds = new Set(parsed!.groups.map((g) => g.id));
    for (const g of parsed!.groups) {
      expect(Number.isFinite(g.lat) && Number.isFinite(g.lon)).toBe(true);
      expect(Number.isFinite(g.metrics.fwci)).toBe(true);
      expect(Number.isFinite(g.metrics.momentum3yPct)).toBe(true);
      expect(Math.abs(g.metrics.momentum3yPct)).toBeLessThan(200);
      expect(g.metrics.openSciencePct).toBeGreaterThanOrEqual(0);
      expect(g.metrics.openSciencePct).toBeLessThanOrEqual(100);
      expect(g.metrics.collabRatePct).toBeGreaterThanOrEqual(0);
      expect(g.metrics.collabRatePct).toBeLessThanOrEqual(100);
      expect(g.domesticSharePct).toBeDefined();
    }
    for (const e of parsed!.collabEdges) {
      expect(groupIds.has(e.sourceGroupId)).toBe(true);
      expect(groupIds.has(e.targetGroupId)).toBe(true);
    }
    // Demography & Migration must be its own distinct pillar (not collapsed into complex_networks)
    const demoGroups = parsed!.groups.filter((g) => g.dominantPillar === 'demography_migration');
    expect(demoGroups.length).toBeGreaterThanOrEqual(15);

    // Middle East & North Africa region must be represented
    expect(parsed!.groups.some((g) => g.region === 'Middle East & North Africa')).toBe(true);

    // Active groups count per place must reflect full odFlows, not truncated top_groups (5)
    const china = parsed!.places.find((p) => p.countryIso3 === 'CHN');
    expect(china).toBeDefined();
    expect(china!.activeGroupsCount).toBeGreaterThan(50);

    // Yearly sparkline should preserve true preprints from publication_history
    const ined = parsed!.groups.find((g) => g.id === 'ined-paris');
    expect(ined).toBeDefined();
    expect(ined!.yearly.some((y) => y.preprints > 0)).toBe(true);

    // No duplicate (groupId, normalizedTitle) entries in extracted papers
    const seenKeys = new Set<string>();
    for (const p of parsed!.papers) {
      const k = `${p.groupId}::${p.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()}`;
      expect(seenKeys.has(k)).toBe(false);
      seenKeys.add(k);
    }
  });

  it('guards against rate 100x corruption, preserves co-authored papers per group, and aligns domestic/weighted narratives', () => {
    const payload = {
      meta: { schema_version: '2.1.0', recent_90d_cutoff: '2026-09-15' },
      groups: [
        {
          group_id: 'g-one',
          name: 'Group One',
          short_name: 'Group One',
          country_code: 'MX',
          region: 'Latin America',
          lat: 19.4,
          lon: -99.1,
          metrics: {
            fwci_median: 1.5,
            top10_share: 0.8,
            momentum_3y: 5.0,
            open_science_rate: 72.0,
            geo_breadth_countries: 2.0,
            efficiency_per_author: 1.2,
            collab_centrality: 0.56,
            domestic_study_share: 100.0
          },
          top_papers: [{ id: 'W-SHARED', title: 'Shared flagship study', year: 2025, kind: 'article', fwci: 4.0 }]
        },
        {
          group_id: 'g-two',
          name: 'Group Two',
          short_name: 'Group Two',
          country_code: 'AE',
          region: 'Middle East & North Africa',
          lat: 24.5,
          lon: 54.4,
          metrics: {
            fwci_median: 2.1,
            top10_share: 14.0,
            momentum_3y: 12.0,
            open_science_rate: 80.0,
            geo_breadth_countries: 4.0,
            efficiency_per_author: 2.4,
            collab_centrality: 0.96,
            domestic_study_share: 42.0
          },
          top_papers: [{ id: 'W-SHARED', title: 'Shared flagship study', year: 2025, kind: 'article', fwci: 4.0 }]
        }
      ],
      places: {
        countries: [
          {
            iso2: 'MX',
            iso3: 'MEX',
            name: 'Mexico',
            region: 'Latin America & Caribbean',
            lat: 23.6,
            lon: -102.5,
            population: 130_000_000,
            gdp_usd: 1_800_000_000_000,
            area_km2: 1_944_000,
            paper_count: 355,
            weighted_papers: 275.6,
            local_papers: 100,
            local_authorship_share: 28.2,
            attention_ratio_pop: 0.78,
            expected_pop: 352.5
          }
        ],
        cities: []
      },
      od_flows: {
        group_to_country: [
          { origin_group_id: 'g-one', target_country: 'MX', count: 20, is_domestic: true },
          { origin_group_id: 'g-one', target_country: 'US', count: 7, is_domestic: false }
        ]
      }
    };

    const parsed = parseAtlasPayload(payload);
    expect(parsed).not.toBeNull();
    // Sub-1% rates MUST NOT be multiplied by 100!
    expect(parsed!.groups[0].metrics.collabRatePct).toBe(0.6);
    expect(parsed!.groups[0].metrics.top10Pct).toBe(0.8);
    expect(parsed!.groups[1].metrics.collabRatePct).toBe(1.0);
    // Both collaborating groups keep their shared flagship paper!
    expect(parsed!.papers.filter((p) => p.groupId === 'g-one')).toHaveLength(1);
    expect(parsed!.papers.filter((p) => p.groupId === 'g-two')).toHaveLength(1);
    // Backend domestic_study_share takes precedence over OD mention sums
    const geo = groupGeography('g-one', parsed!.odFlows, parsed!.groups[0].domesticSharePct);
    expect(geo.domesticSharePct).toBe(100);
    // Weighted papers aligns expected vs observed narrative (276 vs ~353, not 355 vs ~353)
    const synthEn = placeSynthesis(parsed!.places[0], 'population', 'en');
    expect(synthEn).toContain('276 weighted works against ~353 expected');
    // EN vs ES ordinals, MENA Spanish label, dynamic cutoff label
    expect(fmtOrdinal(1, 'en')).toBe('1st');
    expect(fmtOrdinal(2, 'en')).toBe('2nd');
    expect(fmtOrdinal(3, 'en')).toBe('3rd');
    expect(fmtOrdinal(11, 'en')).toBe('11th');
    expect(fmtOrdinal(3, 'es')).toBe('3.º');
    expect(regionLabel('Middle East & North Africa', 'es')).toBe('Oriente Medio y Norte de África');
    expect(recentSinceLabel('en', parsed!.audit.recentSinceIso)).toBe('since 15 Sep 2026');
    expect(recentSinceLabel('es', parsed!.audit.recentSinceIso)).toBe('desde el 15 sep. 2026');
  });
});
