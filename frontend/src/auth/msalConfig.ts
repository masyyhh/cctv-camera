import { PublicClientApplication, type Configuration } from '@azure/msal-browser';

const clientId = import.meta.env.VITE_AZURE_CLIENT_ID || '';
const tenantId = import.meta.env.VITE_AZURE_TENANT_ID || '';
const redirectUri = import.meta.env.VITE_AZURE_REDIRECT_URI || window.location.origin;
export const apiScope = import.meta.env.VITE_AZURE_API_SCOPE || '';

export const isMsalConfigured = Boolean(clientId && tenantId && apiScope);

const msalConfig: Configuration = {
  auth: {
    clientId: clientId || '00000000-0000-0000-0000-000000000000',
    authority: `https://login.microsoftonline.com/${tenantId || 'common'}`,
    redirectUri,
    postLogoutRedirectUri: redirectUri,
    navigateToLoginRequestUrl: false,
  },
  cache: {
    cacheLocation: 'sessionStorage',
  },
};

export const msalInstance = new PublicClientApplication(msalConfig);

export const loginRequest = {
  scopes: apiScope ? ['openid', 'profile', 'email', apiScope] : ['openid', 'profile', 'email'],
};

export const apiTokenRequest = {
  scopes: apiScope ? [apiScope] : ['User.Read'],
};
