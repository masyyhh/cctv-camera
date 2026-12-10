import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Grid,
  Stack,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import LocationOnOutlinedIcon from '@mui/icons-material/LocationOnOutlined';
import { Link as RouterLink, useParams } from 'react-router-dom';
import { api, ApiError, type PropertyItem } from '../api/client';
import { CameraPlayer } from '../components/CameraPlayer';

export const PropertyDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [property, setProperty] = useState<PropertyItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true);
    api
      .getProperty(id)
      .then((res) => {
        if (active) {
          setProperty(res.property);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'Unable to load property details');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" py={10}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  if (error || !property) {
    return (
      <Stack spacing={2}>
        <Button
          component={RouterLink}
          to="/"
          variant="outlined"
          startIcon={<ArrowBackIcon />}
          sx={{ alignSelf: 'flex-start' }}
        >
          Back to Properties
        </Button>
        <Alert severity="error" variant="outlined">
          {error || 'Property not found'}
        </Alert>
      </Stack>
    );
  }

  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
      >
        <Box>
          <Typography variant="h4" mb={0.5}>
            {property.name}
          </Typography>
          <Stack direction="row" spacing={0.5} alignItems="center" color="text.secondary">
            <LocationOnOutlinedIcon sx={{ fontSize: 15 }} />
            <Typography variant="body2">{property.location}</Typography>
          </Stack>
        </Box>

        <Button component={RouterLink} to="/" variant="outlined" startIcon={<ArrowBackIcon />} size="small">
          Properties
        </Button>
      </Stack>

      {property.cameras.length === 0 ? (
        <Alert severity="info" variant="outlined">
          No cameras are configured for this property yet.
        </Alert>
      ) : (
        <Grid container spacing={2.5}>
          {property.cameras.map((camera) => (
            <Grid key={camera.id} size={{ xs: 12, lg: 6 }}>
              <CameraPlayer camera={camera} />
            </Grid>
          ))}
        </Grid>
      )}
    </Stack>
  );
};
