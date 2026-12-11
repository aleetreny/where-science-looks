import React, { useEffect, useRef } from 'react';
import { COPY } from '../i18n/translations';
import type { AtlasData, Locale } from '../types/atlas';
import { buildCsv, triggerCsvDownload } from '../utils/csvExport';
import { fmtNum, fmtPct, fmtRatio, recentSinceLabel } from '../utils/narrative';

interface MethodologyModalProps {
  open: boolean;
  initialSection?: 'top' | 'glossary';
  locale: Locale;
  data: AtlasData;
  atlasMedianFwci: number;
  onClose: () => void;
}

interface GlossaryEntry {
  term: string;
  example: string;
  meaning: string;
}

function buildGlossary(locale: Locale, atlasMedianFwci: number, groupCount: number): GlossaryEntry[] {
  const es = locale === 'es';
  const med = fmtRatio(atlasMedianFwci, locale);
  return es
    ? [
        {
          term: 'Impacto de citas',
          example: '1,9×',
          meaning: `Sus artículos se citan 1,9 veces lo que un artículo medio del mundo en el mismo campo y año (1× = media mundial). Es la mediana de sus artículos 2018–2025; los de 2026 aún no han tenido tiempo de ser citados. La mediana de los ${groupCount} grupos es ${med}, así que en este atlas casi todos superan la media mundial.`
        },
        {
          term: 'Entre los más citados',
          example: '34%',
          meaning: 'Qué parte de sus artículos está en el 10% más citado del atlas ese año. Si fuera al azar sería un 10%.'
        },
        {
          term: 'Crecimiento reciente',
          example: '+13%/año',
          meaning: 'Cuánto cambia al año su número de trabajos en 2024–2026 frente a 2021–2023, suavizado para que un grupo pequeño no parezca crecer o caer de golpe.'
        },
        {
          term: 'Acceso abierto',
          example: '94%',
          meaning: 'Qué parte de sus trabajos puede leer cualquiera gratis.'
        },
        {
          term: 'Diversidad de países',
          example: '≈12 países',
          meaning: 'A cuántos países equivale lo que estudia si repartiera su atención por igual. Un grupo que solo estudia su país da ≈1; uno que reparte entre muchos da cifras altas.'
        },
        {
          term: 'Colaboración entre grupos',
          example: '39 grupos',
          meaning: `Con cuántos de los otros ${groupCount - 1} grupos del atlas ha firmado al menos un trabajo.`
        },
        {
          term: 'Puesto',
          example: '3.º',
          meaning: `Su posición entre los ${groupCount} grupos en esa cifra (1.º = la más alta). Las cifras no se combinan en una nota global.`
        },
        {
          term: 'Atención según población / PIB / superficie',
          example: '0,03×',
          meaning: 'Compara los trabajos que estudian un país con los que le corresponderían si la ciencia repartiera su atención según la población (o el PIB, o la superficie) del mundo. 1× = lo justo; 0,03× = recibe el 3% de lo que le correspondería; 4× = cuatro veces más.'
        },
        {
          term: 'Firmado por grupos locales / desde fuera',
          example: '12%',
          meaning: 'De los trabajos sobre un país, qué parte la firman grupos con sede en ese mismo país. Cuando casi todo se escribe desde fuera se habla de «ciencia paracaídas».'
        },
        {
          term: `Trabajos ${recentSinceLabel(locale)}`,
          example: '45',
          meaning: 'Trabajos del grupo publicados desde el 1 de septiembre de 2026, la ventana más reciente del corpus.'
        }
      ]
    : [
        {
          term: 'Citation impact',
          example: '1.9×',
          meaning: `Its articles are cited 1.9 times as often as an average article worldwide in the same field and year (1× = world average). It is the median of its 2018–2025 articles; 2026 ones have not had time to be cited. The median of the ${groupCount} groups is ${med}, so almost every group here beats the world average.`
        },
        {
          term: 'Among most cited',
          example: '34%',
          meaning: 'Share of its articles in the atlas top 10% most cited that year. Chance alone would give 10%.'
        },
        {
          term: 'Recent growth',
          example: '+13%/yr',
          meaning: 'Yearly change in its number of works, 2024–2026 vs. 2021–2023, smoothed so a small group does not appear to jump or crash.'
        },
        {
          term: 'Open access',
          example: '94%',
          meaning: 'Share of its works anyone can read for free.'
        },
        {
          term: 'Country diversity',
          example: '≈12 countries',
          meaning: 'How many countries its research is worth if attention were spread evenly. A group that only studies its own country scores ≈1.'
        },
        {
          term: 'Cross-group collaboration',
          example: '39 groups',
          meaning: `How many of the other ${groupCount - 1} atlas groups it has co-authored at least one work with.`
        },
        {
          term: 'Rank',
          example: '3rd',
          meaning: `Its position among the ${groupCount} groups on that figure (1st = highest). Figures are never combined into an overall score.`
        },
        {
          term: 'Attention by population / GDP / area',
          example: '0.03×',
          meaning: 'Compares the works that study a country with the number it would get if science spread its attention by world population (or GDP, or land area). 1× = its fair share; 0.03× = 3% of it; 4× = four times as much.'
        },
        {
          term: 'Written by local groups / from abroad',
          example: '12%',
          meaning: 'Of the works on a country, the share written by groups based in that same country. When nearly all of it comes from abroad it is called “parachute science”.'
        },
        {
          term: `Works ${recentSinceLabel(locale)}`,
          example: '45',
          meaning: 'Works by the group published since 1 September 2026, the most recent window in the corpus.'
        }
      ];
}

export const MethodologyModal: React.FC<MethodologyModalProps> = ({
  open,
  initialSection = 'top',
  locale,
  data,
  atlasMedianFwci,
  onClose
}) => {
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const glossaryRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const body = bodyRef.current;
    if (!body) return;
    if (initialSection === 'glossary' && glossaryRef.current) {
      body.scrollTop = glossaryRef.current.offsetTop - body.offsetTop - 8;
    } else {
      body.scrollTop = 0;
    }
  }, [open, initialSection]);

  if (!open) return null;
  const t = COPY[locale];
  const es = locale === 'es';
  const { audit } = data;
  const glossary = buildGlossary(locale, atlasMedianFwci, data.groups.length);
  const generated = audit.generatedAt ? audit.generatedAt.slice(0, 10) : '';

  const downloadGroupsCsv = () => {
    const csv = buildCsv(
      [
        'id',
        'name',
        'institution',
        'city',
        'country_iso3',
        'region',
        'attribution',
        'articles',
        'preprints',
        'active_pis',
        'fwci',
        'top10_pct',
        'momentum_3y_pct',
        'open_science_pct',
        'geo_breadth',
        'per_author',
        'collab_rate_pct'
      ],
      data.groups.map((g) => [
        g.id,
        g.name,
        g.institution,
        g.city,
        g.countryIso3,
        g.region,
        g.attribution,
        g.articlesCount,
        g.preprintsCount,
        g.activePis,
        g.metrics.fwci,
        g.metrics.top10Pct,
        g.metrics.momentum3yPct,
        g.metrics.openSciencePct,
        g.metrics.geoBreadth,
        g.metrics.perAuthor,
        g.metrics.collabRatePct
      ])
    );
    triggerCsvDownload('scholarpulse-groups.csv', csv);
  };

  const downloadPlacesCsv = () => {
    const csv = buildCsv(
      [
        'id',
        'name',
        'country_iso3',
        'region',
        'population_m',
        'gdp_b_usd',
        'area_k_km2',
        'papers_studied',
        'local_papers',
        'external_papers',
        'local_share_pct',
        'attention_per_pop',
        'attention_per_gdp',
        'attention_per_area'
      ],
      data.places.map((p) => [
        p.id,
        p.name,
        p.countryIso3,
        p.region,
        p.populationM,
        p.gdpB,
        p.areaKm2,
        p.papersStudied,
        p.localPapers,
        p.externalPapers,
        p.localSharePct,
        p.attentionPerPop,
        p.attentionPerGdp,
        p.attentionPerArea
      ])
    );
    triggerCsvDownload('scholarpulse-places.csv', csv);
  };

  const downloadFlowsCsv = () => {
    const csv = buildCsv(
      ['id', 'group_id', 'place_id', 'place_iso3', 'papers', 'is_local'],
      data.odFlows.map((f) => [f.id, f.groupId, f.placeId, f.placeIso3, f.papers, f.isLocal])
    );
    triggerCsvDownload('scholarpulse-od-flows.csv', csv);
  };

  const downloadPapersCsv = () => {
    const csv = buildCsv(
      ['id', 'date', 'kind', 'group', 'title', 'venue', 'fwci', 'open_access', 'has_code', 'doi'],
      data.papers.map((p) => [
        p.id,
        p.date,
        p.kind,
        p.groupShortName,
        p.title,
        p.venue,
        p.fwci,
        p.isOpenAccess,
        p.hasCode,
        p.doi
      ])
    );
    triggerCsvDownload('scholarpulse-papers.csv', csv);
  };

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="methodology-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t.methodology}
      >
        <header className="modal-head">
          <div>
            <h2>{t.methodology}</h2>
            <div className="modal-status-row">
              <span className={`source-pill is-${data.source}`}>
                {data.source === 'live' ? t.liveDataBadge : t.sampleDataBadge}
              </span>
              <span className="num modal-meta-text">
                {audit.windowLabel} · {es ? 'actualizado' : 'updated'} {generated} · v{data.version}
              </span>
            </div>
          </div>
          <button type="button" className="btn-text drawer-close" onClick={onClose}>
            {t.close}
          </button>
        </header>

        <div className="modal-body" ref={bodyRef}>
          <p className="modal-lede">
            {es
              ? `Este atlas responde a dos preguntas: quién lidera la ciencia urbana, espacial, demográfica y de movilidad, y qué partes del mundo estudia o ignora. Reúne ${fmtNum(audit.corpusArticles + audit.corpusPreprints, locale)} trabajos de ${data.groups.length} grupos de investigación (${audit.windowLabel}), todos sacados de OpenAlex. Cada trabajo se asigna a los países que estudia leyendo su título y resumen, nunca la dirección de sus autores.`
              : `This atlas answers two questions: who leads urban, spatial, demographic and mobility science, and which parts of the world it studies or ignores. It gathers ${fmtNum(audit.corpusArticles + audit.corpusPreprints, locale)} works from ${data.groups.length} research groups (${audit.windowLabel}), all from OpenAlex. Each work is assigned to the countries it studies by reading its title and abstract, never its authors' addresses.`}
          </p>

          <section className="modal-section" ref={glossaryRef}>
            <h3>{es ? 'Qué significa cada cifra' : 'What each figure means'}</h3>
            <dl className="glossary-list">
              {glossary.map((g) => (
                <div key={g.term} className="glossary-row">
                  <dt>
                    <span className="glossary-term">{g.term}</span>
                    <span className="glossary-example num">{g.example}</span>
                  </dt>
                  <dd>{g.meaning}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="modal-section">
            <h3>{t.auditMetricsTitle}</h3>
            <dl className="audit-grid">
              <div className="audit-cell" title={es ? 'Cota superior estimada en la muestra revisada' : 'Upper-bound estimate on the checked sample'}>
                <dt>{t.precision}</dt>
                <dd className="num">{fmtPct(audit.geoparsingPrecision * 100, locale)}</dd>
              </div>
              <div className="audit-cell">
                <dt>{t.recall}</dt>
                <dd className="num">{fmtPct(audit.geoparsingRecall * 100, locale)}</dd>
              </div>
              <div className="audit-cell">
                <dt>{t.auditSample}</dt>
                <dd className="num">{fmtNum(audit.auditSampleSize, locale)}</dd>
              </div>
              <div className="audit-cell">
                <dt>{t.rorCoverage}</dt>
                <dd className="num">{fmtPct(audit.rorCoveragePct, locale)}</dd>
              </div>
              <div className="audit-cell">
                <dt>{t.articles}</dt>
                <dd className="num">{fmtNum(audit.corpusArticles, locale)}</dd>
              </div>
              <div className="audit-cell">
                <dt>{t.preprints}</dt>
                <dd className="num">{fmtNum(audit.corpusPreprints, locale)}</dd>
              </div>
            </dl>
            <p className="sources-row">
              {es ? 'Fuentes: ' : 'Sources: '}
              {audit.dataSources.join(', ')}
            </p>
          </section>

          <section className="modal-section">
            <h3>{es ? 'Detalle técnico' : 'Technical detail'}</h3>
            <p className="modal-prose">{es ? audit.notesEs : audit.notesEn}</p>
          </section>

          <section className="modal-section">
            <h3>{t.downloadsTitle}</h3>
            <div className="downloads-grid">
              {data.source === 'live' ? (
                <>
                  <a
                    href="./data/downloads/groups_profile.csv"
                    download="groups_profile.csv"
                    className="download-link"
                  >
                    {t.downloadGroups}
                  </a>
                  <a
                    href="./data/downloads/places_attention.csv"
                    download="places_attention.csv"
                    className="download-link"
                  >
                    {t.downloadPlaces}
                  </a>
                  <a
                    href="./data/downloads/od_flows.csv"
                    download="od_flows.csv"
                    className="download-link"
                  >
                    {t.downloadFlows}
                  </a>
                  <a
                    href="./data/downloads/monthly_pulse.csv"
                    download="monthly_pulse.csv"
                    className="download-link"
                  >
                    {locale === 'es' ? 'Pulso mensual (CSV)' : 'Monthly pulse (CSV)'}
                  </a>
                  <button type="button" className="download-link" onClick={downloadPapersCsv}>
                    {t.downloadPapers}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="download-link" onClick={downloadGroupsCsv}>
                    {t.downloadGroups}
                  </button>
                  <button type="button" className="download-link" onClick={downloadPlacesCsv}>
                    {t.downloadPlaces}
                  </button>
                  <button type="button" className="download-link" onClick={downloadFlowsCsv}>
                    {t.downloadFlows}
                  </button>
                  <button type="button" className="download-link" onClick={downloadPapersCsv}>
                    {t.downloadPapers}
                  </button>
                </>
              )}
            </div>
          </section>

          <section className="modal-section">
            <h3>{t.shortcutsTitle}</h3>
            <div className="shortcuts-grid">
              <div>
                <kbd>↑</kbd> <kbd>↓</kbd>{' '}
                <span>{locale === 'es' ? 'Rotar rueda' : 'Step rotary wheel'}</span>
              </div>
              <div>
                <kbd>Space</kbd>{' '}
                <span>{locale === 'es' ? 'Girar con inercia' : 'Spin with momentum'}</span>
              </div>
              <div>
                <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>{' '}
                <span>{locale === 'es' ? 'Cambiar vista' : 'Switch atlas mode'}</span>
              </div>
              <div>
                <kbd>Z</kbd>{' '}
                <span>{locale === 'es' ? 'Alternar enfoque mapa' : 'Toggle map zoom'}</span>
              </div>
              <div>
                <kbd>M</kbd>{' '}
                <span>{locale === 'es' ? 'Silenciar clic mecánico' : 'Mute detent click'}</span>
              </div>
              <div>
                <kbd>A–Z</kbd>{' '}
                <span>{locale === 'es' ? 'Saltar escribiendo' : 'Type to jump to item'}</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
