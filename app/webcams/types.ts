/**
 * Shared webcam data contracts for WebcamsExplorer and CameraMap.
 * Keep these types independent of React components to avoid component-to-component
 * type imports and circular module dependencies.
 */

export interface WebcamCategory {
  id?: string;
  name: string;
}

export interface WebcamLocation {
  city?: string;
  region?: string;
  region_code?: string;
  country?: string;
  country_code?: string;
  continent?: string;
  continent_code?: string;
  latitude?: number;
  longitude?: number;
}

export interface WebcamLivePlayerObject {
  available?: boolean;
  embed?: string;
  link?: string;
  url?: string;
}

export type WebcamLivePlayer = string | WebcamLivePlayerObject;

export interface Webcam {
  webcamId: number;
  title: string;
  status?: string;
  viewCount?: number;
  lastUpdatedOn?: string;
  clusterSize?: number;
  categories?: WebcamCategory[];
  location?: WebcamLocation;
  images?: {
    current?: {
      icon?: string;
      thumbnail?: string;
      preview?: string;
    };
  };
  player?: {
    day?: string;
    live?: WebcamLivePlayer;
    month?: string;
    year?: string;
  };
  urls?: {
    detail?: string;
    provider?: string;
    edit?: string;
  };
}

export interface WebcamDestination {
  name: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  lat?: number;
  lon?: number;
}

export interface WebcamResponse {
  webcams: Webcam[];
  destination: WebcamDestination | null;
}