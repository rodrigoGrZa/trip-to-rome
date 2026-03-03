import type { GeocodedLocation, TimelineStep, TripData } from '../types';

export function geocodeTimeline(steps: TimelineStep[], tripData: TripData) {
  const localCache = tripData.geo_cache ?? {};
  const uniqueQueries = Array.from(
    new Map(
      steps
        .filter((step) => step.locationQuery)
        .map((step) => [
          step.locationQuery as string,
          {
            query: step.locationQuery as string,
            label: step.locationLabel,
            coordinates:
              step.location?.coordinates ??
              step.to?.coordinates ??
              step.from?.coordinates ??
              localCache[step.locationQuery as string],
          },
        ]),
    ).values(),
  );

  return uniqueQueries.flatMap(({ query, label, coordinates }) =>
    coordinates
      ? [
          {
            query,
            label,
            lat: coordinates.lat,
            lng: coordinates.lng,
          } satisfies GeocodedLocation,
        ]
      : [],
  );
}
