import { EmbeddedVideo, EmbeddedVideoErrors, VideoProvider } from '../../../index';

const YT_ID = 'dQw4w9WgXcQ';
const PANDA_UUID = '123e4567-e89b-12d3-a456-426614174000';

describe('EmbeddedVideo', () => {
  describe('YouTube', () => {
    test.each([
      [`https://www.youtube.com/watch?v=${YT_ID}`, false],
      [`https://youtube.com/watch?v=${YT_ID}&t=42s&list=PL123`, false],
      [`https://m.youtube.com/watch?v=${YT_ID}`, false],
      [`https://youtu.be/${YT_ID}`, false],
      [`https://www.youtu.be/${YT_ID}/?si=abc`, false],
      [`https://www.youtube.com/shorts/${YT_ID}?feature=share`, false],
      [`https://www.youtube.com/embed/${YT_ID}?autoplay=1`, false],
      [`https://www.youtube-nocookie.com/embed/${YT_ID}`, false],
      [`https://youtube-nocookie.com/embed/${YT_ID}/`, false],
      [`https://www.youtube.com/live/${YT_ID}?feature=shared`, true],
      [`  https://M.YOUTUBE.COM/live/${YT_ID}  `, true],
    ])('parses %s (isLiveUrl=%s)', (input, expectedLive) => {
      const result = EmbeddedVideo.tryCreate(input);
      expect(result.isOk).toBe(true);

      const video = result.instance;
      expect(video.value).toBe(`https://www.youtube.com/watch?v=${YT_ID}`);
      expect(video.provider).toBe(VideoProvider.YOUTUBE);
      expect(video.videoId).toBe(YT_ID);
      expect(video.embedUrl).toBe(`https://www.youtube-nocookie.com/embed/${YT_ID}?rel=0`);
      expect(video.watchUrl).toBe(`https://www.youtube.com/watch?v=${YT_ID}`);
      expect(video.thumbnailUrl).toBe(`https://i.ytimg.com/vi/${YT_ID}/hqdefault.jpg`);
      expect(video.isLiveUrl).toBe(expectedLive);
      expect(video.toView()).toEqual({
        url: `https://www.youtube.com/watch?v=${YT_ID}`,
        provider: VideoProvider.YOUTUBE,
        videoId: YT_ID,
        embedUrl: `https://www.youtube-nocookie.com/embed/${YT_ID}?rel=0`,
        watchUrl: `https://www.youtube.com/watch?v=${YT_ID}`,
        thumbnailUrl: `https://i.ytimg.com/vi/${YT_ID}/hqdefault.jpg`,
      });
    });

    test.each([
      'https://www.youtube.com/watch?v=short',
      'https://www.youtube.com/watch?v=toolong12345',
      'https://www.youtube.com/watch',
      'https://www.youtube.com/@channel',
      'https://www.youtube.com/playlist?list=PL123',
      `https://youtu.be/${YT_ID}/extra`,
      `https://youtu.be/watch?v=${YT_ID}`,
      `https://www.youtube-nocookie.com/watch?v=${YT_ID}`,
    ])('rejects unsupported YouTube URL %s', (input) => {
      const result = EmbeddedVideo.tryCreate(input);
      expect(result.isFailure).toBe(true);
      expect(result.errors).toEqual([EmbeddedVideoErrors.VIDEO_PROVIDER_UNSUPPORTED]);
    });
  });

  describe('Vimeo', () => {
    test.each([
      ['https://vimeo.com/123456789', '123456789', null],
      ['https://www.vimeo.com/123456789/', '123456789', null],
      ['https://vimeo.com/channels/staffpicks/123456789', '123456789', null],
      ['https://vimeo.com/manage/videos/123456789', '123456789', null],
      ['https://player.vimeo.com/video/123456789?badge=0', '123456789', null],
      ['https://vimeo.com/123456789/abcdef1234', '123456789', 'abcdef1234'],
      ['https://vimeo.com/channels/my-channel/123456789/a1b2c3d4', '123456789', 'a1b2c3d4'],
      ['https://vimeo.com/manage/videos/123456789/AbCdEf12', '123456789', 'AbCdEf12'],
      ['https://player.vimeo.com/video/123456789?h=abcdef1234&autoplay=1', '123456789', 'abcdef1234'],
    ])('parses %s', (input, expectedId, expectedHash) => {
      const result = EmbeddedVideo.tryCreate(input);
      expect(result.isOk).toBe(true);

      const expectedCanonical = expectedHash
        ? `https://vimeo.com/${expectedId}/${expectedHash}`
        : `https://vimeo.com/${expectedId}`;
      const expectedEmbed = expectedHash
        ? `https://player.vimeo.com/video/${expectedId}?h=${expectedHash}&dnt=1`
        : `https://player.vimeo.com/video/${expectedId}?dnt=1`;

      const video = result.instance;
      expect(video.value).toBe(expectedCanonical);
      expect(video.provider).toBe(VideoProvider.VIMEO);
      expect(video.videoId).toBe(expectedId);
      expect(video.embedUrl).toBe(expectedEmbed);
      expect(video.watchUrl).toBe(expectedCanonical);
      expect(video.thumbnailUrl).toBeNull();
      expect(video.isLiveUrl).toBe(false);
    });

    test.each([
      'https://vimeo.com/notanumber',
      'https://vimeo.com/123456789/short',
      'https://vimeo.com/123456789/bad-hash!',
      'https://vimeo.com/123456789/abcdef12/extra',
      'https://player.vimeo.com/123456789',
      'https://player.vimeo.com/video/123456789?h=bad',
      'https://vimeo.com/123456789012345678901',
    ])('rejects invalid Vimeo URL %s', (input) => {
      const result = EmbeddedVideo.tryCreate(input);
      expect(result.isFailure).toBe(true);
      expect(result.errors).toEqual([EmbeddedVideoErrors.VIDEO_PROVIDER_UNSUPPORTED]);
    });
  });

  describe('Panda Video', () => {
    test.each([
      [
        `https://player-vz-abc123.tv.pandavideo.com.br/embed/?v=${PANDA_UUID}`,
        `https://player-vz-abc123.tv.pandavideo.com.br/embed/?v=${PANDA_UUID}`,
      ],
      [
        `https://PLAYER-VZ-My-Club.tv.pandavideo.com.br/embed?v=${PANDA_UUID.toUpperCase()}&iosFakeFullscreen=true&autoplay=1`,
        `https://player-vz-my-club.tv.pandavideo.com.br/embed/?v=${PANDA_UUID}`,
      ],
    ])('parses and strips extra query params from %s', (input, expectedCanonical) => {
      const result = EmbeddedVideo.tryCreate(input);
      expect(result.isOk).toBe(true);

      const video = result.instance;
      expect(video.value).toBe(expectedCanonical);
      expect(video.provider).toBe(VideoProvider.PANDA_VIDEO);
      expect(video.videoId).toBe(PANDA_UUID);
      expect(video.embedUrl).toBe(expectedCanonical);
      expect(video.watchUrl).toBeNull();
      expect(video.thumbnailUrl).toBeNull();
      expect(video.isLiveUrl).toBe(false);
    });

    test.each([
      `https://evil-player-vz-abc.tv.pandavideo.com.br/embed/?v=${PANDA_UUID}`,
      `https://player-vz-abc.tv.pandavideo.com.br.evil.com/embed/?v=${PANDA_UUID}`,
      `https://player-vz-.tv.pandavideo.com.br/embed/?v=${PANDA_UUID}`,
      `https://player-vz-abc.tv.pandavideo.com.br/watch/?v=${PANDA_UUID}`,
      'https://player-vz-abc.tv.pandavideo.com.br/embed/?v=not-a-uuid',
      'https://player-vz-abc.tv.pandavideo.com.br/embed/',
    ])('rejects invalid Panda Video URL %s', (input) => {
      const result = EmbeddedVideo.tryCreate(input);
      expect(result.isFailure).toBe(true);
      expect(result.errors).toEqual([EmbeddedVideoErrors.VIDEO_PROVIDER_UNSUPPORTED]);
    });
  });

  describe('General rejections and create()', () => {
    test.each([
      '',
      '   ',
      'not-a-url',
      'ftp://youtube.com/watch?v=dQw4w9WgXcQ',
      'javascript:alert(1)',
      '<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ"></iframe>',
    ])('fails INVALID_URL for %p', (input) => {
      const result = EmbeddedVideo.tryCreate(input);
      expect(result.isFailure).toBe(true);
      expect(result.errors).toEqual([EmbeddedVideoErrors.INVALID_URL]);
    });

    test.each([
      'https://example.com/video.mp4',
      'https://dailymotion.com/video/x8abcde',
      'https://twitch.tv/literaclubs',
    ])('fails VIDEO_PROVIDER_UNSUPPORTED for other domains %s', (input) => {
      const result = EmbeddedVideo.tryCreate(input);
      expect(result.isFailure).toBe(true);
      expect(result.errors).toEqual([EmbeddedVideoErrors.VIDEO_PROVIDER_UNSUPPORTED]);
    });

    test('create() returns instance for valid URL and throws for invalid URL', () => {
      const video = EmbeddedVideo.create(`https://youtu.be/${YT_ID}`);
      expect(video.videoId).toBe(YT_ID);
      expect(() => EmbeddedVideo.create('https://example.com')).toThrow(EmbeddedVideoErrors.VIDEO_PROVIDER_UNSUPPORTED);
    });
  });
});
