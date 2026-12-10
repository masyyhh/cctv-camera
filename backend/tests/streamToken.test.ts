import { describe, expect, it } from 'vitest';
import { buildStreamUrls, signStreamToken, verifyStreamToken } from '../src/services/streamToken.service.js';

describe('Stream Token Service', () => {
  it('signs and verifies a valid camera stream session token', async () => {
    const { token, expiresAt } = await signStreamToken({
      userId: 'user-123',
      propertyId: 'prop-1',
      cameraId: 'cam-1',
      streamIdentifier: 'prop1-cam1',
    });

    expect(token).toBeTruthy();
    expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now());

    const verified = await verifyStreamToken(token);
    expect(verified).toEqual({
      userId: 'user-123',
      propertyId: 'prop-1',
      cameraId: 'cam-1',
      streamIdentifier: 'prop1-cam1',
    });
  });

  it('returns null for tampered or invalid stream tokens', async () => {
    const verified = await verifyStreamToken('invalid.jwt.token');
    expect(verified).toBeNull();
  });

  it('builds WebRTC WHEP and HLS URLs without exposing RTSP credentials', () => {
    const urls = buildStreamUrls('prop1-cam1', 'signed.token.here');
    expect(urls.webrtcWhepUrl).toBe('/stream/prop1-cam1/whep?token=signed.token.here');
    expect(urls.hlsUrl).toBe('/hls/prop1-cam1/index.m3u8?token=signed.token.here');
    expect(urls.webrtcWhepUrl).not.toContain('rtsp://');
  });
});
