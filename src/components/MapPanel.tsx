import { Fragment, useEffect, useMemo, useState } from 'react';
import { divIcon } from 'leaflet';
import {
  CircleMarker,
  MapContainer,
  Marker,
  Pane,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import type { GeocodedLocation, TimelineStep } from '../types';

interface MapPanelProps {
  points: GeocodedLocation[];
  steps: TimelineStep[];
  now: Date;
  activeStepId: string | null;
  focusedStepId: string | null;
  completedCount: number;
  hotelQuery?: string | null;
  hotelAliases?: string[];
  hotelPoint?: GeocodedLocation | null;
  onStepPointClick?: (stepId: string) => void;
  hiddenDayIds: string[];
  onHiddenDayIdsChange: React.Dispatch<React.SetStateAction<string[]>>;
}

interface RouteSegment {
  id: string;
  dayId: string;
  from: GeocodedLocation;
  to: GeocodedLocation;
  fromShifted: [number, number];
  toShifted: [number, number];
  midpoint: [number, number];
  color: string;
  opacity: number;
  weight: number;
  dashArray?: string;
  edgeKey: string;
  arrowHead: [[number, number], [number, number], [number, number]];
  isHotelConnector: boolean;
}

export function MapPanel({
  points,
  steps,
  now,
  activeStepId,
  focusedStepId,
  completedCount,
  hotelQuery,
  hotelAliases = [],
  hotelPoint: explicitHotelPoint,
  onStepPointClick,
  hiddenDayIds,
  onHiddenDayIdsChange,
}: MapPanelProps) {
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 760px)').matches : false,
  );
  const pointsByQuery = useMemo(() => new Map(points.map((point) => [point.query, point])), [points]);
  const dayColors = useMemo(() => buildDayColorMap(steps), [steps]);
  const dayEntries = useMemo(
    () => Array.from(dayColors.entries()).map(([dayId, color]) => ({ dayId, color })),
    [dayColors],
  );

  const rawRoutePoints = useMemo(
    () =>
      steps
        .map((step) => (step.locationQuery ? pointsByQuery.get(step.locationQuery) : null))
        .filter(Boolean) as GeocodedLocation[],
    [pointsByQuery, steps],
  );

  const activeStep = useMemo(
    () => steps.find((item) => item.step_id === activeStepId) ?? null,
    [activeStepId, steps],
  );
  const focusedStep = useMemo(
    () => steps.find((item) => item.step_id === focusedStepId) ?? null,
    [focusedStepId, steps],
  );
  const hotelPoint = useMemo(() => {
    if (explicitHotelPoint) {
      return explicitHotelPoint;
    }

    if (hotelQuery) {
      const matched = pointsByQuery.get(hotelQuery);
      if (matched) {
        return matched;
      }
    }

    for (const alias of hotelAliases) {
      const matched = pointsByQuery.get(alias);
      if (matched) {
        return matched;
      }
    }

    return null;
  }, [explicitHotelPoint, hotelAliases, hotelQuery, pointsByQuery]);

  const segments = useMemo(
    () => buildSegments(steps, pointsByQuery, activeStepId, completedCount, hotelPoint, hotelAliases, dayColors),
    [activeStepId, completedCount, dayColors, hotelAliases, hotelPoint, pointsByQuery, steps],
  );

  const visibleSegments = useMemo(
    () => segments.filter((segment) => !hiddenDayIds.includes(segment.dayId)),
    [hiddenDayIds, segments],
  );

  const visibleSteps = useMemo(
    () => steps.filter((step) => !hiddenDayIds.includes(step.dayId)),
    [hiddenDayIds, steps],
  );

  const visibleRoutePoints = useMemo(
    () =>
      visibleSteps
        .map((step) => (step.locationQuery ? pointsByQuery.get(step.locationQuery) : null))
        .filter(Boolean) as GeocodedLocation[],
    [pointsByQuery, visibleSteps],
  );

  const activePoint = useMemo(() => {
    if (!activeStep?.locationQuery || hiddenDayIds.includes(activeStep.dayId)) {
      return null;
    }

    return pointsByQuery.get(activeStep.locationQuery) ?? null;
  }, [activeStep, hiddenDayIds, pointsByQuery]);

  const focusedPoint = useMemo(() => {
    if (!focusedStep?.locationQuery) {
      return null;
    }

    return pointsByQuery.get(focusedStep.locationQuery) ?? null;
  }, [focusedStep, pointsByQuery]);

  const center = focusedPoint
    ? ([focusedPoint.lat, focusedPoint.lng] as [number, number])
    : activePoint
      ? ([activePoint.lat, activePoint.lng] as [number, number])
    : visibleRoutePoints[0]
      ? ([visibleRoutePoints[0].lat, visibleRoutePoints[0].lng] as [number, number])
      : rawRoutePoints[0]
        ? ([rawRoutePoints[0].lat, rawRoutePoints[0].lng] as [number, number])
        : ([41.9028, 12.4964] as [number, number]);

  const visiblePointKeys = useMemo(() => {
    const set = new Set<string>();
    for (const step of visibleSteps) {
      if (step.locationQuery) {
        set.add(`${step.locationQuery}::${step.dayId}`);
      }
    }
    return set;
  }, [visibleSteps]);

  const toggleDay = (dayId: string) => {
    onHiddenDayIdsChange((current) =>
      current.includes(dayId) ? current.filter((item) => item !== dayId) : [...current, dayId],
    );
  };

  useEffect(() => {
    if (!focusedStep || !hiddenDayIds.includes(focusedStep.dayId)) {
      return;
    }

    onHiddenDayIdsChange((current) => current.filter((item) => item !== focusedStep.dayId));
  }, [focusedStep, hiddenDayIds, onHiddenDayIdsChange]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const mediaQuery = window.matchMedia('(max-width: 760px)');
    const handleChange = () => {
      setIsCompactViewport(mediaQuery.matches);
    };

    handleChange();
    mediaQuery.addEventListener('change', handleChange);

    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  return (
    <div className="map-shell">
      <MapContainer
        center={center}
        zoom={13}
        className="map-canvas"
      >
        <MapViewport
          points={visibleRoutePoints.length > 0 ? visibleRoutePoints : rawRoutePoints}
          activePoint={focusedPoint ?? activePoint}
        />
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <Pane name="routes" style={{ zIndex: 400 }}>
          {visibleSegments.map((segment) => (
            <Polyline
              key={segment.id}
              positions={[segment.fromShifted, segment.toShifted]}
              pathOptions={{
                color: segment.color,
                weight: segment.weight,
                opacity: segment.opacity,
                dashArray: segment.dashArray,
                lineCap: 'round',
                lineJoin: 'round',
                interactive: false,
              }}
            />
          ))}
        </Pane>

        <Pane name="route-arrows" style={{ zIndex: 410 }}>
          {visibleSegments.map((segment) => (
            <Polyline
              key={`${segment.id}-arrow`}
              positions={segment.arrowHead}
              pathOptions={{
                color: segment.color,
                weight: Math.max(segment.weight - 1.25, 2),
                opacity: segment.opacity,
                lineCap: 'round',
                lineJoin: 'round',
                interactive: false,
              }}
            />
          ))}
        </Pane>

        {hotelPoint ? (
          <Marker
            position={[hotelPoint.lat, hotelPoint.lng]}
            icon={divIcon({
              className: 'hotel-marker-icon',
              html: '<span class="hotel-marker-home">&#8962;</span>',
              iconSize: [30, 30],
              iconAnchor: [15, 15],
            })}
          >
            <Tooltip direction="top" offset={[0, -10]}>
              Hotel
            </Tooltip>
          </Marker>
        ) : null}

        {steps.map((step, index) => {
          if (!step.locationQuery) {
            return null;
          }

          const point = pointsByQuery.get(step.locationQuery);
          if (!point) {
            return null;
          }

          const pointKey = `${step.locationQuery}::${step.dayId}`;
          if (!visiblePointKeys.has(pointKey)) {
            return null;
          }

          const isFocusedPoint = focusedPoint?.query === point.query && focusedStep?.step_id === step.step_id;
          const isActive = isFocusedPoint || (activePoint?.query === point.query && activeStep?.step_id === step.step_id);
          const pointColor = dayColors.get(step.dayId) ?? '#8c7e6f';
          const isDone = index < completedCount;
          const visibleRadius = isActive ? (isCompactViewport ? 12 : 10) : isCompactViewport ? 7.5 : 6;
          const tapRadius = isCompactViewport ? visibleRadius + 9 : visibleRadius;
          const clickHandlers = onStepPointClick
            ? {
                click: () => onStepPointClick(step.step_id),
              }
            : undefined;

          return (
            <Fragment key={`${pointKey}-${index}-group`}>
              {isCompactViewport ? (
                <CircleMarker
                  key={`${pointKey}-${index}-tap`}
                  center={[point.lat, point.lng]}
                  radius={tapRadius}
                  eventHandlers={clickHandlers}
                  pathOptions={{
                    stroke: false,
                    fillOpacity: 0.01,
                  }}
                />
              ) : null}
              <CircleMarker
                key={`${pointKey}-${index}`}
                center={[point.lat, point.lng]}
                radius={visibleRadius}
                eventHandlers={clickHandlers}
                pathOptions={{
                  color: isActive ? '#1f1a17' : '#f7f1ea',
                  weight: 2,
                  fillColor: pointColor,
                  fillOpacity: isActive ? 0.98 : isDone ? 0.9 : 0.45,
                }}
              >
                <Tooltip direction="top" offset={[0, -8]}>
                  {point.label}
                </Tooltip>
              </CircleMarker>
            </Fragment>
          );
        })}
      </MapContainer>

      <div className="map-legend">
        {dayEntries.map(({ dayId, color }) => {
          const hidden = hiddenDayIds.includes(dayId);
          const dayIndex = steps.findIndex((step) => step.dayId === dayId);
          const label = dayIndex === -1 ? dayId : `Dia ${new Set(steps.slice(0, dayIndex + 1).map((step) => step.dayId)).size}`;

          return (
            <button
              key={dayId}
              type="button"
              className={`legend-chip${hidden ? ' is-hidden' : ''}`}
              onClick={() => toggleDay(dayId)}
            >
              <span className="legend-swatch" style={{ backgroundColor: color }} />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function buildSegments(
  steps: TimelineStep[],
  pointsByQuery: Map<string, GeocodedLocation>,
  activeStepId: string | null,
  completedCount: number,
  hotelPoint: GeocodedLocation | null,
  hotelAliases: string[],
  dayColors: Map<string, string>,
) {
  const rawSegments: RouteSegment[] = [];
  const stepsByDay = new Map<string, TimelineStep[]>();
  const stepIndexById = new Map(steps.map((step, index) => [step.step_id, index]));
  const hotelAliasSet = new Set(hotelAliases.concat(hotelPoint ? [hotelPoint.query] : []));

  for (const step of steps) {
    const daySteps = stepsByDay.get(step.dayId) ?? [];
    daySteps.push(step);
    stepsByDay.set(step.dayId, daySteps);
  }

  if (hotelPoint) {
    for (const [dayId, daySteps] of stepsByDay) {
      const firstStep = daySteps[0];
      if (firstStep?.locationQuery && !hotelAliasSet.has(firstStep.locationQuery)) {
        const firstPoint = pointsByQuery.get(firstStep.locationQuery);
        const firstStepIndex = stepIndexById.get(firstStep.step_id) ?? -1;
        if (firstPoint) {
          rawSegments.push(
            makeSegment({
              id: `${dayId}-start-from-hotel`,
              dayId,
              from: hotelPoint,
              to: firstPoint,
              color: dayColors.get(dayId) ?? '#8c7e6f',
              opacity: firstStep.step_id === activeStepId ? 1 : firstStepIndex <= completedCount ? 0.9 : 0.3,
              weight: firstStep.step_id === activeStepId ? 6 : firstStepIndex <= completedCount ? 5 : 4,
              dashArray: '10 8',
              isHotelConnector: true,
            }),
          );
        }
      }
    }
  }

  for (let index = 1; index < steps.length; index += 1) {
    const previousStep = steps[index - 1];
    const step = steps[index];
    if (previousStep.dayId !== step.dayId) {
      continue;
    }
    if (!previousStep.locationQuery || !step.locationQuery) {
      continue;
    }

    const from = pointsByQuery.get(previousStep.locationQuery);
    const to = pointsByQuery.get(step.locationQuery);
    if (!from || !to) {
      continue;
    }

    rawSegments.push(
        makeSegment({
          id: `${previousStep.step_id}-${step.step_id}`,
          dayId: step.dayId,
          from,
          to,
          color: dayColors.get(step.dayId) ?? '#8c7e6f',
          opacity: step.step_id === activeStepId ? 1 : index <= completedCount ? 0.9 : 0.35,
          weight: step.step_id === activeStepId ? 6 : index <= completedCount ? 5 : 4,
          isHotelConnector: false,
        }),
      );
  }

  if (hotelPoint) {
    for (let dayIndex = 0; dayIndex < steps.length; dayIndex += 1) {
      const step = steps[dayIndex];
      const nextStep = steps[dayIndex + 1];
      const isLastOfDay = nextStep?.dayId !== step.dayId;
      if (!isLastOfDay || !step.locationQuery || hotelAliasSet.has(step.locationQuery)) {
        continue;
      }

      const from = pointsByQuery.get(step.locationQuery);
      if (!from) {
        continue;
      }

      rawSegments.push(
        makeSegment({
          id: `${step.step_id}-return-hotel`,
          dayId: step.dayId,
          from,
          to: hotelPoint,
          color: '#1f1a17',
          opacity: step.step_id === activeStepId ? 0.9 : dayIndex <= completedCount ? 0.85 : 0.4,
          weight: 4,
          dashArray: '4 10',
          isHotelConnector: true,
        }),
      );
    }
  }

  return applyEdgeOffsets(rawSegments);
}

function makeSegment(
  input: Omit<RouteSegment, 'midpoint' | 'edgeKey' | 'fromShifted' | 'toShifted' | 'arrowHead'>,
): RouteSegment {
  const fromShifted: [number, number] = [input.from.lat, input.from.lng];
  const toShifted: [number, number] = [input.to.lat, input.to.lng];

  return {
    ...input,
    midpoint: [(input.from.lat + input.to.lat) / 2, (input.from.lng + input.to.lng) / 2] as [number, number],
    edgeKey: buildEdgeKey(input.from, input.to),
    fromShifted,
    toShifted,
    arrowHead: buildArrowHead(fromShifted, toShifted),
    isHotelConnector: input.isHotelConnector,
  };
}

function applyEdgeOffsets(segments: RouteSegment[]) {
  const grouped = new Map<string, RouteSegment[]>();

  for (const segment of segments) {
    const list = grouped.get(segment.edgeKey) ?? [];
    list.push(segment);
    grouped.set(segment.edgeKey, list);
  }

  return segments.map((segment) => {
    const siblings = grouped.get(segment.edgeKey) ?? [segment];
    const offsetIndex = siblings.findIndex((item) => item.id === segment.id);
    const centeredOffset = offsetIndex - (siblings.length - 1) / 2;

    if (siblings.length === 1) {
      return segment;
    }

    const shifted = getShiftedSegmentGeometry(segment.from, segment.to, centeredOffset);
    return {
      ...segment,
      ...shifted,
      arrowHead: buildArrowHead(shifted.fromShifted, shifted.toShifted),
    };
  });
}

function getShiftedSegmentGeometry(from: GeocodedLocation, to: GeocodedLocation, offsetIndex: number) {
  const avgLatRad = ((from.lat + to.lat) / 2) * (Math.PI / 180);
  const cosLat = Math.max(Math.cos(avgLatRad), 0.2);
  const dx = (to.lng - from.lng) * cosLat;
  const dy = to.lat - from.lat;
  const length = Math.hypot(dx, dy) || 1;
  const spacing = 0.00018 * offsetIndex;
  const perpendicularX = -dy / length;
  const perpendicularY = dx / length;
  const lngShift = (perpendicularX * spacing) / cosLat;
  const latShift = perpendicularY * spacing;

  const fromShifted: [number, number] = [from.lat + latShift, from.lng + lngShift];
  const toShifted: [number, number] = [to.lat + latShift, to.lng + lngShift];

  return {
    fromShifted,
    toShifted,
    midpoint: [(fromShifted[0] + toShifted[0]) / 2, (fromShifted[1] + toShifted[1]) / 2] as [number, number],
  };
}

function buildArrowHead(from: [number, number], to: [number, number]) {
  const avgLatRad = ((from[0] + to[0]) / 2) * (Math.PI / 180);
  const cosLat = Math.max(Math.cos(avgLatRad), 0.2);
  const dx = (to[1] - from[1]) * cosLat;
  const dy = to[0] - from[0];
  const length = Math.hypot(dx, dy) || 1;
  const arrowLength = Math.min(0.00045, length * 0.35);
  const wingAngle = Math.PI / 7;
  const baseAngle = Math.atan2(dy, dx);
  const midpoint: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const tip = projectPoint(midpoint, baseAngle, Math.min(arrowLength * 0.45, length * 0.12), cosLat);
  const left = projectPoint(tip, baseAngle + Math.PI - wingAngle, arrowLength, cosLat);
  const right = projectPoint(tip, baseAngle + Math.PI + wingAngle, arrowLength, cosLat);

  return [left, tip, right] as [[number, number], [number, number], [number, number]];
}

function projectPoint(origin: [number, number], angle: number, distance: number, cosLat: number) {
  const lat = origin[0] + Math.sin(angle) * distance;
  const lng = origin[1] + (Math.cos(angle) * distance) / cosLat;
  return [lat, lng] as [number, number];
}

function buildDayColorMap(steps: TimelineStep[]) {
  const dayIds = Array.from(new Set(steps.map((step) => step.dayId)));

  return new Map(
    dayIds.map((dayId, index) => {
      const hue = Math.round((index * 360) / Math.max(dayIds.length, 1));
      return [dayId, `hsl(${hue} 68% 46%)`];
    }),
  );
}

function buildEdgeKey(from: GeocodedLocation, to: GeocodedLocation) {
  return [from.query, to.query].sort().join('::');
}

function getInitialHiddenDayIds(steps: TimelineStep[], now: Date) {
  if (steps.length === 0) {
    return [];
  }

  const dayIds = Array.from(new Set(steps.map((step) => step.dayId)));
  const firstStep = steps[0];
  const lastStep = steps.at(-1);

  if (!firstStep || !lastStep) {
    return [];
  }

  if (now < firstStep.startAt) {
    return dayIds.filter((dayId) => dayId !== firstStep.dayId);
  }

  if (now > lastStep.endAt) {
    return [];
  }

  const currentDate = toDateKey(now);
  const currentDayId = steps.find((step) => step.date === currentDate)?.dayId;

  if (!currentDayId) {
    return dayIds.filter((dayId) => dayId !== firstStep.dayId);
  }

  return dayIds.filter((dayId) => dayId !== currentDayId);
}

function toDateKey(value: Date) {
  const year = value.getFullYear();
  const month = `${value.getMonth() + 1}`.padStart(2, '0');
  const day = `${value.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function MapViewport({
  points,
  activePoint,
}: {
  points: GeocodedLocation[];
  activePoint: GeocodedLocation | null;
}) {
  const map = useMap();

  useEffect(() => {
    const refresh = () => {
      map.invalidateSize();

      if (activePoint) {
        map.flyTo([activePoint.lat, activePoint.lng], Math.max(map.getZoom(), 14), {
          animate: true,
          duration: 0.75,
          easeLinearity: 0.25,
        });
        return;
      }

      if (points.length > 1) {
        map.fitBounds(
          points.map((point) => [point.lat, point.lng] as [number, number]),
          {
            padding: [40, 40],
            animate: true,
            duration: 0.75,
            easeLinearity: 0.25,
          },
        );
      }
    };

    refresh();
    const timeoutId = window.setTimeout(refresh, 120);
    window.addEventListener('resize', refresh);

    return () => {
      window.clearTimeout(timeoutId);
      window.removeEventListener('resize', refresh);
    };
  }, [activePoint, map, points]);

  return null;
}
