# Arquitectura — Free Pedal

Free Pedal es una aplicación web Full Stack para la asistencia en el entrenamiento de ciclismo amateur. Está construida como un monolito Next.js con App Router, autenticación y persistencia en Supabase, y un runtime de agente especializado que combina un modelo de lenguaje con herramientas deterministas de cálculo.

El sistema no utiliza un backend separado. Las páginas, los Route Handlers, la lógica de dominio, el acceso a datos y la integración con el proveedor de IA viven en el mismo proyecto Next.js. El navegador nunca accede directamente a PostgreSQL ni al proveedor de IA.

## 1. Vista general

```mermaid
flowchart LR
    U[Usuario USER / ADMIN] --> B[Next.js App Router]
    B --> RSC[Server Components]
    B --> CC[Client Components]
    RSC --> SVC[Servicios de dominio]
    CC -->|fetch /api| RH[Route Handlers]
    RH --> SVC
    SVC --> SB[Supabase]
    SB --> PG[(PostgreSQL + RLS)]
    SB --> AUTH[Supabase Auth]
    SVC --> AI[Proveedor de IA]
    AI --> LLM[Modelo de lenguaje]
```

La aplicación se apoya en cuatro piezas principales:

- **Next.js** para renderizado, rutas, API y composición de interfaz.
- **Supabase** para autenticación, PostgreSQL, RLS y almacenamiento de datos.
- **Un proveedor de IA** accedido exclusivamente desde el servidor.
- **Servicios de dominio en TypeScript** que contienen perfiles, conversaciones, agente, administración, calendario y estadísticas.

## 2. Estilo arquitectónico

La arquitectura sigue un enfoque de monolito modular. No hay microservicios ni una API externa separada. La separación se hace por capas y por módulos de dominio dentro del mismo proyecto.

Los Route Handlers son la frontera HTTP. No contienen reglas de negocio ni consultas directas a Supabase: validan la entrada, autentican, delegan en un servicio y traducen el resultado a una respuesta JSON.

Los Server Components se usan para cargar datos iniciales y proteger páginas. Los Client Components se reservan para interacción, estado local, chat, formularios, filtros y diálogos.

Las mutaciones sensibles se ejecutan en el servidor. La interfaz nunca recibe claves de servicio, claves de proveedores de IA ni acceso directo a la base de datos.

## 3. Organización del código

```text
app/
├── (páginas públicas y privadas)
├── api/
│   ├── auth/
│   ├── profile/
│   ├── conversations/
│   ├── calendar/
│   ├── plans/
│   ├── tools/
│   ├── admin/
│   └── health/
├── admin/
├── calendar/
├── chat/
├── onboarding/
├── profile/
├── login/
├── register/
└── layout.tsx

components/
├── admin/
├── artifacts/
├── calendar/
├── chat/
├── profile/
├── tools/
├── auth-form.tsx
├── app-header.tsx
├── assistant-message.tsx
└── ...

lib/
├── ai/
│   ├── agent.ts
│   ├── provider.ts
│   ├── contracts.ts
│   ├── models.ts
│   ├── prompts.ts
│   ├── schemas.ts
│   ├── tools.ts
│   ├── openai-compatible.ts
│   ├── deepseek.ts
│   └── ollama.ts
├── admin/
├── api/
├── artifacts/
├── auth/
├── calendar/
├── client/
├── conversations/
├── data/
├── profiles/
├── supabase/
├── validation/
└── types.ts

supabase/
├── migrations/
└── tests/

scripts/
└── seed.mts

tests/
e2e/
docs/
```

`lib/server` no existe como carpeta separada en esta versión; la frontera servidor/cliente se marca mediante `server-only` en los módulos que usan Supabase, claves o servicios internos.

## 4. Autenticación y autorización

La autenticación se delega en Supabase Auth con email y contraseña. La sesión se mantiene mediante cookies gestionadas por `@supabase/ssr`.

El flujo de autenticación se distribuye así:

- `app/api/auth/register` crea la cuenta en Supabase Auth.
- `app/api/auth/login` inicia sesión y devuelve el usuario de aplicación.
- `app/api/auth/logout` cierra la sesión local.
- `app/api/auth/password` reautentica y actualiza la contraseña.
- `lib/auth/dal.ts` contiene las funciones de lectura de sesión y los guards de servidor.

Los roles son `USER` y `ADMIN`. El rol se lee desde `profiles`, no solo desde el token. Las funciones `requireUser`, `requireActiveUser` y `requireAdmin` validan la sesión y el estado actual del usuario en cada operación protegida.

`proxy.ts` se ejecuta en el runtime de Next.js como Proxy del App Router. Su función es refrescar de forma optimista la sesión de Supabase, no sustituir la autorización. La autorización real se hace en páginas, layouts y Route Handlers mediante la DAL.

Las rutas administrativas exigen un ADMIN activo. Las páginas de calendario y herramientas redirigen a `/admin` si son accedidas por un ADMIN. El chat está disponible para ambos roles; un ADMIN conversa usando sus perfiles de prueba.

La revocación de sesiones se realiza con la Admin API de Supabase en cambios de contraseña, rol o estado activo. El access token puede seguir existiendo hasta su expiración, pero la aplicación vuelve a validar el usuario y su estado en cada request protegido.

## 5. Modelo de datos

La base de datos es PostgreSQL gestionada por Supabase. El acceso directo desde el cliente está restringido por RLS y las escrituras sensibles se realizan mediante RPCs o con el cliente de servicio en el servidor.

### `profiles`

Extiende la información de `auth.users`. Contiene nombre completo, email, rol, estado activo, fecha de creación, actualización y último login. Es la entidad que determina si un usuario puede operar y qué permisos tiene.

### `rider_profiles`

Contiene los perfiles de ciclista. Un `USER` posee un perfil personal. Un `ADMIN` puede poseer varios perfiles de prueba.

Almacena:

- etiqueta y tipo de perfil (`personal` o `test`);
- estado del FTP (`measured`, `estimated`, `unknown`);
- FTP medido, estimado, mínimo y máximo;
- confianza del FTP y del nivel;
- peso, nivel, origen del nivel y modalidad;
- objetivo, días disponibles, horas semanales, salidas y duración media;
- base de entrenamiento (`power`, `heart_rate`, `rpe`);
- experiencia, onboarding completado, limitaciones;
- equipamiento y preferencias en `JSONB`.

La combinación de estado de onboarding, datos del perfil y fechas de creación/actualización permite distinguir un perfil recién creado de uno editado manualmente. El perfil personal se crea automáticamente al registrar un `USER`.

### `conversations`

Representa una conversación perteneciente a un usuario. Guarda el perfil utilizado en el momento de crearla mediante `profile_snapshot`, de modo que editar el perfil después no cambia el contexto de conversaciones antiguas.

Incluye:

- usuario propietario;
- perfil asociado y snapshot;
- indicador `is_test` para conversaciones de administradores;
- título, estado (`active` o `archived`);
- resumen incremental y secuencia hasta la que se resume;
- modelo usado;
- contador de mensajes y fechas.

### `messages`

Contiene los mensajes de usuario y asistente. La secuencia es única por conversación.

Los mensajes del asistente pueden guardar:

- contenido final en Markdown;
- objeto estructurado validado;
- clasificación de alcance;
- trazas de herramientas;
- uso de tokens y metadatos de ejecución;
- metadatos adicionales, como artefactos y preguntas de seguimiento.

### `training_sessions`

Persiste el calendario de entrenamiento. Cada sesión está vinculada a un usuario y, opcionalmente, a una conversación y a un mensaje de origen. Tiene clave idempotente, fecha, título, zona, descripción, duración, intensidad, TSS estimado, estado y notas.

### `assistant_settings`

Es un registro único de configuración del asistente. Define:

- proveedor (`ollama`, `deepseek` u `openai`);
- modelo;
- temperatura;
- límites de tokens y contexto;
- prompts del sistema, alcance y resumen;
- activación del control de alcance;
- estado del asistente;
- administrador que actualizó la configuración.

### `admin_audit_log`

Registra acciones administrativas sensibles. Guarda administrador, acción, tipo e identificador del recurso, detalles en `JSONB`, estado y fechas.

### RPCs y transacciones

Las operaciones que deben ser atómicas se ejecutan en funciones de PostgreSQL:

- `append_chat_turn` guarda el mensaje del usuario, el mensaje del asistente, secuencias, metadatos, contadores y fechas en una sola transacción.
- `update_personal_profile_rpc` actualiza el perfil personal.
- Las RPCs administrativas gestionan usuarios, perfiles de prueba y configuración del asistente junto con su registro de auditoría.
- `admin_stats` devuelve agregados administrativos sin exponer texto privado de conversaciones.

Las escrituras directas sobre `messages`, `rider_profiles` y `admin_audit_log` están revocadas para usuarios autenticados. La aplicación usa el cliente de servicio solo desde el servidor.

## 6. Flujo de una conversación

1. El usuario envía un mensaje desde un Client Component del chat.
2. El cliente llama a `POST /api/conversations/[id]/messages`.
3. El Route Handler valida el cuerpo con Zod.
4. La DAL obtiene el usuario y verifica que la conversación le pertenezca.
5. Se aplica el rate limit por usuario.
6. Se cargan el perfil snapshot, el resumen y los últimos mensajes.
7. El agente clasifica el alcance de la consulta.
8. Si la consulta está fuera de alcance, devuelve una respuesta de rechazo.
9. Si está dentro de alcance, ejecuta el bucle de herramientas.
10. Se sintetiza una respuesta estructurada.
11. Se valida el JSON y, si falla, se intenta una reparación.
12. Se construye el Markdown final y los artefactos.
13. Se guardan ambos mensajes con `append_chat_turn`.
14. Se actualiza el resumen si se alcanzó el umbral.
15. El cliente recibe los mensajes persistidos y actualiza la interfaz.

La conversación conserva el perfil usado en su creación. Cambiar el perfil después no altera conversaciones existentes; para usar el perfil actualizado se crea una conversación nueva.

## 7. Runtime del agente

El agente está implementado en TypeScript en `lib/ai/agent.ts`.

El pipeline tiene estas etapas:

- clasificación de alcance con un prompt específico;
- construcción del contexto con perfil, resumen e historial;
- bucle acotado de herramientas;
- síntesis de una respuesta estructurada;
- reparación de JSON si la validación falla;
- renderizado de la respuesta final;
- construcción de artefactos a partir de resultados de herramientas.

El agente tiene un presupuesto máximo de llamadas al modelo y un número máximo de iteraciones de herramientas. También existe un deadline y cancelación por request.

### Proveedores

La integración con modelos se abstrae mediante una interfaz común. Los proveedores disponibles son:

- Ollama, para ejecución local;
- DeepSeek;
- APIs compatibles con OpenAI, incluyendo OpenCode.

El proveedor y el modelo se seleccionan desde la configuración administrativa. Las claves y URLs de proveedor viven exclusivamente en el servidor. El cliente compatible con OpenAI incorpora fallback para herramientas y modo JSON cuando el proveedor no soporta alguna capacidad.

### Prompting

El comportamiento del asistente se define en `lib/ai/prompts.ts`:

- `COACH_SYSTEM` define identidad, dominio, límites, herramientas y estilo.
- `SCOPE_SYSTEM` clasifica si la consulta pertenece al dominio.
- `COACH_RESPONSE_SYSTEM` define el contrato de respuesta estructurada.
- `SUMMARY_SYSTEM` define cómo resumir conversaciones.
- `COACH_REPAIR_SYSTEM` repara respuestas JSON inválidas.

El asistente está especializado en ciclismo amateur y rechaza consultas fuera de alcance. No emite diagnósticos médicos ni inventa datos fisiológicos.

### Herramientas

Las herramientas deterministas viven en `lib/ai/tools.ts`:

- `calcular_zonas_potencia`;
- `calcular_tss`;
- `generar_plan_semanal`.

El modelo no calcula estas métricas libremente. Cuando corresponde, invoca la herramienta y usa su resultado. Las trazas se guardan en el mensaje.

### Artefactos

Los resultados de herramientas se transforman en artefactos visuales: métricas, gráficos, tablas, checklists y planes de calendario. Los artefactos se guardan en los metadatos del mensaje y se renderizan en el chat.

### Resumen

El resumen de conversación se actualiza cuando se alcanza el umbral configurado. Conserva objetivos, restricciones, limitaciones y decisiones, sin reemplazar al perfil ni inventar información. Si el resumen falla, el turno ya guardado no se pierde.

### Respuesta visible

El Markdown que muestra el chat se construye únicamente con:

- respuesta principal;
- recomendaciones, si existen;
- advertencias, si existen.

Las preguntas de seguimiento no forman parte del Markdown: se muestran como botones desde los metadatos del mensaje. Los planes y resultados de herramientas se muestran en sus artefactos correspondientes.

## 8. Perfil, onboarding y herramientas del usuario

El registro crea un perfil personal vacío. El onboarding permite completar el perfil sin exigir FTP, peso, edad ni lesiones. El nivel y el rango de FTP estimado se calculan de forma determinista.

La vista de perfil muestra un resumen y un formulario editable. Si el usuario no completó onboarding pero tampoco editó manualmente el perfil, se muestra un aviso con el mensaje explicativo y el botón para completarlo. Si el perfil fue editado manualmente, el aviso deja de mostrarse aunque el onboarding siga incompleto.

La vista de herramientas precarga el FTP del perfil y bloquea zonas y TSS cuando no existe un FTP medido o estimado. La pestaña de plan precarga nivel, días, objetivo y horas semanales. Si el usuario cambia el nivel del perfil para el cálculo, se le pregunta si desea actualizar el perfil.

## 9. Interfaz y rutas

Las rutas principales son:

- `/` — landing.
- `/login` y `/register` — autenticación.
- `/onboarding` — configuración inicial del perfil.
- `/profile` — perfil personal del `USER`.
- `/chat` y `/chat/[id]` — conversaciones.
- `/calendar` — calendario semanal.
- `/tools` — calculadoras deterministas.
- `/admin` — resumen administrativo.
- `/admin/users` — usuarios y roles.
- `/admin/test-profiles` — perfiles de prueba.
- `/admin/assistant` — configuración del asistente.
- `/admin/stats` — estadísticas agregadas.
- `/admin/audit` — auditoría administrativa.

El panel administrativo comparte un layout persistente con navegación en pestañas. Los administradores ven Chat, Perfiles y Admin; no ven Calendario ni Herramientas.

La interfaz usa Tailwind CSS 4 y un sistema visual basado en papel claro, tinta verde, naranja de señal y acentos de estado. Los formularios, tablas, diálogos y tarjetas comparten radios, bordes, sombras y patrones de foco.

## 10. Administración

El panel administrativo permite:

- listar usuarios, cambiar roles y activar o desactivar cuentas;
- restablecer contraseñas;
- crear, editar, duplicar, importar y eliminar perfiles de prueba;
- configurar proveedor, modelo, prompts y parámetros del asistente;
- consultar estadísticas de usuarios, perfiles, conversaciones, mensajes y alcance;
- consultar el registro de auditoría.

Los perfiles de prueba no son usuarios: son datos propiedad de un administrador y no pueden iniciar sesión. Las conversaciones de administradores se marcan como `is_test` y se separan de las métricas reales.

## 11. Persistencia y transacciones

La estrategia es mantener transacciones cortas. La lectura del perfil, el historial y el resumen ocurre antes de llamar al modelo. La llamada al proveedor de IA no mantiene una transacción abierta. Después de obtener la respuesta, se abre una transacción corta para persistir los mensajes y metadatos.

Las operaciones administrativas agrupan la mutación y su auditoría. La idempotencia de mensajes se apoya en `client_message_id` y en la RPC de persistencia.

## 12. Seguridad

La seguridad se apoya en varias capas:

- Supabase Auth con cookies de sesión y RLS.
- Guards de servidor para sesión, usuario activo y rol.
- Verificación de propiedad en conversaciones, perfiles y sesiones de calendario.
- Claves de servicio y de proveedores de IA solo en el servidor.
- Validación de entrada y salida con Zod.
- Límite de tamaño de JSON.
- Rate limit por usuario en el envío de mensajes.
- Sanitización del Markdown antes de renderizarlo.
- Errores de proveedor traducidos a errores seguros sin exponer claves ni respuestas internas.
- Auditoría de acciones administrativas.

El rate limiter actual es por instancia. En un despliegue con múltiples instancias requeriría un almacenamiento distribuido.

## 13. Configuración y despliegue

La aplicación se ejecuta en el runtime Node.js de Next.js, requerido por Supabase, el cliente de IA y el hashing de contraseñas.

Las variables principales son:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `OPENCODE_API_KEY`, `OPENAI_API_KEY` o `DEEPSEEK_API_KEY`
- `OPENCODE_BASE_URL`, `OPENCODE_MODELS_URL`, `OPENCODE_MODEL`
- `OLLAMA_BASE_URL` para desarrollo local

Supabase Auth debe tener el proveedor Email habilitado y la confirmación de correo desactivada para el flujo actual. La URL del sitio y las Redirect URLs deben incluir el entorno local y el dominio de producción.

El despliegue puede realizarse en Vercel u otro host Node. Si se usa Ollama, el servidor debe ser accesible desde el backend; no se ejecuta dentro del despliegue de Vercel.

## 14. Alcance actual del asistente

El agente trabaja con el perfil del ciclista, el historial reciente, el resumen y los resultados de herramientas deterministas. No consulta todavía un corpus documental ni fuentes web externas.

Por ese motivo, las respuestas están fundamentadas en:

- los datos explícitos del perfil;
- el historial de la conversación;
- cálculos deterministas de zonas, TSS y plan semanal;
- las reglas del dominio y los límites definidos en los prompts.

La incorporación futura de un corpus interno, recuperación de evidencia y citas verificables requeriría nuevas tablas de conocimiento, embeddings, recuperación híbrida, evidencia estructurada y persistencia de citas por mensaje.
