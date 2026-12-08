import { feature as topoToFeature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { Feature, FeatureCollection, Geometry, MultiPolygon, Polygon, Position } from 'geojson';
import countriesLib from 'i18n-iso-countries';
import ruLocale from 'i18n-iso-countries/langs/ru.json';
import worldAtlas from 'world-atlas/countries-50m.json';
import type { CountryEntry } from '../types/country.ts';
import { RUSSIAN_BY_NATURAL_EARTH_NAME, RUSSIAN_OVERRIDES_BY_ISO } from './russianAliases.ts';

countriesLib.registerLocale(ruLocale);

interface WorldAtlasProps {
  name?: string;
}

function toPolygonRings(geometry: Geometry): Position[][][] {
  if (geometry.type === 'Polygon') {
    return [geometry.coordinates];
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates;
  }
  return [];
}

function mergeGeometries(a: Geometry, b: Geometry): Polygon | MultiPolygon {
  const rings = [...toPolygonRings(a), ...toPolygonRings(b)];
  if (rings.length === 1) {
    return { type: 'Polygon', coordinates: rings[0] };
  }
  return { type: 'MultiPolygon', coordinates: rings };
}

/**
 * Builds the complete Russian country index and merged GeoJSON features from world-atlas 50m.
 * Duplicate ISO entries (e.g. Australia + Ashmore and Cartier Is.) are merged under one country.
 */
export function buildCountryDataset(): {
  countries: CountryEntry[];
  landFeatures: Feature<Geometry>[];
} {
  const topology = worldAtlas as unknown as Topology<{
    countries: GeometryCollection<WorldAtlasProps>;
  }>;

  const fc = topoToFeature(topology, topology.objects.countries) as FeatureCollection<
    Geometry,
    WorldAtlasProps
  >;

  const byId = new Map<string, CountryEntry>();

  for (const feat of fc.features) {
    const rawId = feat.id != null ? String(feat.id).padStart(3, '0') : null;
    const neName = feat.properties?.name ?? '';

    if (rawId) {
      const override = RUSSIAN_OVERRIDES_BY_ISO[rawId];
      const allIsoNames = countriesLib.getName(rawId, 'ru', { select: 'all' }) ?? [];
      const primaryIso = countriesLib.getName(rawId, 'ru') ?? neName;

      const nameRu = override?.nameRu ?? primaryIso;
      const aliasSet = new Set<string>([
        ...(override?.aliases ?? []),
        ...(Array.isArray(allIsoNames) ? allIsoNames : [allIsoNames]),
        primaryIso
      ]);
      aliasSet.delete(nameRu);

      const existing = byId.get(rawId);
      if (existing) {
        existing.feature = {
          type: 'Feature',
          id: rawId,
          properties: existing.feature.properties,
          geometry: mergeGeometries(existing.feature.geometry, feat.geometry)
        };
      } else {
        byId.set(rawId, {
          id: rawId,
          nameRu,
          aliases: Array.from(aliasSet).filter(Boolean),
          feature: {
            type: 'Feature',
            id: rawId,
            properties: { nameRu },
            geometry: feat.geometry
          },
          isTerritory: override?.isTerritory ?? false
        });
      }
      continue;
    }

    const custom = RUSSIAN_BY_NATURAL_EARTH_NAME[neName];
    if (custom) {
      byId.set(custom.id, {
        id: custom.id,
        nameRu: custom.nameRu ?? neName,
        aliases: custom.aliases ?? [],
        feature: {
          type: 'Feature',
          id: custom.id,
          properties: { nameRu: custom.nameRu ?? neName },
          geometry: feat.geometry
        },
        isTerritory: custom.isTerritory ?? true
      });
    }
  }

  const countries = Array.from(byId.values()).sort((a, b) =>
    a.nameRu.localeCompare(b.nameRu, 'ru')
  );

  return {
    countries,
    landFeatures: countries.map((c) => c.feature)
  };
}
