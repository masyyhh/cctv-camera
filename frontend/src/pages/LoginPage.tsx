import React from 'react';
import { useMsal } from '@azure/msal-react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  Divider,
  Stack,
  Typography,
} from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { isMsalConfigured, loginRequest } from '../auth/msalConfig';
import { isDevBypassEnabled, useAuth } from '../context/AuthContext';

export const LoginPage: React.FC<{ authError?: string | null; onLogout?: () => void }> = ({
  authError,
  onLogout,
}) => {
  const { instance } = useMsal();
  const { loginAsDev } = useAuth();

  const handleLogin = () => {
    void instance.loginRedirect(loginRequest);
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: '#fafafa',
        backgroundImage:
          'radial-gradient(#e5e7eb 1px, transparent 1px)',
        backgroundSize: '24px 24px',
        p: 2,
      }}
    >
      <Container maxWidth="xs">
        <Card sx={{ borderRadius: 3, boxShadow: '0 4px 24px -4px rgb(15 23 42 / 0.06)' }}>
          <CardContent sx={{ p: 4 }}>
            <Stack spacing={3}>
              <Box>
                <Typography variant="h5" fontWeight={700} gutterBottom>
                  Sign in
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Use your Microsoft 365 account to monitor authorized properties.
                </Typography>
              </Box>

              {!isMsalConfigured && !isDevBypassEnabled && (
                <Alert severity="warning" variant="outlined" sx={{ fontSize: '0.8rem' }}>
                  Microsoft Entra ID variables (<code>VITE_AZURE_CLIENT_ID</code>,{' '}
                  <code>VITE_AZURE_TENANT_ID</code>, <code>VITE_AZURE_API_SCOPE</code>) are not
                  configured yet.
                </Alert>
              )}

              {authError && (
                <Alert severity="error" variant="outlined" sx={{ fontSize: '0.8rem' }}>
                  {authError}
                </Alert>
              )}

              {authError && onLogout ? (
                <Button variant="outlined" color="error" fullWidth onClick={onLogout} sx={{ py: 1.2 }}>
                  Sign out
                </Button>
              ) : (
                <Stack spacing={1.5}>
                  <Button
                    variant="contained"
                    size="large"
                    fullWidth
                    endIcon={<ArrowForwardIcon />}
                    disabled={!isMsalConfigured}
                    onClick={handleLogin}
                    sx={{ py: 1.3 }}
                  >
                    Continue with Microsoft 365
                  </Button>

                  {isDevBypassEnabled && (
                    <>
                      <Divider sx={{ my: 0.5 }}>
                        <Typography variant="caption" color="text.secondary">
                          Local Dev Mode
                        </Typography>
                      </Divider>
                      <Button
                        variant="outlined"
                        size="large"
                        fullWidth
                        onClick={() => void loginAsDev('dev-admin')}
                        sx={{ py: 1.1 }}
                      >
                        Sign in as Local Test Admin
                      </Button>
                    </>
                  )}
                </Stack>
              )}
            </Stack>
          </CardContent>
        </Card>
      </Container>
    </Box>
  );
};
