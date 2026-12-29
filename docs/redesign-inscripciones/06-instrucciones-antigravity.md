# Entrega para Antigravity y Stitch

Usa el diseño de Stitch y los [contratos propuestos](02-contratos-frontend-backend.md) para construir el flujo visual de Inscripciones en MiCole. El piloto usa datos ficticios en Sede B. Respeta los colores de cada institución y reutiliza sus componentes compartidos.

## Primera entrega visual

1. Diseña el panel de Secretaría con campaña activa, buscador, alta y solicitudes. Distingue la búsqueda del expediente institucional de los filtros de solicitudes de la campaña. Al buscar, muestra curso y documento enmascarado. Entrega vistas para sin resultados, homónimos y alumno con solicitud existente.
2. Desde el resultado, ofrece «Reinscribir presencialmente» y «Generar QR familiar» cuando el estado lo permita. Si está confirmada, muestra «Ver constancia». Si está pendiente de pago, muestra «Ver pago». Conserva importación y preparación masiva dentro de acciones secundarias en el mismo módulo.
3. Diseña un formulario presencial único. Organiza identidad, destino, responsables, cuidados y admisión en secciones. Usa `requiredFields` y `editableFields` para diferenciar pendientes y datos protegidos. Prototipa los estados de borrador, excepción sin correo, conflicto de edición y cupo agotado.
4. Para el QR nuevo, pide identidad mínima, grado/turno y datos del responsable autorizado. En reinscripción, precarga el expediente y el contacto disponible. Tras emitir, muestra copiar, PDF y fechas independientes. Si el enlace ya se emitió y no hay URL en la respuesta, ofrece reemplazarlo con confirmación.
5. En el portal familiar, empieza en verificación y muestra solo marca pública. Añade vistas de verificación en curso, enlace vencido, cuenta distinta y ficha autorizada. Cuando cambia la identidad o el enlace, retira la ficha inmediatamente. Prueba el caso de una respuesta atrasada antes de renderizar la ficha autorizada nueva.

## Contrato de trabajo

| Antigravity | Codex |
| --- | --- |
| Jerarquía visual, accesibilidad, diseño adaptable, componentes y transiciones. Estado local de formulario y adaptador con fixtures. | Permisos, proyecciones, validación, modelo de datos, migraciones y RPC. |
| Representar estados y errores con los códigos del [contrato](02-contratos-frontend-backend.md). Conservar clave del intento, revisión y destino revisado para envío. | Entregar payloads y respuestas verificadas, adapter de integración real acordado con Antigravity y pruebas de contrato. |
| Exportar desde Stitch escritorio 1440 px y móvil 440 px. Acompañar estados de pantalla con representación de nombres largos, áreas táctiles y foco. | Validar permisos, planes y cupos, integridad de expediente, tokens y compatibilidad web/Expo. |

Durante la Etapa 1, usar simulaciones aisladas para `registration_search_v2`, `registration_prepare_v2`, los dos contextos, guardado e invitación. La demostración mínima recorre los cuatro casos con datos ficticios. El campo de enlace puede ser una representación de prototipo sin destino real. La interfaz de verificación pública carece de acceso a los datos que usan las pantallas de Secretaría. Representar errores de red, aprobación sin correo y revisión de destino sin llamar a Supabase.

## Criterios visuales de entrega

- A 440 px, encontrar y elegir a un estudiante, completar o generar QR sin desplazamiento horizontal. Mantener texto legible, botones separados, orden de foco y etiqueta de cada campo. Validar también 320, 390, 768, 1024 y 1440 px.
- En homónimos, usar dos «Gabriel López Demo» con cursos y documentos enmascarados distintos. Prototipar confirmación de selección y revisión por Dirección.
- Para Camila Soto Demo sin correo, mostrar guardar borrador, verificación presencial y estado de autorización. El QR requiere un correo autorizado.
- Cuando vence la reserva, mostrar una acción para revisar cupo y aceptar el nuevo paralelo si cambia. Un enlace vigente no sustituye la confirmación de cupo.
- Compartir el enlace o exportación de Stitch, capturas de los recorridos principales y una tabla de estados con los campos del adaptador que requiere cada pantalla. Anotar cualquier discrepancia con el contrato para resolverla juntos antes de conectar Supabase.

Usa como criterios comunes el [plan de aceptación](05-pruebas-de-aceptacion.md) y la [matriz de permisos](03-seguridad-y-permisos.md). La revisión visual permite avanzar con componentes sin acoplar el prototipo a nombres propuestos de RPC fuera del adaptador.
