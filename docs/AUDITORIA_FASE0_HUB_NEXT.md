# SmartFlow Hub Next — Fase 0: auditoría de solo lectura

- Fecha: 2026-11-21 · Autor: Claude Code (Sonnet 5.5) · Rama `main`, HEAD `91c2a4e`
- Alcance: repositorio local. **No se tocó producción, Firestore, Meta, secretos ni despliegues.** Único cambio: este archivo y las entradas de continuidad.
- Referencia: especificación "SmartFlow Hub Next" (HiloChat como referencia funcional). SmartFlow Suite (propiedades) queda fuera.

## 0. Cómo leer este informe

- **DATA FACT** = leído en código/reglas/tests de este repo. **INFERENCE** = deducción mía. **NO VERIFICADO** = requiere producción o documentación externa.
- No leí los datos reales de Firestore ni el tráfico de Meta: no puedo afirmar qué campos existen hoy en producción, solo qué permite el código y las reglas.
- Tests ejecutados hoy sobre el árbol de trabajo (incluye cambios sin commitear): frontend **603/603**, functions **230/230**. No ejecuté `test:rules` ni `test:storage-rules` (requieren emuladores).
- Archivos grandes NO leídos completos: `PROJECT_STATE.md` (leí líneas 1-556 de 3099), `functions/src/index.ts` (5.569 líneas; leí webhooks, auth de endpoints de IA, dedup y cuota), `ConversationsPageView`, `MainLayout`, `storage.rules` (solo rutas).

## 1. Inventario técnico (DATA FACT)

**Stack:** React 19 + Vite 8 + TypeScript 6 + Tailwind 4 + Zustand; Firebase (Auth, Firestore, Storage, Hosting, Functions Node 22). Proyecto GCP `paneles-solares-bcs-mx` (nombre heredado de un origen solar). 177 archivos TS/TSX en `src`.

**Rutas (`src/routes/AppRouter.tsx`)**
- Públicas: `/login`, `/acceso` (PIN), `/checkout`, `/pay/:id`.
- Auth sin tenant: `/mi-turno`, `/onboarding`, `/switch-tenant`, `/enter-tenant/:tenantId`, `/access-pending`.
- Tenant (guards `ProtectedRoute` → `TenantResolvedGuard` → `RoleGuard`/`FeatureGuard`/`ToolGuard`): `dashboard`, `conversaciones`, `crm`, `cotizaciones`, `catalogo`, `paquetes`, `agenda`, `ai-agent`, `multi-agent`, `auditoria`, `pagos`, `tareas`, `tienda`, `suscripcion`, `academia`, `partners`, `admin-mail`, `usuarios`, `configuracion`, `integraciones`.
- SuperAdmin: `super-admin`, `/tools`, `/agente-global`, `/marketing`, `/qa-live-video` (guard propio).

**Módulos (LOC aprox.):** conversations 3.863 · superadmin 3.882 · auth 2.199 · quotes 1.666 · users 1.517 · payments 1.321 · catalog 1.199 · settings 1.033 · crm 989 · dashboard 755 · integrations 716 · auditor 670 · admin-mail 632 · ai-agent 554 · multi-agent 476 · marketplace 476 · qa 776 · chat-live-video 525.

**Cloud Functions (`functions/src/index.ts` es un monolito de 5.569 líneas, ~38 exports + 2 en archivos aparte)**
- Webhooks HTTP: `whatsappWebhook`, `metaWebhook` (IG/FB), `inboundEmailV2` (Basic Auth + SendGrid).
- IA: `chatWithAgent` (prueba del panel), `generateMarketingImage`, `generateSocialMediaContent`; el autopilot vive dentro de los webhooks (modelo global Claude con respaldo OpenAI, `aiModel.ts`, `strictAgentPrompt.ts`).
- Mensajería: `sendWhatsappMessage`, `sendMetaMessage`, `completeWhatsappEmbeddedSignup`, `saveManualWhatsAppConfig`, `getWhatsappNumbers` (solo SuperAdmin), `chatLiveVideo`, `liveVideoQa`.
- Acceso: `loginWithPin`, `loginWithDevice`, `setVendorPin`, `registerDevice`, `revokeDevice`, `setMembershipActive`, `acceptTenantInvite`, `getTenantAccessOverview`.
- Operación: `claimConversation`, `setOperationalStatus`, `tickPresence`, asignación round-robin transaccional (`autoAssign.ts`).
- Pagos: `verifyPaypalOrder`, `create/capturePaymentRequestPaypalOrder`.
- Programadas: `checkWindowExpiry`, `checkSilentLeads`, `checkSubscriptionRenewals`, `sendOnboardingFollowups`; trigger `onTenantCreatedAutomation`, `processOutboundEmail`.

**Colecciones Firestore (con regla):** `memberships`, `users`, `tenants`, `settings/{tenantId}`, `leads`, `quotes`, `packages`, `catalog`, `agenda_items`, `notifications`, `tasks`, `conversations/{id}/messages`, `integrations`, `marketing_connections`, `payment_requests`, `public_payment_links`, `user_presence`, `work_sessions`, `work_status_events`, `trusted_devices`, `vendor_credentials`/`login_handles` (cerradas al cliente), `available_tools`, `config`, `admin_emails`, `landing_blog_posts`, `security_audit`, `whatsapp_message_dedup`, `paypal_orders`, `tenant_onboarding_states`.
**Usadas sin regla propia (deniegan al cliente por defecto):** `meta_message_dedup`, `usage`, `integration_logs` (solo Functions, correcto) y **`superadmin_marketing_history`**, que `MarketingView.tsx:486,555` lee/escribe **desde el cliente** → INFERENCE: falla para todos, incluido SuperAdmin. NO VERIFICADO en runtime.

**Storage:** rutas `quotes`, `logos`, `catalog`, `chat-attachments`, `whatsapp-media`, `media-library`, `tenants/*/ai-agent`, `agent-global`, `admin_attachments`, `chat-live-video`, `live-video-qa` + deny por defecto.

**Pruebas:** vitest front 40 archivos, functions 14 archivos; reglas Firestore (59 casos) y Storage con emulador (no ejecutados hoy).

## 2. Hallazgos de seguridad y datos (formato EXPECTED / ACTUAL / IMPACT / RECOMMENDATION)

Ordenados por prioridad. Ninguno está corregido; requieren tu autorización antes de tocar reglas o producción.

### S1 — P1 · Plan, features, estado y cuotas son escribibles por el Admin del propio negocio
- EXPECTED: plan, módulos contratados, estado de suscripción y cuotas los decide la plataforma (server-side).
- ACTUAL: `firestore.rules:152-154` (`tenants`: `update` por `isTenantAdmin`, sin restricción de campos) y `:198-206` (`settings/{tenantId}`: `write` por `isTenantAdmin`, y por el `createdBy`). `features` se lee de `settings` (`FeatureGuard.tsx`, `chatWithAgent` `index.ts:1586`), y `whatsappQuota` de `tenants`. `FeatureGuard`/`ToolGuard` son solo cliente. Además `tenants` permite `create` a cualquier autenticado y `OnboardingService` fija plan/features desde el navegador.
- IMPACT: un Owner/Admin puede activar módulos de pago (`hasAiAgent`, auditor, etc.), subir su cupo de IA (20→300/mes en `chatWithAgent`), reiniciar `whatsappQuota` o reactivar un tenant suspendido, sin pasar por cobro. Contradice la meta del spec de planes/créditos controlados.
- NO VERIFICADO: si existe enforcement server-side de `status: suspended` en el resto de `index.ts`.
- RECOMMENDATION: mover `plan/status/features/whatsappQuota` a un documento solo-Admin-SDK (p. ej. `tenant_entitlements/{tenantId}`) y que reglas y Functions lean de ahí; las reglas actuales deben impedir que `update` toque esos campos (`affectedKeys().hasOnly(...)`). Migración con doble lectura (ver §6).

### S2 — P1 · `public_payment_links` es enumerable sin autenticación
- EXPECTED: un cliente solo puede abrir el link que recibió.
- ACTUAL: `firestore.rules:490-491` `allow read: if true;` incluye `list`. El snapshot contiene `tenantId`, `businessName`, `customer`, `concept`, `amount`, `whatsappPhone` (`PaymentService.ts`).
- IMPACT: cualquiera puede listar la colección completa y obtener clientes, montos y teléfonos de todos los negocios.
- RECOMMENDATION: dividir en `allow get: if true; allow list: if false;`. Verificar que los IDs sean no adivinables (NO VERIFICADO cómo se genera `request.id`). `PublicPaymentView` solo hace `get`, así que no debería romper.

### S3 — P1 · Endpoints de IA abiertos a cualquier usuario autenticado, sin cuota ni rol
- ACTUAL: `generateMarketingImage` (`index.ts:1752`) solo exige `request.auth`; llama `gpt-image-1` (costo por imagen) sin tenant, rol ni límite. `generateSocialMediaContent` (`:4709`) igual, con Gemini; la clave va en la URL (`:4881`, riesgo de aparecer en logs).
- IMPACT: cualquier cuenta creada puede consumir tu presupuesto de OpenAI/Gemini.
- RECOMMENDATION: exigir SuperAdmin o membership activa + `usageEvents` con tope diario; enviar la clave de Gemini por header.

### S4 — P2 · Secretos en documentos legibles por el navegador
- `integrations` (token de acceso de Meta, `appSecret`, `verifyToken`) se lee por Owner/Admin desde el cliente (`firestore.rules:317`): el token es observable por el navegador de cualquier admin del negocio.
- `AIAgentConfig.apiKey` (`types/index.ts:29`, input en `AIAgentView.tsx:273-280`) se guarda en `settings`, legible por **todos** los miembros; el servidor usa solo `OPENAI_API_KEY` del entorno, así que el campo no sirve y invita a pegar una clave real.
- `.env` de producción incluye `VITE_META_WEBHOOK_VERIFY_TOKEN` (queda en el bundle). NO VERIFICADO si coincide con `WHATSAPP_VERIFY_TOKEN`/`META_VERIFY_TOKEN` de Functions; no imprimí valores.
- RECOMMENDATION: tokens de integración a Secret Manager o subcolección solo-Admin-SDK con proyección segura al cliente; eliminar el campo/input `apiKey`; quitar el verify token del frontend. Rotación solo con tu autorización.

### S5 — P2 · Mensajes alterables por el asesor asignado
- ACTUAL: `conversations/{id}/messages` `allow write` (`firestore.rules:294-299`) cubre create/update/delete para Admin y asesor asignado. Un asesor puede editar o borrar mensajes entrantes, cambiar `status`/`direction`, o fabricar mensajes. `conversations` update tampoco limita campos al asesor (p. ej. `status`, `unreadCount`).
- IMPACT: pierde valor como evidencia para Auditor IA, disputas y atribución de ventas.
- RECOMMENDATION: mensajes append-only desde el cliente (solo notas internas), todo lo demás por Functions; limitar `affectedKeys()` en `conversations` para asesores.

### S6 — P2 · El SuperAdmin entra a negocios sin bitácora
- ACTUAL: `TenantEntryView`/impersonación es cliente; no hay escritura en `security_audit` (la bitácora existe solo para el rescate break-glass, `index.ts:2991`). `isSuperAdmin()` en reglas acepta UID/email fijos sin `email_verified`.
- RECOMMENDATION: callable `enterTenant` que valide y registre en `security_audit`; exigir `email_verified` en la regla por email.

### S7 — P2 · Los webhooks procesan solo el primer evento del lote
- ACTUAL: `whatsappWebhook` usa `entry[0].changes[0].value.messages[0]` (`index.ts:846-910`); `metaWebhook` equivalente. Si Meta agrupa varios mensajes/cambios en un POST, el resto se descarta y, con 200, no hay reintento.
- NO VERIFICADO: frecuencia real de lotes; **verificar documentación vigente de Meta antes de actuar** (regla dura del proyecto).
- RECOMMENDATION: iterar entradas/cambios/mensajes con el dedup transaccional que ya existe; la validación de firma (HMAC, `timingSafeEqual`) ya es correcta y obligatoria.

### Menores (P3)
- `config/{docId}` legible por cualquier autenticado (base global del agente, `rules:264`).
- CSP con `'unsafe-inline'` y `'unsafe-eval'` (`firebase.json`).
- Rate limit de webhook en `Map` en memoria por instancia (`index.ts:76`), no distribuido.
- `memberships` update por Admin sin restricción de campos (puede cambiar `role`, `allowedTools`).
- `Guia_Agente_IA_Iguana_Park_CCSS.pdf` y `.claude/` sin seguir; `functions/lib` versionado y desincronizado de `src`.

### Ya correcto (no reabrir)
Firma HMAC obligatoria y comparación en tiempo constante; dedup de WhatsApp transaccional (`index.ts:1189-1203`); aislamiento por tenant en reglas de leads/conversaciones/catálogo con tests; `chatWithAgent` valida membership; credenciales PIN y `work_sessions` cerradas al cliente; `getWhatsappNumbers` valida SuperAdmin; `inboundEmailV2` con Basic Auth; `.env` ignorado por Git (solo `.env.qalocal` versionado, sin secretos).

## 3. Brechas contra la especificación

| Spec | Estado real | Brecha |
|---|---|---|
| §4 Multitenant, RBAC | Existe: `memberships` por `{uid}_{tenantId}`, roles Owner/Admin/Asesor Comercial/Técnico/Solo lectura + `allowedTools`, reglas con tests. | Roles distintos a los 6 del spec (no hay `SALES_MANAGER`, `TENANT_ADMIN` vs `TENANT_OWNER` sí equivalen). `tenantId` lo resuelve el servidor en `chatWithAgent`/envíos, pero **plan/features no** (S1). Ojo: el uid de PIN se comparte entre negocios clonados (riesgo estructural ya documentado). |
| §5 Modelo de datos | Hay `tenants`, `memberships`, `integrations` (=channels), `leads`, `conversations`, `messages`, `quotes`, `catalog`, `settings.aiAgentConfig`. | Faltan: `contacts` (hoy el contacto vive dentro de lead/conversación), `deals`, `orders` (hay `payment_requests` y `quotes`), `agentConfigs` versionadas, `knowledgeSources`, `automationRules`, `usageEvents` (solo `usage/{tenant}.chatAgent`), `auditLogs` generales, `conversionEvents`. Dominio heredado de solar (`Lead.clientType` Residencial/Comercial/Industrial; `Quote.panelsCount`, `Package.powerKw`). |
| §6 Onboarding A–F | `MagicOnboardingView`/`OnboardingService` crean negocio y eligen herramientas; `tenant_onboarding_states` (solo servidor). | No existe wizard de agente con estados `NOT_STARTED/DRAFT/COMPLETE/BLOCKED`, guardado progresivo ni checklist de activación. Leído a nivel de rutas/servicio, no a fondo. |
| §7 Mi Agente IA | `AIAgentView` (554 LOC): configurar, subir conocimiento, probar; `GlobalAgentView` (base global del SuperAdmin); modo estricto por negocio. | Sin versionado ni rollback; sin simulador de regresión; el chat de prueba (`chatWithAgent`) **no usa Claude ni el modo estricto**, o sea no prueba lo que corre en producción; sin aprobación humana de cambios sensibles; campo `apiKey` obsoleto (S4). |
| §8 Orquestación | Webhook → resolver tenant por `phoneNumberId` → firma → dedup transaccional → conversación → asignación round-robin → autopilot → respuesta. Esperar al agente antes del 200 ya se resolvió. | Solo primer evento del lote (S7); sin cola/retries propios ni `correlationId`; rate limit en memoria; sin kill-switch del agente auditado (hay `status: bot_handling` por conversación). |
| §9 Inteligencia/CAPI | El webhook **captura** `referral` y `ctwa_clid` en `adAttribution` del lead (`index.ts:1010-1015`). | No hay venta confirmada → evento CAPI, ni deduplicación, ni transmisión, ni métricas CPA/CAC/costo por conversación. Dashboard sin definiciones explícitas. |
| §10 UX | Menú plano de ~20 ítems filtrado por rol/feature (`navigationAccess.ts`). | Ver §4 (propuesta). Correcciones observadas por el spec **confirmadas en código**: ver Q1/Q2 abajo. |
| §11 No funcionales | Responsive trabajado; reglas con tests; logs de consola, no estructurados. | Sin logs estructurados ni métricas; backups/restauración no documentados en el repo (NO VERIFICADO fuera). |

### Q1 — SmartFlow Score engañoso (DATA FACT)
`SmartFlowScoreService.ts`: `paymentScore = 85` fijo ("Placeholder", 10 % del total) y `totalConvs/totalLeads || 1`. Con **cero datos**: velocidad = 100, conversión = 0, actividad = 0, pagos = 85 → **score ≈ 49** mostrado como si fuera medición real.

### Q2 — Auditor IA marca "Bajo Desempeño" sin datos (DATA FACT)
`QualityAuditorView.tsx:143-157`: asesor con 0 conversaciones → `score 0` → etiqueta roja "Bajo Desempeño" y sentimiento "Crítico"; el promedio global también cae a 0. Además el score es `archivadas/total` (+2 por positivo, −10 por crítico): "archivada" no equivale a "venta confirmada". Coincide con la corrección que pide el spec (`SIN DATOS`).

## 4. Diseño UX propuesto (sin sustituir código aún)

Menú de 5 entradas; las rutas actuales se conservan (redirecciones, cero pérdida de URLs):

| Nuevo | Contiene (rutas actuales) | Visible para |
|---|---|---|
| **Inicio** | `dashboard` (con "SIN DATOS" y definiciones), checklist de activación | todos |
| **Atender** | `conversaciones`, `tareas`, `agenda`, estado de turno (`mi-turno`) | todos según `allowedTools` |
| **Vender** | `crm`, `cotizaciones`, `catalogo`, `paquetes`, `pagos` | Owner/Admin (asesor: CRM y envío desde chat) |
| **Mi Agente IA** | `ai-agent` + `multi-agent` + `auditoria` como pestañas: Configuración · Conocimiento · Simulador · Supervisión · Versiones | Owner/Admin |
| **Resultados** | métricas verificables, atribución, auditor | Owner/Admin |
| *(Ajustes)* | `usuarios`, `integraciones`, `configuracion`, `suscripcion`, `tienda` | Owner/Admin; SuperAdmin conserva su navegación |

Principios: estados separados negocio/suscripción/canal/agente (cuatro chips distintos); vista de negocio persistente al suplantar, con banner y auditoría (S6); etapas de CRM por plantilla de industria (la estructura `settings.pipeline.stages` ya es configurable por negocio; faltan las plantillas); wizard A–F reutilizando `MagicOnboardingView` con estados por paso guardados en `tenant_onboarding_states` (hoy solo servidor).

## 5. Riesgos de la evolución (resumen)

1. Tocar `index.ts` (monolito) sin separar módulos aumenta riesgo de regresión: partir primero en archivos por dominio con tests de contrato, sin cambiar comportamiento.
2. Mover `features/plan` (S1) afecta guards, `chatWithAgent`, `onTenantCreatedAutomation` y la Tienda: requiere doble lectura temporal.
3. Cambios de reglas Firestore deben probarse en emulador contra los 59 casos existentes + nuevos.
4. El agente en producción (Iguana Park, modo estricto CCSS) ya está en uso real: ningún cambio de agente sin versionado previo y entorno de pruebas.
5. Estado de producción sin verificar tras el último deploy (el handoff dice que falta ver `Modelo usado: claude` en una conversación real).
6. Árbol de trabajo con cambios ajenos sin commitear (`functions/src/index.ts` ownership en `sendWhatsappMessage`, `sendMessageAuth.test.ts`): no deben mezclarse con la Fase 1.

## 6. Plan de migraciones (propuesto, cada paso reversible)

1. **Seguridad sin cambio de modelo** (reglas + 2 Functions): S2 (`list: false`), S3 (cuota/rol en endpoints de IA), quitar input `apiKey`. Riesgo bajo, rollback = redeploy de reglas anteriores.
2. **Entitlements** (S1): crear `tenant_entitlements/{tenantId}` copiando `plan/status/features/whatsappQuota`; Functions y reglas leen de ahí con respaldo al valor antiguo; el cliente lee vía proyección de solo lectura; después restringir `affectedKeys()` en `tenants`/`settings`. Rollback: quitar la restricción de reglas.
3. **Eventos y auditoría:** `auditLogs` y `usageEvents` (append-only, Admin SDK), `correlationId` en webhooks; `enterTenant` auditado (S6).
4. **Mensajes append-only** y límites de campos en `conversations` (S5), tras revisar que ningún flujo legítimo dependa de editar mensajes.
5. **Agente versionado:** `agentConfigs/{tenantId}/versions/{n}` con `activeVersion`, aprobación para cambios sensibles y simulador que ejecute el **mismo** camino de código que producción.
6. **Dominio:** introducir `contacts`, `deals`, `orders` sin renombrar colecciones existentes (campos nuevos + vínculos); neutralizar campos solares tras mapearlos a `industry`.
7. **Analítica/CAPI:** `conversionEvents` desde ventas confirmadas (orden/pago verificado), con consentimiento y `event_id` estable; transmisión a Meta solo tras tu aprobación y con revisión de la documentación vigente de Meta.

## 7. Plan de pruebas

- **Reglas (emulador):** nuevos casos: asesor no puede borrar/editar mensajes; Admin no puede escribir `plan/features/status`; `public_payment_links` `list` denegado y `get` permitido; tenant A no lee ni infiere B (leads, conversaciones, catálogo, quotes, tasks, notifications, settings).
- **Unitarias Functions:** iteración de lotes del webhook (3 mensajes en un POST), dedup concurrente, cuota de IA, `enterTenant` auditado.
- **Contrato del agente:** conjunto fijo de conversaciones (válidas, ambiguas, incompatibles, fuera de política) que corre en simulador y en el camino productivo; comparar respuestas entre versiones.
- **E2E con emulador** (`firebase.e2e.json` y `scripts/qa_seller_seed.mjs` ya existen): onboarding A–F, activación bloqueada con datos incompletos, auditor `SIN DATOS`.
- **QA física** (regla del proyecto): mensaje real WhatsApp → respuesta → CRM → venta confirmada, con usuario QA, limpiando datos temporales.
- **Seguridad en build/deploy:** escaneo de secretos del bundle `dist` y del paquete de Functions antes de cada deploy.

## 8. Orden recomendado y decisiones que necesito de ti

Orden: (1) paso 1 de migraciones → (2) UX Fase 1 con prototipo, en paralelo al paso 2 → (3) Agente versionado → (4) operación comercial → (5) analítica/CAPI → (6) MCP. Esto respeta tus fases del spec, adelantando seguridad porque S1-S3 afectan ingresos y costos hoy.

Decisiones necesarias:
1. ¿Autorizas implementar el paso 1 (S2, S3, input `apiKey`) en una rama, con tests de reglas, **sin desplegar**?
2. ¿Quieres que S1 (entitlements) sea la primera migración estructural, antes de cualquier trabajo de UX?
3. Para S4: ¿autorizas revisar (solo lectura) qué integraciones tienen tokens y si `VITE_META_WEBHOOK_VERIFY_TOKEN` coincide con el de Functions? La rotación sería decisión posterior.
4. ¿Qué hacemos con los cambios ajenos sin commitear (`sendWhatsappMessage` ownership) antes de empezar?
