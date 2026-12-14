import React, { useMemo } from 'react';
import type {
  AtlasViewMode,
  Locale,
  OdFlow,
  PlaceDenominator,
  ResearchGroup,
  StudiedPlace
} from '../types/atlas';
import {
  fmtNum,
  groupGeography,
  groupOneLiner,
  placeName,
  placeOneLiner,
  placeStatus
} from '../utils/narrative';

interface FocalPlateProps {
  mode: AtlasViewMode;
  locale: Locale;
  group: ResearchGroup | undefined;
  place: StudiedPlace | undefined;
  denominator: PlaceDenominator;
  allGroups: ResearchGroup[];
  allPlaces: StudiedPlace[];
  odFlows: OdFlow[];
  onOpenProfile: () => void;
  onSelectGroup: (id: string) => void;
  onInspectPlace: (id: string) => void;
  onHoverPlace?: (id: string | null) => void;
  onHoverGroup?: (id: string | null) => void;
}

/**
 * The one card that floats over the map: who or what is selected, one plain
 * sentence, three quick links and the door to the full profile. Everything
 * else waits in the drawer.
 */
export const FocalPlate: React.FC<FocalPlateProps> = ({
  mode,
  locale,
  group,
  place,
  denominator,
  allGroups,
  allPlaces,
  odFlows,
  onOpenProfile,
  onSelectGroup,
  onInspectPlace,
  onHoverPlace,
  onHoverGroup
}) => {
  const es = locale === 'es';
  const groupMap = useMemo(() => new Map(allGroups.map((g) => [g.id, g])), [allGroups]);
  const placeMap = useMemo(() => new Map(allPlaces.map((p) => [p.id, p])), [allPlaces]);

  const geo = useMemo(
    () => (group ? groupGeography(group.id, odFlows, group.domesticSharePct) : null),
    [group, odFlows]
  );

  const placeFlows = useMemo(() => {
    if (!place) return [];
    return odFlows
      .filter((f) => f.placeId === place.id || f.placeIso3 === place.countryIso3)
      .sort((a, b) => b.papers - a.papers);
  }, [place, odFlows]);

  const profileLabel = es ? 'Ver perfil completo' : 'See full profile';

  if (mode === 'groups' && group && geo) {
    const top = geo.flows.slice(0, 3);
    return (
      <section className="focal-plate" aria-label={group.name} aria-live="polite">
        <p className="focal-kicker">
          {group.city}
          {group.institution && group.institution !== group.name ? ` · ${group.institution}` : ''}
        </p>
        <h2 className="dossier-title">{group.name}</h2>
        <p className="focal-line">{groupOneLiner(group, geo, placeMap, locale)}</p>
        <div className="focal-actions">
          {top.length > 0 && (
            <p className="focal-links">
              <span className="focal-links-label">{es ? 'Estudia' : 'Studies'}</span>
              {top.map((flow) => {
                const target = placeMap.get(flow.placeId);
                if (!target) return null;
                return (
                  <button
                    key={flow.id}
                    type="button"
                    className={`flow-link ${flow.isLocal ? 'is-local' : 'is-external'}`}
                    onClick={() => onInspectPlace(target.id)}
                    onMouseEnter={() => onHoverPlace?.(target.id)}
                    onMouseLeave={() => onHoverPlace?.(null)}
                    onFocus={() => onHoverPlace?.(target.id)}
                    onBlur={() => onHoverPlace?.(null)}
                    title={es ? `${fmtNum(flow.papers, locale)} trabajos · abrir el país` : `${fmtNum(flow.papers, locale)} works · open the country`}
                  >
                    {placeName(target, locale)}
                  </button>
                );
              })}
            </p>
          )}
          <button type="button" className="dossier-open" onClick={onOpenProfile}>
            {profileLabel}
            <span aria-hidden="true"> →</span>
          </button>
        </div>
      </section>
    );
  }

  if (mode === 'places' && place) {
    const status = placeStatus(place, denominator, locale);
    const name = placeName(place, locale);
    const top = placeFlows.slice(0, 3);
    return (
      <section className="focal-plate" aria-label={name} aria-live="polite">
        <p className={`focal-kicker focal-status is-${status.tone}`}>{status.label}</p>
        <h2 className="dossier-title">{name}</h2>
        <p className="focal-line">{placeOneLiner(place, denominator, locale)}</p>
        <div className="focal-actions">
          {top.length > 0 && (
            <p className="focal-links">
              <span className="focal-links-label">{es ? 'Lo estudian' : 'Studied by'}</span>
              {top.map((flow) => {
                const lab = groupMap.get(flow.groupId);
                if (!lab) return null;
                return (
                  <button
                    key={flow.id}
                    type="button"
                    className={`flow-link ${flow.isLocal ? 'is-local' : 'is-external'}`}
                    onClick={() => onSelectGroup(lab.id)}
                    onMouseEnter={() => onHoverGroup?.(lab.id)}
                    onMouseLeave={() => onHoverGroup?.(null)}
                    onFocus={() => onHoverGroup?.(lab.id)}
                    onBlur={() => onHoverGroup?.(null)}
                    title={es ? `${fmtNum(flow.papers, locale)} trabajos · ${lab.city}` : `${fmtNum(flow.papers, locale)} works · ${lab.city}`}
                  >
                    {lab.shortName}
                  </button>
                );
              })}
            </p>
          )}
          <button type="button" className="dossier-open" onClick={onOpenProfile}>
            {profileLabel}
            <span aria-hidden="true"> →</span>
          </button>
        </div>
      </section>
    );
  }

  return null;
};
