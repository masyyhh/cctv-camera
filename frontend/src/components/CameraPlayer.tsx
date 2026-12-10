
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CircularProgress,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import FullscreenIcon from '@mui/icons-material/Fullscreen';
import FullscreenExitIcon from '@mui/icons-material/FullscreenExit';
import RefreshIcon from '@mui/icons-material/Refresh';
import VideocamOffOutlinedIcon from '@mui/icons-material/VideocamOffOutlined';
import Hls from 'hls.js';
import { api, ApiError, type CameraInfo } from '../api/client';

interface CameraPlayerProps {
  camera: CameraInfo;
}

type PlayerState =
  | 'connecting'
  | 'live-webrtc'
  | 'live-hls'
  | 'disconnected'
  | 'disabled';

export const CameraPlayer: React.FC<CameraPlayerProps> = ({ camera }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [state, setState] = useState<PlayerState>(
    camera.isEnabled ? 'connecting' : 'disabled',
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const cleanupMedia = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
    }
  }, []);

  const startHlsFallback = useCallback((hlsUrl: string) => {
    const video = videoRef.current;

    if (!video) return;

    if (Hls.isSupported()) {
      const hls = new Hls({
        lowLatencyMode: true,
        backBufferLength: 10,
      });

      hlsRef.current = hls;

      hls.loadSource(hlsUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        setState('live-hls');
        void video.play().catch(() => undefined);
      });

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          setState('disconnected');
          setErrorMsg('Stream unreachable or camera offline.');
        }
      });
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = hlsUrl;

      video.onloadedmetadata = () => {
        setState('live-hls');
        void video.play().catch(() => undefined);
      };

      video.onerror = () => {
        setState('disconnected');
        setErrorMsg('Stream unreachable or camera offline.');
      };
    } else {
      setState('disconnected');
      setErrorMsg('Browser does not support WebRTC or HLS playback.');
    }
  }, []);

  const startStream = useCallback(async () => {
    cleanupMedia();

    if (!camera.isEnabled) {
      setState('disabled');
      setErrorMsg('Camera is disabled by an administrator.');
      return;
    }

    setState('connecting');
    setErrorMsg(null);

    try {
      const { session } = await api.createCameraSession(camera.id);

      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
        ],
      });

      pcRef.current = pc;

      pc.addTransceiver('video', { direction: 'recvonly' });
      pc.addTransceiver('audio', { direction: 'recvonly' });

      pc.ontrack = (event) => {
        if (videoRef.current && event.streams[0]) {
          videoRef.current.srcObject = event.streams[0];
          setState('live-webrtc');
        }
      };

      pc.onconnectionstatechange = () => {
        if (
          pc.connectionState === 'failed' ||
          pc.connectionState === 'disconnected'
        ) {
          pc.close();
          pcRef.current = null;
          startHlsFallback(session.hlsUrl);
        }
      };

      const offer = await pc.createOffer();

      await pc.setLocalDescription(offer);

      const whepRes = await fetch(session.webrtcWhepUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/sdp',
        },
        body: offer.sdp,
      });

      if (!whepRes.ok) {
        throw new Error(
          `WHEP negotiation failed (${whepRes.status})`,
        );
      }

      const answerSdp = await whepRes.text();

      await pc.setRemoteDescription({
        type: 'answer',
        sdp: answerSdp,
      });
    } catch (err) {
      cleanupMedia();

      if (err instanceof ApiError) {
        setState('disconnected');
        setErrorMsg(err.message);
        return;
      }

      try {
        const { session } = await api.createCameraSession(camera.id);
        startHlsFallback(session.hlsUrl);
      } catch {
        setState('disconnected');
        setErrorMsg(
          'Unable to reach stream gateway. Camera or NVR may be offline.',
        );
      }
    }
  }, [
    camera.id,
    camera.isEnabled,
    cleanupMedia,
    startHlsFallback,
  ]);

  useEffect(() => {
    void startStream();

    return () => {
      cleanupMedia();
    };
  }, [startStream, cleanupMedia]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    document.addEventListener('fullscreenchange', handleFsChange);

    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
    };
  }, []);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;

    if (!document.fullscreenElement) {
      void containerRef.current.requestFullscreen();
    } else {
      void document.exitFullscreen();
    }
  };

  const statusMeta = (() => {
    switch (state) {
      case 'live-webrtc':
        return { label: 'LIVE · WebRTC', dot: '#10b981' };

      case 'live-hls':
        return { label: 'LIVE · HLS', dot: '#3b82f6' };

      case 'connecting':
        return { label: 'Connecting', dot: '#f59e0b' };

      case 'disabled':
        return { label: 'Disabled', dot: '#94a3b8' };

      case 'disconnected':
      default:
        return { label: 'Offline', dot: '#ef4444' };
    }
  })();

  return (
    <Card sx={{ overflow: 'hidden' }}>
      <Box
        ref={containerRef}
        sx={{
          position: 'relative',
          bgcolor: '#090d16',
          aspectRatio: '16 / 9',
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            display:
              state === 'live-webrtc' || state === 'live-hls'
                ? 'block'
                : 'none',
          }}
        />

        {state === 'connecting' && (
          <Stack
            alignItems="center"
            spacing={1.5}
            color="rgba(255,255,255,0.7)"
          >
            <CircularProgress size={26} color="inherit" />
            <Typography variant="caption">
              Connecting to stream...
            </Typography>
          </Stack>
        )}

        {(state === 'disconnected' || state === 'disabled') && (
          <Stack
            alignItems="center"
            spacing={1.5}
            px={3}
            textAlign="center"
            color="rgba(255,255,255,0.65)"
          >
            <VideocamOffOutlinedIcon
              sx={{ fontSize: 34, opacity: 0.7 }}
            />

            <Typography variant="body2" fontSize="0.82rem">
              {errorMsg || 'Feed unavailable'}
            </Typography>

            {camera.isEnabled && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<RefreshIcon sx={{ fontSize: 15 }} />}
                onClick={() => void startStream()}
                sx={{
                  color: '#ffffff',
                  borderColor: 'rgba(255,255,255,0.2)',
                  '&:hover': {
                    borderColor: 'rgba(255,255,255,0.5)',
                    bgcolor: 'rgba(255,255,255,0.08)',
                  },
                }}
              >
                Retry
              </Button>
            )}
          </Stack>
        )}

        {/* Floating status indicator */}
        <Stack
          direction="row"
          spacing={0.75}
          alignItems="center"
          sx={{
            position: 'absolute',
            top: 12,
            left: 12,
            px: 1.25,
            py: 0.4,
            borderRadius: 99,
            bgcolor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(255,255,255,0.1)',
          }}
        >
          <Box
            sx={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              bgcolor: statusMeta.dot,
            }}
          />

          <Typography
            variant="caption"
            sx={{
              color: '#f8fafc',
              fontWeight: 500,
              fontSize: '0.72rem',
            }}
          >
            {statusMeta.label}
          </Typography>
        </Stack>

        {/* Floating controls */}
        <Stack
          direction="row"
          spacing={0.5}
          sx={{
            position: 'absolute',
            top: 10,
            right: 10,
          }}
        >
          {camera.isEnabled && (
            <Tooltip title="Reconnect">
              <IconButton
                size="small"
                onClick={() => void startStream()}
                sx={{
                  bgcolor: 'rgba(15, 23, 42, 0.72)',
                  backdropFilter: 'blur(8px)',
                  color: '#f8fafc',
                  border: '1px solid rgba(255,255,255,0.1)',
                  '&:hover': {
                    bgcolor: 'rgba(15, 23, 42, 0.9)',
                  },
                }}
              >
                <RefreshIcon sx={{ fontSize: 16 }} />
              </IconButton>
            </Tooltip>
          )}

          <Tooltip
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
          >
            <IconButton
              size="small"
              onClick={toggleFullscreen}
              sx={{
                bgcolor: 'rgba(15, 23, 42, 0.72)',
                backdropFilter: 'blur(8px)',
                color: '#f8fafc',
                border: '1px solid rgba(255,255,255,0.1)',
                '&:hover': {
                  bgcolor: 'rgba(15, 23, 42, 0.9)',
                },
              }}
            >
              {isFullscreen ? (
                <FullscreenExitIcon sx={{ fontSize: 16 }} />
              ) : (
                <FullscreenIcon sx={{ fontSize: 16 }} />
              )}
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>

      {/* Clean minimal footer */}
      <Stack
        direction="row"
        justifyContent="space-between"
        alignItems="center"
        sx={{
          px: 2.5,
          py: 1.75,
          borderTop: '1px solid #f1f5f9',
        }}
      >
        <Typography variant="subtitle2" fontWeight={600}>
          {camera.name}
        </Typography>

        <Typography
          variant="caption"
          sx={{
            px: 1,
            py: 0.25,
            borderRadius: 1,
            bgcolor: '#f1f5f9',
            color: '#475569',
            fontWeight: 500,
          }}
        >
          {camera.streamType.toUpperCase()}
        </Typography>
      </Stack>
    </Card>
  );
};
