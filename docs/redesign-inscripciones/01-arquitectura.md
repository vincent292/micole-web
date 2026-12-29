# Arquitectura de Inscripciones · Etapa 1

Propuesta para MiCole web y el backend compartido. La Sede B sirve para la prueba inicial con datos ficticios. La elegibilidad depende de la campaña, el colegio y sus permisos. El diseño se aplica a instituciones actuales y futuras.

## Base verificada en el repositorio

| Pieza | Funcionamiento actual |
| --- | --- |
| [VirtualEnrollment](../../src/features/VirtualEnrollment.tsx#L24) | Filtra solicitudes por nombre o RUDE. El alta abre el editor y el QR se genera desde otro diálogo. Desde un expediente se puede preparar una reinscripción por ID. |
| [RegistrationForm](../../src/components/RegistrationForm.tsx#L15) | Combina datos iniciales y borrador. Envía un formulario completo con revisión de solicitud. Conoce el estado de pago y diferencia el permiso para cobrar. |
| [RegistrationPage](../../src/features/public/RegistrationPage.tsx#L16) | Consulta el contexto con el enlace, usa la sesión de correo y vuelve a consultar al cambiar la sesión. Conserva el contexto anterior durante esa consulta. |
| [registration.ts](../../src/lib/registration.ts#L5), [admission.ts](../../src/lib/admission.ts#L11) y [CareFields](../../src/components/CareFields.tsx#L6) | Proveen los tipos y reglas de captura existentes. Los campos opcionales vacíos se serializan como cadenas vacías y el seguro se convierte en booleano. Admisión incluye campos institucionales, respuestas personalizadas y plantilla. |
| [Alta y guardado](../../supabase/migrations/202611100005_registration_optional_roster.sql#L49) | Aplica permisos, control de revisión, detección de duplicados, reserva por colegio y reutilización del estudiante existente. La precarga de reinscripción omite salud, emergencias y admisión, que después se escriben al enviar. |
| [Disponibilidad general](../../supabase/migrations/202611100004_registration_general_availability.sql#L37) y [permisos académicos](../../supabase/migrations/202611110001_academic_administration.sql#L80) | Campañas por colegio. Dirección y Secretaría habilitada administran según permisos. Un docente necesita delegación de la campaña. Cobrar tiene permiso propio. |
| [Portal, reserva y cobro](../../supabase/migrations/202611090002_virtual_enrollment.sql#L19) | La solicitud tiene un estado administrativo y dos fechas independientes. El enlace familiar se verifica en servidor. Una campaña con pago permitido confirma al verificarse el pago. |

## Recorridos propuestos

| Recorrido | Inicio | Preparación autorizada por el colegio | Resultado |
| --- | --- | --- | --- |
| Nuevo presencial | Búsqueda institucional y alta | Una ficha con identidad, grado y turno, responsable, cuidados y consentimientos. El servidor asigna y devuelve el paralelo antes de la revisión final. | Confirmada, pendiente de pago o borrador si falta información. |
| Nuevo con QR | Búsqueda institucional y alta breve | Identidad mínima y grado/turno. Secretaría verifica el correo del responsable antes de emitir en la ficha recién creada. | Enlace y PDF individual. La familia verificada completa y envía la ficha. |
| Reinscripción presencial | Elegir expediente existente | Mantener el ID. Revisar curso vigente, responsables, salud y admisión precargados. | Guardar solo cambios expresos. Tramitar promoción o traslado por el flujo académico. |
| Reinscripción con QR | Elegir expediente existente | Confirmar responsable y correo autorizado. Emitir desde el resultado o solicitud existente. | La familia verifica su correo y confirma los datos con el mismo expediente. |

En los cuatro recorridos se reutiliza la solicitud de la campaña cuando ya existe. Mostrar acciones según su estado. Una confirmada permite constancia. Una pendiente de pago va al circuito de cobro. Una cancelada requiere revisión institucional y una reapertura controlada si se incorpora más adelante. Un homónimo requiere selección y verificación explícita del expediente. Si la evidencia sigue siendo insuficiente, la ficha queda sin vincular y se deriva a revisión.

## Decisiones de diseño

- Separar búsqueda de expedientes, preparación, edición, invitación y cobro. La búsqueda muestra un resumen mínimo y el estado de la campaña seleccionada. La ficha completa se obtiene al abrir una solicitud con permiso.
- Confirmar sin una segunda captura. El personal puede preparar y editar dentro de la misma vista. La familia está habilitada para enviar tras la verificación del enlace que autorizó el colegio. Mantener la confirmación automática sin cobro cuando la campaña lo permita.
- Mantener `draft`, `payment_pending`, `confirmed` y `cancelled`. Enlace emitido o vencido, reserva vencida y verificación familiar son condiciones derivadas. Preservar la fecha de vencimiento de cada recurso y usar el reloj del servidor.
- Antes de confirmar, validar cupo y destino en servidor. Si venció la reserva, ofrecer revalidación. Si cambia el paralelo, devolverlo para revisión expresa antes de aplicar la confirmación. Si no hay cupo, conservar el borrador y ofrecer revisión de opciones compatibles.
- Preservar identidad, expediente, historial académico y financiero. La revisión del perfil sintetiza los cambios sobre datos vigentes. Una corrección oficial es una operación separada y auditada.
- En familias sin correo, proponer una excepción presencial habilitada por la institución y autorizada por Dirección. Conservar la información requerida por su política familiar y registrar la verificación presencial. Este caso sigue en borrador hasta contar con la autorización. El portal y cualquier vínculo digital siguen sujetos a correo verificado.
- Evaluar compatibilidad con el cliente Expo antes de habilitar V2. Las firmas existentes, los estados y la ruta `/matricula/:token` forman parte de la compatibilidad. La experiencia web responsiva y el cliente nativo se validan por separado.

## Documentos para la implementación

- [Contratos de datos](02-contratos-frontend-backend.md)
- [Seguridad y permisos](03-seguridad-y-permisos.md)
- [Migraciones y compatibilidad](04-plan-de-migraciones.md)
- [Pruebas de aceptación](05-pruebas-de-aceptacion.md)
- [Integración con Antigravity](06-instrucciones-antigravity.md)
