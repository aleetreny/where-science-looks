import React from 'react';
import { COPY } from '../i18n/translations';
import type { AtlasData, Locale } from '../types/atlas';
import { buildCsv, triggerCsvDownload } from '../utils/csvExport';

interface MethodologyModalProps {
  open: boolean;
  locale: Locale;
  data: AtlasData;
  onClose: () => void;
}

export const MethodologyModal: React.FC<MethodologyModalProps> = ({
  open,
  locale,
  data,
  onClose
}) => {
  if (!open) return null;
  const t = COPY[locale];
  const { audit } = data;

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
              <span className="mono-tabular modal-meta-text">
                v{data.version} / {audit.windowLabel}
              </span>
            </div>
          </div>
          <button type="button" className="btn-outline" onClick={onClose}>
            {t.close}
          </button>
        </header>

        <div className="modal-body">
          <p className="modal-prose">{locale === 'es' ? audit.notesEs : audit.notesEn}</p>

          <section className="modal-section">
            <h3>{t.auditMetricsTitle}</h3>
            <dl className="audit-grid">
              <div className="audit-cell">
                <dt>{t.precision}</dt>
                <dd className="mono-tabular">{(audit.geoparsingPrecision * 100).toFixed(1)}%</dd>
              </div>
              <div className="audit-cell">
                <dt>{t.recall}</dt>
                <dd className="mono-tabular">{(audit.geoparsingRecall * 100).toFixed(1)}%</dd>
              </div>
              <div className="audit-cell">
                <dt>{t.f1Score}</dt>
                <dd className="mono-tabular">{(audit.geoparsingF1 * 100).toFixed(1)}%</dd>
              </div>
              <div className="audit-cell">
                <dt>{t.auditSample}</dt>
                <dd className="mono-tabular">n = {audit.auditSampleSize}</dd>
              </div>
              <div className="audit-cell">
                <dt>{t.rorCoverage}</dt>
                <dd className="mono-tabular">{audit.rorCoveragePct.toFixed(1)}%</dd>
              </div>
              <div className="audit-cell">
                <dt>{t.articles} / {t.preprints}</dt>
                <dd className="mono-tabular">
                  {audit.corpusArticles.toLocaleString()} / {audit.corpusPreprints.toLocaleString()}
                </dd>
              </div>
            </dl>
            <div className="sources-row">
              {audit.dataSources.map((src) => (
                <span key={src} className="source-tag">
                  {src}
                </span>
              ))}
            </div>
          </section>

          <section className="modal-section">
            <h3>{t.downloadsTitle}</h3>
            <div className="downloads-grid">
              {data.source === 'live' ? (
                <>
                  <a
                    href="./data/downloads/groups_profile.csv"
                    download="groups_profile.csv"
                    className="btn-outline btn-download-link"
                  >
                    {t.downloadGroups}
                  </a>
                  <a
                    href="./data/downloads/places_attention.csv"
                    download="places_attention.csv"
                    className="btn-outline btn-download-link"
                  >
                    {t.downloadPlaces}
                  </a>
                  <a
                    href="./data/downloads/od_flows.csv"
                    download="od_flows.csv"
                    className="btn-outline btn-download-link"
                  >
                    {t.downloadFlows}
                  </a>
                  <a
                    href="./data/downloads/monthly_pulse.csv"
                    download="monthly_pulse.csv"
                    className="btn-outline btn-download-link"
                  >
                    {locale === 'es' ? 'Pulso mensual (CSV)' : 'Monthly pulse (CSV)'}
                  </a>
                  <button type="button" className="btn-outline" onClick={downloadPapersCsv}>
                    {t.downloadPapers}
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn-outline" onClick={downloadGroupsCsv}>
                    {t.downloadGroups}
                  </button>
                  <button type="button" className="btn-outline" onClick={downloadPlacesCsv}>
                    {t.downloadPlaces}
                  </button>
                  <button type="button" className="btn-outline" onClick={downloadFlowsCsv}>
                    {t.downloadFlows}
                  </button>
                  <button type="button" className="btn-outline" onClick={downloadPapersCsv}>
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
