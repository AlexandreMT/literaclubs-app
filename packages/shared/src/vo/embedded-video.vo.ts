import { Result, ValueObject, ValueObjectConfig } from '../base';
import type { EmbeddedVideoViewDTO } from '../dto/embedded-video-view.dto';
import { Url } from './url.vo';
import { VideoProvider } from './video-provider.enum';

export const EmbeddedVideoErrors = {
  INVALID_URL: 'INVALID_URL',
  VIDEO_PROVIDER_UNSUPPORTED: 'VIDEO_PROVIDER_UNSUPPORTED',
} as const;

type ParsedEmbeddedVideo = {
  canonicalUrl: string;
  provider: VideoProvider;
  videoId: string;
  embedUrl: string;
  watchUrl: string | null;
  thumbnailUrl: string | null;
  isLiveUrl: boolean;
};

const YOUTUBE_STANDARD_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com']);
const YOUTUBE_SHORT_HOSTS = new Set(['youtu.be', 'www.youtu.be']);
const YOUTUBE_NOCOOKIE_HOSTS = new Set(['youtube-nocookie.com', 'www.youtube-nocookie.com']);
const YOUTUBE_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

const VIMEO_WEB_HOSTS = new Set(['vimeo.com', 'www.vimeo.com']);
const VIMEO_PLAYER_HOST = 'player.vimeo.com';
const VIMEO_ID_PATTERN = /^\d{1,20}$/;
const VIMEO_HASH_PATTERN = /^[a-zA-Z0-9]{6,32}$/;

const PANDA_HOST_PATTERN = /^player-vz-[a-z0-9-]+\.tv\.pandavideo\.com\.br$/i;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function pathSegments(pathname: string): string[] {
  return pathname.split('/').filter((segment) => segment.length > 0);
}

function buildYouTube(videoId: string, isLiveUrl: boolean): ParsedEmbeddedVideo | null {
  if (!YOUTUBE_ID_PATTERN.test(videoId)) return null;
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
  return {
    canonicalUrl,
    provider: VideoProvider.YOUTUBE,
    videoId,
    embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0`,
    watchUrl: canonicalUrl,
    thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    isLiveUrl,
  };
}

function parseYouTube(parsed: globalThis.URL): ParsedEmbeddedVideo | null {
  const host = parsed.hostname.toLowerCase();
  const segments = pathSegments(parsed.pathname);

  if (YOUTUBE_SHORT_HOSTS.has(host)) {
    if (segments.length !== 1) return null;
    return buildYouTube(segments[0]!, false);
  }

  if (YOUTUBE_NOCOOKIE_HOSTS.has(host)) {
    if (segments.length === 2 && segments[0] === 'embed') {
      return buildYouTube(segments[1]!, false);
    }
    return null;
  }

  if (!YOUTUBE_STANDARD_HOSTS.has(host)) return null;

  if (segments.length === 1 && segments[0] === 'watch') {
    const id = parsed.searchParams.get('v');
    return id === null ? null : buildYouTube(id, false);
  }

  if (segments.length === 2) {
    const [prefix, id] = segments;
    if (prefix === 'live') return buildYouTube(id!, true);
    if (prefix === 'shorts' || prefix === 'embed') return buildYouTube(id!, false);
  }

  return null;
}

function buildVimeo(videoId: string, hash: string | null): ParsedEmbeddedVideo | null {
  if (!VIMEO_ID_PATTERN.test(videoId)) return null;
  if (hash !== null && !VIMEO_HASH_PATTERN.test(hash)) return null;
  const canonicalUrl = hash === null ? `https://vimeo.com/${videoId}` : `https://vimeo.com/${videoId}/${hash}`;
  const embedUrl =
    hash === null
      ? `https://player.vimeo.com/video/${videoId}?dnt=1`
      : `https://player.vimeo.com/video/${videoId}?h=${hash}&dnt=1`;
  return {
    canonicalUrl,
    provider: VideoProvider.VIMEO,
    videoId,
    embedUrl,
    watchUrl: canonicalUrl,
    thumbnailUrl: null,
    isLiveUrl: false,
  };
}

function parseVimeo(parsed: globalThis.URL): ParsedEmbeddedVideo | null {
  const host = parsed.hostname.toLowerCase();
  const segments = pathSegments(parsed.pathname);

  if (host === VIMEO_PLAYER_HOST) {
    if (segments.length !== 2 || segments[0] !== 'video') return null;
    const hash = parsed.searchParams.has('h') ? (parsed.searchParams.get('h') ?? '') : null;
    return buildVimeo(segments[1]!, hash);
  }

  if (!VIMEO_WEB_HOSTS.has(host)) return null;

  if (segments.length === 1) {
    return buildVimeo(segments[0]!, null);
  }
  if (segments.length === 2) {
    return buildVimeo(segments[0]!, segments[1]!);
  }
  if ((segments.length === 3 || segments.length === 4) && segments[0] === 'channels' && segments[1]!.length > 0) {
    return buildVimeo(segments[2]!, segments[3] ?? null);
  }
  if ((segments.length === 3 || segments.length === 4) && segments[0] === 'manage' && segments[1] === 'videos') {
    return buildVimeo(segments[2]!, segments[3] ?? null);
  }

  return null;
}

function parsePandaVideo(parsed: globalThis.URL): ParsedEmbeddedVideo | null {
  const host = parsed.hostname.toLowerCase();
  if (!PANDA_HOST_PATTERN.test(host)) return null;

  const segments = pathSegments(parsed.pathname);
  if (segments.length !== 1 || segments[0] !== 'embed') return null;

  const rawId = parsed.searchParams.get('v');
  if (rawId === null || !UUID_PATTERN.test(rawId)) return null;

  const videoId = rawId.toLowerCase();
  const canonicalUrl = `https://${host}/embed/?v=${videoId}`;
  return {
    canonicalUrl,
    provider: VideoProvider.PANDA_VIDEO,
    videoId,
    embedUrl: canonicalUrl,
    watchUrl: null,
    thumbnailUrl: null,
    isLiveUrl: false,
  };
}

/** A validated, canonicalized external video or live stream URL from YouTube, Vimeo, or Panda Video. */
export class EmbeddedVideo extends ValueObject<string, ValueObjectConfig> {
  private static readonly INVALID_URL = EmbeddedVideoErrors.INVALID_URL;
  private static readonly VIDEO_PROVIDER_UNSUPPORTED = EmbeddedVideoErrors.VIDEO_PROVIDER_UNSUPPORTED;

  private readonly parsed: ParsedEmbeddedVideo;

  private constructor(parsed: ParsedEmbeddedVideo, config?: ValueObjectConfig) {
    super(parsed.canonicalUrl, config);
    this.parsed = parsed;
  }

  get provider(): VideoProvider {
    return this.parsed.provider;
  }

  get videoId(): string {
    return this.parsed.videoId;
  }

  get embedUrl(): string {
    return this.parsed.embedUrl;
  }

  get watchUrl(): string | null {
    return this.parsed.watchUrl;
  }

  get thumbnailUrl(): string | null {
    return this.parsed.thumbnailUrl;
  }

  get isLiveUrl(): boolean {
    return this.parsed.isLiveUrl;
  }

  toView(): EmbeddedVideoViewDTO {
    return {
      url: this.value,
      provider: this.parsed.provider,
      videoId: this.parsed.videoId,
      embedUrl: this.parsed.embedUrl,
      watchUrl: this.parsed.watchUrl,
      thumbnailUrl: this.parsed.thumbnailUrl,
    };
  }

  public static create(value: string, config?: ValueObjectConfig): EmbeddedVideo {
    const result = EmbeddedVideo.tryCreate(value, config);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  public static tryCreate(value: string, config?: ValueObjectConfig): Result<EmbeddedVideo> {
    if (typeof value !== 'string') {
      return Result.fail(EmbeddedVideo.INVALID_URL);
    }
    const trimmed = value.trim();
    if (!Url.isValid(trimmed)) {
      return Result.fail(EmbeddedVideo.INVALID_URL);
    }

    const parsedUrl = new globalThis.URL(trimmed);
    const parsed = parseYouTube(parsedUrl) ?? parseVimeo(parsedUrl) ?? parsePandaVideo(parsedUrl);
    if (parsed === null) {
      return Result.fail(EmbeddedVideo.VIDEO_PROVIDER_UNSUPPORTED);
    }

    return Result.ok(new EmbeddedVideo(parsed, config));
  }
}
