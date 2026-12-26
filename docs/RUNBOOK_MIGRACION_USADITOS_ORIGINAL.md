# Runbook de Migración — USADITOS ORIGINAL (`+506 7229 2718`)

**Tenant SmartFlow:** `t-1788554584458` (`USADITOS`)  
**Integración actual:** `integrations/C1lnMixK9riUA7HlQzPT`  
**Número a migrar:** `+506 7229 2718` (Phone Number ID viejo: `1354454937743475`, WABA vieja rota `141008`: `1659672582339181`)  
**Portafolio destino sano (`verified`):** SmartFlow Hub (`227161466303794`) · App: `SmartFlow Hub Connect` (`26569977219364152`)  
**Regla de oro:** **NO tocar** `USADITOS CR` (`t-1791700036682`, WABA `2093517247974916`, `+1 229-800-2808`).

---

## Parte A — Lo que puedes dejar listo HOY (sin necesitar el chip ni cortar mensajes)

### 1. En SmartFlow Hub OS (`USADITOS`)
- El negocio ya tiene `hasMultiAgent: true`, `autoDist: true` (6 asesores en round-robin) y 10 membresías listas.
- Ya puedes entrar como SuperAdmin a **USADITOS → Ajustes → Usuarios** y generar los PIN de los **5 Asesores Comerciales** y **2 Owners** en estado `prepared` (ya funciona tras el cierre de H10).

### 2. En Meta Business Settings (portafolio verificado `SmartFlow Hub · 227161466303794`)
1. Ir a **Configuración del negocio → Cuentas → Cuentas de WhatsApp → Agregar → Crear una cuenta de WhatsApp**.
   - Nombre sugerido: **`Usaditos Original`** (nueva WABA dedicada, separada de `Usaditos CR`).
   - Moneda: `USD` · Zona horaria: `America/Costa_Rica`.
2. En la WABA nueva → **Configuración de pago**: vincular el método de pago activo del portafolio `SmartFlow Hub` (el mismo esquema verificado que usa `Usaditos CR`).
3. En **Usuarios del sistema** (portafolio `SmartFlow Hub`):
   - Crear un System User dedicado (ej. `usaditosoriginalapi`) **o** asignar uno del portafolio con permiso **Control total (`MANAGE`)** sobre la WABA nueva (nunca sobre la WABA de otro cliente).
   - Generar token permanente con permisos:
     - `whatsapp_business_management`
     - `whatsapp_business_messaging`
4. Anotar:
   - **Nuevo `WABA ID`**
   - **Nuevo `Access Token` del System User**

---

## Parte B — Mañana con la clienta en la tienda (con el teléfono `+506 7229 2718` en mano, ~5 minutos)

### 3. Liberar `+506 7229 2718` de la WABA rota (`1659672582339181`)
1. Entrar al **WhatsApp Manager** de la WABA vieja (`1659672582339181`, portafolio `484626874413322`).
2. Ir a **Números de teléfono → `+506 7229 2718` → Configuración → Verificación en dos pasos** y **desactivarla** (si está activa).
3. Eliminar el número `+506 7229 2718` de esa WABA vieja.

### 4. Registrar `+506 7229 2718` en la WABA nueva (`Usaditos Original`)
1. Entrar al **WhatsApp Manager** de la WABA nueva dentro de `SmartFlow Hub`.
2. **Números de teléfono → Agregar número de teléfono**:
   - Nombre para mostrar: `Usaditos` (o `Usaditos San Pedro`).
   - Número: `+506 7229 2718`.
   - Elegir verificación por **SMS o llamada** → ingresar el código de 6 dígitos que recibe la clienta.
3. Anotar el **Nuevo `Phone Number ID`** que genera Meta para `+506 7229 2718`.

### 5. Conectar en SmartFlow (1 clic) y probar
1. Como **SuperAdmin**, entrar a **USADITOS (`t-1788554584458`) → Ajustes → Integraciones → WhatsApp (Configuración Manual)** (o pasármelo aquí).
2. Pegar:
   - **Phone Number ID** (nuevo)
   - **WABA ID** (nuevo)
   - **Access Token** (nuevo)
3. Al guardar, `saveManualWhatsAppConfig` automáticamente:
   - Verifica en Meta que el número pertenece a la WABA nueva.
   - Suscribe `SmartFlow Hub Connect` a la WABA nueva.
   - Registra el lock de seguridad `whatsapp_phone_locks` y actualiza `integrations/C1lnMixK9riUA7HlQzPT` conservando **100 % del historial de conversaciones y leads** de `USADITOS`.
4. **Prueba física final:** enviar `"hola"` desde tu teléfono al `+506 7229 2718`, confirmar entrada en `USADITOS`, responder desde el chat y confirmar doble check azul. Luego pasar el estado del negocio de `PENDIENTE` a `ACTIVO`.
