# Arquitectura y plan — Free Pedal

## 1. Estado verificado

- Supabase CLI está vinculado a **FreePedalFoundation**.
- La migración base fue aplicada.
- `.env.local` está configurado sin documentar secretos.
- Existe un usuario `USER` de prueba.
- Se verificaron login, listado de conversaciones y detalle.
- Next.js 16 usa `connection()` en páginas dinámicas.
- La capa visual, artefactos, calendario, herramientas y límites de solicitud ya están implementados.

La migración de paridad `20261128100000_python_parity.sql` y la migración forward de proveedores `20261128120000_ai_provider_deepseek.sql` quedan versionadas en esta rama. **No se aplicaron remotamente ni se contactó Supabase, Ollama o DeepSeek durante esta tarea.**

## 2. Arquitectura

```text
Next.js App Router
  ├─ Server Components: páginas y datos iniciales
  ├─ Route Handlers: APIs autenticadas
  ├─ Supabase Auth + PostgreSQL + RLS
  └─ AI provider factory (server-only)
       ├─ Ollama
       └─ DeepSeek
```

- `backend/` y `origin/backend` se usan sólo como fuente de referencia.
- Toda mutación valida sesión, rol, propiedad y esquema Zod.
- El navegador no recibe service-role keys, API keys de proveedores ni acceso directo a Ollama o DeepSeek.
- `lib/ai/contracts.ts` define mensajes, herramientas, formato JSON, uso y resultados compartidos; `lib/ai/provider.ts` selecciona el cliente configurado.
- Las herramientas de entrenamiento son deterministas.
- Los artefactos se guardan en `messages.metadata`; el estado editable del calendario vive en `training_sessions`.

## 3. Modelo de datos de paridad

### `rider_profiles`

Campos personales/test, FTP medido/estimado/desconocido, confianza, peso, nivel y fuente, modalidad, objetivo, disponibilidad, horas/salidas, duración media, base de entrenamiento, experiencia, onboarding, limitaciones, equipamiento, preferencias y unidades.

Restricciones:

- Una etiqueta única por dueño.
- Un perfil personal y un perfil predeterminado por dueño.
- Rangos FTP 50–2000 W, peso 30–200 kg, horas 1–40, días 1–7.
- Trigger que crea “Mi perfil” para nuevos USER.

### `conversations`

Extiende el modelo base con:

- `rider_profile_id` y `profile_snapshot`.
- `is_test`, `status`, `summary`.
- `summary_until_sequence`, `summary_updated_at`.
- `model`, `message_count`, `last_message_at`.

USER usa su perfil personal. ADMIN debe seleccionar un perfil de prueba propio. La creación guarda un snapshot completo del perfil.

### `messages`

Conserva `client_message_id`, `metadata` y artefactos. Agrega:

- `sequence` único por conversación.
- `structured`, `scope`, `tool_calls`, `usage`.

`append_chat_turn` reemplaza al RPC base en la migración forward:

- Bloqueo por conversación.
- Idempotencia por `client_message_id`.
- Dos secuencias consecutivas.
- Persistencia atómica de scope, structured, tools, usage y metadata.
- Actualización de título, contador y fechas.

### `assistant_settings`

Incluye `provider` (`ollama` por defecto o `deepseek`), `model` específico del proveedor, `num_predict`, `num_ctx`, `scope_prompt`, `summary_prompt`, `scope_check` y `updated_by`. La migración forward sólo agrega el default si falta la fila y nunca sobrescribe una configuración existente.

### `admin_audit_log`

Registra acciones sensibles con admin, acción, target y detalles JSON.

### `admin_stats`

Función SQL `admin_stats(group, days)` con `security definer` y validación ADMIN. Devuelve agregados de usuarios, perfiles, conversaciones, mensajes y alcance sin texto privado.

## 4. Perfiles y onboarding

- Derivación determinista de horas semanales, nivel y rango FTP.
- Bases de entrenamiento: potencia, frecuencia cardíaca o RPE.
- FTP measured/estimated/unknown con confianza.
- `GET/PUT/PATCH /api/profile/me`.
- `POST /api/profile/me/onboarding`.
- Pantallas `/onboarding` y `/profile` integradas con AppShell.

## 5. Conversaciones y agente

- Creación con snapshot de perfil.
- Historial reciente por secuencia.
- Resumen incremental síncrono cada 12 mensajes; un fallo de resumen no descarta el turno guardado.
- Contrato estructurado del coach: estado, respuesta directa, recomendaciones, plan, justificación, supuestos, advertencias, preguntas y fuentes.
- Markdown se renderiza desde la respuesta estructurada.
- Los artefactos siguen construyéndose desde resultados deterministas de herramientas.
- Scope, tools, usage, provider y structured se persisten en columnas/metadata propias.
- DeepSeek usa `/chat/completions` con `stream:false`, thinking deshabilitado, function calling, `response_format:json_object`, timeout y cancelación; sus errores 401/403, 429 y 5xx se traducen a errores tipados y seguros.

## 6. Administración

APIs:

```text
GET/PATCH          /api/admin/users
GET/PATCH          /api/admin/users/[id]
POST               /api/admin/users/[id]/reset-password
GET/POST           /api/admin/test-profiles
POST               /api/admin/test-profiles/import
GET/PATCH/DELETE   /api/admin/test-profiles/[id]
POST               /api/admin/test-profiles/[id]/duplicate
GET/PUT            /api/admin/assistant
GET                /api/admin/audit-log
GET                /api/admin/stats/[group]
PATCH              /api/auth/password
```

Reglas:

- ADMIN activo para todas las operaciones administrativas.
- No degradar/desactivar la propia cuenta.
- No degradar/desactivar al último ADMIN activo.
- Perfiles de prueba sólo del ADMIN dueño.
- Cambios de proveedor/modelo validados contra el proveedor seleccionado antes de guardar. La UI sugiere un modelo por defecto, pero no reemplaza el modelo guardado sin una acción explícita.
- Contraseña propia reautenticada; reset administrativo con service client.
- Tras cambiar contraseña, resetear contraseña, cambiar rol o cambiar estado activo se revocan todas las sesiones refresh con Admin API (`global`). El access token JWT puede seguir válido hasta su expiración.
- El cliente actual se limpia con sign-out local cuando corresponde.
- Rol/estado se reevalúan en cada request mediante DAL/RLS.
- Las mutaciones administrativas de usuarios y perfiles de prueba se ejecutan con su audit insert en una transacción RPC.
- La configuración del asistente usa un RPC transaccional con validación de proveedor, modelo, rangos y prompts; UPDATE directo autenticado está revocado.
- Los resets de contraseña usan un outbox de auditoría `pending → completed/failed`. Si la finalización falla después de Auth, el registro pending queda visible para conciliación.

Pantallas:

- `/admin`, `/admin/users`, `/admin/test-profiles`.
- `/admin/assistant`, `/admin/stats`, `/admin/audit`.

## 7. Seed

`npm run seed` ejecuta `scripts/seed.ts` con `tsx`.

Requisitos:

- `SEED_ADMIN_PASSWORD`.
- `SEED_USER_PASSWORD`.
- Configuración Supabase válida.

Crea lo faltante y reutiliza lo existente sin sobrescribir rol, estado activo, perfiles completados, configuración del asistente ni la selección default de perfiles de prueba del ADMIN. El default sólo se inicializa cuando el ADMIN se crea por primera vez o cuando no existe ningún default y el seed está completando datos faltantes. No usa contraseñas reales hardcodeadas y nunca corre automáticamente.

## 8. Límites y seguridad

- JSON cap de 64 KiB con `413`.
- Rate limit por usuario: 10 mensajes/minuto y 2 concurrentes.
- Preview E2E protegido por `E2E_PREVIEW` + `E2E_PREVIEW_SECRET` + header.
- El limitador es por instancia; producción debe usar uno distribuido.
- Las políticas RLS de calendario validan conversación/mensaje del mismo dueño.
- Los perfiles personales no se pueden eliminar; las conversaciones nuevas exigen perfil y snapshot válidos.
- Los campos inmutables de conversación no tienen grant UPDATE directo; sólo `title` y `status`.
- INSERT/UPDATE/DELETE directos autenticados están revocados en messages, rider_profiles y admin_audit_log.
- El seed es no destructivo y conserva rol/estado de usuarios existentes y el default de perfil de prueba elegido por el ADMIN.
- Los proveedores pagos facturan tokens de entrada y salida. Un turno de chat puede realizar hasta ocho llamadas del agente: clasificación de alcance con reintento, loop de herramientas acotado, síntesis estructurada y reparación. Los resultados de herramientas, reintentos y prompts de reparación también suman tokens.
- El resumen incremental puede agregar una llamada cada 12 mensajes y queda fuera del presupuesto de ocho llamadas del agente.
- Los límites de requests y concurrencia por instancia no son límites monetarios. Producción requiere spend limits monetarios, monitoreo de uso y presupuestos/alertas del proveedor cuando estén disponibles.
- Operación de DeepSeek: monitorear uso y gasto, configurar límites monetarios y alertas, acotar `max_tokens`, mantener rate/concurrency limits y deshabilitar el asistente o cambiar de proveedor si se agota la cuota.
- La documentación oficial de [DeepSeek](https://api-docs.deepseek.com/) es la fuente de precios y uso actuales; no se asumen features de billing específicos.
- `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL` y `DEEPSEEK_MODEL` se leen sólo en el servidor. La key nunca se serializa hacia el cliente ni se incluye en errores.
- DeepSeek recibe prompts, historial reciente, snapshots de perfil y resultados de herramientas. Ollama sigue disponible para mantener ese procesamiento en un runtime autohospedado.

## 9. Plan de implementación aprobado

| Fase | Resultado | Aceptación |
|---|---|---|
| 0. Dirección | PRODUCT/DESIGN y sistema visual | Tokens y reglas documentados |
| 1. Fundación | AppShell, landing, imágenes | 375/768/1440 sin overflow |
| 2. Artefactos | Métricas, charts, tablas, checklists | Metadata válida y fallback legacy |
| 3. Chat | Respuestas enriquecidas | Artefactos y prosa coexistente |
| 4. Calendario | Sesiones persistidas | Guardado idempotente y RLS |
| 5. Herramientas | Cálculos deterministas | Mismos resultados que tests |
| 6. Paridad Python | Perfiles, admin, structured, resumen, seed | Contratos y pantallas completos |
| 7. QA | Unit, build, Playwright, axe | Gates en verde |

## 10. Verificación

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
git diff --check
bash -n supabase/tests/chat_turn_concurrency.sh
```

Playwright usa servidores locales con preview habilitado y deshabilitado. No contacta Supabase, Ollama ni DeepSeek.

## 11. Pendientes y riesgos

- Aplicar las migraciones de paridad y de proveedores al entorno Supabase correspondiente.
- Configurar y validar DeepSeek contra un entorno descartable antes de habilitarlo en producción.
- Ejecutar pruebas RLS con usuarios reales en un entorno descartable.
- Reemplazar el rate limiter local por uno distribuido en producción.
- El build puede emitir logs genéricos de redirects durante prerender; si aparece un error de ruta, se debe investigar.
- Importación Strava/Garmin, tendencias históricas, arrastrar/soltar y recurrencia siguen diferidos.
