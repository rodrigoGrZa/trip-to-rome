import { load } from 'js-yaml';
import geoCacheJson from './trip.geo.json';
import itineraryYaml from './trip.yml?raw';
import type { TripData } from '../types';

const baseTrip = load(itineraryYaml) as TripData;

export const tripData: TripData = {
  ...baseTrip,
  geo_cache: {
    ...(baseTrip.geo_cache ?? {}),
    ...(geoCacheJson as Record<string, { lat: number; lng: number }>),
  },
};
