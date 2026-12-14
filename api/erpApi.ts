/// <reference types="vite/client" />

import axios, { isAxiosError } from 'axios';

export const TOKEN_KEY = 'erp_token';

export const erpApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 15000,
});

erpApi.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token && config.url !== '/auth/login') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function onSessionExpired(handleExpiry: (message: string) => void) {
  const id = erpApi.interceptors.response.use(undefined, (error: unknown) => {
    if (isAxiosError(error) && error.response?.status === 401) {
      const token = localStorage.getItem(TOKEN_KEY);
      // Una respuesta tardía de una sesión anterior no debe cerrar la actual.
      if (token && error.config?.headers.Authorization === `Bearer ${token}`) {
        handleExpiry(getApiErrorMessage(error));
      }
    }
    return Promise.reject(error);
  });
  return () => erpApi.interceptors.response.eject(id);
}

export function getApiErrorMessage(error: unknown): string {
  if (!isAxiosError(error)) return 'No se pudo procesar la respuesta del servidor.';
  if (!error.response) {
    return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
  }
  switch (error.response.status) {
    case 400:
      return 'Revisa los datos ingresados e inténtalo de nuevo.';
    case 401:
      return error.config?.url === '/auth/login'
        ? 'Correo o contraseña incorrectos, o cuenta inactiva.'
        : 'Tu sesión ya no es válida. Vuelve a iniciar sesión.';
    case 403:
      return 'No tienes permiso para realizar esta acción.';
    case 404:
      return 'No se encontró el recurso solicitado.';
    case 409:
      return 'La operación entra en conflicto con un registro existente.';
    case 429:
      return 'Demasiadas solicitudes. Espera un momento antes de volver a intentarlo.';
    default:
      return error.response.status >= 500
        ? 'El servidor no pudo completar la solicitud. Inténtalo más tarde.'
        : 'No se pudo completar la solicitud.';
  }
}
