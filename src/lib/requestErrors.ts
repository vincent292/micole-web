export function isConnectionError(error: { message?: string; name?: string }) {
  return error.name === "AuthRetryableFetchError" || /failed to fetch|fetch failed|network request failed|networkerror|load failed|unknownhostexception|unable to resolve host|econnrefused|enotfound|econnreset|etimedout/i.test(error.message || "");
}
function friendlyTechnicalMessage(error: { message?: string; code?: string }) {
  const code = error.code || "";
  const raw = error.message || "";
  if (code === "23505" || /duplicate key value/i.test(raw))
    return "Este registro ya existe. Revisa los datos e inténtalo de nuevo.";
  if (code === "23503" || /violates foreign key constraint/i.test(raw))
    return "No se pudo completar porque está vinculado a otros registros.";
  if (code === "42501" || /permission denied|row-level security/i.test(raw))
    return "No tienes permisos para realizar esta acción en esta institución.";
  if (code === "PGRST116")
    return "No encontramos el registro solicitado. Actualiza la pantalla e inténtalo nuevamente.";
  if (/jwt expired|invalid jwt|session_not_found/i.test(raw))
    return "Tu sesión venció. Vuelve a iniciar sesión para continuar.";
  return raw || "No pudimos completar la solicitud.";
}
export function requestError(error: { message?: string; code?: string; name?: string }) {
  const message = isConnectionError(error)
    ? "No pudimos conectar. Revisa tu conexión y vuelve a intentarlo."
    : friendlyTechnicalMessage(error);
  return Object.assign(new Error(message), { code: error.code });
}
