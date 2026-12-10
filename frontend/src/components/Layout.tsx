import React from 'react';
import {
  AppBar,
  Avatar,
  Box,
  Button,
  Container,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
} from '@mui/material';
import LogoutIcon from '@mui/icons-material/Logout';
import { Link as RouterLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, logout } = useAuth();
  const location = useLocation();

  const isProperties = location.pathname === '/' || location.pathname.startsWith('/properties');
  const isAdmin = location.pathname.startsWith('/admin');

  const initials =
    user?.displayName
      .split(' ')
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'U';

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', display: 'flex', flexDirection: 'column' }}>
      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: 'rgba(255, 255, 255, 0.85)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid #e5e7eb',
          color: 'text.primary',
        }}
      >
        <Container maxWidth="xl">
          <Toolbar disableGutters sx={{ minHeight: 60, gap: 3 }}>
            <Stack direction="row" spacing={0.5} sx={{ flexGrow: 1 }}>
              <Button
                component={RouterLink}
                to="/"
                size="small"
                sx={{
                  px: 1.5,
                  py: 0.6,
                  color: isProperties ? '#0f172a' : '#64748b',
                  bgcolor: isProperties ? '#f1f5f9' : 'transparent',
                  fontWeight: isProperties ? 600 : 500,
                  '&:hover': { bgcolor: '#f1f5f9', color: '#0f172a' },
                }}
              >
                Properties
              </Button>
              {user?.role === 'ADMIN' && (
                <Button
                  component={RouterLink}
                  to="/admin"
                  size="small"
                  sx={{
                    px: 1.5,
                    py: 0.6,
                    color: isAdmin ? '#0f172a' : '#64748b',
                    bgcolor: isAdmin ? '#f1f5f9' : 'transparent',
                    fontWeight: isAdmin ? 600 : 500,
                    '&:hover': { bgcolor: '#f1f5f9', color: '#0f172a' },
                  }}
                >
                  Admin
                </Button>
              )}
            </Stack>

            {user && (
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Stack direction="row" spacing={1} alignItems="center">
                  <Avatar
                    sx={{
                      width: 28,
                      height: 28,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      bgcolor: '#e2e8f0',
                      color: '#0f172a',
                    }}
                  >
                    {initials}
                  </Avatar>
                  <Box sx={{ display: { xs: 'none', sm: 'block' }, lineHeight: 1.1 }}>
                    <Typography variant="body2" fontWeight={600} lineHeight={1.2}>
                      {user.displayName}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" fontSize="0.7rem">
                      {user.role === 'ADMIN' ? 'Administrator' : 'Employee'}
                    </Typography>
                  </Box>
                </Stack>

                <Tooltip title="Sign out">
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => void logout()}
                    startIcon={<LogoutIcon sx={{ fontSize: 16 }} />}
                    sx={{ color: 'text.secondary', minWidth: 'auto', px: 1.25 }}
                  >
                    <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
                      Sign out
                    </Box>
                  </Button>
                </Tooltip>
              </Stack>
            )}
          </Toolbar>
        </Container>
      </AppBar>

      <Container maxWidth="xl" sx={{ py: { xs: 3, md: 4 }, flexGrow: 1 }}>
        {children}
      </Container>
    </Box>
  );
};
