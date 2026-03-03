export type TravelMode =
  | 'walk'
  | 'walk-first'
  | 'transit'
  | 'taxi'
  | 'transit_or_taxi'
  | 'walk_or_transit'
  | 'transit_preferred'
  | string;

export type MapsCollection = Record<string, string>;

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface PlaceRef {
  name?: string;
  address?: string;
  maps?: MapsCollection;
  maps_hint?: string;
  coordinates?: Coordinates;
}

export interface TicketRef {
  name?: string;
  provider?: string;
  buy_url?: string;
  slot?: string;
  notes?: string[];
}

export interface FoodInfo {
  slot?: boolean;
  recommendations_nearby?: string[];
}

export interface NearbyPoi {
  name: string;
  note?: string;
  maps?: MapsCollection;
}

export interface StepBase {
  step_id: string;
  title: string;
  description?: string;
  history?: string;
  food?: FoodInfo;
  time: {
    start: string;
    end: string;
  };
  from?: PlaceRef;
  to?: PlaceRef;
  location?: PlaceRef;
  move?: {
    mode?: TravelMode;
    estimated_duration_min?: number;
  };
  poi_nearby?: NearbyPoi[];
  ticketed?: boolean | 'optional' | { optional?: boolean; notes?: string[] };
  ticket?: TicketRef;
}

export interface TripDay {
  day_id: string;
  date: string;
  label: string;
  steps: StepBase[];
}

export interface TicketToBuy {
  id: string;
  name: string;
  must_buy?: boolean;
  optional?: boolean;
  date: string;
  recommended_slot_local: string;
  duration_block: string;
  used_in_steps: string[];
  reason: string;
  buy_official?: {
    website_hint?: string;
    maps_search?: string;
  };
}

export interface HistoryExpansion {
  history: string;
  sources?: string[];
}

export interface TripData {
  trip: {
    city: string;
    timezone?: string;
    dates: {
      start: string;
      end: string;
    };
    hotel?: PlaceRef & { name: string };
    notes?: {
      language?: string;
      pacing?: string;
      ticketed_priority?: string[];
      tips?: string[];
    };
  };
  days: TripDay[];
  tickets_to_buy?: TicketToBuy[];
  geo_cache?: Record<string, Coordinates>;
  history_expansion_by_step_id?: Record<string, HistoryExpansion>;
}

export interface TimelineStep extends StepBase {
  dayId: string;
  dayLabel: string;
  date: string;
  order: number;
  startAt: Date;
  endAt: Date;
  locationLabel: string;
  locationQuery: string | null;
  mapsPlace: string | null;
  directionsUrl: string | null;
  narrative: string;
}

export interface GeocodedLocation {
  query: string;
  label: string;
  lat: number;
  lng: number;
}
