# Pruebas de aceptación · Sede B

## Evidencia de esta etapa

En el checkout local se ejecutaron **54 pruebas, todas aprobadas**, en `registration.test.ts`, `virtual-enrollment-database.test.ts` e `institution-registration-levels-database.test.ts`. El segundo archivo aplica las migraciones a PGlite en memoria. Esta línea base cubre importación, duplicados, portal, vigencia, cupos, permisos y cobro actuales. El tercer archivo verifica la configuración institucional de niveles, un flujo distinto al alta de alumnos. La revisión previa en Chromium aislado cubrió el desbordamiento y el cambio de sesión con servicios simulados. Los casos V2 siguientes quedan **sin ejecutar** hasta que existan los componentes y las operaciones propuestas. [Pruebas de inscripción actuales](../../tests/virtual-enrollment-database.test.ts)

```sh
node node_modules/vitest/vitest.mjs run tests/registration.test.ts tests/virtual-enrollment-database.test.ts tests/institution-registration-levels-database.test.ts
```

El spec `tests/enrollment.e2e.spec.ts` incluye el flujo de ficha familiar anterior. Añadir cobertura explícita para `/matricula/:token` al implementar V2. Para bloqueo y concurrencia real usar PostgreSQL local o rama aislada con dos sesiones, además de la cobertura con PGlite. Revisar la app Expo separadamente con la versión actualmente soportada.

## Datos y preparación

- Sede B sintética con campaña 2027 abierta, Primaria 5.º Blanco y 6.º Blanco, dos paralelos equivalentes de mañana con un cupo libre en total, un paralelo de tarde y uno de otro nivel. Crear otra institución ficticia con una campaña y nombres coincidentes. Configurar otra campaña de prueba con cobro permitido y simulación.
- Crear una persona por rol y variante. Dirección B, Secretaría B sin y con cobro, docente delegado B sin y con cobro, docente sin delegación, Dirección de la otra institución, responsable autorizado, cuenta con correo distinto, sesión pendiente de confirmación y visitante. Usar únicamente correos ficticios de pruebas como `padre@example.test`. Si hay correo de prueba, recibirlo en un capturador local.
- Lucía Flores Demo y Mateo Vargas Demo como nuevos. Valentina Ruiz Demo con ficha previa, alergia registrada, seguro y segundo contacto. Nicolás Pérez Demo con padre registrado. Dos expedientes «Gabriel López Demo» con cursos, RUDE y CI distintos. Camila Soto Demo para atención sin correo. Daniel Rojas Demo bajo política de solo padre. Añadir fixtures con plantilla previa y campos opcionales de admisión.
- Fijar el reloj y la zona America/La_Paz para comparar fechas mostradas. Configurar demoras y errores deterministas de red en navegador. Desacoplar pagos, mensajería y webhooks reales. Restablecer los datos sintéticos entre pruebas y guardar trazas, capturas y revisiones sin PII ni URLs de invitación reales.

## Flujos y regresión

| ID | Acción con el rol correspondiente | Resultado esperado |
| --- | --- | --- |
| F01 | Secretaría busca a Lucía, prepara alta presencial y completa la revisión final. | Una ficha, un expediente nuevo y una constancia tras confirmar. Los datos aparecen una sola vez en la captura. |
| F02 | Secretaría prepara alta de Mateo y emite con un correo autorizado. La familia abre el enlace, verifica y envía. | QR disponible desde la preparación. Antes de verificar, solo marca pública. La confirmación sigue las reglas de la campaña. |
| F03 | Reinscribir a Valentina y cambiar solo su teléfono de contacto. | Mismo ID de estudiante y mismo historial académico y financiero. Alergia, seguro, contactos restantes y respuestas de admisión conservados. |
| F04 | Secretaría emite para Nicolás desde su expediente y la familia revisa y envía. | Se reutilizan solicitud, responsable y expediente. El activo en su aula no consume otra plaza. |
| F05 | Preparar ficha para Daniel con política padre; repetir con madre y ambos. | El servidor exige los datos de la política y del responsable explícito. Bajo política padre no solicita madre. |
| F06 | Camila no tiene correo. Guardar, intentar continuar antes de aprobar, autorizar en Dirección y enviar presencialmente. | El borrador exige autorización y queda auditado al aprobar. Sin dirección inventada, QR, cuenta ni vínculo familiar nuevo. Probar institución con excepción deshabilitada y cambio de responsable tras aprobar. |
| F07 | Buscar a los Gabriel por nombre, RUDE y CI. Probar identificadores contradictorios y una coincidencia de otra institución. | Elegir ante homónimos, preservar ceros y verificar coincidencias de documentos sin vincular automáticamente por nombre. Conflicto obliga a revisión. |
| F08 | Abrir a un alumno inscrito, pendiente de pago, cancelado o con promoción sin registrar. | Mostrar la acción de su estado. No preparar un duplicado, confirmar un cancelado ni mover un aula por inferencia. |
| F09 | Dejar un dato opcional omitido y luego eliminar otro de manera explícita. Cambiar entre plantilla anterior y actual. | Conservación del omitido, retiro permitido del explícito y preservación de respuestas históricas. Los obligatorios quedan protegidos. |
| F10 | Editar con dos sesiones y modificar el expediente desde otro flujo mientras la ficha está abierta. | Conflicto de revisión o de expediente, recarga y revisión explícita. Sin sobrescritura silenciosa. |
| F11 | Doble clic en preparar, guardar y enviar. Repetir tras simular pérdida de la respuesta y cambiar datos conservando la clave. | Un efecto para la misma operación. Clave con datos distintos rechazada. El formulario recupera el estado confirmado o pendiente. |
| F12 | Importar CSV con RUDE con ceros y una fila de nombre solo. Preparar la nómina del aula. | Se mantienen importación, revisión de duplicados, preparación masiva y enlaces individuales. |

## Roles, privacidad y permisos

| ID | Comprobación | Resultado esperado |
| --- | --- | --- |
| P01 | Dirección A y B buscan con identificadores sintéticos conocidos de la otra institución. Alterar campaña y aula suministradas. | Solo resultados propios, sin revelar si existe un registro ajeno, sin mutación. |
| P02 | Comparar Dirección, Secretaría, docentes con y sin delegación, y modo propietario acotado. Revocar autorización durante una sesión. | Los permisos vigentes se aplican por campaña y colegio. La auditoría distingue actor real y efectivo. |
| P03 | Revisar grants y RLS para SELECT, INSERT, UPDATE y DELETE con sesiones anónimas, de familia y de personal. | Sin acceso directo no autorizado a tablas privadas. Las operaciones permitidas ejecutan el control de ámbito. Verificar `USING` y `WITH CHECK` según corresponda y que no se agreguen lecturas sensibles mediante vistas o suscripciones. |
| P04 | Autorizar un QR, ingresar como visitante, con correo distinto y con correo aún no confirmado. | Solo marca pública. El mismo enlace con correo correcto confirmado entrega exclusivamente su ficha. |
| P05 | Intentar corregir CI o correo oficial con familia y docente. Repetir con Dirección y ver la auditoría. | Rechazo de la corrección no autorizada. Si se cambia correo oficial, revocar enlace previo y sincronizar los vínculos correctos. |
| P06 | Cerrar sesión con ficha visible y demorar la nueva respuesta. | La ficha desaparece al cambiar la sesión. |
| P07 | Cambiar de una cuenta autorizada a otra, cambiar enlace con una petición pendiente y completar las respuestas fuera de orden. | Ninguna respuesta antigua vuelve a mostrar una ficha de otra sesión o enlace. |
| P08 | Usar botón atrás tras cerrar sesión, restaurar vista suspendida y vencer un enlace con ficha abierta. | Exigir verificación actual antes de volver a representar la ficha. El servidor rechaza guardar con enlace vencido o sesión incorrecta. |
| P09 | Regenerar invitación y repetir el envío original con la misma clave tras perder la respuesta. | Solo la invitación más reciente funciona. Un reintento idéntico no revoca otra invitación y, si no hay URL recuperable, ofrece reemplazo explícito. |

## Cupo y cobro

| ID | Comprobación | Resultado esperado |
| --- | --- | --- |
| C01 | Dos operadores preparan simultáneamente el último cupo, con alumnos ficticios distintos. | Una sola reserva nueva. El otro recibe `NO_CAPACITY`. |
| C02 | Vence la reserva mientras el enlace sigue válido. Renovar enlace y probar con cupo en otro paralelo compatible y luego sin cupo. | El enlace no extiende la reserva. Exige revisión de destino nuevo o conserva borrador si no hay plazas. |
| C03 | Repetir alta con paralelo incompatible y reinscripción con traslado pendiente. | Conserva reglas de grado, grupo, turno y destino académico. |
| C04 | Enviar en educación regular y en campaña con pago simulado permitido. | Regular sin cobro adicional obligatorio. La campaña con cobro queda pendiente hasta verificación. El pago confirmado deja un solo cargo y un solo recibo al repetir. |
| C05 | Registrar efectivo con y sin permiso. Con una asignación QR activa, comprobar el comportamiento de caja y conciliación. | Solo quien puede cobrar confirma efectivo recibido. Se preserva la exclusión con QR activo y la confirmación bancaria. |
| C06 | Confirmar una ficha V1 en la nueva versión, completar pago de una V2 iniciada y cerrar luego la entrada a nuevas V2. | Las solicitudes abiertas siguen siendo accesibles de forma autorizada. Se preservan enlaces, pagos, constancias y revisiones. |

## Interfaz web y app nativa

- **U01.** Navegar los cuatro recorridos a 320, 390, 440, 768, 1024 y 1440 px. A 440 px, todo contenido y las acciones principales deben caber sin desplazamiento horizontal de la página. Validar nombres y correos extensos, botones táctiles de al menos 44 px, foco y teclado. Usar tarjetas donde la tabla oculte acciones.
- **U02.** Copiar enlace y descargar PDF desde iPhone móvil y escritorio. Verificar expiración de enlace separada de la reserva, estado de búsqueda, error recuperable, estado sin resultados y retorno al expediente tras confirmar.
- **U03.** En la app Expo soportada, revisar inicios desde ficha del alumno, enlaces familiares y lectura de estado y constancia. Validar el paso por navegador cuando el enlace sea web y verificar que el nuevo contrato preserve las rutas y operaciones que use el cliente nativo.

Por cada ejecución registrar rol, institución, versión, entorno, resultado y evidencia. Usar los estados pasó, falló, intermitente, bloqueado o no ejecutado. Las pruebas automatizadas nuevas se reservan para la implementación de cada contrato.
