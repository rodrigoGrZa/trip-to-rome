import type { MapsCollection, PlaceRef, TimelineStep, TripData, TripDay, TravelMode } from '../types';

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

const DAY_FORMATTER = new Intl.DateTimeFormat('es-ES', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

export function flattenTimeline(days: TripDay[]): TimelineStep[] {
  return days.flatMap((day, dayIndex) =>
    day.steps.map((step, stepIndex) => {
      const startAt = combineDateAndTime(day.date, step.time.start);
      const endAt = combineDateAndTime(day.date, step.time.end);
      const target = resolvePrimaryPlace(step.location, step.to, step.from);

      return {
        ...step,
        date: day.date,
        dayId: day.day_id,
        dayLabel: day.label,
        order: dayIndex * 100 + stepIndex,
        startAt,
        endAt,
        locationLabel: target?.name ?? target?.address ?? step.title,
        locationQuery: getPlaceSearchQuery(target),
        mapsPlace: getBestPlaceUrl(target?.maps),
        directionsUrl: getDirectionsUrl(step.move?.mode, step.to?.maps),
      };
    }),
  );
}

export function getCurrentStep(steps: TimelineStep[], now: Date): TimelineStep | null {
  if (steps.length === 0) {
    return null;
  }

  const active = steps.find((step) => now >= step.startAt && now < step.endAt);
  if (active) {
    return active;
  }

  const next = steps.find((step) => now < step.startAt);
  if (next) {
    return next;
  }

  return steps.at(-1) ?? null;
}

export function getScrollTarget(steps: TimelineStep[], now: Date) {
  if (steps.length === 0) {
    return null;
  }

  const active = steps.find((step) => now >= step.startAt && now < step.endAt);
  if (active) {
    return { kind: 'step' as const, id: active.step_id };
  }

  const next = steps.find((step) => now < step.startAt);
  const previous = [...steps].reverse().find((step) => now >= step.endAt) ?? null;

  if (!next) {
    return previous ? { kind: 'step' as const, id: previous.step_id } : null;
  }

  const nextDayStart = new Date(`${next.date}T00:00:00`);
  if (now >= nextDayStart) {
    if (previous && previous.dayId === next.dayId) {
      return { kind: 'step' as const, id: previous.step_id };
    }

    return { kind: 'day' as const, id: next.dayId };
  }

  return { kind: 'day' as const, id: next.dayId };
}

export function getCompletedCount(steps: TimelineStep[], now: Date) {
  return steps.filter((step) => now >= step.endAt).length;
}

export function getTripProgress(steps: TimelineStep[], now: Date) {
  if (steps.length === 0) {
    return 0;
  }

  const completed = getCompletedCount(steps, now);
  const active = getCurrentStep(steps, now);
  const activeIndex = active ? steps.findIndex((step) => step.step_id === active.step_id) : -1;

  if (activeIndex === -1) {
    return 0;
  }

  const currentStep = steps[activeIndex];
  if (now < currentStep.startAt) {
    return completed / steps.length;
  }

  const duration = currentStep.endAt.getTime() - currentStep.startAt.getTime();
  const elapsed = Math.min(Math.max(now.getTime() - currentStep.startAt.getTime(), 0), duration);
  const partial = duration > 0 ? elapsed / duration : 1;

  return Math.min((completed + partial) / steps.length, 1);
}

export function combineDateAndTime(date: string, time: string) {
  return new Date(`${date}T${time}:00`);
}

export function formatDayLabel(date: string) {
  return DAY_FORMATTER.format(new Date(`${date}T00:00:00`));
}

export function formatDateTime(date: Date) {
  return DATE_TIME_FORMATTER.format(date);
}

export function formatTimeRange(start: string, end: string) {
  return `${start} - ${end}`;
}

export function getDayStepStatus(step: TimelineStep, now: Date) {
  if (now >= step.endAt) {
    return 'done';
  }

  if (now >= step.startAt && now < step.endAt) {
    return 'active';
  }

  return 'upcoming';
}

export function getTripWindow(data: TripData) {
  return {
    start: new Date(`${data.trip.dates.start}T00:00:00`),
    end: new Date(`${data.trip.dates.end}T23:59:59`),
  };
}

function resolvePrimaryPlace(...places: Array<PlaceRef | undefined>) {
  return places.find(Boolean);
}

function getBestPlaceUrl(maps?: MapsCollection) {
  if (!maps) {
    return null;
  }

  return maps.place ?? Object.values(maps)[0] ?? null;
}

function getDirectionsUrl(mode: TravelMode | undefined, maps?: MapsCollection) {
  if (!maps) {
    return null;
  }

  if (mode?.includes('walk') && maps.directions_walk) {
    return maps.directions_walk;
  }

  if (mode?.includes('transit') && maps.directions_transit) {
    return maps.directions_transit;
  }

  return maps.directions_walk ?? maps.directions_transit ?? getBestPlaceUrl(maps);
}

export function getPlaceSearchQuery(place?: PlaceRef | null): string | null {
  if (!place) {
    return null;
  }

  const mapQuery = place.maps ? extractGoogleQuery(place.maps) : null;
  if (mapQuery) {
    return mapQuery;
  }

  return place.address ?? place.name ?? null;
}

export function getPlaceAliases(place?: PlaceRef | null) {
  if (!place) {
    return [];
  }

  const aliases = new Set<string>();
  const mapQuery = place.maps ? extractGoogleQuery(place.maps) : null;

  if (mapQuery) {
    aliases.add(mapQuery);
  }

  if (place.address) {
    aliases.add(place.address);
  }

  if (place.name) {
    aliases.add(place.name);
  }

  return Array.from(aliases);
}

function extractGoogleQuery(maps: MapsCollection) {
  for (const url of Object.values(maps)) {
    try {
      const parsed = new URL(url);
      const destination = parsed.searchParams.get('destination');
      const query = parsed.searchParams.get('query');

      if (destination) {
        return decodeURIComponent(destination).replace(/\+/g, ' ');
      }

      if (query) {
        return decodeURIComponent(query).replace(/\+/g, ' ');
      }
    } catch {
      continue;
    }
  }

  return null;
}
