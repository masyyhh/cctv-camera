
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Card,
  CardActionArea,
  CardContent,
  CircularProgress,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { Link as RouterLink } from 'react-router-dom';
import { api, ApiError, type PropertyItem } from '../api/client';
import { useAuth } from '../context/AuthContext';

const StatusDot: React.FC<{ color: string }> = ({ color }) => (
  <Box
    component="span"
    sx={{
      width: 7,
      height: 7,
      borderRadius: '50%',
      bgcolor: color,
      display: 'inline-block',
      flexShrink: 0,
    }}
  />
);

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();

  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    setLoading(true);

    api
      .getProperties()
      .then((res) => {
        if (active) {
          setProperties(res.properties);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Failed to load properties',
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const totalCameras = properties.reduce(
    (sum, property) => sum + property.cameras.length,
    0,
  );

  const onlineCameras = properties.reduce(
    (sum, property) =>
      sum +
      property.cameras.filter((camera) => camera.status === 'ONLINE').length,
    0,
  );

  const renderProperties = () => {
    if (loading) {
      return (
        <Box display="flex" justifyContent="center" py={10}>
          <CircularProgress size={28} />
        </Box>
      );
    }

    if (properties.length === 0) {
      return (
        <Alert severity="info" variant="outlined">
          No properties are currently assigned to your account. Contact an
          administrator if you require access.
        </Alert>
      );
    }

    return (
      <Grid container spacing={2.5}>
        {properties.map((property) => {
          const onlineCount = property.cameras.filter(
            (camera) => camera.status === 'ONLINE',
          ).length;

          const offlineCount = property.cameras.filter(
            (camera) => camera.status === 'OFFLINE',
          ).length;

          const totalCount = property.cameras.length;

          return (
            <Grid key={property.id} size={{ xs: 12, sm: 6, lg: 4 }}>
              <Card
                sx={{
                  height: '100%',
                  transition: 'border-color 0.15s ease, transform 0.15s ease',
                  '&:hover': {
                    borderColor: '#94a3b8',
                    transform: 'translateY(-1px)',
                  },
                }}
              >
                <CardActionArea
                  component={RouterLink}
                  to={`/properties/${property.id}`}
                  sx={{
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    justifyContent: 'space-between',
                  }}
                >
                  <CardContent
                    sx={{
                      p: 3,
                      flexGrow: 1,
                      width: '100%',
                    }}
                  >
                    <Typography
                      variant="h6"
                      fontWeight={600}
                      gutterBottom
                    >
                      {property.name}
                    </Typography>

                    <Stack
                      direction="row"
                      spacing={0.5}
                      alignItems="center"
                      color="text.secondary"
                      mb={1.5}
                    >
                      <LocationOnOutlinedIcon sx={{ fontSize: 15 }} />

                      <Typography variant="body2" noWrap>
                        {property.location}
                      </Typography>
                    </Stack>

                    {property.description && (
                      <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {property.description}
                      </Typography>
                    )}
                  </CardContent>

                  <Box
                    sx={{
                      px: 3,
                      py: 1.75,
                      borderTop: '1px solid #f1f5f9',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      width: '100%',
                    }}
                  >
                    <Stack
                      direction="row"
                      spacing={2}
                      alignItems="center"
                    >
                      <Stack
                        direction="row"
                        spacing={0.6}
                        alignItems="center"
                        color="text.secondary"
                      >
                        <VideocamOutlinedIcon sx={{ fontSize: 16 }} />

                        <Typography variant="caption" fontWeight={500}>
                          {totalCount}{' '}
                          {totalCount === 1 ? 'camera' : 'cameras'}
                        </Typography>
                      </Stack>

                      {onlineCount > 0 && (
                        <Stack
                          direction="row"
                          spacing={0.5}
                          alignItems="center"
                        >
                          <StatusDot color="#10b981" />

                          <Typography
                            variant="caption"
                            color="text.secondary"
                          >
                            {onlineCount} online
                          </Typography>
                        </Stack>
                      )}

                      {offlineCount > 0 && (
                        <Stack
                          direction="row"
                          spacing={0.5}
                          alignItems="center"
                        >
                          <StatusDot color="#ef4444" />

                          <Typography
                            variant="caption"
                            color="text.secondary"
                          >
                            {offlineCount} offline
                          </Typography>
                        </Stack>
                      )}
                    </Stack>

                    <ArrowForwardIcon
                      sx={{
                        fontSize: 16,
                        color: 'text.secondary',
                      }}
                    />
                  </Box>
                </CardActionArea>
              </Card>
            </Grid>
          );
        })}
      </Grid>
    );
  };

  return (
    <Stack spacing={4}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'flex-end' }}
        spacing={2}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Welcome back
          </Typography>

          <Typography variant="body2" color="text.secondary">
            {user?.role === 'ADMIN'
              ? 'Full access to all company properties and camera feeds.'
              : 'Select an authorized property below to view live camera feeds.'}
          </Typography>
        </Box>

        {!loading && properties.length > 0 && (
          <Stack direction="row" spacing={3}>
            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
              >
                Properties
              </Typography>

              <Typography
                variant="h6"
                fontWeight={700}
                sx={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {properties.length}
              </Typography>
            </Box>

            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
              >
                Cameras
              </Typography>

              <Typography
                variant="h6"
                fontWeight={700}
                sx={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {totalCameras}
              </Typography>
            </Box>

            <Box>
              <Typography
                variant="caption"
                color="text.secondary"
                display="block"
              >
                Online
              </Typography>

              <Typography
                variant="h6"
                fontWeight={700}
                color={
                  onlineCameras > 0
                    ? 'success.main'
                    : 'text.primary'
                }
                sx={{ fontVariantNumeric: 'tabular-nums' }}
              >
                {onlineCameras}
              </Typography>
            </Box>
          </Stack>
        )}
      </Stack>

      {error && (
        <Alert severity="error" variant="outlined">
          {error}
        </Alert>
      )}

      {renderProperties()}
    </Stack>
  );
};
