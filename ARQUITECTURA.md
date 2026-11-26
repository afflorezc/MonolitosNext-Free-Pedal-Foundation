# Arquitectura del sistema

Documento de arquitectura para la plataforma de entrenamiento de ciclismo con agente conversacional.

## 1. Resumen

El sistema se compone de:

- Un frontend web en Next.js.
- Un backend en FastAPI organizado como monolito modular.
- Una única base de datos PostgreSQL.
- Ollama como servicio externo de inferencia.

El backend concentra autenticación, usuarios, perfiles, conversaciones, agente y administración. No se crea un backend separado solo para acceder a PostgreSQL.

Decisiones principales:

- Una sola base de datos: PostgreSQL.
- Conversaciones y mensajes persistidos en PostgreSQL usando columnas `JSONB` cuando aportan flexibilidad.
- Backend único FastAPI con módulos internos separados.
- Ollama se ejecuta como servicio independiente y se consume por HTTP.
- Autenticación con JWT de acceso.
- Roles `USER` y `ADMIN`; el administrador también puede usar el chat.
- Perfiles de ciclista separados de los usuarios: perfil personal para `USER` y perfiles de prueba para `ADMIN`.
- Los perfiles de prueba no son usuarios y no pueden iniciar sesión.
- Sin Redis, sin colas externas, sin servicio de correo, sin observabilidad avanzada, sin migraciones automáticas, sin backups automáticos, sin evaluación formal del agente y sin almacenamiento de archivos.

## 2. Diagrama lógico

```mermaid
flowchart LR
    U[Usuario] --> FE[Frontend Next.js]
    A[Administrador] --> FE
    FE -->|HTTPS + JWT| API[Backend FastAPI]
    API -->|SQL| PG[(PostgreSQL)]
    API -->|HTTP| OL[Ollama]
    OL --> M[Modelo LLM]
```

El frontend nunca accede directamente a PostgreSQL ni a Ollama. Todo pasa por el backend.

## 3. Alcance funcional

### Usuario no autenticado

- Ver landing page.
- Registrarse.
- Iniciar sesión.

### Usuario autenticado con rol USER

- Completar el onboarding inicial de su perfil sin necesidad de conocer su FTP.
- Ver y editar su perfil personal de ciclista.
- Crear conversaciones.
- Ver la lista de sus conversaciones.
- Enviar mensajes al agente.
- Consultar el historial de una conversación.
- Renombrar, archivar o eliminar sus conversaciones.
- Cambiar su contraseña.
- Cerrar sesión.

### Usuario autenticado con rol ADMIN

- Ver estadísticas generales.
- Listar usuarios.
- Cambiar el rol de un usuario.
- Activar o desactivar usuarios.
- Restablecer la contraseña de un usuario.
- Consultar y actualizar la configuración del asistente.
- Consultar el registro de acciones administrativas.
- Crear, editar, duplicar, importar y eliminar perfiles de prueba.
- Chatear con el agente seleccionando uno de sus perfiles de prueba.
- Ver estadísticas separadas de conversaciones reales y conversaciones de prueba.
- No acceder por defecto al contenido privado de las conversaciones de otros usuarios.

## 4. Modelo de datos

### 4.1 Convenciones

- Todos los identificadores son UUID, excepto el registro único de configuración del asistente.
- Las fechas se almacenan en UTC con `TIMESTAMPTZ`.
- Los correos se normalizan a minúsculas antes de guardarse.
- Las contraseñas nunca se guardan en texto plano; se guarda únicamente el hash.
- Se usan restricciones `CHECK` para los valores controlados.
- Las eliminaciones importantes usan `ON DELETE CASCADE` cuando corresponde.
- Para este proyecto académico no se usarán migraciones. El esquema inicial se crea con un único archivo SQL de inicialización. Los cambios de esquema durante el desarrollo se harán manualmente o recreando la base.

### 4.2 Relaciones

- `users` 1:N `rider_profiles`.
- `users` 1:N `conversations`.
- `rider_profiles` 1:N `conversations`.
- `conversations` 1:N `messages`.
- `users` 1:N `admin_audit_log` como administrador que ejecuta la acción.
- `assistant_settings` es un registro único de configuración global.

Los perfiles de prueba son filas de `rider_profiles` propiedad de un administrador. No son usuarios, no tienen correo ni contraseña y no pueden iniciar sesión.

### 4.3 Tabla `users`

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `UUID` | PK, `gen_random_uuid()` | Identificador del usuario. |
| `full_name` | `VARCHAR(120)` | `NOT NULL` | Nombre completo o nombre de presentación. No es único. |
| `email` | `VARCHAR(255)` | `NOT NULL`, `UNIQUE` | Correo normalizado. Es el identificador de acceso. |
| `password_hash` | `TEXT` | `NOT NULL` | Hash de contraseña con Argon2 o bcrypt. |
| `role` | `VARCHAR(10)` | `NOT NULL`, `CHECK (role IN ('USER','ADMIN'))` | Rol del usuario. |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Permite desactivar cuentas sin borrarlas. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Última actualización. |
| `last_login_at` | `TIMESTAMPTZ` | `NULL` | Último inicio de sesión correcto. |

Índices:

- Índice único en `email`. Es necesario para el login y para garantizar que no existan cuentas duplicadas.
- No se crea índice en `role` ni en `is_active`: son columnas de baja cardinalidad, con dos valores posibles. Un índice en ellas rara vez se usa y añade costo de escritura. Si en el futuro una consulta administrativa concreta lo justifica, se puede crear un índice parcial, por ejemplo solo para administradores activos.
- No se crea índice único en `full_name` porque el nombre no identifica al usuario y puede repetirse.
- No se crea índice de búsqueda por nombre en esta versión. Si el panel administrativo necesita buscar por nombre, se puede añadir un índice trigram o de texto completo más adelante.

Reglas:

- El login se realiza únicamente con correo electrónico y contraseña.
- `full_name` no funciona como username: no es único, no sirve para iniciar sesión y no se usa como identificador.
- `full_name` admite nombres compuestos, espacios, tildes y guiones, con un máximo de 120 caracteres.
- El frontend muestra solo el primer nombre: la primera palabra de `full_name`.
- El nombre completo se conserva para el perfil y la administración.
- Un usuario desactivado no puede iniciar sesión.
- El backend consulta el usuario en cada petición autenticada para comprobar `is_active` y el rol actual.
- No se permite eliminar al último administrador activo.
- Un administrador no debería poder cambiarse el rol a sí mismo sin otra confirmación.

### 4.4 Tabla `rider_profiles`

Los perfiles de ciclista son entidades independientes de los usuarios. Un usuario puede tener uno o varios perfiles según su rol.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `UUID` | PK, `gen_random_uuid()` | Identificador del perfil. |
| `owner_user_id` | `UUID` | `NOT NULL`, FK `users(id) ON DELETE CASCADE` | Usuario dueño del perfil. |
| `name` | `VARCHAR(80)` | `NOT NULL` | Nombre visible, por ejemplo “Mi perfil”, “Principiante”, “Avanzado FTP 280”. |
| `kind` | `VARCHAR(10)` | `NOT NULL`, `CHECK (kind IN ('personal','test'))` | Perfil personal o perfil de prueba. |
| `is_default` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Perfil preseleccionado en la interfaz. |
| `ftp_watts` | `SMALLINT` | `NULL`, `CHECK (ftp_watts BETWEEN 50 AND 2000)` | FTP medido o declarado por el ciclista. |
| `ftp_status` | `VARCHAR(10)` | `NOT NULL DEFAULT 'unknown'`, `CHECK (ftp_status IN ('measured','estimated','unknown'))` | Estado del FTP: medido, estimado o desconocido. |
| `ftp_estimated_watts` | `SMALLINT` | `NULL`, `CHECK (ftp_estimated_watts BETWEEN 50 AND 2000)` | Estimación inicial orientativa, no una medición. |
| `ftp_confidence` | `VARCHAR(10)` | `NULL`, `CHECK (ftp_confidence IN ('low','medium','high'))` | Confianza de la estimación o del dato declarado. |
| `weight_kg` | `NUMERIC(4,1)` | `NULL`, `CHECK (weight_kg BETWEEN 30 AND 200)` | Peso corporal, admite un decimal. |
| `level` | `VARCHAR(20)` | `NULL`, `CHECK (level IN ('principiante','intermedio','avanzado'))` | Nivel declarado. |
| `modality` | `VARCHAR(20)` | `NULL`, `CHECK (modality IN ('ruta','mtb','gravel','indoor'))` | Modalidad principal. |
| `goal` | `VARCHAR(30)` | `NULL`, `CHECK (goal IN ('fondo','resistencia','potencia','velocidad','general','salud'))` | Objetivo actual. |
| `available_days` | `SMALLINT` | `NULL`, `CHECK (available_days BETWEEN 1 AND 7)` | Días disponibles por semana para entrenar. |
| `weekly_hours` | `NUMERIC(4,1)` | `NULL`, `CHECK (weekly_hours BETWEEN 1 AND 40)` | Horas semanales disponibles, admite medias horas. |
| `weekly_rides` | `SMALLINT` | `NULL`, `CHECK (weekly_rides BETWEEN 0 AND 14)` | Salidas habituales por semana. |
| `avg_ride_minutes` | `SMALLINT` | `NULL`, `CHECK (avg_ride_minutes BETWEEN 10 AND 600)` | Duración promedio de una salida. |
| `training_basis` | `VARCHAR(15)` | `NOT NULL DEFAULT 'rpe'`, `CHECK (training_basis IN ('power','heart_rate','rpe'))` | Base principal para dosificar el entrenamiento. |
| `experience_years` | `SMALLINT` | `NULL`, `CHECK (experience_years BETWEEN 0 AND 80)` | Años de experiencia. |
| `onboarding_completed` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Indica si el usuario completó el formulario inicial mínimo. |
| `limitations` | `TEXT` | `NULL` | Lesiones, molestias o limitaciones declaradas. |
| `equipment` | `JSONB` | `NOT NULL DEFAULT '{}'` | Potenciómetro, pulsómetro, rodillo, etc. |
| `preferences` | `JSONB` | `NOT NULL DEFAULT '{}'` | Preferencias de entrenamiento. |
| `units` | `VARCHAR(10)` | `NOT NULL DEFAULT 'metric'` | Sistema de unidades. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Última actualización. |

Índices y restricciones:

- Índice único en `(owner_user_id, name)` para evitar nombres duplicados dentro de un mismo usuario.
- Índice único parcial en `(owner_user_id) WHERE kind = 'personal'` para garantizar como máximo un perfil personal por usuario.
- Índice único parcial en `(owner_user_id) WHERE is_default = TRUE` para garantizar como máximo un perfil predeterminado por usuario.
- Índice en `(owner_user_id, kind)` para listar perfiles personales o de prueba.

Reglas:

- Un usuario `USER` tiene exactamente un perfil personal, creado automáticamente al registrarse.
- Un usuario `ADMIN` puede tener varios perfiles de prueba y no necesita un perfil personal.
- En esta versión, la API no permite que un `USER` cree perfiles de prueba ni que un `ADMIN` cree un perfil personal. El modelo de datos permite extenderlo en el futuro, pero la interfaz y las validaciones lo restringen.
- Los perfiles de prueba solo son visibles y editables por el administrador dueño.
- Solo se actualiza con datos explícitos del usuario o del administrador.
- El agente no debe inventar valores faltantes.
- Los campos faltantes se presentan al modelo como “no disponible”.
- Los datos de salud o limitaciones son sensibles y no deben mostrarse en estadísticas administrativas.

#### Onboarding y estados del FTP

El perfil no debe obligar al usuario a conocer su FTP. El formulario inicial debe recoger datos que un principiante sí puede responder:

- Días por semana que sale en bicicleta.
- Duración promedio de sus salidas.
- Años o meses de experiencia.
- Modalidad principal.
- Objetivo.
- Días reales disponibles para entrenar.
- Equipamiento disponible: potenciómetro, pulsómetro, rodillo.
- Si conoce su FTP y, si lo conoce, cuál es.
- Si no lo conoce, si prefiere una estimación inicial o entrenar por sensación o pulso.

Estados posibles del FTP:

- `measured`: el usuario conoce su FTP o lo midió con una prueba. Incluye valores declarados por el usuario aunque no provengan de una prueba formal.
- `estimated`: se calculó una estimación inicial a partir de datos como peso y nivel.
- `unknown`: no hay FTP ni datos suficientes para estimarlo.

Reglas:

- Si `ftp_status = measured`, se guarda `ftp_watts`.
- Si `ftp_status = estimated`, se guarda `ftp_estimated_watts` y `ftp_confidence = low`. Es una referencia orientativa, no una medición.
- Si `ftp_status = unknown`, no se inventa un número. Se usa `training_basis = rpe` o `heart_rate`.
- `training_basis` indica cómo se dosifica el entrenamiento: potencia, frecuencia cardiaca o percepción del esfuerzo.
- `ftp_status` y `training_basis` son independientes. Un usuario puede conocer su FTP y no tener potenciómetro; en ese caso `training_basis` será `heart_rate` o `rpe`.
- Las estimaciones solo se calculan si hay datos mínimos, por ejemplo peso y nivel. La frecuencia y la duración de las salidas sirven para estimar volumen, no FTP.
- La tabla de estimación por nivel y peso debe ser configurable y estar marcada como orientativa. No debe presentarse como una medición ni como una garantía de rendimiento.
- `weekly_rides` y `avg_ride_minutes` describen el hábito actual. `weekly_hours` describe la disponibilidad para el plan y puede calcularse inicialmente como `weekly_rides * avg_ride_minutes / 60`, pero el usuario puede ajustarlo.
- `available_days` representa la disponibilidad real para entrenar y no debe confundirse con `weekly_rides`.
- `onboarding_completed` se marca como verdadero cuando el formulario inicial mínimo está completo. El agente no debe volver a preguntar datos que ya estén resueltos en el perfil.
- En perfiles de prueba, `onboarding_completed` se marca como verdadero al guardar el perfil desde el panel de administración, porque ese formulario ya recoge los datos equivalentes.
- El peso, la edad y las limitaciones son datos opcionales. No deben ser obligatorios para completar el onboarding.

#### Nota sobre tipos de datos

- `ftp_watts` y `ftp_estimated_watts` usan `SMALLINT` porque el rango válido es 50-2000 y entra en 2 bytes. `INTEGER` sería innecesario.
- `available_days`, `weekly_rides`, `avg_ride_minutes` y `experience_years` también usan `SMALLINT` por sus rangos pequeños.
- `ftp_status`, `ftp_confidence` y `training_basis` usan `VARCHAR` con `CHECK` para mantener los valores controlados y legibles.
- `weight_kg` usa `NUMERIC(4,1)` porque el peso suele expresarse con un decimal, por ejemplo 72.5 kg. No se usa `REAL` ni `DOUBLE PRECISION` para evitar errores de redondeo binario.
- `weekly_hours` usa `NUMERIC(4,1)` porque es habitual que un usuario tenga 6.5 horas semanales. Si se quisiera trabajar solo con enteros, la alternativa sería guardar `weekly_minutes SMALLINT` y convertir en la API. Se prefiere `NUMERIC(4,1)` porque expresa directamente la unidad que usa el usuario.
- Los identificadores usan `UUID`; los estados booleanos usan `BOOLEAN`; los textos libres usan `TEXT`; los valores controlados usan `VARCHAR` con `CHECK`.
- `JSONB` se reserva para datos flexibles que no se consultan ni filtran con frecuencia. La forma de esos objetos debe validarse con Pydantic antes de guardarlos.

#### Claves sugeridas para los campos `JSONB`

`equipment` puede contener:

| Clave | Tipo | Descripción |
|---|---|---|
| `has_power_meter` | booleano | Tiene potenciómetro. |
| `has_heart_rate_monitor` | booleano | Tiene pulsómetro. |
| `has_smart_trainer` | booleano | Tiene rodillo inteligente. |
| `has_bike_computer` | booleano | Tiene ciclocomputador. |
| `bike_type` | texto | Ruta, MTB, gravel o indoor. |
| `trainer_type` | texto | Rodillo inteligente, rodillo clásico o ninguno. |
| `other` | lista de textos | Equipamiento adicional. |

`has_power_meter` y `has_heart_rate_monitor` ayudan a decidir el `training_basis` inicial, pero el usuario puede sobrescribirlo.

`preferences` puede contener:

| Clave | Tipo | Descripción |
|---|---|---|
| `preferred_days` | lista de enteros | Días de la semana preferidos, 1-7. |
| `indoor_outdoor` | texto | `indoor`, `outdoor` o `mixed`. |
| `preferred_time` | texto | Mañana, tarde o noche. |
| `coaching_style` | texto | Directo, explicativo o progresivo. |
| `language` | texto | Idioma de preferencia. |
| `other` | lista de textos | Preferencias adicionales. |

No se deben guardar claves arbitrarias sin validación. Si un dato se va a usar para filtrar, ordenar o consultar con frecuencia, conviene convertirlo en una columna propia en lugar de dejarlo dentro de `JSONB`.

### 4.5 Tabla `conversations`

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `UUID` | PK, `gen_random_uuid()` | Identificador de la conversación. |
| `user_id` | `UUID` | `NOT NULL`, FK `users(id) ON DELETE CASCADE` | Usuario dueño de la conversación. Puede ser `USER` o `ADMIN`. |
| `rider_profile_id` | `UUID` | `NULL`, FK `rider_profiles(id) ON DELETE SET NULL` | Perfil usado en la conversación. Las conversaciones nuevas siempre tienen perfil; solo queda nulo si el perfil fue eliminado. |
| `profile_snapshot` | `JSONB` | `NULL` | Copia del perfil en el momento de crear la conversación. |
| `is_test` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Indica si la conversación es de prueba, creada por un administrador. |
| `title` | `VARCHAR(120)` | `NOT NULL DEFAULT 'Nueva conversación'` | Título visible. |
| `status` | `VARCHAR(10)` | `NOT NULL DEFAULT 'active'`, `CHECK (status IN ('active','archived'))` | Estado. |
| `summary` | `TEXT` | `NULL` | Resumen acumulado de la conversación. |
| `summary_until_sequence` | `INTEGER` | `NOT NULL DEFAULT 0` | Último mensaje incluido en el resumen. |
| `summary_updated_at` | `TIMESTAMPTZ` | `NULL` | Última actualización del resumen. |
| `model` | `VARCHAR(80)` | `NOT NULL` | Modelo usado al crear la conversación. |
| `message_count` | `INTEGER` | `NOT NULL DEFAULT 0` | Cantidad de mensajes. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Fecha de creación. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Última actualización. |
| `last_message_at` | `TIMESTAMPTZ` | `NULL` | Fecha del último mensaje. |

Índices:

- `(user_id, updated_at DESC)`.
- `(user_id, status, updated_at DESC)`.
- `(is_test, created_at)` para estadísticas separadas de conversaciones reales y de prueba.

Reglas:

- Solo el dueño puede listar, leer, modificar o eliminar la conversación.
- Una conversación de un `USER` usa automáticamente su perfil personal.
- Una conversación de un `ADMIN` debe usar uno de sus perfiles de prueba. No se permite iniciar una conversación nueva sin perfil.
- Toda conversación nueva debe tener `rider_profile_id` y `profile_snapshot`. El valor nulo solo se admite si el perfil original fue eliminado después.
- El perfil queda fijado al crear la conversación. No se cambia a mitad de la conversación.
- `profile_snapshot` conserva el perfil usado aunque luego se edite o elimine el perfil original.
- La instantánea contiene el ID, nombre, tipo y datos del ciclista que se usaron en el prompt.
- `is_test` se marca como verdadero cuando la conversación es creada por un `ADMIN`.
- El título inicial se toma de los primeros caracteres del primer mensaje.
- El resumen se actualiza cada cierto número de mensajes, por ejemplo cada 10.
- El resumen no reemplaza al perfil; el perfil es información estable y separada.

#### Cómo funcionan los índices de `conversations`

PostgreSQL usa índices B-tree por defecto. Un índice compuesto como `(user_id, updated_at DESC)` funciona como una lista ordenada por `user_id` y, dentro de cada usuario, por `updated_at` descendente.

Eso permite resolver de forma eficiente consultas como:

- “Dame mis conversaciones más recientes”:
  `WHERE user_id = ? ORDER BY updated_at DESC LIMIT 20`.
- “Dame mis conversaciones archivadas más recientes”:
  `WHERE user_id = ? AND status = 'archived' ORDER BY updated_at DESC`.

El índice `(user_id, status, updated_at DESC)` es útil cuando se filtra por estado y se ordena por fecha. El orden de las columnas importa: primero van las columnas de igualdad (`user_id`, `status`) y al final la columna de ordenación (`updated_at`). Si se invierte el orden, el índice deja de ser igual de útil para esa consulta.

No se crea un índice independiente en `status` porque tiene muy pocos valores (`active`, `archived`). Un índice así no discrimina lo suficiente y PostgreSQL podría preferir un escaneo secuencial. Tampoco se crea un índice separado en `updated_at`, porque las consultas siempre están acotadas por usuario.

El índice `(is_test, created_at)` no está pensado para el listado de un usuario, sino para las consultas agregadas del panel administrativo, que necesitan separar conversaciones reales de conversaciones de prueba por fecha.

Regla práctica: se indexa para las consultas reales, no por indexar todas las columnas. Cada índice acelera lecturas, pero ocupa espacio y hace más lentas las escrituras.

### 4.6 Tabla `messages`

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `UUID` | PK, `gen_random_uuid()` | Identificador del mensaje. |
| `conversation_id` | `UUID` | `NOT NULL`, FK `conversations(id) ON DELETE CASCADE` | Conversación asociada. |
| `sequence` | `INTEGER` | `NOT NULL`, `UNIQUE(conversation_id, sequence)` | Orden del mensaje dentro de la conversación. |
| `role` | `VARCHAR(10)` | `NOT NULL`, `CHECK (role IN ('user','assistant'))` | Autor del mensaje. |
| `content` | `TEXT` | `NOT NULL` | Texto del mensaje o Markdown renderizado. |
| `structured` | `JSONB` | `NULL` | Respuesta estructurada del asistente. |
| `scope` | `JSONB` | `NULL` | Clasificación de alcance de la consulta del usuario. |
| `tool_calls` | `JSONB` | `NULL` | Herramientas, argumentos y resultados. |
| `usage` | `JSONB` | `NULL` | Tokens, duración y metadatos de la respuesta. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Fecha de creación. |

Índices:

- Índice único en `(conversation_id, sequence)`. Además de garantizar el orden, permite recuperar los mensajes de una conversación de forma ordenada sin un índice adicional.
- No se crea un índice separado en `created_at` porque la consulta principal es por conversación y secuencia. Solo se añadiría si aparecen consultas frecuentes por fecha en toda la tabla.

Reglas:

- Los mensajes de herramientas no se guardan como mensajes independientes; se guardan en `messages.tool_calls` del mensaje del asistente.
- `content` del asistente contiene el Markdown final que consume el frontend.
- `structured` contiene el objeto validado, con las secciones de la respuesta.
- `scope` se guarda en el mensaje del usuario.
- La secuencia se calcula al guardar el turno, no la envía el cliente.

### 4.7 Tabla `assistant_settings`

Registro único de configuración del asistente editable por administradores. La restricción `CHECK (id = 1)` impide que exista más de una fila.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `SMALLINT` | PK, `DEFAULT 1`, `CHECK (id = 1)` | Garantiza un único registro. |
| `model` | `VARCHAR(80)` | `NOT NULL` | Modelo de Ollama. |
| `temperature` | `NUMERIC(3,2)` | `NOT NULL DEFAULT 0.40` | Temperatura de generación. |
| `num_predict` | `INTEGER` | `NOT NULL DEFAULT 700` | Tokens máximos de salida. |
| `num_ctx` | `INTEGER` | `NOT NULL DEFAULT 8192` | Contexto máximo. |
| `system_prompt` | `TEXT` | `NOT NULL` | Prompt principal del entrenador. |
| `scope_prompt` | `TEXT` | `NOT NULL` | Prompt del clasificador de alcance. |
| `summary_prompt` | `TEXT` | `NULL` | Prompt para resumir conversaciones. |
| `scope_check` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Activar clasificación de alcance. |
| `enabled` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Activar o pausar el asistente. |
| `updated_by` | `UUID` | `NULL`, FK `users(id) ON DELETE SET NULL` | Administrador que actualizó. |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Última actualización. |

Reglas:

- Si no existe el registro, el backend usa valores por defecto del código.
- El administrador puede modificar modelo, prompts y parámetros básicos.
- Los cambios se aplican en la siguiente petición al agente.
- No se guardan versiones completas de prompts; el historial de cambios queda en `admin_audit_log` con valores anteriores y nuevos.
- No se permite dejar prompts vacíos ni valores fuera de rango.

### 4.8 Tabla `admin_audit_log`

Registro básico de acciones administrativas. No es observabilidad general; es auditoría de seguridad.

| Campo | Tipo | Restricciones | Descripción |
|---|---|---|---|
| `id` | `BIGSERIAL` | PK | Identificador. |
| `admin_user_id` | `UUID` | `NULL`, FK `users(id) ON DELETE SET NULL` | Administrador que ejecutó la acción. |
| `action` | `VARCHAR(80)` | `NOT NULL` | Acción realizada. |
| `target_type` | `VARCHAR(40)` | `NULL` | Tipo de recurso afectado. |
| `target_id` | `VARCHAR(64)` | `NULL` | Identificador del recurso afectado. |
| `details` | `JSONB` | `NOT NULL DEFAULT '{}'` | Valores anteriores y nuevos, sin contraseñas. |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT now()` | Fecha de la acción. |

Acciones mínimas a registrar:

- Cambio de rol.
- Activación o desactivación de usuario.
- Restablecimiento de contraseña por parte de un administrador.
- Actualización de la configuración del asistente.
- Creación, edición, duplicación o eliminación de un perfil de prueba.

### 4.9 Seed de usuarios de prueba

El módulo de base de datos incluye un seed para alimentar la aplicación con datos iniciales de desarrollo y demostración.

Ubicación:

- `app/db/seed.py`.

Ejecución manual, después de crear el esquema:

```text
python -m app.db.seed
```

Características:

- El seed es idempotente: busca usuarios por correo y no los duplica.
- Las contraseñas se hashean en tiempo de ejecución con la misma función de seguridad de la aplicación. Nunca se guarda texto plano en la base de datos.
- Si un usuario ya existe, no se sobrescribe su contraseña.
- No crea conversaciones ni mensajes por defecto.
- Solo debe ejecutarse en desarrollo o demostración, no en producción.
- Las credenciales de prueba deben documentarse en el README o en un archivo de entorno de desarrollo, no en la base de datos.

Usuarios sugeridos:

| Correo | Nombre completo | Rol | Perfil |
|---|---|---|---|
| `admin@test.local` | Administrador de Prueba | ADMIN | Sin perfil personal; con perfiles de prueba. |
| `principiante@test.local` | María José de la Cruz | USER | Principiante, sin FTP, entrenamiento por RPE. |
| `intermedio@test.local` | Carlos Andrés Intermedio | USER | Intermedio, FTP medido de 220 W, potenciómetro. |

Perfiles de prueba sugeridos para el administrador:

- “Perfil genérico”: todos los datos opcionales en nulo, `ftp_status = unknown`, `training_basis = rpe`.
- “Principiante sin FTP”: nivel principiante, pocas salidas semanales, sin potenciómetro.
- “Intermedio con FTP 220”: nivel intermedio, FTP medido, potenciómetro y objetivos de resistencia.

Reglas:

- Los nombres completos del seed pueden repetirse; no se usan como identificadores.
- Los usuarios de prueba deben tener `is_active = true`.
- Los perfiles personales del seed deben quedar con `onboarding_completed = true`.
- Los perfiles de prueba deben pertenecer al administrador del seed.
- El seed no debe ejecutarse automáticamente al iniciar la aplicación.

## 5. Contrato de respuesta del agente

El agente no devuelve únicamente texto libre. Genera un objeto estructurado, el backend lo valida y luego construye el Markdown final.

### 5.1 Objeto estructurado

| Campo | Tipo | Regla |
|---|---|---|
| `estado` | `respuesta` o `aclaracion` | Si faltan datos críticos, usar `aclaracion`. |
| `respuesta_directa` | texto | Recomendación principal en 2-4 frases. |
| `recomendaciones` | lista de textos | Acciones concretas. |
| `plan_semanal` | lista opcional | Solo si aplica; debe venir de una herramienta o plantilla. |
| `justificacion` | lista de textos | Razones basadas en perfil, herramientas o evidencia. |
| `supuestos` | lista de textos | Supuestos asumidos. |
| `advertencias` | lista de textos | Límites, seguridad y derivación profesional. |
| `preguntas_seguimiento` | lista de textos | Máximo dos. |
| `fuentes` | lista de textos | Herramientas o referencias usadas. |

### 5.2 Validación

- Validar el objeto contra un esquema Pydantic.
- Si el JSON es inválido, hacer un único reintento con el error concreto.
- Si sigue inválido, devolver un mensaje seguro y registrarlo en el log.
- Validar que las cifras usadas coincidan con las herramientas cuando corresponda.
- Renderizar el Markdown en el backend a partir del objeto validado.
- Guardar el objeto en `messages.structured` y el Markdown en `messages.content`.

### 5.3 Respuesta pública

La respuesta del endpoint de chat incluye:

- `conversation_id`.
- `user_message_id`.
- `assistant_message_id`.
- `rider_profile_id`: perfil usado. En conversaciones nuevas siempre existe; puede ser nulo solo si el perfil original fue eliminado.
- `is_test`: indica si la conversación es de prueba.
- `scope`: alcance y categoría.
- `structured`: objeto validado.
- `answer`: Markdown final.
- `disclaimer`.
- `tools_used`.
- `meta`: modelo, duración y uso de tokens.

## 6. Organización del backend

### 6.1 Stack

- Python 3.11 o superior.
- FastAPI.
- SQLAlchemy 2.0 asíncrono.
- asyncpg.
- Pydantic v2.
- pydantic-settings.
- JWT con PyJWT.
- Hash de contraseñas con Argon2 o bcrypt.
- httpx para Ollama.
- Ollama como servicio externo.

No se usarán Alembic, Celery, Redis ni servicios de correo en esta versión.

### 6.2 Estructura propuesta

```text
backend/
├── app/
│   ├── main.py
│   ├── core/
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── security.py
│   │   ├── dependencies.py
│   │   └── errors.py
│   ├── db/
│   │   ├── base.py
│   │   ├── models.py
│   │   ├── schema.sql
│   │   └── seed.py
│   └── modules/
│       ├── auth/
│       │   ├── router.py
│       │   ├── schemas.py
│       │   └── service.py
│       ├── users/
│       │   ├── router.py
│       │   ├── schemas.py
│       │   └── service.py
│       ├── profiles/
│       │   ├── router.py
│       │   ├── schemas.py
│       │   └── service.py
│       ├── conversations/
│       │   ├── router.py
│       │   ├── schemas.py
│       │   ├── service.py
│       │   └── repository.py
│       ├── agent/
│       │   ├── router.py
│       │   ├── schemas.py
│       │   ├── service.py
│       │   ├── prompts.py
│       │   ├── tools.py
│       │   ├── ollama_client.py
│       │   └── validation.py
│       └── admin/
│           ├── router.py
│           ├── schemas.py
│           └── service.py
├── requirements.txt
└── .env.example
```

Para el tamaño del proyecto, `models.py` puede contener todos los modelos. Si se vuelve difícil de mantener, se puede dividir por módulo. No es necesario crear una capa de repositorios para todo; `repository.py` se usa solo cuando aporta claridad, por ejemplo en conversaciones.

#### Qué contiene `app/db/models.py`

`models.py` contiene las clases ORM de SQLAlchemy que representan las tablas de PostgreSQL. Es la relación entre el código Python y las entidades de la base de datos.

Incluye:

- Clases como `User`, `RiderProfile`, `Conversation`, `Message`, `AssistantSettings` y `AdminAuditLog`.
- Nombres de tablas.
- Columnas, tipos de datos y restricciones.
- Claves primarias y foráneas.
- Relaciones entre entidades, por ejemplo `User.conversations` o `Conversation.messages`.
- Reglas de eliminación en cascada.
- Índices y restricciones únicas.

No contiene lógica de negocio ni validaciones de entrada HTTP. Para eso están los `schemas.py` de cada módulo, que usan Pydantic y describen qué recibe y devuelve la API. La separación sería:

- `app/db/models.py`: cómo se guarda en PostgreSQL.
- `app/modules/*/schemas.py`: qué recibe y devuelve la API.
- `app/modules/*/service.py`: lógica de negocio y consultas.
- `app/modules/*/router.py`: endpoints HTTP.

`app/db/base.py` contiene la clase `Base` de SQLAlchemy de la que heredan los modelos. `app/db/schema.sql` contiene el SQL de creación inicial para este proyecto académico sin migraciones. `app/db/seed.py` contiene la carga inicial de usuarios y perfiles de prueba para desarrollo y demostración.

### 6.3 Responsabilidades

#### `app/main.py`

- Crear la aplicación FastAPI.
- Registrar routers por módulo.
- Configurar CORS.
- Configurar el evento de inicio y cierre.
- Exponer `/health`.
- No contiene lógica de negocio.

#### `app/core/config.py`

- Variables de entorno.
- URL de PostgreSQL.
- Secreto JWT.
- Configuración de Ollama.
- Origen permitido del frontend.
- Valores por defecto del asistente.

#### `app/core/database.py`

- Motor asíncrono de SQLAlchemy.
- Fábrica de sesiones.
- Dependencia `get_db`.

#### `app/core/security.py`

- Hash y verificación de contraseñas.
- Creación y validación de JWT.
- Dependencia para obtener el usuario actual.
- Dependencia para exigir rol `ADMIN`.

#### `app/core/dependencies.py`

- Dependencias compartidas: usuario autenticado, sesión de base de datos, verificación de propiedad de conversación.

#### `app/modules/auth`

- Registro.
- Login.
- Logout lógico.
- Consulta del usuario autenticado.
- Cambio de contraseña.
- No gestiona perfiles ni conversaciones.

#### `app/modules/users`

- Consulta y actualización de datos básicos del usuario.
- Funciones internas para que administración valide usuarios.
- No debe exponer hashes ni secretos.

#### `app/modules/profiles`

- Obtener y actualizar el perfil personal del usuario `USER`.
- Validar rangos de FTP, peso, días y horas.
- Crear el perfil personal vacío al registrar un usuario `USER`.
- Procesar el onboarding y calcular `weekly_hours` inicial, `ftp_status`, `ftp_estimated_watts`, `ftp_confidence` y `training_basis`.
- No calcular FTP con el LLM; la estimación es determinista y orientativa.
- Exponer funciones internas para que el módulo de administración gestione perfiles de prueba.
- No permitir que un `USER` cree perfiles de prueba.

#### `app/modules/conversations`

- Crear, listar, renombrar, archivar y eliminar conversaciones.
- Verificar siempre que la conversación pertenece al usuario autenticado.
- Asociar la conversación al perfil personal del `USER` o al perfil de prueba elegido por el `ADMIN`.
- Guardar la instantánea del perfil en la conversación.
- Marcar como `is_test` las conversaciones creadas por administradores.
- Listar mensajes con paginación.
- Mantener `message_count`, `updated_at` y `last_message_at`.
- Actualizar el resumen cuando corresponda.

#### `app/modules/agent`

- Recibir un mensaje del usuario.
- Cargar el perfil desde la instantánea de la conversación. Si no existe por datos históricos, tratar el perfil como vacío y no personalizar.
- Cargar resumen y últimos mensajes.
- Ejecutar clasificación de alcance.
- Ejecutar herramientas.
- Generar el objeto estructurado.
- Validar y renderizar Markdown.
- Persistir mensajes del usuario y del asistente.
- Devolver la respuesta al frontend.
- No gestiona autenticación ni permisos por sí mismo; usa las dependencias compartidas.

#### `app/modules/admin`

- Estadísticas generales, separando conversaciones reales y de prueba.
- Gestión de usuarios y roles.
- Gestión de perfiles de prueba mediante el servicio de perfiles.
- Configuración del asistente.
- Consulta del registro de auditoría.
- No expone conversaciones privadas de otros usuarios por defecto.

### 6.4 Mapeo desde el backend actual

| Archivo actual | Nuevo destino |
|---|---|
| `main.py` | `app/main.py` |
| `config.py` | `app/core/config.py` |
| `agent.py` | `app/modules/agent/service.py` |
| `prompts.py` | `app/modules/agent/prompts.py` |
| `tools.py` | `app/modules/agent/tools.py` |
| `ollama_client.py` | `app/modules/agent/ollama_client.py` |
| `schemas.py` | Dividir por módulo: agente, conversaciones, autenticación, etc. |
| `sessions.py` | Se elimina. Su función la cubren PostgreSQL y el módulo de conversaciones. |

## 7. Reglas de dependencia

- Los routers no acceden directamente a la base de datos; llaman a servicios.
- Los servicios pueden usar SQLAlchemy directamente.
- Los modelos de base de datos no se exponen como respuesta HTTP.
- Los esquemas Pydantic de entrada y salida viven en cada módulo.
- `agent` puede consultar perfiles y conversaciones mediante servicios o consultas acotadas.
- `admin` puede usar el servicio de perfiles para gestionar perfiles de prueba, pero no debe reutilizar endpoints de usuario para leer conversaciones privadas.
- `admin` puede consultar datos agregados separando `is_test` de las conversaciones reales.
- Ningún módulo debe importar routers de otro módulo.

## 8. API propuesta

Prefijo general: `/api`.

### 8.1 Autenticación

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| `POST` | `/api/auth/register` | Público | Crea usuario `USER` y su perfil personal vacío. |
| `POST` | `/api/auth/login` | Público | Devuelve JWT. |
| `POST` | `/api/auth/logout` | Autenticado | Cierre lógico; el cliente descarta el token. |
| `GET` | `/api/auth/me` | Autenticado | Devuelve usuario actual. |
| `PATCH` | `/api/auth/password` | Autenticado | Cambia la contraseña propia. |

Registro:

- Recibe `full_name`, correo y contraseña.
- Valida que el correo sea único y tenga formato válido.
- Valida que `full_name` tenga entre 1 y 120 caracteres.
- No exige que `full_name` sea único.
- Valida longitud y formato de contraseña.
- Hashea la contraseña.
- Crea usuario con rol `USER`.
- Crea su perfil personal vacío en `rider_profiles` con `onboarding_completed = false`.
- No inicia sesión automáticamente; el usuario debe hacer login.

`GET /api/auth/me` devuelve el `full_name`, pero el frontend muestra solo la primera palabra como nombre visible.

Login:

- Acepta únicamente correo electrónico y contraseña.
- Verifica contraseña.
- Comprueba `is_active`.
- Actualiza `last_login_at`.
- Devuelve token con expiración, por ejemplo 8 horas.
- No se implementa refresh token en esta versión.

### 8.2 Perfiles

Perfil personal del usuario `USER`:

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| `GET` | `/api/profile/me` | USER | Obtiene el perfil personal propio. |
| `POST` | `/api/profile/me/onboarding` | USER | Completa el formulario inicial de perfil. |
| `PUT` | `/api/profile/me` | USER | Reemplaza o actualiza el perfil personal. |
| `PATCH` | `/api/profile/me` | USER | Actualización parcial del perfil personal. |

Onboarding:

- Recibe frecuencia de salidas, duración promedio, experiencia, modalidad, objetivo, disponibilidad, equipamiento y conocimiento del FTP.
- Calcula `weekly_hours` inicial si el usuario no indica horas semanales.
- Determina `ftp_status`, `ftp_estimated_watts`, `ftp_confidence` y `training_basis`.
- Marca `onboarding_completed = true` cuando están los datos mínimos.
- No exige FTP, peso, edad ni limitaciones.
- Si no hay datos suficientes para estimar FTP, deja `ftp_status = unknown` y usa `training_basis = rpe` o `heart_rate`.

Perfiles de prueba del administrador:

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| `GET` | `/api/admin/test-profiles` | ADMIN | Lista los perfiles de prueba propios. |
| `POST` | `/api/admin/test-profiles` | ADMIN | Crea un perfil de prueba. |
| `GET` | `/api/admin/test-profiles/{id}` | ADMIN | Obtiene un perfil de prueba propio. |
| `PATCH` | `/api/admin/test-profiles/{id}` | ADMIN | Actualiza un perfil de prueba propio. |
| `DELETE` | `/api/admin/test-profiles/{id}` | ADMIN | Elimina un perfil de prueba propio. |
| `POST` | `/api/admin/test-profiles/{id}/duplicate` | ADMIN | Duplica un perfil de prueba. |
| `POST` | `/api/admin/test-profiles/import` | ADMIN | Importa varios perfiles desde un arreglo JSON pegado en el formulario. |

Reglas:

- Los perfiles de prueba no son usuarios y no pueden iniciar sesión.
- Un administrador solo puede ver y modificar sus propios perfiles de prueba.
- Un `USER` no puede acceder a las rutas de perfiles de prueba.
- Los perfiles de prueba aceptan los mismos campos de onboarding y estados de FTP que un perfil personal.
- Al guardar un perfil de prueba desde el panel administrativo, `onboarding_completed` se marca como verdadero.
- La eliminación de un perfil de prueba no elimina las conversaciones antiguas, porque conservan su `profile_snapshot`.

### 8.3 Conversaciones

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| `GET` | `/api/conversations` | USER, ADMIN | Lista conversaciones propias. |
| `POST` | `/api/conversations` | USER, ADMIN | Crea una conversación vacía. |
| `GET` | `/api/conversations/{id}` | USER, ADMIN | Obtiene una conversación propia. |
| `PATCH` | `/api/conversations/{id}` | USER, ADMIN | Cambia título o estado. |
| `DELETE` | `/api/conversations/{id}` | USER, ADMIN | Elimina la conversación y sus mensajes. |
| `GET` | `/api/conversations/{id}/messages` | USER, ADMIN | Lista mensajes paginados. |
| `POST` | `/api/conversations/{id}/messages` | USER, ADMIN | Envía un mensaje al agente. |

Creación de conversaciones:

- `USER`: no envía perfil; el backend usa automáticamente su perfil personal.
- `ADMIN`: debe enviar el ID de uno de sus perfiles de prueba. No se permite crear conversaciones sin perfil.
- Si el administrador no tiene perfiles de prueba, debe crear uno antes de conversar. Puede usar un “Perfil genérico” o “Perfil incompleto” para probar casos con datos faltantes.
- El backend valida que el perfil pertenece al usuario y que el tipo de perfil corresponde a su rol.
- La conversación guarda `profile_snapshot` e `is_test` desde su creación.

Paginación de mensajes:

- Parámetros `before_sequence` y `limit`.
- Orden ascendente o descendente según la vista.
- El frontend puede cargar los últimos mensajes y pedir anteriores.

### 8.4 Agente

El endpoint `POST /api/conversations/{id}/messages` es el punto de entrada del agente y está disponible para `USER` y `ADMIN`.

Flujo:

1. Autenticar al usuario.
2. Verificar que la conversación pertenece al usuario.
3. Guardar el mensaje del usuario con su secuencia.
4. Cargar `profile_snapshot`, resumen y últimos mensajes.
5. Si no existe una instantánea de perfil por datos históricos, tratar el perfil como vacío y no personalizar.
6. Clasificar el alcance.
7. Ejecutar el bucle de herramientas si aplica.
8. Generar el objeto estructurado.
9. Validar y renderizar Markdown.
10. Guardar el mensaje del asistente.
11. Actualizar metadatos de la conversación.
12. Actualizar el resumen si se supera el umbral.
13. Devolver el turno completo.

Se puede mantener `POST /api/chat` como alias de compatibilidad, pero la ruta recomendada para el frontend es la anidada en la conversación.

### 8.5 Administración

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| `GET` | `/api/admin/stats` | ADMIN | Estadísticas generales. |
| `GET` | `/api/admin/users` | ADMIN | Lista usuarios con paginación y búsqueda. |
| `GET` | `/api/admin/users/{id}` | ADMIN | Detalle de usuario. |
| `PATCH` | `/api/admin/users/{id}` | ADMIN | Cambia rol o estado. |
| `POST` | `/api/admin/users/{id}/reset-password` | ADMIN | Restablece contraseña. |
| `GET` | `/api/admin/assistant` | ADMIN | Obtiene configuración del asistente. |
| `PUT` | `/api/admin/assistant` | ADMIN | Actualiza configuración del asistente. |
| `GET` | `/api/admin/audit-log` | ADMIN | Lista acciones administrativas. |

Reglas:

- No se puede desactivar ni degradar al último administrador activo.
- Un administrador no puede eliminarse a sí mismo.
- El restablecimiento de contraseña no muestra la contraseña anterior.
- Cada cambio administrativo se registra en `admin_audit_log`.
- Las estadísticas son agregadas y no incluyen los textos de las conversaciones.
- La gestión de perfiles de prueba se documenta en la sección 8.2 y también queda registrada en la auditoría.
- El administrador puede acceder al chat como cualquier usuario, pero sus conversaciones se marcan como `is_test`.

## 9. Flujos principales

### 9.1 Registro y login

1. El usuario completa el formulario con nombre, correo y contraseña.
2. El backend valida el nombre, el formato del correo y que el correo no esté registrado.
3. Se crea el usuario `USER` y su perfil personal vacío en `rider_profiles` con `onboarding_completed = false`.
4. El usuario inicia sesión con su correo.
5. El backend devuelve JWT.
6. El frontend guarda el token y lo envía en `Authorization: Bearer <token>`.
7. Si `onboarding_completed` es falso, el frontend redirige a `/onboarding`.
8. El frontend muestra solo el primer nombre del usuario en la interfaz.

### 9.2 Onboarding del perfil

1. El usuario responde el formulario inicial: frecuencia de salidas, duración promedio, experiencia, modalidad, objetivo, días disponibles y equipamiento.
2. Se le pregunta si conoce su FTP.
3. Si lo conoce, se guarda como `ftp_status = measured`.
4. Si no lo conoce, se le ofrece una estimación inicial o entrenar por sensación o pulso.
5. Si hay datos suficientes para estimar, se guarda `ftp_status = estimated`, `ftp_estimated_watts` y `ftp_confidence = low`.
6. Si no hay datos suficientes, se guarda `ftp_status = unknown` y se usa `training_basis = rpe` o `heart_rate`.
7. El backend calcula `weekly_hours` inicial si el usuario no indicó horas.
8. Se marca `onboarding_completed = true` cuando están los datos mínimos.
9. El usuario puede editar posteriormente su perfil desde `/profile`.

### 9.3 Primera conversación de un USER

1. El usuario entra a `/chat`.
2. El frontend crea una conversación con `POST /api/conversations`.
3. El backend asocia automáticamente el perfil personal del usuario.
4. Se guarda `profile_snapshot` con los datos actuales del perfil.
5. El usuario escribe el primer mensaje.
6. El frontend llama a `POST /api/conversations/{id}/messages`.
7. El backend ejecuta el agente.
8. Se guardan ambos mensajes.
9. El título se actualiza con los primeros caracteres del primer mensaje.
10. El frontend muestra el Markdown y los datos estructurados.

### 9.4 Conversación de un ADMIN

1. El administrador entra a `/chat`.
2. El frontend carga sus perfiles de prueba.
3. Si no tiene ninguno, se le ofrece crear un “Perfil genérico” o un “Perfil incompleto”.
4. El administrador selecciona un perfil de prueba. No existe la opción “Sin perfil”.
5. El frontend crea la conversación enviando `rider_profile_id`.
6. El backend valida que el perfil pertenece al administrador y que es de tipo `test`.
7. La conversación se marca con `is_test = true`.
8. Se guarda `profile_snapshot` con el perfil seleccionado.
9. El resto del flujo es igual al de un `USER`.

### 9.5 Conversación existente

1. El frontend carga la lista de conversaciones.
2. El usuario o administrador selecciona una.
3. Se cargan los últimos mensajes.
4. Cada nuevo mensaje continúa la secuencia.
5. El backend usa el resumen y los últimos mensajes para mantener el contexto.
6. El perfil se toma de `profile_snapshot`, no del perfil actual.
7. Si se quiere usar un perfil actualizado, se debe crear una conversación nueva.

### 9.6 Administración de usuarios

1. El administrador entra a `/admin/usuarios`.
2. Lista, busca y filtra usuarios.
3. Cambia rol o estado.
4. El backend valida la operación.
5. Se registra la acción en `admin_audit_log`.
6. El cambio se aplica de inmediato en las siguientes peticiones del usuario afectado.

### 9.7 Configuración del asistente

1. El administrador entra a `/admin/asistente`.
2. Edita modelo, parámetros y prompts.
3. El backend valida rangos y contenido.
4. Guarda en `assistant_settings`.
5. Registra valores anteriores y nuevos en la auditoría.
6. La siguiente petición al agente usa la nueva configuración.

### 9.8 Gestión de perfiles de prueba

1. El administrador entra a `/admin/test-profiles`.
2. Lista sus perfiles de prueba.
3. Crea un perfil con nombre y datos del ciclista.
4. Puede editar, duplicar, importar desde JSON o eliminar perfiles.
5. Cada operación se registra en `admin_audit_log`.
6. Los perfiles de prueba quedan disponibles en el selector del chat del administrador.
7. Si se elimina un perfil de prueba, las conversaciones antiguas conservan su `profile_snapshot`.

## 10. Perfil y contexto del agente

### 10.1 Perfil

El agente recibe el perfil de la conversación como un bloque de confianza dentro del prompt. El perfil se toma de `conversations.profile_snapshot`, no del perfil actual.

- En conversaciones de `USER`, la instantánea corresponde a su perfil personal al momento de crear la conversación.
- En conversaciones de `ADMIN`, la instantánea corresponde al perfil de prueba elegido. Toda conversación nueva tiene perfil.
- Si se edita un perfil, las conversaciones antiguas no cambian.
- El prompt debe incluir nivel, objetivo, días disponibles, horas semanales, estado del FTP, base de entrenamiento y equipamiento.
- Si falta un dato crítico, el agente puede responder declarando supuestos o entrar en modo `aclaracion`.
- Nunca debe inventar FTP, peso, lesiones ni disponibilidad.

### 10.2 Resumen de conversación

- Se conservan los últimos 6 mensajes completos.
- Los mensajes anteriores se resumen en `conversations.summary`.
- El resumen se actualiza cuando `message_count` supera un umbral, por ejemplo 10.
- Se usa `summary_until_sequence` para saber hasta dónde llega el resumen.
- El resumen no incluye el perfil; el perfil se envía aparte.
- La actualización del resumen puede hacerse con `BackgroundTasks` de FastAPI para no añadir latencia al usuario. No se usa una cola externa.

### 10.3 Uso de herramientas

Herramientas existentes:

- `calcular_zonas_potencia`.
- `calcular_tss`.
- `generar_plan_semanal`.

Reglas:

- No calcular manualmente si la herramienta puede hacerlo.
- Si faltan argumentos, pedir el dato antes de ejecutar.
- Si la herramienta devuelve error, corregir o pedir aclaración.
- Guardar las trazas en `messages.tool_calls`.

### 10.4 Onboarding, FTP y principiantes

El agente debe usar el perfil ya construido y no repetir preguntas de onboarding.

Reglas de comportamiento:

- Si `ftp_status = measured` y el usuario tiene potenciómetro, puede usar `calcular_zonas_potencia` y `calcular_tss` con el FTP real o declarado.
- Si `ftp_status = estimated`, puede usar el valor estimado solo como referencia aproximada. Debe indicar que es una estimación y no una medición.
- Si `ftp_status = unknown`, no debe preguntar el FTP en cada mensaje ni inventarlo. Debe usar `training_basis` para decidir:
  - `rpe`: percepción del esfuerzo, sensaciones y duración.
  - `heart_rate`: zonas por pulso, si hay pulsómetro.
  - `power`: solo si hay potenciómetro y un FTP utilizable.
- Si el usuario no tiene potenciómetro, no debe presentar zonas de potencia como si fueran precisas.
- `generar_plan_semanal` puede usarse sin FTP, siempre que haya nivel, días, objetivo y horas.
- Si faltan datos para una herramienta, el agente debe pedirlos una sola vez o proponer una alternativa sin esa herramienta.
- Si el usuario declaró que no conoce su FTP, el agente puede ofrecer una prueba de FTP como opción, pero no debe insistir ni bloquear la conversación.
- El agente debe explicar los términos técnicos en lenguaje sencillo cuando el nivel sea principiante.
- El agente no debe calcular ni estimar FTP por su cuenta; la estimación se calcula en el backend al guardar el perfil.

## 11. Frontend

### 11.1 Stack

- Next.js con App Router.
- React.
- TypeScript.
- Tailwind CSS.

### 11.2 Rutas

| Ruta | Acceso | Descripción |
|---|---|---|
| `/` | Público | Landing page. |
| `/register` | Público | Registro. |
| `/login` | Público | Inicio de sesión. |
| `/onboarding` | USER | Formulario inicial de perfil. |
| `/chat` | USER, ADMIN | Interfaz principal de conversaciones. |
| `/chat/[id]` | USER, ADMIN | Conversación concreta. |
| `/profile` | USER | Perfil personal del ciclista. |
| `/admin` | ADMIN | Resumen administrativo. |
| `/admin/users` | ADMIN | Gestión de usuarios y roles. |
| `/admin/assistant` | ADMIN | Configuración del asistente. |
| `/admin/test-profiles` | ADMIN | Gestión de perfiles de prueba. |
| `/admin/stats` | ADMIN | Estadísticas. |

### 11.3 Componentes principales

- `AuthProvider` o cliente de autenticación.
- `RegisterForm` con nombre, correo y contraseña.
- `UserMenu` que muestra solo el primer nombre del usuario.
- `ProtectedRoute` para USER y ADMIN.
- `AdminRoute` para ADMIN.
- `ApiClient` con manejo de JWT y errores 401.
- `ConversationSidebar`.
- `ChatWindow`.
- `MessageBubble`.
- `MarkdownRenderer` con sanitización.
- `OnboardingForm` multi-paso para el perfil inicial del USER.
- `ProfileForm` para editar el perfil personal del USER.
- `FTPStatusBadge` para mostrar si el FTP es medido, estimado o desconocido.
- `TrainingBasisSelect` para elegir potencia, pulso o percepción.
- `ProfileSelector` para que el ADMIN elija un perfil de prueba. No debe existir la opción “Sin perfil”.
- `TestProfilesTable`.
- `TestProfileForm`.
- `AdminUsersTable`.
- `AssistantSettingsForm`.
- `StatsCards`.

El chat del administrador debe mostrar el selector de perfil antes de crear la conversación. Una vez creada, el perfil queda fijo y se muestra como contexto de esa conversación.

### 11.4 Manejo del token

Para simplificar el proyecto académico:

- Guardar el JWT en `localStorage` o `sessionStorage`.
- Enviarlo en el encabezado `Authorization: Bearer <token>`.
- Si la API responde `401`, limpiar el token y redirigir a `/login`.

Esta decisión es aceptable para el alcance académico. En producción sería preferible usar cookies `httpOnly` y protecciones CSRF.

### 11.5 Renderizado de respuestas

- El backend devuelve `answer` en Markdown.
- El frontend lo renderiza con un renderizador de Markdown y sanitización.
- Si se usa `structured`, se pueden mostrar secciones, advertencias y preguntas de seguimiento por separado.
- No se debe inyectar HTML sin sanitizar.

### 11.6 Onboarding del perfil

El onboarding debe ser un formulario multi-paso, no una conversación con el agente.

Preguntas sugeridas:

- ¿Cuántos días por semana sales en bicicleta?
- ¿Cuánto dura una salida promedio?
- ¿Desde hace cuánto tiempo pedaleas?
- ¿Cuál es tu modalidad principal?
- ¿Cuál es tu objetivo?
- ¿Cuántos días por semana puedes entrenar realmente?
- ¿Tienes potenciómetro, pulsómetro o rodillo?
- ¿Conoces tu FTP?
- Si no lo conoces, ¿prefieres una estimación inicial o entrenar por sensación o pulso?

El formulario debe:

- Permitir continuar sin responder FTP, peso, edad o lesiones.
- Mostrar claramente la diferencia entre FTP medido y FTP estimado.
- Informar que la estimación es orientativa.
- Guardar el perfil y marcar `onboarding_completed`.
- Redirigir al chat después de completar el onboarding.
- Permitir editar todo desde `/profile`.

### 11.7 Nombre visible del usuario

- El formulario de registro incluye un campo de nombre completo.
- El nombre no es único y no se usa para iniciar sesión.
- El login sigue siendo únicamente con correo y contraseña.
- El backend guarda `full_name` con un máximo de 120 caracteres.
- El frontend muestra solo la primera palabra de `full_name`.
- Ejemplo: “María José de la Cruz” se muestra como “María”.
- Si el nombre contiene solo una palabra, se muestra esa palabra.
- El nombre completo puede verse en el perfil o en el panel administrativo.
- No se crea un campo separado de “primer nombre” en la base de datos; se deriva en el frontend.

## 12. Seguridad mínima

- Hash de contraseñas con Argon2 o bcrypt.
- JWT firmado con secreto seguro desde variables de entorno.
- Expiración de token.
- Verificación de `is_active` en cada petición.
- Autorización por rol para rutas administrativas.
- El rol `ADMIN` puede acceder al chat, pero no al contenido privado de conversaciones de otros usuarios.
- Verificación de propiedad en cada conversación y en cada perfil de prueba.
- Los perfiles de prueba no tienen credenciales ni pueden autenticarse.
- El onboarding no debe exigir peso, edad ni lesiones; son datos opcionales y sensibles.
- Las estimaciones de FTP son orientativas y no deben presentarse como mediciones.
- El seed de usuarios de prueba es solo para desarrollo y demostración. Sus credenciales no deben usarse en producción.
- Validación de entrada con Pydantic.
- Consultas parametrizadas mediante SQLAlchemy.
- CORS restringido al origen del frontend.
- Sanitización del Markdown en el frontend.
- No exponer hashes, secretos ni detalles internos de errores.
- No permitir que el frontend acceda directamente a PostgreSQL.
- No registrar contraseñas ni tokens en logs.

Debido a la ausencia de servicio de correo:

- No hay verificación de email.
- No hay recuperación de contraseña por correo.
- El administrador puede restablecer contraseñas.
- El usuario puede cambiar su contraseña si recuerda la actual.

## 13. Estadísticas administrativas

Se calculan con consultas SQL directas, sin tabla de eventos.

Métricas de usuarios reales, excluyendo `is_test = true`:

- Total de usuarios.
- Usuarios activos.
- Usuarios por rol.
- Registros recientes.
- Perfiles personales con onboarding completo o incompleto.
- Perfiles por estado de FTP: medido, estimado o desconocido.
- Total de conversaciones reales.
- Total de mensajes reales.
- Promedio de mensajes por conversación real.
- Conversaciones reales creadas en los últimos 7 o 30 días.
- Mensajes reales enviados en los últimos 7 o 30 días.
- Uso de herramientas, si se consulta `messages.tool_calls` de forma opcional.

Métricas separadas de pruebas del asistente:

- Total de conversaciones de prueba.
- Total de mensajes de prueba.
- Conversaciones de prueba por perfil de prueba.
- Conversaciones de prueba por modelo o configuración.
- Uso de herramientas en conversaciones de prueba.

No se incluyen textos de conversaciones en las estadísticas. Las conversaciones de administradores no se mezclan con las métricas de usuarios reales. Los perfiles de prueba tampoco cuentan como usuarios registrados.

## 14. Configuración y variables de entorno

Variables mínimas del backend:

- `DATABASE_URL`.
- `JWT_SECRET`.
- `JWT_EXPIRES_MINUTES`.
- `OLLAMA_BASE_URL`.
- `OLLAMA_MODEL`.
- `OLLAMA_TIMEOUT`.
- `CORS_ORIGINS`.
- `FRONTEND_URL`.

Variables del frontend:

- `NEXT_PUBLIC_API_URL`.

Los valores del asistente pueden venir de `assistant_settings` y usar `config.py` como respaldo.

## 15. Despliegue académico

Para desarrollo y demostración:

- PostgreSQL local o en Docker.
- Backend FastAPI con `uvicorn`.
- Frontend Next.js con `npm run dev`.
- Ollama local o en una máquina con GPU.

Se puede usar Docker Compose para levantar PostgreSQL, backend y frontend. Ollama puede añadirse al mismo compose si la máquina tiene recursos suficientes.

Colab no debe usarse como backend de producción del sitio web: las sesiones no son persistentes ni ofrecen disponibilidad estable. Puede usarse para experimentar con el modelo, pero la API web debe ejecutarse en un entorno persistente.

Creación inicial de la base:

- Ejecutar un único `schema.sql`.
- Ejecutar el seed de desarrollo con `python -m app.db.seed`.
- El seed crea usuarios y perfiles de prueba de forma idempotente.
- El seed no debe ejecutarse automáticamente al iniciar la aplicación.
- No se usan migraciones automáticas.
- Los cambios de esquema durante el desarrollo se hacen manualmente.

## 16. Fuera de alcance de esta versión

No se implementarán:

- Redis.
- Colas de trabajo externas.
- Servicio de correo.
- Verificación de email.
- Recuperación de contraseña por correo.
- Observabilidad avanzada con métricas y trazas.
- Migraciones con Alembic.
- Backups automáticos.
- Evaluación formal del agente.
- Almacenamiento de archivos, imágenes o rutas GPX.
- Streaming de respuestas.
- Refresh tokens.
- Rate limiting distribuido.
- Microservicios.
- Usuarios sin login o cuentas ficticias para representar perfiles de prueba. Los perfiles de prueba son datos, no usuarios.

Estas ausencias son aceptadas para un proyecto académico. Si el sistema crece, deben reevaluarse.

## 17. Criterios de aceptación

- Un visitante puede ver la landing page.
- Un usuario puede registrarse con nombre, correo y contraseña.
- Dos usuarios pueden tener el mismo nombre; el nombre no es único.
- El login se realiza únicamente con correo y contraseña.
- El frontend muestra solo el primer nombre del usuario.
- Un usuario puede iniciar sesión y cerrar sesión.
- Un usuario `USER` no puede acceder a rutas de administración.
- Un usuario `USER` tiene exactamente un perfil personal, creado al registrarse.
- Un usuario `USER` puede completar el onboarding sin conocer su FTP.
- Si el usuario no conoce su FTP, el perfil queda con `ftp_status = unknown` y el agente no lo pregunta repetidamente.
- Si hay datos suficientes, el backend puede guardar una estimación inicial de FTP marcada como orientativa.
- El agente usa percepción o pulso cuando no hay FTP o potenciómetro.
- Un usuario `USER` puede crear, listar, abrir, renombrar, archivar y eliminar sus conversaciones.
- Las conversaciones de un usuario no son accesibles por otro.
- Los mensajes persisten después de recargar la página o reiniciar el backend.
- El perfil personal se guarda y se usa en las respuestas del agente.
- El agente devuelve una respuesta estructurada y validada.
- El agente usa herramientas para zonas, TSS y planes semanales cuando corresponde.
- Un administrador puede acceder al chat y crear conversaciones seleccionando un perfil de prueba; no existe la opción “Sin perfil”.
- Un administrador puede crear, editar, duplicar, importar y eliminar sus perfiles de prueba.
- Un administrador puede crear un perfil genérico o incompleto para probar casos con datos faltantes.
- Un usuario `USER` no puede crear ni acceder a perfiles de prueba.
- Las conversaciones creadas por administradores se marcan como `is_test`.
- Las conversaciones conservan una instantánea del perfil usado.
- Un administrador puede listar usuarios y cambiar roles o estados.
- Un administrador puede activar o desactivar el asistente y editar su configuración.
- Un administrador puede ver estadísticas reales y estadísticas de prueba separadas.
- Las acciones administrativas quedan registradas en la auditoría.
- Los perfiles de prueba no aparecen como usuarios ni pueden iniciar sesión.
- El seed crea el administrador y los usuarios de prueba sin duplicarlos al ejecutarse más de una vez.
- Las contraseñas del seed se guardan hasheadas, nunca en texto plano.
- El seed no se ejecuta automáticamente al iniciar la aplicación.
- El frontend no se conecta directamente a PostgreSQL ni a Ollama.

## 18. Orden de implementación

1. Esquema PostgreSQL y modelos SQLAlchemy, incluidos `rider_profiles` y las nuevas columnas de `conversations`.
2. Seed de usuarios y perfiles de prueba en `app/db/seed.py`.
3. Configuración, base de datos y seguridad JWT.
4. Registro y login con nombre, correo y contraseña.
5. Perfil personal del usuario y creación automática al registrarse.
6. Onboarding inicial con frecuencia, duración, experiencia, objetivo, equipamiento y estado del FTP.
7. Cálculo de `weekly_hours` inicial, `ftp_status`, `ftp_estimated_watts`, `ftp_confidence` y `training_basis`.
8. Gestión de perfiles de prueba para administradores con los mismos campos de onboarding.
9. Conversaciones y mensajes con `rider_profile_id`, `profile_snapshot` e `is_test`.
10. Integración del agente con persistencia, lectura del perfil y reglas para FTP medido, estimado o desconocido.
11. Contrato estructurado y validación de respuestas.
12. Acceso del administrador al chat y selector de perfiles de prueba.
13. Panel administrativo de usuarios.
14. Configuración del asistente y auditoría.
15. Estadísticas reales y de prueba separadas.
16. Frontend: landing, autenticación, onboarding, chat, perfil, perfiles de prueba y administración.
17. Pruebas manuales de los criterios de aceptación.
