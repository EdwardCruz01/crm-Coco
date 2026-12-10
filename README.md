# COCO Inmobiliaria CRM

Actualización 18/11/2026: prospectos editables y PDF sobre la base COCO, selección de mensajes o prospecto desde WhatsApp, y nueva interfaz facial/DNI. Ver `PROSPECTOS-Y-VERIFICACION.md` para funcionamiento y límites de verificación.

Actualización 02/12/2026: mensajes guardados con imágenes, biblioteca de imágenes, documentos personales privados, imágenes de proyectos, baja y reactivación con historial, proformas rápida y vacía con RUC 15610799202, y avisos de visitas próximas. La migración `20261202000100_media.sql` ya se aplicó al proyecto Supabase vinculado.

Actualización 10/12/2026: corregida la carga de imagen referencial del proyecto. Los PDF reservan espacio para nota legal, firma y huella; el número del titular aparece sin prefijo al pie. Las cuotas fraccionadas se mantienen cuando la compra no es financiada. El inicio muestra una nota privada por usuario, respaldada por `personal_notes` con RLS. La migración `20261210000100_personal_notes.sql` ya se aplicó en Supabase.

Presentaciones de proyectos: al guardar se genera un enlace único `proyecto.html?t=…`, independiente del acceso al CRM y de la web de la constructora. Cada proyecto admite portada, descripción, cuatro fotos adicionales y dos panoramas 360 equirectangulares 2:1. El formulario muestra vistas previas y permite quitar imágenes anteriores. Pannellum se aloja con la aplicación y carga el visor solo cuando el visitante elige una vista. Las fotos se optimizan en el navegador antes de subirlas. La migración `20261210000200_project_presentations.sql` y la función `project-presentation` ya se aplicaron al proyecto Supabase vinculado.

Seguridad de asesores (10/12/2026): el administrador asigna clientes y gestiona claves, pausas y eliminación de acceso desde Equipo. Un asesor solo consulta clientes asignados o registrados por él, junto a sus visitas, seguimientos y documentos; RLS aplica la misma regla en Supabase. El autor original se guarda en `createdBy` y no cambia al reasignar. Pausar o eliminar acceso bloquea Auth y desactiva el rol, pero conserva la identidad bloqueada para no borrar notas, archivos, clientes e historial. Una cuenta eliminada no puede reactivarse desde la interfaz ni reutilizar su correo sin una intervención administrativa en Supabase. Verificación aparece en gris y muestra «Próximamente». Las migraciones `20261210000300_advisor_access.sql` y `20261210000400_client_access_guard.sql` y la función `manage-advisor` están aplicadas.

Aplicación principal adaptada en esta raíz a HTML, CSS y JavaScript ES Modules. Sin React, JSX, TypeScript ni TanStack en la aplicación activa.

## Iniciar

Con Node.js 22: `npm install`, `npm run build`, `npm run dev`. Abrir http://127.0.0.1:5173. No abrir index.html por doble clic: los módulos necesitan un servidor HTTP.

La aplicación está configurada con la URL y clave publicable del proyecto Supabase. El acceso real utiliza correo y contraseña; las cuentas y roles se administran en el servidor. No se incluyen contraseñas ni claves privadas en el repositorio.

Para una demostración independiente: `npm run demo` y abrir http://127.0.0.1:5174. Usar `admin` / `1234` o `asesor` / `1234`. Este servidor solo escucha en la computadora local y sustituye la configuración de la API en memoria; trabaja con datos ficticios y nunca escribe en Supabase. La compilación de producción no habilita esos accesos.

## Estructura

- `index.html`, `css/app.css`: entrada y diseño responsive.
- `js/app.js`: pantallas, navegación y eventos DOM.
- `js/store.js`: reglas de negocio portadas del CRM original.
- `js/backend.js`: Supabase Auth, perfiles, carga paginada y persistencia por lotes.
- `js/media.js`: carga y acceso temporal a imágenes y documentos en un bucket privado.
- `js/project-media.js`, `proyecto.html` y `js/public-project.js`: optimización, vista previa y presentación compartida de proyectos.
- `js/config.js`: URL y clave publicable de Supabase.
- `css/polish.css`: apariencia naranja, emojis accesibles, tarjetas y acceso de bienvenida.
- `supabase/setup`: esquema sin datos demo, RLS, almacenamiento privado e integridad.
- `supabase/functions`: alta y gestión de acceso de asesores, presentación de proyectos y límite de integración DNI, ejecutados en servidor.
- `supabase/migrations`: cambios SQL versionados para aplicar desde la CLI.
- `tests`: pruebas de negocio, autorización y recuperación ante fallo.
- `dist`: resultado estático para publicar; no incluye archivos privados ni respaldos.
- `backup/original-react.zip` y `backup/legacy`: original recuperable, excluido del arranque y del despliegue.

## Funciones

Dashboard e indicadores; clientes con filtros guardados, archivado, historial, compatibilidad y propuestas; embudo Kanban y tabla; agenda mensual/semanal y estados; seguimientos agrupados y plantillas WhatsApp; proyectos; ocho reportes CSV/Excel; equipo; perfil y contraseñas administradas. Verificación está bloqueada hasta su lanzamiento. Se conservan colores cálidos, tipografías Manrope/Fraunces, barra lateral oscura y tarjetas del diseño original. Los componentes se reconstruyeron con controles HTML nativos.

Ejecutar `npm test` y `npm run build` para verificar. La compilación rechaza claves privadas en la configuración pública. Ver `CONEXION-SUPABASE.md` para migraciones y `VALIDACION-SUPABASE.md` para las pruebas remotas realizadas.

Para alojamiento estático usar únicamente `dist/`. `vercel.json` configura esa carpeta como salida; subir el código a GitHub no publica por sí mismo una web. Antes del lanzamiento, establecer el dominio HTTPS real en las redirecciones de Supabase Auth.

Los enlaces de presentación son privados por posesión: cualquier persona con la URL puede abrirlos sin iniciar sesión. Desde la tarjeta del proyecto se puede desactivar o renovar el enlace; al renovar, la URL anterior deja de funcionar. Las imágenes permanecen en un bucket privado y la función pública entrega URLs firmadas durante una hora. Una URL firmada emitida antes de desactivar el enlace conserva su vigencia hasta expirar. Para compartir con otras personas, el CRM debe estar publicado en un dominio accesible: un enlace `localhost` solo funciona en el equipo local. No se publica información de clientes, precios ni datos internos del CRM en la presentación.

Los avisos de visita aparecen 30 minutos antes en el CRM abierto; las notificaciones del sistema requieren permiso y un navegador compatible. Para avisar con el navegador cerrado se necesitaría un servicio de envío push adicional. En WhatsApp, el archivo se comparte directamente cuando el dispositivo admite Web Share; en otros equipos se descarga para adjuntarlo manualmente.

Límites heredados: DNI sin proveedor y última escritura prevalece al editar simultáneamente el mismo registro. La exportación Excel es HTML `.xls`, como en el original. No se mantienen los proveedores propietarios de acceso de Lovable: se utiliza Supabase Auth. Supabase Auth permite que un usuario autenticado intente cambiar su propia clave mediante la API pública, fuera de la interfaz del CRM; ocultar la opción al asesor no equivale a prohibir esa operación a nivel del proveedor. La gestión de otras cuentas sí requiere el rol administrador en la función de servidor.
