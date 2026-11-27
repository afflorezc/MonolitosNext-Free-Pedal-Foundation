# Arquitectura y plan — Free Pedal

## 1. Estado verificado

Estado funcional verificado por el equipo antes de esta iteración visual:

- Supabase CLI está vinculado al proyecto **FreePedalFoundation**.
- La migración base fue aplicada.
- `.env.local` está configurado; no se documentan ni copian sus valores.
- Existe un usuario `USER` de prueba.
- Se verificaron login, listado de conversaciones y apertura del detalle.
- Se aplicó la corrección de Next.js 16 mediante `connection()` en las páginas dinámicas.
- El flujo principal utiliza Next.js App Router, Route Handlers, Supabase y Ollama del lado del servidor.

Esta iteración agrega la capa visual, los artefactos enriquecidos, el calendario y las herramientas deterministas. La nueva migración `20261127130000_training_sessions.sql` queda versionada; su aplicación remota no se realiza en esta tarea.

## 2. Arquitectura general

```text
Navegador
  ├─ Landing, auth y shell de aplicación
  ├─ Chat con artefactos visuales
  ├─ Calendario de sesiones
  └─ Herramientas deterministas
          │
          ▼
Next.js App Router / Route Handlers
  ├─ Supabase Auth + PostgreSQL + RLS
  └─ Ollama, exclusivamente desde el servidor
```

Decisiones:

- Next.js 16, React 19, TypeScript y Tailwind CSS 4.
- Supabase SSR para sesiones y acceso a datos.
- RLS y validación de propiedad en el servidor.
- Ollama no recibe ni devuelve HTML, SVG ni JSON arbitrario de artefactos.
- Los cálculos de FTP, TSS y planes semanales son deterministas.
- `backend/` se conserva como referencia y no forma parte de esta modificación.

## 3. Arquitectura visual

### 3.1 Tokens

| Token | Valor |
|---|---|
| Canvas | `#F2F4ED` |
| Paper | `#FCFDF9` |
| Ink / pine | `#17352B` |
| Signal | `#BD3F20` |
| Sky | `#B8D8E5` |
| Muted | `#52665D` |
| Borde de control | `#7B8D83` |
| Línea decorativa | `#CBD5C8` |

La identidad conserva bosque, naranja y cielo. El contraste de texto principal es alto; el borde de control separa los componentes interactivos de las líneas meramente decorativas.

### 3.2 Tipografía

- **Archivo Variable** para cuerpo, navegación, formularios y datos.
- **Barlow Condensed** para titulares de landing y numerales del calendario.
- Escala UI: 14/16/18 px.
- Escala de títulos de app: 24/30/36 px.
- Titular de landing: 56/72 px.
- Números tabulares para métricas y fechas.

### 3.3 App shell

- Header compartido con Chat, Calendario y Herramientas.
- Drawer móvil basado en `<dialog>` nativo, con cierre por Escape y retorno de foco.
- Sidebar de conversaciones en pine para escritorio.
- Prosa limitada a 65–75 caracteres; artefactos hasta 1120 px.
- Mobile calendar en formato agenda; escritorio en tabla semanal.
- Superficies planas, bordes de 1 px y sombras sólo para overlays.

### 3.4 Landing e imágenes

- Hero con `next/image`, prioridad de carga y `sizes` explícitos.
- Imagen de apoyo lazy-loaded.
- Sección de prueba de producto con datos **sintéticos claramente rotulados**.
- La imagen también se reutiliza en el shell de autenticación.
- Las imágenes se sirven localmente desde `public/images/landing/`.

## 4. Contrato de artefactos

Cada artefacto incluye:

```ts
{
  schemaVersion: 1,
  id: string,
  title: string,
  source: string,
  type: "metric_grid" | "chart" | "data_table" | "checklist" | "calendar_plan",
  data: unknown
}
```

Responsabilidades:

- `lib/artifacts/schemas.ts`: validación Zod compartida.
- `lib/artifacts/types.ts`: tipos públicos.
- `lib/artifacts/builders.ts`: construcción determinista desde resultados de herramientas.
- `lib/artifacts/index.ts`: parsing seguro y normalización de metadata.
- `components/artifacts/artifact-renderer.tsx`: selección por tipo y aislamiento de errores.

Reglas:

- Máximo seis artefactos por respuesta.
- Tamaños y cantidades acotados por esquema.
- Metadata inválida se descarta sin romper la prosa.
- Los mensajes legacy sin artefactos siguen funcionando.
- Recharts se carga dinámicamente sólo cuando existe un gráfico.
- Cada gráfico ofrece nombre, descripción y tabla equivalente.
- Las tablas Markdown y las task lists de GFM se renderizan con estilos accesibles.

## 5. Persistencia de artefactos

Los artefactos se guardan como snapshot en `messages.metadata`:

```ts
MessageMetadata {
  artifactVersion?: 1;
  artifacts?: AssistantArtifact[];
  followUpQuestions?: string[];
  disclaimer?: string;
  scope?: { inScope; category; confidence };
  toolsUsed?: Array<{ name; arguments; result }>;
  model?: string;
  elapsedSeconds?: number;
  toolIterations?: number;
  usage?: { promptTokens; completionTokens };
}
```

La columna ya es `jsonb not null default '{}'`. El RPC `append_chat_turn` ya persiste metadata del asistente, por lo que no se necesita una tabla adicional para artefactos.

El mapeo de filas valida la metadata antes de enviarla al cliente.

## 6. Calendario de entrenamiento

### 6.1 Modelo `public.training_sessions`

| Campo | Tipo | Notas |
|---|---|---|
| `id` | `uuid` | PK |
| `user_id` | `uuid` | FK a `profiles`, cascade |
| `conversation_id` | `uuid` | FK opcional, cascade |
| `source_message_id` | `uuid` | FK opcional, `SET NULL` |
| `source_key` | `text` | Clave estable de idempotencia |
| `session_date` | `date` | Fecha sin hora |
| `title` | `text` | Sesión |
| `zone` | `text` | Zona opcional |
| `description` | `text` | Descripción opcional |
| `duration_minutes` | `integer` | 1–1440 |
| `intensity_ftp_pct` | `numeric(5,1)` | 0–300 |
| `estimated_tss` | `numeric(8,1)` | 0–10000 |
| `status` | `text` | `planned`, `completed`, `skipped` |
| `notes` | `text` | Notas del usuario |
| `created_at` / `updated_at` | `timestamptz` | Auditoría básica |

Índice y restricciones:

- `training_sessions_user_date_idx (user_id, session_date)`.
- `UNIQUE (user_id, source_key)`.
- Trigger de `updated_at`.
- RLS para lectura, inserción, actualización y eliminación propias.
- Políticas limitadas a perfiles activos.

### 6.2 Fechas y zona horaria

- Fechas de calendario en `YYYY-MM-DD`.
- Semana basada en lunes.
- Zona horaria explícita en artefactos y consultas.
- Predeterminada: `America/Argentina/Buenos_Aires`.
- La aritmética de fecha usa UTC internamente para evitar derivas de medianoche.

### 6.3 API

```text
GET    /api/calendar?week=YYYY-MM-DD
POST   /api/plans/save
PATCH  /api/calendar/[id]
DELETE /api/calendar/[id]
POST   /api/tools/calculate
```

`POST /api/plans/save` es idempotente por `source_key`. Si el plan proviene de una conversación, el servidor valida la propiedad de la conversación y del mensaje de origen.

### 6.4 Límites de solicitud

- `readJson` limita los cuerpos JSON a 64 KiB y responde `413` antes del parseo del esquema.
- Message POST aplica 10 solicitudes por usuario cada 60 segundos y un máximo de 2 solicitudes concurrentes.
- Las respuestas `429` incluyen `Retry-After`.
- El limitador es por instancia; producción debe agregar un presupuesto distribuido de tasa/costo.

## 7. Herramientas y chat enriquecido

### Herramientas

- `/tools` permite calcular zonas, TSS y planes sin IA.
- Reutiliza las mismas funciones que el agente.
- Los resultados usan el mismo renderizador de artefactos.
- Los planes semanales pueden guardarse en el calendario.

### Chat

- `AssistantMessage` separa prosa, artefactos, preguntas de seguimiento y avisos.
- Copiar respuesta y reintentar envíos fallidos.
- Anuncios de estado enfocados, sin `aria-live` sobre todo el historial.
- Auto-scroll sólo cuando el usuario está cerca del final.
- Artefactos de calendario con acción “Guardar en calendario”.

## 8. Roadmap aprobado

### Fase 0 — Dirección y baseline

- Crear `PRODUCT.md` y `DESIGN.md`.
- Documentar tokens, tipografía, layout y accesibilidad.

**Aceptación:** dirección escrita y gates existentes en verde.

### Fase 1 — Fundación visual

- Incorporar Archivo y Barlow Condensed.
- Implementar tokens, superficies, foco y AppShell.
- Rediseñar landing e autenticación con imágenes locales.

**Aceptación:** layouts 375/768/1440 sin overflow; hero con dimensiones estables; drawer accesible.

### Fase 2 — Motor de artefactos

- Contratos Zod, builders y normalización de metadata.
- Métricas, gráficos, tablas, checklists y calendarios.

**Aceptación:** pruebas de artefactos válidos, inválidos, legacy y límites.

### Fase 3 — Chat enriquecido

- Renderizador, Recharts dinámico, tablas equivalentes.
- Follow-ups, copia, reintento y estados de carga.

**Aceptación:** una conversación fixture muestra los cinco tipos y los mensajes legacy siguen legibles.

### Fase 4 — Calendario

- Migración, capa de datos, API y página.
- Edición de fecha, estado y notas; eliminación.

**Aceptación:** guardado idempotente, RLS documentada, agenda móvil y grilla desktop.

### Fase 5 — Herramientas

- Workspace y endpoint de cálculo.
- Guardado de planes con `source_key` estable.

**Aceptación:** resultados coinciden con las pruebas deterministas existentes.

### Fase 6 — QA y documentación

- Unit tests, build, lint, typecheck.
- Playwright y axe en mobile/tablet/desktop.
- Actualizar README y arquitectura.

**Aceptación:** todos los gates ejecutados y resultados reportados sin inventar PASS.

## 9. Verificación

```bash
npm run lint
npm run typecheck
npm test
npm run build
git diff --check
bash -n supabase/tests/chat_turn_concurrency.sh
```

Playwright:

```bash
npx playwright install chromium
E2E_PREVIEW=true E2E_PREVIEW_SECRET='local-secret' npm run test:e2e
```

La suite usa servidores Next locales y una ruta de preview protegida por `E2E_PREVIEW`, `E2E_PREVIEW_SECRET` y el header `x-e2e-preview-secret`. No contacta Supabase ni Ollama. El POST de IA se mockea; las herramientas y el calendario se ejercitan contra Route Handlers locales. Un segundo servidor con preview deshabilitado verifica respuestas reales `404` y `401`.

## 10. Riesgos y alcance diferido

- La migración de calendario debe aplicarse al entorno Supabase correspondiente antes de usar esa función en producción.
- El modelo puede no invocar una herramienta en cada consulta; Herramientas ofrece una ruta determinista alternativa.
- La metadata legacy debe tolerarse sin artefactos.
- Recharts se carga sólo bajo demanda para proteger el bundle.
- No se incluyen importación Strava/Garmin, tendencias históricas, arrastrar y soltar, recurrencia, dark mode, administración ni despliegue en esta iteración.
