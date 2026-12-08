import { useEffect, useImperativeHandle, useMemo, useRef, forwardRef } from 'react';
import { geoGraticule10, geoNaturalEarth1, geoPath } from 'd3-geo';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type D3ZoomEvent, type ZoomBehavior } from 'd3-zoom';
import type { Feature, Geometry } from 'geojson';
import type { CountryEntry } from '../types/country.ts';

export interface ContourMapHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  resetView: () => void;
  focusSelected: () => void;
}

interface ContourMapProps {
  countries: CountryEntry[];
  selectedCountry: CountryEntry | null;
  onMapTap?: () => void;
}

const VB_WIDTH = 1000;
const VB_HEIGHT = 520;
const MIN_ZOOM = 1;
const MAX_ZOOM = 38;

const projection = geoNaturalEarth1()
  // Center around 11.5°E so Russia and Europe stay unbroken across the map.
  .rotate([-11.5, 0])
  .fitExtent(
    [
      [14, 14],
      [VB_WIDTH - 14, VB_HEIGHT - 14]
    ],
    { type: 'Sphere' }
  );

const pathGenerator = geoPath(projection);
const graticuleGenerator = geoGraticule10();

/**
 * Computes a clean framing bounding box for a country, focusing on its main
 * landmass/archipelago rather than distant overseas territories across oceans.
 */
function computeFocusBounds(feature: Feature<Geometry>): {
  bounds: [[number, number], [number, number]];
  centroid: [number, number];
  isTiny: boolean;
} {
  const fullBounds = pathGenerator.bounds(feature);
  let focusBounds: [[number, number], [number, number]] = fullBounds;

  if (feature.geometry.type === 'MultiPolygon') {
    const polys = feature.geometry.coordinates
      .map((coords) => {
        const polyFeature: Feature<Geometry> = {
          type: 'Feature',
          geometry: { type: 'Polygon', coordinates: coords },
          properties: null
        };
        const b = pathGenerator.bounds(polyFeature);
        const area = pathGenerator.area(polyFeature);
        const cx = (b[0][0] + b[1][0]) / 2;
        const cy = (b[0][1] + b[1][1]) / 2;
        return { b, area, cx, cy };
      })
      .filter((p) => Number.isFinite(p.cx) && Number.isFinite(p.cy));

    polys.sort((a, b) => b.area - a.area);
    const main = polys[0];

    if (main) {
      const mainDiag = Math.hypot(main.b[1][0] - main.b[0][0], main.b[1][1] - main.b[0][1]);
      const maxDist = Math.max(42, mainDiag * 1.15);
      let x0 = main.b[0][0];
      let y0 = main.b[0][1];
      let x1 = main.b[1][0];
      let y1 = main.b[1][1];

      for (const p of polys.slice(1)) {
        const dist = Math.hypot(p.cx - main.cx, p.cy - main.cy);
        const significantOrClose = p.area >= main.area * 0.02 || dist <= mainDiag * 0.55;
        if (dist <= maxDist && Math.abs(p.cx - main.cx) < 400 && significantOrClose) {
          x0 = Math.min(x0, p.b[0][0]);
          y0 = Math.min(y0, p.b[0][1]);
          x1 = Math.max(x1, p.b[1][0]);
          y1 = Math.max(y1, p.b[1][1]);
        }
      }
      focusBounds = [
        [x0, y0],
        [x1, y1]
      ];
    }
  }

  const width = Math.abs(focusBounds[1][0] - focusBounds[0][0]);
  const height = Math.abs(focusBounds[1][1] - focusBounds[0][1]);
  const centroid: [number, number] = [
    (focusBounds[0][0] + focusBounds[1][0]) / 2,
    (focusBounds[0][1] + focusBounds[1][1]) / 2
  ];

  return {
    bounds: focusBounds,
    centroid,
    isTiny: Math.max(width, height) < 13
  };
}

export const ContourMap = forwardRef<ContourMapHandle, ContourMapProps>(function ContourMap(
  { countries, selectedCountry, onMapTap },
  ref
) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const gRef = useRef<SVGGElement | null>(null);
  const beaconRef = useRef<SVGGElement | null>(null);
  const zoomBehaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const currentTransformRef = useRef(zoomIdentity);
  const animFrameRef = useRef<number | null>(null);

  const spherePath = useMemo(() => pathGenerator({ type: 'Sphere' }) ?? '', []);
  const graticulePath = useMemo(() => pathGenerator(graticuleGenerator) ?? '', []);

  const renderedCountries = useMemo(
    () =>
      countries.map((country) => ({
        id: country.id,
        d: pathGenerator(country.feature) ?? ''
      })),
    [countries]
  );

  const selectedRender = useMemo(() => {
    if (!selectedCountry) return null;
    const d = pathGenerator(selectedCountry.feature) ?? '';
    const focus = computeFocusBounds(selectedCountry.feature);
    return { country: selectedCountry, d, ...focus };
  }, [selectedCountry]);

  const selectedCentroidRef = useRef<[number, number] | null>(null);
  selectedCentroidRef.current = selectedRender?.centroid ?? null;

  const cancelAnimation = () => {
    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
  };

  const animateToTransform = (target: typeof zoomIdentity, durationMs = 520) => {
    const svg = svgRef.current;
    const behavior = zoomBehaviorRef.current;
    if (!svg || !behavior) return;

    cancelAnimation();
    const start = currentTransformRef.current;
    const startTime = performance.now();
    const sel = select(svg);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      // Cubic ease-out for smooth camera arrival
      const ease = 1 - Math.pow(1 - t, 3);
      const next = zoomIdentity
        .translate(start.x + (target.x - start.x) * ease, start.y + (target.y - start.y) * ease)
        .scale(start.k + (target.k - start.k) * ease);

      behavior.transform(sel, next);
      if (t < 1) {
        animFrameRef.current = requestAnimationFrame(step);
      } else {
        animFrameRef.current = null;
      }
    };

    animFrameRef.current = requestAnimationFrame(step);
  };

  const focusCountry = (focus: ReturnType<typeof computeFocusBounds>) => {
    const svg = svgRef.current;
    if (!svg) return;

    const clientW = svg.clientWidth || VB_WIDTH;
    const clientH = svg.clientHeight || VB_HEIGHT;
    const scaleToScreen = Math.min(clientW / VB_WIDTH, clientH / VB_HEIGHT);
    const visibleVbW = clientW / scaleToScreen;
    const visibleVbH = clientH / scaleToScreen;

    const [[x0, y0], [x1, y1]] = focus.bounds;
    const dx = Math.max(x1 - x0, 2.5);
    const dy = Math.max(y1 - y0, 2.5);

    const k = Math.min(
      MAX_ZOOM,
      Math.max(1.25, Math.min((0.66 * visibleVbW) / dx, (0.5 * visibleVbH) / dy))
    );

    // Offset slightly downward in screen space so the top search bar never overlaps the target
    const topBarOffsetVb = 22 / scaleToScreen;
    const [cx, cy] = focus.centroid;
    const tx = VB_WIDTH / 2 - k * cx;
    const ty = VB_HEIGHT / 2 + topBarOffsetVb - k * cy;

    animateToTransform(zoomIdentity.translate(tx, ty).scale(k), 560);
  };

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => {
        const cur = currentTransformRef.current;
        const nextK = Math.min(MAX_ZOOM, cur.k * 1.65);
        const cx = VB_WIDTH / 2;
        const cy = VB_HEIGHT / 2;
        const ratio = nextK / cur.k;
        const tx = cx - (cx - cur.x) * ratio;
        const ty = cy - (cy - cur.y) * ratio;
        animateToTransform(zoomIdentity.translate(tx, ty).scale(nextK), 260);
      },
      zoomOut: () => {
        const cur = currentTransformRef.current;
        const nextK = Math.max(MIN_ZOOM, cur.k / 1.65);
        if (nextK <= 1.05) {
          animateToTransform(zoomIdentity, 280);
          return;
        }
        const cx = VB_WIDTH / 2;
        const cy = VB_HEIGHT / 2;
        const ratio = nextK / cur.k;
        const tx = cx - (cx - cur.x) * ratio;
        const ty = cy - (cy - cur.y) * ratio;
        animateToTransform(zoomIdentity.translate(tx, ty).scale(nextK), 260);
      },
      resetView: () => {
        animateToTransform(zoomIdentity, 420);
      },
      focusSelected: () => {
        if (selectedRender) {
          focusCountry(selectedRender);
        }
      }
    }),
    [selectedRender]
  );

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;

    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([MIN_ZOOM, MAX_ZOOM])
      .translateExtent([
        [-160, -160],
        [VB_WIDTH + 160, VB_HEIGHT + 160]
      ])
      .on('start', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        if (event.sourceEvent) {
          cancelAnimation();
        }
      })
      .on('zoom', (event: D3ZoomEvent<SVGSVGElement, unknown>) => {
        currentTransformRef.current = event.transform;
        if (gRef.current) {
          gRef.current.setAttribute('transform', event.transform.toString());
        }
        if (beaconRef.current && selectedCentroidRef.current) {
          const [cx, cy] = selectedCentroidRef.current;
          const inv = 1 / event.transform.k;
          beaconRef.current.setAttribute('transform', `translate(${cx}, ${cy}) scale(${inv})`);
        }
      });

    zoomBehaviorRef.current = behavior;
    const sel = select(svg);
    sel.call(behavior);

    return () => {
      cancelAnimation();
      sel.on('.zoom', null);
    };
  }, []);

  useEffect(() => {
    if (selectedRender) {
      focusCountry(selectedRender);
      if (beaconRef.current) {
        const [cx, cy] = selectedRender.centroid;
        const inv = 1 / currentTransformRef.current.k;
        beaconRef.current.setAttribute('transform', `translate(${cx}, ${cy}) scale(${inv})`);
      }
    }
  }, [selectedRender]);

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${VB_WIDTH} ${VB_HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
      className="contour-svg"
      role="img"
      aria-label={
        selectedCountry
          ? `Контурная карта мира: выделена страна ${selectedCountry.nameRu}`
          : 'Интерактивная контурная карта мира'
      }
      onClick={() => onMapTap?.()}
    >
      <defs>
        <radialGradient id="oceanGlow" cx="50%" cy="48%" r="65%">
          <stop offset="0%" stopColor="#F3F8FB" />
          <stop offset="100%" stopColor="#E1ECF4" />
        </radialGradient>
        <filter id="countryGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="0" stdDeviation="2.4" floodColor="#DC2626" floodOpacity="0.45" />
        </filter>
      </defs>

      <g ref={gRef}>
        <path
          d={spherePath}
          fill="url(#oceanGlow)"
          stroke="#A8BCCB"
          strokeWidth={1.1}
          vectorEffect="non-scaling-stroke"
        />

        <path
          d={graticulePath}
          fill="none"
          stroke="#C7D6E2"
          strokeWidth={0.55}
          strokeDasharray="2 2"
          vectorEffect="non-scaling-stroke"
        />

        <g className="countries-layer">
          {renderedCountries.map((c) => {
            const isSelected = selectedRender?.country.id === c.id;
            return (
              <path
                key={c.id}
                d={c.d}
                fill={isSelected ? 'rgba(230, 57, 70, 0.20)' : '#FCFBF7'}
                stroke={isSelected ? 'rgba(230, 57, 70, 0.35)' : '#8C9CAD'}
                strokeWidth={isSelected ? 5.5 : 0.72}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </g>

        {selectedRender && (
          <g key={selectedRender.country.id} className="selected-layer" pointerEvents="none">
            <path
              d={selectedRender.d}
              fill="rgba(230, 57, 70, 0.16)"
              stroke="#DC2626"
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="country-highlight-outline"
            />
            {selectedRender.isTiny && (
              <g
                ref={beaconRef}
                transform={`translate(${selectedRender.centroid[0]}, ${selectedRender.centroid[1]}) scale(${1 / currentTransformRef.current.k})`}
              >
                <circle r={14} className="microstate-pulse" />
                <circle r={5} fill="none" stroke="#DC2626" strokeWidth={2} />
              </g>
            )}
          </g>
        )}
      </g>
    </svg>
  );
});
