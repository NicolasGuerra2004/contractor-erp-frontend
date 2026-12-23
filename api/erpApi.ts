/// <reference types="vite/client" />

import axios, { CanceledError, isAxiosError } from 'axios';

import { clientVersion, requireUpdate } from './clientVersion.ts';

export const TOKEN_KEY = 'erp_token';

export const erpApi = axios.create({
  baseURL: import.meta.env?.VITE_API_URL || 'http://localhost:3000/api/v1',
  timeout: 15000,
});

// Mutations, downloads and login do not receive a TanStack Query signal.
let sessionRequests = new AbortController();

export function cancelSessionRequests() {
  sessionRequests.abort();
  sessionRequests = new AbortController();
}

erpApi.interceptors.request.use((config) => {
  config.headers.set('X-ERP-Client-Version', clientVersion);
  config.signal ??= sessionRequests.signal;
  const token = localStorage.getItem(TOKEN_KEY);
  if (token && config.url !== '/auth/login') {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// The token may change before the storage event reaches this tab.
erpApi.interceptors.response.use(
  (response) => {
    const authorization = response.config.headers.Authorization;
    if (authorization && authorization !== `Bearer ${localStorage.getItem(TOKEN_KEY)}`)
      throw new CanceledError('La sesión cambió.');
    return response;
  },
  (error: unknown) => {
    if (
      isAxiosError(error) &&
      error.response?.status === 426 &&
      error.response.data?.code === 'CLIENT_UPDATE_REQUIRED'
    )
      requireUpdate(error.response.data.minimum);
    return Promise.reject(error);
  },
);

function incorrectPassword(error: unknown) {
  return (
    isAxiosError(error) &&
    error.config?.url === '/auth/change-password' &&
    error.response?.data?.message === 'Current password is incorrect'
  );
}

export function onSessionExpired(handleExpiry: (message: string) => void) {
  const id = erpApi.interceptors.response.use(undefined, (error: unknown) => {
    if (isAxiosError(error) && error.response?.status === 401 && !incorrectPassword(error)) {
      const token = localStorage.getItem(TOKEN_KEY);
      // A late response from a previous session must not close the current one.
      if (token && error.config?.headers.Authorization === `Bearer ${token}`) {
        handleExpiry(getApiErrorMessage(error));
      }
    }
    return Promise.reject(error);
  });
  return () => erpApi.interceptors.response.eject(id);
}

export function isVersionConflict(error: unknown) {
  return (
    isAxiosError(error) &&
    error.response?.status === 409 &&
    error.response.data?.code === 'VERSION_CONFLICT'
  );
}

export class RecordChangedError extends Error {}
export class RecoveryError extends Error {}
export class CreationConfirmed extends RecoveryError {}

export function getApiErrorMessage(error: unknown): string {
  if (error instanceof RecoveryError || error instanceof RecordChangedError) return error.message;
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
  if (error.response.status === 426) return 'Actualiza Contractor ERP para continuar.';
  const url = error.config?.url ?? '';
  if (
    [
      'BELOW_INVOICED',
      'COMMERCIAL_TERMS_ACTIVE',
      'COMMERCIAL_PENDING',
      'CLOSURE_BUDGET_CHANGE',
      'IDEMPOTENCY_CONFLICT',
      'RECORD_DELETED',
    ].includes(error.response.data?.code)
  )
    return error.response.data.message;
  if (
    url.endsWith('/commercial-decisions') &&
    error.response.status === 409 &&
    !isVersionConflict(error)
  )
    return 'No se pudo actualizar el acuerdo. Revisa el estado, el precio y las facturas del folio.';
  const message = [error.response.data?.message].flat().join(' ');
  if (error.response.status === 409) {
    if (url.startsWith('/files/orders/'))
      return 'Esa orden ya está registrada en el folio. Revisa la lista antes de volver a adjuntar.';
    if (isVersionConflict(error))
      return 'El registro cambió en otra sesión. Recarga y revisa los datos actuales antes de volver a confirmar.';
    if (url.startsWith('/debts'))
      return 'Ya existe una cuenta con el mismo tipo, período, proveedor y cuenta. Revisa esos campos o edita el registro existente.';
    if (url.startsWith('/materials'))
      return 'Ya existe una compra con ese RUT, tipo de documento y número.';
    if (url.startsWith('/invoices')) {
      if (/eligible for deletion/i.test(message))
        return 'La factura cambió y ya no se puede eliminar. Actualiza la ficha.';
      if (/Active invoice for installment/i.test(message))
        return 'Ya hay una factura activa para esa cuota del proyecto.';
      return 'Ya existe ese número SII.';
    }
    if (url.startsWith('/clients')) return 'Ya existe un cliente con ese RUT.';
    if (url.startsWith('/projects'))
      return 'Ese número de folio ya existe. Revisa el tablero o ingresa otro número.';
  }
  if (error.response.status === 404) {
    if (url.startsWith('/retired-documents'))
      return 'No se encontró el archivo en el almacenamiento. El registro sigue sin cambios.';
    if (url.startsWith('/debts'))
      return 'Esta cuenta ya no existe. Cierra el diálogo y revisa el listado actualizado.';
    if (url.startsWith('/files/'))
      return 'El adjunto ya no está disponible en esta ruta o el registro dejó de existir.';
    if (/Project with/i.test(message))
      return 'No se encontró el proyecto. Verifica el folio seleccionado.';
    if (url.startsWith('/materials'))
      return 'No se encontró el documento de compra. Actualiza la ficha.';
    if (url.startsWith('/invoices')) return 'No se encontró la factura. Actualiza el listado.';
    if (url.startsWith('/clients') || /Client with/i.test(message))
      return 'El cliente ya no existe. Actualiza la lista y selecciona otro.';
    if (url.startsWith('/projects')) return 'No se encontró el folio solicitado.';
  }
  switch (error.response.status) {
    case 503:
      if (/Document storage unavailable/i.test(message))
        return 'No se pudo comprobar el almacenamiento de documentos. Inténtalo de nuevo más tarde.';
      return 'El servicio no está disponible. Inténtalo de nuevo más tarde.';
    case 400:
      switch (error.response.data?.code) {
        case 'INVALID_ORDER':
        case 'ORDER_REQUIRED':
          return message;
        case 'NO_ISSUED_INVOICE':
          return 'Emite una factura con número SII antes de cerrar.';
        case 'UNPAID_INVOICE':
          return 'Hay facturas sin cobrar. Registra cada pago antes de cerrar.';
        case 'INVOICE_PDF':
          return 'Falta un PDF de factura. Adjunta el documento en la ficha y vuelve a intentar el cierre.';
        case 'OUTSIDE_TOLERANCE':
          return 'La diferencia supera $1.000. Revisa el presupuesto y las facturas pagadas.';
      }
      if (/expected_version/.test(message))
        return 'Falta una versión válida del registro. Recarga la ficha.';
      if (/additional project/i.test(message))
        return 'Revisa los adicionales del folio. Deben conservar el mismo cliente y número base y vincularse al original.';
      if (/adjustment|billing difference/i.test(message))
        return 'Revisa la diferencia actual y confirma el importe exacto con un motivo de hasta 500 caracteres.';
      if (
        /work_completed_confirmation|work completion|work is finished|complete the work/i.test(
          message,
        )
      )
        return 'Marca el trabajo como completado y confirma su ejecución al cerrar como pagado.';
      if (/reopen the paid/i.test(message))
        return 'Reabre el folio antes de cambiar su saldo aceptado.';
      if (/status must/.test(message)) return 'Selecciona un estado válido.';
      if (/should not exist/.test(message))
        return 'La solicitud incluye campos que el servidor no admite. Recarga la aplicación y revisa su versión.';
      if (/Historical installment/i.test(message))
        return 'Se debe conservar la tercera cuota histórica de este folio.';
      if (/payment[ _]plan/i.test(message))
        return 'Revisa los importes y fechas del plan. La suma debe coincidir con el presupuesto con IVA.';
      if (/DOWN_PAYMENT/i.test(message))
        return 'El plan de anticipo admite solo un anticipo y un saldo.';
      if (/Reopen paid/i.test(message))
        return 'Cambia el estado del folio a Completado antes de corregir su facturación.';
      if (/Paid project invoice PDF unavailable/i.test(message))
        return 'Falta un PDF de factura en el almacenamiento. Recupera el archivo o vuelve a adjuntarlo antes de cerrar el folio.';
      if (/Paid project/i.test(message))
        return 'Verifica que todas las facturas emitidas tengan PDF, estén pagadas y coincidan con el total con IVA.';
      if (url.startsWith('/debts'))
        return 'Revisa el tipo de servicio, el período, las fechas y el monto de la cuenta.';
      if (/draft invoice/i.test(message))
        return 'Registra el número SII antes de pagar o anular la factura.';
      if (/SINGLE_PAYMENT/i.test(message))
        return 'Los proyectos de pago único solo admiten la cuota 1.';
      if (/Only pending invoices/i.test(message))
        return 'Solo puedes eliminar facturas pendientes sin número SII.';
      if (/cancelled invoice/i.test(message))
        return 'No puedes cambiar el estado, los montos ni el proyecto de una factura anulada.';
      if (/Cannot clear/i.test(message)) return 'No puedes quitar un número SII asignado.';
      if (/credit_note_date cannot/i.test(message))
        return 'La nota de crédito no puede ser anterior a la emisión.';
      if (/credit_note/i.test(message))
        return 'Al anular, indica número y fecha de la nota de crédito.';
      if (/due_date/i.test(message))
        return 'Revisa el vencimiento. Debe ser igual o posterior a la emisión.';
      if (/allocat/i.test(message))
        return 'Revisa los proyectos y sus asignaciones. La suma debe coincidir con el neto de la compra.';
      if (/total_amount/i.test(message))
        return 'El total debe coincidir con la suma del neto y el IVA.';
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
      if (url.startsWith('/projects'))
        return 'No se pudo guardar el folio. Revisa el cliente, el título, la fecha y el estado seleccionado.';
      if (url.startsWith('/invoices'))
        return 'Revisa el número SII, la cuota, las fechas y los importes de la factura.';
      return 'El servidor rechazó los datos. Revisa los campos obligatorios y sus formatos.';
    case 426:
      return 'Actualiza Contractor ERP para continuar.';
    case 413:
      return 'El archivo supera el límite de 10 MiB.';
    case 401:
      if (incorrectPassword(error)) return 'La contraseña actual no es correcta.';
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
