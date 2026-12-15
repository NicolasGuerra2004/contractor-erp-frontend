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
    if (
      ['post', 'patch', 'delete'].includes(error.config?.method ?? '') &&
      error.config?.url !== '/auth/login'
    ) {
      return 'Se perdió la conexión. No se pudo confirmar la operación. Verifica el registro antes de volver a intentarlo.';
    }
    return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
  }
  const url = error.config?.url ?? '';
  const message = [error.response.data?.message].flat().join(' ');
  if (error.response.status === 409) {
    if (url.startsWith('/clients')) return 'Ya existe un cliente con ese RUT.';
    if (url.startsWith('/projects'))
      return 'Ese número de folio ya existe. Revisa el tablero o ingresa otro número.';
  }
  if (error.response.status === 404) {
    if (url.startsWith('/files/')) return 'No se encontró el documento o el folio asociado.';
    if (url.startsWith('/clients') || /Client with/i.test(message))
      return 'El cliente ya no existe. Actualiza la lista y selecciona otro.';
    if (url.startsWith('/projects')) return 'No se encontró el folio solicitado.';
  }
  switch (error.response.status) {
    case 400:
      if (/Cannot delete client/i.test(message))
        return 'No puedes eliminar este cliente porque tiene proyectos asociados.';
      if (/Cannot delete project/i.test(message))
        return 'No puedes eliminar este folio porque tiene facturas u otros registros asociados.';
      if (/active invoices/i.test(message))
        return 'Hay facturas activas. Conserva el cliente y la modalidad de pago originales.';
      if (/total_net/i.test(message))
        return 'Revisa el total neto y la suma del costo, los gastos generales y la utilidad.';
      if (/details|detail item/i.test(message))
        return 'Revisa las partidas, sus cantidades, precios y números de ítem.';
      if (/rut/i.test(message)) return 'El RUT no es válido. Verifica el dígito verificador.';
      if (/email/i.test(message)) return 'Revisa el formato del correo electrónico.';
      if (url.startsWith('/files/'))
        return 'El servidor rechazó el archivo. Verifica que sea un PDF, JPG, PNG o WEBP válido.';
      return 'Revisa los datos ingresados e inténtalo de nuevo.';
    case 413:
      return 'El archivo supera el límite de 10 MB.';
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
