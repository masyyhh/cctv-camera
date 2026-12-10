import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import RefreshIcon from '@mui/icons-material/Refresh';
import {
  api,
  ApiError,
  type AdminUserItem,
  type AuditLogItem,
  type CameraInfo,
  type NvrSummary,
  type PropertyItem,
  type UserRole,
} from '../api/client';

export const AdminPage: React.FC = () => {
  const [tab, setTab] = useState(0);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Dialog states
  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('EMPLOYEE');

  const [permUser, setPermUser] = useState<AdminUserItem | null>(null);
  const [selectedPropertyIds, setSelectedPropertyIds] = useState<string[]>([]);

  const [createPropOpen, setCreatePropOpen] = useState(false);
  const [newPropCode, setNewPropCode] = useState('');
  const [newPropName, setNewPropName] = useState('');
  const [newPropLocation, setNewPropLocation] = useState('');
  const [newPropDesc, setNewPropDesc] = useState('');

  const [editProp, setEditProp] = useState<PropertyItem | null>(null);
  const [editNvr, setEditNvr] = useState<NvrSummary | null>(null);
  const [editCam, setEditCam] = useState<CameraInfo | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [uRes, pRes, lRes] = await Promise.all([
        api.adminGetUsers(),
        api.adminGetProperties(),
        api.adminGetAuditLogs(100),
      ]);
      setUsers(uRes.users);
      setProperties(pRes.properties);
      setLogs(lRes.logs);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleCreateUser = async () => {
    try {
      await api.adminCreateUser({
        email: newUserEmail,
        displayName: newUserName,
        role: newUserRole,
        isActive: true,
      });
      setCreateUserOpen(false);
      setNewUserEmail('');
      setNewUserName('');
      setNewUserRole('EMPLOYEE');
      setNotice('Employee registered successfully.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to register user');
    }
  };

  const handleToggleUserStatus = async (user: AdminUserItem) => {
    try {
      await api.adminUpdateUserStatus(user.id, !user.isActive);
      setNotice(`User ${user.email} is now ${!user.isActive ? 'active' : 'deactivated'}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update user status');
    }
  };

  const openPermDialog = (user: AdminUserItem) => {
    setPermUser(user);
    setSelectedPropertyIds(user.permissions.map((p) => p.propertyId));
  };

  const handleSavePermissions = async () => {
    if (!permUser) return;
    try {
      await api.adminUpdateUserPermissions(permUser.id, selectedPropertyIds);
      setPermUser(null);
      setNotice('Property permissions updated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update permissions');
    }
  };

  const handleCreateProperty = async () => {
    try {
      await api.adminCreateProperty({
        code: newPropCode,
        name: newPropName,
        location: newPropLocation,
        description: newPropDesc || undefined,
      });
      setCreatePropOpen(false);
      setNewPropCode('');
      setNewPropName('');
      setNewPropLocation('');
      setNewPropDesc('');
      setNotice('Property created.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create property');
    }
  };

  const handleSaveProperty = async () => {
    if (!editProp) return;
    try {
      await api.adminUpdateProperty(editProp.id, {
        name: editProp.name,
        location: editProp.location,
        description: editProp.description,
        isActive: editProp.isActive,
      });
      setEditProp(null);
      setNotice('Property updated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update property');
    }
  };

  const handleSaveNvr = async () => {
    if (!editNvr) return;
    try {
      await api.adminUpdateNvr(editNvr.id, {
        name: editNvr.name,
        model: editNvr.model,
        host: editNvr.host,
        rtspPort: Number(editNvr.rtspPort),
        httpPort: Number(editNvr.httpPort),
        usernameEnvKey: editNvr.usernameEnvKey,
        passwordEnvKey: editNvr.passwordEnvKey,
        rtspTransport: editNvr.rtspTransport,
        isOnline: editNvr.isOnline,
        notes: editNvr.notes,
      });
      setEditNvr(null);
      setNotice('NVR configuration updated and synced.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update NVR');
    }
  };

  const handleSaveCamera = async () => {
    if (!editCam) return;
    try {
      await api.adminUpdateCamera(editCam.id, {
        name: editCam.name,
        channelNumber: Number(editCam.channelNumber),
        streamType: editCam.streamType === 'main' ? 'main' : 'sub',
        rtspPathTemplate: editCam.rtspPathTemplate,
        isEnabled: editCam.isEnabled,
      });
      setEditCam(null);
      setNotice('Camera configuration updated.');
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update camera');
    }
  };

  const handleRefreshCameraStatus = async () => {
    try {
      const res = await api.adminRefreshCameraStatuses();
      setNotice(
        res.reachable
          ? `Refreshed ${res.updatedCount} camera statuses from MediaMTX.`
          : 'MediaMTX gateway is not reachable from backend right now.',
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to refresh camera status');
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" py={10}>
        <CircularProgress size={28} />
      </Box>
    );
  }

  const allCameras = properties.flatMap((p) =>
    p.cameras.map((c) => ({ ...c, propertyName: p.name, propertyCode: p.code })),
  );

  return (
    <Stack spacing={3}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end">
        <Box>
          <Typography variant="h4" gutterBottom>
            Admin Console
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage employees, property access permissions, Hikvision NVRs, cameras, and audit logs.
          </Typography>
        </Box>
        <Button
          variant="outlined"
          size="small"
          startIcon={<RefreshIcon sx={{ fontSize: 16 }} />}
          onClick={() => void loadAll()}
        >
          Refresh
        </Button>
      </Stack>

      {error && (
        <Alert severity="error" variant="outlined" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {notice && (
        <Alert severity="success" variant="outlined" onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
        <Tabs
          value={tab}
          onChange={(_e, v) => setTab(v)}
          variant="scrollable"
          sx={{
            px: 2,
            borderBottom: '1px solid #e5e7eb',
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 500, minHeight: 48 },
          }}
        >
          <Tab label="Employees & Permissions" />
          <Tab label="Properties & NVRs" />
          <Tab label="Cameras" />
          <Tab label="Audit Logs" />
        </Tabs>

        {/* Tab 0: Employees & Permissions */}
        {tab === 0 && (
          <Box>
            <Stack direction="row" justifyContent="space-between" alignItems="center" px={3} py={2}>
              <Typography variant="subtitle1" fontWeight={600}>
                Registered Users ({users.length})
              </Typography>
              <Button
                variant="contained"
                size="small"
                startIcon={<AddIcon />}
                onClick={() => setCreateUserOpen(true)}
              >
                Register Employee
              </Button>
            </Stack>

            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Microsoft 365 Email</TableCell>
                    <TableCell>Role</TableCell>
                    <TableCell>Assigned Properties</TableCell>
                    <TableCell>Active</TableCell>
                    <TableCell align="right">Access</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id} hover>
                      <TableCell sx={{ fontWeight: 500 }}>{u.displayName}</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>{u.email}</TableCell>
                      <TableCell>
                        <Chip
                          label={u.role}
                          size="small"
                          variant={u.role === 'ADMIN' ? 'filled' : 'outlined'}
                          color={u.role === 'ADMIN' ? 'primary' : 'default'}
                        />
                      </TableCell>
                      <TableCell>
                        {u.role === 'ADMIN' ? (
                          <Typography variant="caption" color="text.secondary">
                            All properties
                          </Typography>
                        ) : u.permissions.length === 0 ? (
                          <Typography variant="caption" color="text.secondary">
                            None
                          </Typography>
                        ) : (
                          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                            {u.permissions.map((p) => (
                              <Chip key={p.propertyId} label={p.property.code} size="small" />
                            ))}
                          </Stack>
                        )}
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={u.isActive}
                          onChange={() => void handleToggleUserStatus(u)}
                          size="small"
                        />
                      </TableCell>
                      <TableCell align="right">
                        {u.role !== 'ADMIN' && (
                          <Button size="small" variant="outlined" onClick={() => openPermDialog(u)}>
                            Assign
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {/* Tab 1: Properties & NVRs */}
        {tab === 1 && (
          <Box>
            <Stack direction="row" justifyContent="space-between" alignItems="center" px={3} py={2}>
              <Typography variant="subtitle1" fontWeight={600}>
                Properties & Hikvision NVRs ({properties.length})
              </Typography>
              <Button
                variant="contained"
                size="small"
                startIcon={<AddIcon />}
                onClick={() => setCreatePropOpen(true)}
              >
                Add Property
              </Button>
            </Stack>

            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Code</TableCell>
                    <TableCell>Property Name</TableCell>
                    <TableCell>Location</TableCell>
                    <TableCell>NVR Endpoint</TableCell>
                    <TableCell>Credential Keys</TableCell>
                    <TableCell align="right">Edit</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {properties.map((p) => (
                    <TableRow key={p.id} hover>
                      <TableCell sx={{ fontFamily: 'monospace', fontWeight: 600 }}>{p.code}</TableCell>
                      <TableCell sx={{ fontWeight: 500 }}>{p.name}</TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>{p.location}</TableCell>
                      <TableCell>
                        {p.nvr ? `${p.nvr.host}:${p.nvr.rtspPort} (${p.nvr.model})` : 'No NVR'}
                      </TableCell>
                      <TableCell>
                        {p.nvr ? (
                          <Typography variant="caption" fontFamily="monospace" color="text.secondary">
                            {p.nvr.usernameEnvKey} / {p.nvr.passwordEnvKey}
                          </Typography>
                        ) : (
                          '—'
                        )}
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={1} justifyContent="flex-end">
                          <Button size="small" variant="outlined" onClick={() => setEditProp({ ...p })}>
                            Property
                          </Button>
                          {p.nvr && (
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => setEditNvr({ ...p.nvr! })}
                            >
                              NVR
                            </Button>
                          )}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {/* Tab 2: Cameras */}
        {tab === 2 && (
          <Box>
            <Stack direction="row" justifyContent="space-between" alignItems="center" px={3} py={2}>
              <Typography variant="subtitle1" fontWeight={600}>
                Cameras ({allCameras.length})
              </Typography>
              <Button
                variant="outlined"
                size="small"
                startIcon={<RefreshIcon sx={{ fontSize: 16 }} />}
                onClick={() => void handleRefreshCameraStatus()}
              >
                Sync from MediaMTX
              </Button>
            </Stack>

            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Property</TableCell>
                    <TableCell>Camera Name</TableCell>
                    <TableCell>Channel</TableCell>
                    <TableCell>Stream ID</TableCell>
                    <TableCell>RTSP Path Template</TableCell>
                    <TableCell>State</TableCell>
                    <TableCell align="right">Edit</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {allCameras.map((c) => (
                    <TableRow key={c.id} hover>
                      <TableCell sx={{ fontFamily: 'monospace' }}>{c.propertyCode}</TableCell>
                      <TableCell sx={{ fontWeight: 500 }}>{c.name}</TableCell>
                      <TableCell>Ch {c.channelNumber}</TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.8rem' }}>
                        {c.streamIdentifier}
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.8rem', color: 'text.secondary' }}>
                        {c.rtspPathTemplate}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={c.isEnabled ? 'Enabled' : 'Disabled'}
                          size="small"
                          color={c.isEnabled ? 'success' : 'default'}
                          variant="outlined"
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Button size="small" variant="outlined" onClick={() => setEditCam({ ...c })}>
                          Configure
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}

        {/* Tab 3: Audit Logs */}
        {tab === 3 && (
          <Box>
            <Box px={3} py={2}>
              <Typography variant="subtitle1" fontWeight={600}>
                Security & Administration Audit Logs
              </Typography>
            </Box>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Timestamp</TableCell>
                    <TableCell>Actor</TableCell>
                    <TableCell>Action</TableCell>
                    <TableCell>Target</TableCell>
                    <TableCell>IP Address</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id} hover>
                      <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                        {new Date(log.createdAt).toLocaleString()}
                      </TableCell>
                      <TableCell>{log.actorEmail || 'System'}</TableCell>
                      <TableCell>
                        <Chip label={log.action} size="small" variant="outlined" />
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.8rem', color: 'text.secondary' }}>
                        {log.targetType ? `${log.targetType}:${log.targetId?.slice(0, 8)}` : '—'}
                      </TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>{log.ipAddress || '—'}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Box>
        )}
      </Paper>

      {/* Register Employee Dialog */}
      <Dialog open={createUserOpen} onClose={() => setCreateUserOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Register Employee</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField
              label="Microsoft 365 Email"
              type="email"
              size="small"
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              fullWidth
            />
            <TextField
              label="Display Name"
              size="small"
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              fullWidth
            />
            <TextField
              select
              label="Role"
              size="small"
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as UserRole)}
              fullWidth
            >
              <MenuItem value="EMPLOYEE">EMPLOYEE</MenuItem>
              <MenuItem value="ADMIN">ADMIN</MenuItem>
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setCreateUserOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleCreateUser()}>
            Register
          </Button>
        </DialogActions>
      </Dialog>

      {/* Assign Permissions Dialog */}
      <Dialog open={Boolean(permUser)} onClose={() => setPermUser(null)} fullWidth maxWidth="xs">
        <DialogTitle>Assign Properties · {permUser?.displayName}</DialogTitle>
        <DialogContent>
          <Stack mt={0.5}>
            {properties.map((p) => (
              <FormControlLabel
                key={p.id}
                control={
                  <Checkbox
                    size="small"
                    checked={selectedPropertyIds.includes(p.id)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedPropertyIds((prev) => [...prev, p.id]);
                      } else {
                        setSelectedPropertyIds((prev) => prev.filter((id) => id !== p.id));
                      }
                    }}
                  />
                }
                label={`${p.code} — ${p.name}`}
              />
            ))}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setPermUser(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleSavePermissions()}>
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Create Property Dialog */}
      <Dialog open={createPropOpen} onClose={() => setCreatePropOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Add Property</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField
              label="Property Code (e.g. PROP-06)"
              size="small"
              value={newPropCode}
              onChange={(e) => setNewPropCode(e.target.value)}
              fullWidth
            />
            <TextField
              label="Property Name"
              size="small"
              value={newPropName}
              onChange={(e) => setNewPropName(e.target.value)}
              fullWidth
            />
            <TextField
              label="Location"
              size="small"
              value={newPropLocation}
              onChange={(e) => setNewPropLocation(e.target.value)}
              fullWidth
            />
            <TextField
              label="Description"
              size="small"
              value={newPropDesc}
              onChange={(e) => setNewPropDesc(e.target.value)}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setCreatePropOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleCreateProperty()}>
            Create
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Property Dialog */}
      <Dialog open={Boolean(editProp)} onClose={() => setEditProp(null)} fullWidth maxWidth="sm">
        <DialogTitle>Edit Property · {editProp?.code}</DialogTitle>
        <DialogContent>
          {editProp && (
            <Stack spacing={2} mt={1}>
              <TextField
                label="Property Name"
                size="small"
                value={editProp.name}
                onChange={(e) => setEditProp({ ...editProp, name: e.target.value })}
                fullWidth
              />
              <TextField
                label="Location"
                size="small"
                value={editProp.location}
                onChange={(e) => setEditProp({ ...editProp, location: e.target.value })}
                fullWidth
              />
              <TextField
                label="Description"
                size="small"
                value={editProp.description ?? ''}
                onChange={(e) => setEditProp({ ...editProp, description: e.target.value })}
                fullWidth
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={editProp.isActive}
                    onChange={(e) => setEditProp({ ...editProp, isActive: e.target.checked })}
                  />
                }
                label="Property Active"
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setEditProp(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleSaveProperty()}>
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit NVR Dialog */}
      <Dialog open={Boolean(editNvr)} onClose={() => setEditNvr(null)} fullWidth maxWidth="sm">
        <DialogTitle>Configure Hikvision NVR</DialogTitle>
        <DialogContent>
          {editNvr && (
            <Stack spacing={2} mt={1}>
              <TextField
                label="NVR Name"
                size="small"
                value={editNvr.name}
                onChange={(e) => setEditNvr({ ...editNvr, name: e.target.value })}
                fullWidth
              />
              <TextField
                label="Model"
                size="small"
                value={editNvr.model}
                onChange={(e) => setEditNvr({ ...editNvr, model: e.target.value })}
                fullWidth
              />
              <TextField
                label="Private VPN / LAN Host IP"
                size="small"
                value={editNvr.host ?? ''}
                onChange={(e) => setEditNvr({ ...editNvr, host: e.target.value })}
                fullWidth
              />
              <Stack direction="row" spacing={2}>
                <TextField
                  label="RTSP Port"
                  type="number"
                  size="small"
                  value={editNvr.rtspPort ?? 554}
                  onChange={(e) => setEditNvr({ ...editNvr, rtspPort: Number(e.target.value) })}
                  fullWidth
                />
                <TextField
                  select
                  label="RTSP Transport"
                  size="small"
                  value={editNvr.rtspTransport ?? 'tcp'}
                  onChange={(e) =>
                    setEditNvr({ ...editNvr, rtspTransport: e.target.value as 'tcp' | 'udp' })
                  }
                  fullWidth
                >
                  <MenuItem value="tcp">TCP</MenuItem>
                  <MenuItem value="udp">UDP</MenuItem>
                </TextField>
              </Stack>
              <Stack direction="row" spacing={2}>
                <TextField
                  label="Username Env Key"
                  size="small"
                  value={editNvr.usernameEnvKey ?? ''}
                  onChange={(e) => setEditNvr({ ...editNvr, usernameEnvKey: e.target.value })}
                  fullWidth
                />
                <TextField
                  label="Password Env Key"
                  size="small"
                  value={editNvr.passwordEnvKey ?? ''}
                  onChange={(e) => setEditNvr({ ...editNvr, passwordEnvKey: e.target.value })}
                  fullWidth
                />
              </Stack>
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setEditNvr(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleSaveNvr()}>
            Save NVR
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Camera Dialog */}
      <Dialog open={Boolean(editCam)} onClose={() => setEditCam(null)} fullWidth maxWidth="sm">
        <DialogTitle>Configure Camera</DialogTitle>
        <DialogContent>
          {editCam && (
            <Stack spacing={2} mt={1}>
              <TextField
                label="Camera Name"
                size="small"
                value={editCam.name}
                onChange={(e) => setEditCam({ ...editCam, name: e.target.value })}
                fullWidth
              />
              <Stack direction="row" spacing={2}>
                <TextField
                  label="NVR Channel Number"
                  type="number"
                  size="small"
                  value={editCam.channelNumber}
                  onChange={(e) =>
                    setEditCam({ ...editCam, channelNumber: Number(e.target.value) })
                  }
                  fullWidth
                />
                <TextField
                  select
                  label="Stream Type"
                  size="small"
                  value={editCam.streamType}
                  onChange={(e) => setEditCam({ ...editCam, streamType: e.target.value })}
                  fullWidth
                >
                  <MenuItem value="sub">Sub Stream (Recommended)</MenuItem>
                  <MenuItem value="main">Main Stream (High Bitrate)</MenuItem>
                </TextField>
              </Stack>
              <TextField
                label="RTSP Path Template"
                size="small"
                helperText="Use {channel} placeholder, e.g. /Streaming/Channels/{channel}02"
                value={editCam.rtspPathTemplate ?? '/Streaming/Channels/{channel}02'}
                onChange={(e) => setEditCam({ ...editCam, rtspPathTemplate: e.target.value })}
                fullWidth
              />
              <FormControlLabel
                control={
                  <Switch
                    checked={editCam.isEnabled}
                    onChange={(e) => setEditCam({ ...editCam, isEnabled: e.target.checked })}
                  />
                }
                label="Camera Enabled"
              />
            </Stack>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setEditCam(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleSaveCamera()}>
            Save Camera
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};
