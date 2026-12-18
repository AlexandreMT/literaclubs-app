import type { VideoProvider } from '../vo/video-provider.enum';

export type EmbeddedVideoViewDTO = {
  url: string;
  provider: VideoProvider;
  videoId: string;
  embedUrl: string;
  watchUrl: string | null;
  thumbnailUrl: string | null;
};
