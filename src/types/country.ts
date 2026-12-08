import type { Feature, Geometry } from 'geojson';

export interface CountryEntry {
  /** Stable unique identifier (ISO 3166-1 numeric code or custom slug). */
  id: string;
  /** Canonical Russian display name shown to the user. */
  nameRu: string;
  /** Alternative Russian names, abbreviations, and common colloquial forms. */
  aliases: string[];
  /** GeoJSON geometry for rendering and bounding-box framing. */
  feature: Feature<Geometry>;
  /** True for non-sovereign territories / disputed areas so sovereign states rank slightly ahead on ties. */
  isTerritory?: boolean;
}

export interface SearchMatch {
  country: CountryEntry;
  /** Combined similarity score in [0, 1]. */
  score: number;
  /** Which canonical name or alias matched best. */
  matchedVariant: string;
  /** True when matched via fuzzy correction rather than exact input. */
  isFuzzy: boolean;
  /** True when the user input was recovered from an English QWERTY keyboard layout. */
  fromLayoutFix?: boolean;
}
