# Free Pedal

Aplicación web Full Stack de entrenamiento para ciclismo amateur con asistente de inteligencia artificial especializado, persistencia en Supabase, control de acceso por roles, herramientas de cálculo deterministas y calendario semanal de sesiones.

## Integrantes

- `Mario Andrés Alvarez Isaza` — `mario.alvarezi@udea.edu.co`
- `Camilo Benavides Ramirez` — `camilo.benavides@udea.edu.co`
- `Andrés Felipe Flórez Correa` — `[andresf.florezc@udea.edu.co]`

## Despliegue y Demostración

- **URL pública de la aplicación:** `https://monolitos-next-free-pedal-foundatio.vercel.app/`
- **URL Video de demostración:** `[Enlace Video]`

---

## Especialidad y alcance del asistente

**Especialidad:** Entrenamiento deportivo en ciclismo amateur (ruta, MTB, gravel y ciclismo indoor).

**Alcance permitido:**
- Planificación semanal, estructura de sesiones, volumen e intensidad.
- Métricas y terminología del ciclismo (FTP, TSS, zonas de potencia, frecuencia cardíaca, cadencia, VO2max y umbral).
- Nutrición e hidratación deportiva aplicadas al ciclismo.
- Recuperación, descanso y prevención básica de sobrecarga.
- Equipamiento, ajustes básicos y seguridad en carretera.

**Límites del sistema:**
- Rechaza y reconduce cualquier consulta ajena al dominio (programación, finanzas, matemáticas generales, historia, tareas académicas, entre otros).
- No emite diagnósticos médicos ni prescribe tratamientos; ante dolor o lesión recomienda consultar a un profesional sanitario.
- No inventa datos fisiológicos ausentes (por ejemplo, si el usuario no tiene FTP registrado, prioriza RPE o frecuencia cardíaca).

---

## Tecnologías y arquitectura

### Stack tecnológico

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Recharts (carga dinámica para gráficos).
- **Backend:** Next.js Route Handlers (`app/api/**`), validación estricta de entradas y salidas con Zod.
- **Base de datos y autenticación:** Supabase (PostgreSQL, Supabase Auth con sesiones basadas en cookies y Row Level Security).
- **Proveedores de IA:** Abstracción exclusivamente del lado del servidor compatible con OpenCode / OpenAI-compatible, DeepSeek y Ollama.
- **Pruebas:** Vitest (pruebas unitarias y de contratos) y Playwright + axe-core (pruebas de extremo a extremo y accesibilidad).

### Flujo de arquitectura

```text
Usuario (Navegador)
   │
   ▼  HTTPS + cookies de sesión
Interfaz web (Next.js / React)
   │
   ▼  POST /api/conversations/[id]/messages
API Backend (Route Handlers + Validación Zod + Rate Limit)
   │
   ├──► Clasificador de alcance (Scope Prompt)
   ├──► Carga de perfil, resumen e historial (Supabase PostgreSQL)
   ├──► Bucle acotado de herramientas deterministas (Zonas, TSS, Plan semanal)
   ├──► Síntesis JSON validada por esquema (Proveedor de IA)
   │
   ▼
Persistencia atómica en Supabase + Respuesta estructurada al cliente
```

Todas las credenciales de proveedores de IA (`OPENCODE_API_KEY`, `OPENAI_API_KEY`, `DEEPSEEK_API_KEY`) y la clave de servicio de Supabase permanecen exclusivamente en el servidor y nunca se exponen al navegador.

---

## Modelo de datos

Las tablas principales en PostgreSQL (Supabase) son:

- **`profiles`:** Datos de cuenta vinculados a `auth.users`, rol (`USER` o `ADMIN`), estado activo (`is_active`) y fecha de último acceso.
- **`rider_profiles`:** Perfiles personales de atletas y perfiles de prueba administrados por `ADMIN`; almacena nivel, modalidad, objetivo, estado del FTP (`measured`, `estimated`, `unknown`), equipamiento y estado de onboarding.
- **`conversations`:** Conversaciones con snapshot inmutable del perfil del ciclista, indicador de conversación real o de prueba (`is_test`), estado (`active` o `archived`), resumen incremental, modelo utilizado y contador de mensajes.
- **`messages`:** Mensajes ordenados por secuencia con contenido en Markdown, respuesta estructurada del asistente, clasificación de alcance, trazas de llamadas a herramientas y consumo de tokens.
- **`training_sessions`:** Sesiones guardadas en el calendario del usuario con clave idempotente (`source_key`), fecha, zona, duración, TSS estimado, estado y notas.
- **`assistant_settings`:** Configuración global del asistente (proveedor, modelo, temperatura, límites de tokens y contexto, `system_prompt`, `scope_prompt`, `summary_prompt` y banderas de control).
- **`admin_audit_log`:** Registro de auditoría para acciones administrativas sensibles (cambios de rol, activación/desactivación, restablecimiento de contraseñas y cambios de configuración del asistente).

### Migraciones

Deben aplicarse en orden dentro de Supabase:

```text
supabase/migrations/20261127000000_init_free_pedal.sql
supabase/migrations/20261127130000_training_sessions.sql
supabase/migrations/20261128100000_python_parity.sql
supabase/migrations/20261128110000_fix_admin_user_role_cast.sql
supabase/migrations/20261128120000_ai_provider_deepseek.sql
supabase/migrations/20261128130000_openai_compatible_provider.sql
```

---

## Proveedor de IA, System Prompt y herramientas

### Proveedores soportados

La selección de proveedor y modelo se gestiona en tiempo de ejecución desde `/admin/assistant` (almacenado en `assistant_settings`):

- **OpenCode / OpenAI-compatible** (`provider: "openai"`): configurado por defecto para `beam-free` mediante `OPENCODE_API_KEY`, `OPENCODE_BASE_URL` / `OPENAI_BASE_URL` (`https://opencode.ai/inference/go/openai/v1`). Incluye control de esfuerzo de razonamiento (`reasoning_effort: "low"`) y respaldo automático si el proveedor rechaza parámetros opcionales.
- **DeepSeek** (`provider: "deepseek"`): usa `DEEPSEEK_API_KEY` y `deepseek-flash` / `deepseek-chat`.
- **Ollama** (`provider: "ollama"`): ejecución local para entornos de desarrollo autoalojados (`llama3.1`).

### System Prompt y especialización

El comportamiento del asistente se define en [lib/ai/prompts.ts](lib/ai/prompts.ts) mediante cuatro piezas principales:

1. **`COACH_SYSTEM`:** Define la identidad (*Free Pedal Coach*), el dominio permitido en ciclismo amateur, los límites estrictos (rechazo de temas fuera de alcance, prohibición de diagnósticos médicos y de invención de datos), las instrucciones de invocación de herramientas y el estilo de respuesta en español internacional neutro.
2. **`SCOPE_SYSTEM`:** Clasificador previo que evalúa si la consulta pertenece al dominio (`entrenamiento`, `nutricion`, `terminologia`, `rutina`, `recuperacion`, `equipamiento`, `seguridad` o `fuera_de_alcance`) y devuelve un JSON validado por esquema.
3. **`COACH_RESPONSE_SYSTEM`:** Exige salida JSON estricta conforme a `COACH_RESPONSE_JSON_SCHEMA` (`estado`, `respuesta_directa`, `recomendaciones`, `plan_semanal`, `justificacion`, `supuestos`, `advertencias`, `preguntas_seguimiento`, `fuentes`).
4. **`SUMMARY_SYSTEM`:** Resume incrementalmente las conversaciones cada 12 mensajes preservando objetivos, restricciones y decisiones sin inventar hechos.

### Herramientas deterministas

Las métricas numéricas no se delegan al criterio libre del modelo; se calculan en [lib/ai/tools.ts](lib/ai/tools.ts):
- `calcular_zonas_potencia`: calcula las 7 zonas de Coggan a partir del FTP.
- `calcular_tss`: estima el Training Stress Score e intensidad relativa de una sesión.
- `generar_plan_semanal`: construye una distribución semanal adaptada al nivel, días disponibles, horas y objetivo.

---

## Funcionalidades por rol y rutas principales

### Páginas de la aplicación

- `/` — Página de presentación con vista de ejemplo del plan semanal.
- `/login` y `/register` — Autenticación y registro con redirección a configuración inicial.
- `/onboarding` y `/profile` — Captura y edición del perfil deportivo del ciclista.
- `/chat` y `/chat/[id]` — Gestión de conversaciones y sala de chat con tablas, gráficos y planes guardables.
- `/calendar` — Vista semanal de sesiones planificadas, completadas u omitidas.
- `/tools` — Calculadoras deterministas directas de zonas, TSS y plan semanal.
- `/admin`, `/admin/users`, `/admin/test-profiles`, `/admin/assistant`, `/admin/stats`, `/admin/audit` — Panel exclusivo para `ADMIN`.

### Endpoints principales

```text
POST   /api/auth/register
POST   /api/auth/login
POST   /api/auth/logout
PATCH  /api/auth/password

GET/PUT/PATCH /api/profile/me
POST          /api/profile/me/onboarding

GET/POST         /api/conversations
GET/PATCH/DELETE /api/conversations/[id]
POST             /api/conversations/[id]/messages

GET/POST     /api/calendar
PATCH/DELETE /api/calendar/[id]
POST         /api/plans/save
POST         /api/tools/calculate

GET/POST         /api/admin/users
GET/PATCH        /api/admin/users/[id]
POST             /api/admin/users/[id]/reset-password
GET/POST         /api/admin/test-profiles
POST             /api/admin/test-profiles/import
GET/PATCH/DELETE /api/admin/test-profiles/[id]
POST             /api/admin/test-profiles/[id]/duplicate
GET/PUT          /api/admin/assistant
GET              /api/admin/audit-log
GET              /api/admin/stats/[group]
```

---

## Instalación, configuración y ejecución local

1. **Instalar dependencias** desde la raíz del proyecto:

   ```bash
   npm install
   ```

2. **Configurar variables de entorno:** copiar `.env.example` a `.env.local` y completar las credenciales correspondientes (nunca publicar `.env` ni `.env.local` en el repositorio):

   ```bash
   cp .env.example .env.local
   ```

   Variables principales:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - Proveedor remoto recomendado para despliegue: `OPENCODE_API_KEY`, `OPENCODE_BASE_URL`, `OPENCODE_MODELS_URL`, `OPENCODE_MODEL` (o `DEEPSEEK_API_KEY`)
   - Proveedor local opcional: `OLLAMA_BASE_URL`

3. **Configurar la autenticación en Supabase** antes de aplicar migraciones:

   En el dashboard de Supabase, abrir **Authentication → Providers → Email** y verificar que:

   - el proveedor **Email** esté habilitado;
   - **Allow new users to sign up** esté activo;
   - **Confirm email** esté desactivado.

   La aplicación actual no incluye una ruta de callback para procesar enlaces de confirmación, por lo que el registro y el login deben funcionar sin confirmación previa. Si más adelante se activa la confirmación, será necesario implementar el flujo de verificación correspondiente.

   En **Authentication → URL Configuration** configurar:

   - **Site URL:** `http://localhost:3000`
   - **Redirect URLs:** `http://localhost:3000/**` y `http://127.0.0.1:3000/**`

   Para producción, agregar también el dominio público de la aplicación.

   Opcionalmente, para desarrollo:

   - desactivar CAPTCHA;
   - usar una longitud mínima de contraseña de 8 caracteres;
   - revisar los rate limits de autenticación si se van a hacer pruebas repetidas.

4. **Aplicar migraciones en Supabase** en el orden listado en la sección de Modelo de datos.

5. **Ejecutar seed opcional (idempotente):**

   ```bash
   SEED_ADMIN_PASSWORD="..." SEED_USER_PASSWORD="..." npm run seed
   ```

   Crea cuentas iniciales de demostración, perfiles y configuración inicial del asistente sin sobrescribir registros existentes.

   Usuarios de prueba creados por el seed para desarrollo y demostración:

   | Correo | Nombre completo | Rol | Contraseña |
   |---|---|---|---|
   | `admin@example.com` | Administrador de Prueba | `ADMIN` | `Admin123!` |
   | `principiante@example.com` | María José de la Cruz | `USER` | `User123!` |
   | `intermedio@example.com` | Carlos Andrés Intermedio | `USER` | `User123!` |

   Son credenciales exclusivas para desarrollo o demostración. Si un usuario ya existía con otra contraseña, el seed no la sobrescribe.

6. **Iniciar el servidor de desarrollo:**

   ```bash
   npm run dev
   ```

   Acceder a `http://localhost:3000`.

---

## Seguridad y límites de uso

- Validación de roles y propiedad de recursos en el servidor (los usuarios `USER` solo acceden a sus propias conversaciones, perfiles y calendario; las rutas `/api/admin/**` exigen rol `ADMIN`).
- Políticas RLS en Supabase y mutaciones administrativas mediante funciones RPC transaccionales con registro en `admin_audit_log`.
- Revocación global de sesiones ante cambios de contraseña, rol o estado activo.
- Límite de tamaño de cuerpo JSON de 64 KiB (`413`), límite de tasa de 10 solicitudes por minuto y 2 concurrentes por usuario en el envío de mensajes (`429` con `Retry-After`).

---

## Pruebas y verificación

La batería de casos de prueba del asistente (consultas de dominio, fuera de alcance e incertidumbre) y la guía de demostración se encuentran documentadas en [docs/pruebas-asistente.md](docs/pruebas-asistente.md).

Comandos de verificación técnica del proyecto:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```
