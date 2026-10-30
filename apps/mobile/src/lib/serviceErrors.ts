export class ServiceError extends Error {
  constructor(message: string, public readonly code?: string) {
    super(message);
    this.name = 'ServiceError';
  }
}

export function errorMessage(error: unknown, fallback = 'No se pudo completar la operación. Inténtalo nuevamente.'): string {
  if (error instanceof ServiceError) return error.message;
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String(error.code);
    if (code === '23505') return 'Ya existe un registro con estos datos. Actualiza la vista antes de volver a intentarlo.';
    if (code === '42501') return 'Tu sesión no tiene permiso para realizar esta operación.';
    if (code === 'P0001' && 'message' in error) return String(error.message);
    if (code.startsWith('PGRST')) return 'El servicio de datos no está disponible o necesita actualizar sus migraciones.';
  }
  if (error instanceof Error && /fetch|network|timeout|abort/i.test(error.message)) {
    return 'No se pudo conectar con el servidor. Comprueba tu conexión y que el entorno local esté iniciado.';
  }
  return fallback;
}

export function requireSuccess(error: unknown, message: string): void {
  if (error) throw new ServiceError(errorMessage(error, message));
}
