export type Webcam = {
  webcamId: number;
  title: string;
  status: "active" | "inactive";
  viewCount?: number;
  lastUpdatedOn?: string;

  categories?: {
    id: string;
    name: string;
  }[];

  images?: {
    current?: {
      thumbnail?: string;
      preview?: string;
      icon?: string;
    };
  };

  location?: {
    city?: string;
    region?: string;
    country?: string;
    latitude?: number;
    longitude?: number;
  };

  player?: {
    day?: string;
    month?: string;
    year?: string;
    lifetime?: string;
    live?:
      | string
      | {
          available?: boolean;
          embed?: string;
          link?: string;
          url?: string;
        };
  };

  urls?: {
    detail?: string;
    provider?: string;
  };
};

export type WebcamDestination = {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  radius: number;
};

export type WebcamResponse = {
  total: number;
  webcams: Webcam[];
  destination: WebcamDestination | null;
  fetchedAt: string;
};