# Seguridad, permisos y protección del expediente

## Matriz propuesta de autorización

Toda acción de personal exige pertenencia o delegación vigente en el colegio de la campaña. Las pruebas en modo propietario deben distinguir al operador real, la identidad efectiva y la institución activa.

| Acción | Dirección | Secretaría habilitada | Docente delegado | Familia con enlace y correo verificado | Visitante o cuenta incorrecta |
| --- | --- | --- | --- | --- | --- |
| Buscar expedientes y preparar solicitud | Sí | Sí | Solo en campaña delegada y dentro de su alcance autorizado | No | No |
| Abrir o guardar la ficha | Sí | Sí | Solo si su permiso cubre la solicitud y sus campos | Solo su ficha y sus campos editables | No |
| Leer salud y emergencias | Si corresponde a la gestión autorizada | Si corresponde a la gestión autorizada | Solo con alcance institucional explícito para datos sensibles | Solo en la ficha autorizada | No |
| Autorizar contacto y emitir o reemplazar QR | Sí | Sí | Según delegación de inscripción de la campaña | No | No |
| Corregir identidad oficial o sustituir correo oficial existente | Sí | Con permiso específico y revisión | No | No | No |
| Aprobar inscripción presencial sin correo | Si la institución habilita esta excepción | Puede preparar y completar después de la aprobación | No | No | No |
| Registrar efectivo recibido | Según permiso de cobro vigente | Solo con permiso de cobro | Solo con delegación de cobro vigente | No | No |
| Ver marca pública en un enlace vigente | Sí | Sí | Sí | Sí | Sí, sin ficha |

Mantener la confirmación familiar autorizada por el colegio como parte del flujo existente. Distinguir el nuevo selector de responsable para una invitación de una modificación de un correo oficial ya registrado. La política familiar de la institución decide qué responsables se requieren. La excepción sin correo afecta solo la validación de correo del responsable presencial que se verificó. Los demás requisitos, incluido el contacto telefónico, siguen aplicándose. El alcance de lectura y corrección indicado en la matriz es una propuesta. Las delegaciones actuales se contrastarán al implementar los permisos de V2.

## Controles del servidor y la interfaz

- Comprobar en la base colegio activo, vínculo con la campaña, rol efectivo, estado de la ficha y relación entre todos los IDs de aula, estudiante y solicitud. Tratar los IDs del navegador como referencias a validar.
- Preferir consultas y funciones con permisos del invocador. Para operaciones que necesiten entrar al esquema privado, usar funciones internas con permisos mínimos, `search_path` fijo, referencias calificadas, autorización explícita y permisos `EXECUTE` precisos. Revocar ejecución por defecto y verificar grants y RLS mediante identidades separadas. El contexto público de verificación es el único acceso anónimo que requiere el portal de inscripción.
- Búsqueda autenticada con proyección mínima, paginación y límites por consulta. No exponer identificadores completos en listados ni aceptar coincidencias por nombre como autorización para vincular. Evitar historial clínico, contactos y notas en la búsqueda. No registrar términos que incluyan CI o RUDE en telemetría.
- El servidor verifica enlace vigente, correo confirmado y correspondencia con el responsable autorizado antes de entregar datos. También vuelve a comprobarlos al guardar, enviar o consultar pago. El cliente descarta contexto, formulario y respuestas pendientes al cambiar de enlace o identidad de sesión. Mientras verifica el nuevo contexto, renderiza una vista neutra. Al cerrar sesión, navegar atrás, restaurar una pestaña o vencer el enlace, la ficha vuelve a comprobar autorización antes de mostrarse. Asociar cada respuesta a la generación de sesión y enlace que la solicitó.
- Mantener ficha y enlace en memoria de la vista autorizada. Evitar persistencia en almacenamiento del navegador o caché compartida. Revisar cabeceras de caché, política de referente, analítica, trazas de errores y accesos a la ruta para que no incluyan URL de invitación, datos de menores ni información clínica. QR, copia y PDF son acciones explícitas del personal.
- Registrar actor real y efectivo, colegio, solicitud, operación, motivo, hora, revisión y campos modificados. Para correcciones sensibles, conservar evidencia mínima de la transición con acceso restringido y la retención institucional. Los logs de diagnóstico y la interfaz de auditoría general solo reciben metadatos. La excepción sin correo registra quién verificó al responsable, quién autorizó y el método de verificación. No requiere guardar copias de documentos.
- Aprobar sin correo carece de efectos sobre cuentas familiares, permisos de recogida y acceso digital. Datos de correo ya existentes y vínculos verificados se tratan por el flujo de corrección autorizado. Revisar [la sincronización de responsables](../../supabase/migrations/202610140002_family_enrollment.sql#L22) antes de aplicar cambios, ya que puede revocar o conceder acceso, pago y autorización de recogida.
- Si cambia el correo oficial, revocar la invitación anterior y actualizar los vínculos según las reglas vigentes dentro de una transacción. Exigir otra verificación cuando se emita el nuevo enlace. La edición ordinaria de nombre o teléfono del adulto carece de autorización para sustituir ese contacto digital.

## Hallazgos y criterio de cierre

| Severidad | Evidencia verificada y alcance | Corrección y verificación futura |
| --- | --- | --- |
| Alta · privacidad de sesión | En la [vista familiar](../../src/features/public/RegistrationPage.tsx#L16), el contexto anterior se conserva hasta que termina la nueva consulta. La revisión anterior lo reprodujo en navegador con la sesión y la latencia simuladas. La [autorización del servidor](../../supabase/migrations/202611100004_registration_general_availability.sql#L51) exige el correo permitido. El hallazgo se limita al contenido ya cargado. | Ocultar en el cambio de identidad/enlace, ignorar respuestas antiguas y comprobar navegación atrás y sesión revocada. Casos P06–P08 en el plan de aceptación. |
| Alta · integridad del expediente | La [preparación](../../supabase/migrations/202611100005_registration_optional_roster.sql#L58) recupera identidad y padres. El [guardado](../../supabase/migrations/202611100005_registration_optional_roster.sql#L142) escribe datos de cuidados y admisión. Si un campo opcional tenía valor y se envía vacío, existe riesgo de sobrescritura. | Precarga segura, parches acotados y control de concurrencia sobre el expediente. Casos F03, F09 y F10. |
| Alta · acceso al trámite | La [solicitud](../../supabase/migrations/202611090002_virtual_enrollment.sql#L23) toma `mother` como responsable por defecto. El [formulario y el servidor](../../supabase/migrations/202611100005_registration_optional_roster.sql#L119) exigen datos del responsable además de la política institucional. La revisión anterior reprodujo que una política de solo padre seguía pidiendo datos de la madre. El correo se exige presencialmente. | Selección explícita y excepción presencial aprobada, con pruebas para políticas madre, padre y ambos. Casos F05 y F06. |
| Alta · permisos del nuevo contrato | Ampliar la búsqueda y la precarga creará superficies de lectura nuevas. Riesgo de diseño, pendiente de validación tras implementar. | Probar ámbito por colegio, grants, RLS y campos sensibles usando sesiones sintéticas separadas. Casos P01–P05. |

La revisión actual usó código local y pruebas sintéticas. No atribuye estos hallazgos a una versión desplegada específica.
