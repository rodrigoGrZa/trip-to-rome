import { startTransition, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { MapPanel } from './components/MapPanel';
import { tripData } from './data/trip';
import { geocodeTimeline } from './lib/geocoding';
import {
  flattenTimeline,
  formatDayLabel,
  formatTimeRange,
  getCompletedCount,
  getCurrentStep,
  getDayStepStatus,
  getPlaceAliases,
  getPlaceSearchQuery,
  getScrollTarget,
} from './lib/itinerary';
import type { GeocodedLocation } from './types';

export function App() {
  const steps = useMemo(() => flattenTimeline(tripData.days), []);
  const [liveNow, setLiveNow] = useState(() => new Date());
  const [simulatedNow, setSimulatedNow] = useState<Date | null>(() => readNowOverride());
  const [simulatedValue, setSimulatedValue] = useState(() =>
    toDateTimeLocalValue(readNowOverride() ?? new Date()),
  );
  const [points, setPoints] = useState<GeocodedLocation[]>([]);
  const [isMapReady, setIsMapReady] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const stepRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const dayRefs = useRef<Record<string, HTMLElement | null>>({});
  const hasInitializedScrollRef = useRef(false);
  const previousScrollTargetKeyRef = useRef<string | null>(null);
  const now = simulatedNow ?? liveNow;

  const activeStep = useMemo(() => getCurrentStep(steps, now), [now, steps]);
  const completedCount = useMemo(() => getCompletedCount(steps, now), [now, steps]);
  const scrollTarget = useMemo(() => getScrollTarget(steps, now), [now, steps]);
  const scrollTargetKey = scrollTarget ? `${scrollTarget.kind}:${scrollTarget.id}` : null;
  const hotelAliases = useMemo(() => getPlaceAliases(tripData.trip.hotel), []);
  const hotelPoint = useMemo(() => {
    const cache = tripData.geo_cache ?? {};

    for (const alias of hotelAliases) {
      const fromPoints = points.find((point) => point.query === alias);
      if (fromPoints) {
        return fromPoints;
      }

      const cached = cache[alias];
      if (cached) {
        return {
          query: alias,
          label: tripData.trip.hotel?.name ?? alias,
          lat: cached.lat,
          lng: cached.lng,
        };
      }
    }

    return null;
  }, [hotelAliases, points]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      startTransition(() => setLiveNow(new Date()));
    }, 30_000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setSimulatedValue(toDateTimeLocalValue(simulatedNow ?? liveNow));
  }, [liveNow, simulatedNow]);

  useEffect(() => {
    try {
      const result = geocodeTimeline(steps, tripData);
      setPoints(result);
      if (result.length === 0) {
        setMapError('Faltan coordenadas locales para dibujar la ruta de este itinerario.');
      }
      setIsMapReady(true);
    } catch {
      setMapError('No se pudo resolver la ruta del mapa en este momento.');
      setIsMapReady(true);
    }
  }, [steps]);

  const scrollToTarget = useEffectEvent((behavior: ScrollBehavior) => {
    if (!scrollTarget) {
      return;
    }

    const element =
      scrollTarget.kind === 'step' ? stepRefs.current[scrollTarget.id] : dayRefs.current[scrollTarget.id];

    element?.scrollIntoView({ behavior, block: 'start' });
  });

  useEffect(() => {
    if (hasInitializedScrollRef.current || !scrollTargetKey) {
      return;
    }

    const id = window.setTimeout(() => {
      scrollToTarget('auto');
      hasInitializedScrollRef.current = true;
      previousScrollTargetKeyRef.current = scrollTargetKey;
    }, 250);

    return () => {
      window.clearTimeout(id);
    };
  }, [scrollTargetKey, scrollToTarget]);

  useEffect(() => {
    if (!scrollTargetKey) {
      return;
    }

    if (!hasInitializedScrollRef.current) {
      return;
    }

    if (previousScrollTargetKeyRef.current === scrollTargetKey) {
      return;
    }

    scrollToTarget('smooth');
    previousScrollTargetKeyRef.current = scrollTargetKey;
  }, [scrollTargetKey, scrollToTarget]);

  const applySimulation = () => {
    const parsed = parseDateTimeLocal(simulatedValue);
    if (!parsed) {
      return;
    }

    setSimulatedNow(parsed);
    writeNowOverride(parsed);
  };

  const clearSimulation = () => {
    setSimulatedNow(null);
    writeNowOverride(null);
  };

  const moveSimulationByMinutes = (minutes: number) => {
    const base = simulatedNow ?? liveNow;
    const next = new Date(base.getTime() + minutes * 60_000);
    setSimulatedNow(next);
    writeNowOverride(next);
  };

  return (
    <main className="app-shell">
      <section className="map-section">
        <div className="map-frame">
          {!isMapReady && <div className="map-state">Resolviendo ruta...</div>}
          {isMapReady && points.length > 0 ? (
            <MapPanel
              points={points}
              steps={steps}
              activeStepId={activeStep?.step_id ?? null}
              completedCount={completedCount}
              hotelQuery={tripData.trip.hotel ? getPlaceSearchQuery(tripData.trip.hotel) : null}
              hotelAliases={hotelAliases}
              hotelPoint={hotelPoint}
            />
          ) : null}
          {isMapReady && points.length === 0 ? (
            <div className="map-state">{mapError ?? 'No hay suficientes ubicaciones para dibujar la ruta.'}</div>
          ) : null}
        </div>
      </section>

      <section className="content-section">
        <section className="simulator-panel">
          <div>
            <p className="eyebrow">Simulacion</p>
            <p className="simulator-copy">
              Prueba el autoscroll sin cambiar el reloj del sistema.
              <span>URL directa: `?now=2026-03-05T08:30:00`</span>
            </p>
          </div>

          <div className="simulator-controls">
            <label className="simulator-field">
              <span>Fecha y hora</span>
              <input
                type="datetime-local"
                value={simulatedValue}
                onChange={(event) => setSimulatedValue(event.target.value)}
              />
            </label>

            <div className="simulator-actions">
              <button type="button" onClick={applySimulation}>
                Aplicar
              </button>
              <button type="button" onClick={() => moveSimulationByMinutes(-60)}>
                -1h
              </button>
              <button type="button" onClick={() => moveSimulationByMinutes(60)}>
                +1h
              </button>
              <button type="button" onClick={() => moveSimulationByMinutes(24 * 60)}>
                +1d
              </button>
              <button type="button" onClick={clearSimulation}>
                Hora real
              </button>
            </div>
          </div>
        </section>

        <div className="timeline">
          {tripData.days.map((day, index) => (
            <article
              className="day-section"
              key={day.day_id}
              ref={(element) => {
                dayRefs.current[day.day_id] = element;
              }}
            >
              <header className="day-header">
                <p className="eyebrow">{`Dia ${index + 1}`}</p>
                <h2>{day.label}</h2>
                <p>{formatDayLabel(day.date)}</p>
              </header>

              <div className="steps-grid">
                {steps
                  .filter((step) => step.dayId === day.day_id)
                  .map((step) => {
                    const status = getDayStepStatus(step, now);
                    const isActive = activeStep?.step_id === step.step_id;

                    return (
                      <div
                        key={step.step_id}
                        ref={(element) => {
                          stepRefs.current[step.step_id] = element;
                        }}
                        className={`step-card is-${status}${isActive ? ' is-focused' : ''}`}
                      >
                        <div className="step-card__header">
                          <p className="step-time">{formatTimeRange(step.time.start, step.time.end)}</p>
                          <span className={`status-badge is-${status}`}>
                            {status === 'active' ? 'Ahora' : status === 'done' ? 'Hecho' : 'Sigue'}
                          </span>
                        </div>

                        <h3>{step.title}</h3>
                        <p className="step-copy">{step.description}</p>

                        <dl className="step-meta">
                          <div>
                            <dt>Ubicacion</dt>
                            <dd>{step.locationLabel}</dd>
                          </div>
                          {step.from?.name ? (
                            <div>
                              <dt>Desde</dt>
                              <dd>{step.from.name}</dd>
                            </div>
                          ) : null}
                          {step.to?.name ? (
                            <div>
                              <dt>Hasta</dt>
                              <dd>{step.to.name}</dd>
                            </div>
                          ) : null}
                          {step.move?.mode ? (
                            <div>
                              <dt>Movimiento</dt>
                              <dd>
                                {step.move.mode}
                                {step.move.estimated_duration_min ? ` · ${step.move.estimated_duration_min} min` : ''}
                              </dd>
                            </div>
                          ) : null}
                        </dl>

                        {step.poi_nearby?.length ? (
                          <ul className="poi-list">
                            {step.poi_nearby.map((poi) => (
                              <li key={poi.name}>
                                <strong>{poi.name}</strong>
                                {poi.note ? <span>{poi.note}</span> : null}
                              </li>
                            ))}
                          </ul>
                        ) : null}

                        {(step.ticket || typeof step.ticketed !== 'undefined') && (
                          <div className="ticket-block">
                            <p className="eyebrow">Ticket</p>
                            <strong>{step.ticket?.name ?? 'Entrada asociada'}</strong>
                            {step.ticket?.provider ? <span>{step.ticket.provider}</span> : null}
                            {step.ticket?.notes?.[0] ? <p>{step.ticket.notes[0]}</p> : null}
                          </div>
                        )}

                        <div className="step-actions">
                          {step.mapsPlace ? (
                            <a href={step.mapsPlace} target="_blank" rel="noreferrer">
                              Abrir destino
                            </a>
                          ) : null}
                          {step.directionsUrl ? (
                            <a href={step.directionsUrl} target="_blank" rel="noreferrer">
                              Navegar tramo
                            </a>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}

function readNowOverride() {
  if (typeof window === 'undefined') {
    return null;
  }

  const raw = new URL(window.location.href).searchParams.get('now');
  return raw ? parseUrlDate(raw) : null;
}

function writeNowOverride(value: Date | null) {
  const url = new URL(window.location.href);

  if (value) {
    url.searchParams.set('now', value.toISOString().slice(0, 19));
  } else {
    url.searchParams.delete('now');
  }

  window.history.replaceState({}, '', url);
}

function parseUrlDate(value: string) {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function parseDateTimeLocal(value: string) {
  if (!value) {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toDateTimeLocalValue(value: Date) {
  const year = value.getFullYear();
  const month = `${value.getMonth() + 1}`.padStart(2, '0');
  const day = `${value.getDate()}`.padStart(2, '0');
  const hours = `${value.getHours()}`.padStart(2, '0');
  const minutes = `${value.getMinutes()}`.padStart(2, '0');

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}
