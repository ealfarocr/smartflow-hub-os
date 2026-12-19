# Runbook de deploy — Hub Next paso 1 (rama `security/hub-next-step1`, commit 40ba91a)

Estado: PREPARADO, NO EJECUTADO. Nada de lo de abajo se corre sin tu "adelante" explícito.
Proyecto: `paneles-solares-bcs-mx`. Worktree: `.claude/worktrees/step1`.

## Qué se despliega (mínimo, por recurso)
| Recurso | Cambio | Comando |
|---|---|---|
| Reglas Firestore | `public_payment_links`: `get` público, `list` cerrado (único diff vs producción, verificado) | `firebase deploy --only firestore:rules` |
| Function `generateMarketingImage` | exige SuperAdmin | `firebase deploy --only functions:generateMarketingImage` |
| Function `generateSocialMediaContent` | exige SuperAdmin; clave Gemini a header | `firebase deploy --only functions:generateSocialMediaContent` |
| Hosting | NO necesario (solo quita un input; el front viejo sigue funcionando). Se despliega más adelante con el siguiente cambio de front. | — |

## Snapshot y rollback (verificado)
- Reglas en producción: ruleset `e39cb3ef-7719-4a2a-892f-ae2dacf63019` (release 2026-10-22 01:10 UTC). Es **idéntico** a `firestore.rules` de `main` (0 líneas de diferencia). Copia: `docs/snapshots/firestore.prod-ruleset-e39cb3ef.rules`.
  - Rollback: copiar ese archivo sobre `firestore.rules` y `firebase deploy --only firestore:rules` (o repuntar el release al ruleset anterior). Tiempo: < 1 min.
- Functions: revisiones actuales `generatemarketingimage-00032-fig` y `generatesocialmediacontent-00029-mih` al 100 %; anteriores disponibles (`-00031-lab` y `-00028-wuc`).
  - Rollback: `gcloud run services update-traffic <servicio> --region us-central1 --to-revisions <rev_anterior>=100 --project paneles-solares-bcs-mx`.

## Requisitos previos (el worktree no los trae)
1. `functions/.env` es gitignored y el worktree no lo tiene. Si se despliega sin él, las revisiones nuevas pierden `WHATSAPP_APP_SECRET`, `PAYPAL_*`, etc. (hoy presentes en ambas). Copiar el de `main` al worktree (solo local, no se commitea):
   `copy "functions\.env" ".claude\worktrees\step1\functions\.env"`
   `.env.usaditos-secrets` NO se copia (está en el `ignore` de deploy).
2. `functions/node_modules` ya está enlazado (junction). `predeploy` compila con `tsc`.
3. Desplegar SIEMPRE desde el worktree (HEAD = 40ba91a), nunca desde `main`: `main` tiene cambios ajenos sin commitear en `functions/src/index.ts` (ownership de `sendWhatsappMessage`) que no deben salir.

## Orden y verificación posterior
1. Reglas → comprobar `updateTime` del release y que `list` anónimo da 403 (`GET /v1/projects/<p>/databases/(default)/documents/public_payment_links` sin token) y `get` de un id inexistente da 404 (no 403).
2. Las dos Functions → nueva revisión al 100 %, `severity>=ERROR` sin entradas en logs, variables de entorno intactas (comparar nombres con el estado previo).
3. Prueba física (tuya): abrir un link `/pay/{id}` real; en `/super-admin/marketing` generar texto e imagen como SuperAdmin. Una cuenta de negocio no SuperAdmin debe recibir `permission-denied`.
4. Limpiar la imagen de prueba generada si no se usa (`marketing-images/{uid}/…` en Storage).

## Hallazgo hecho durante la preparación
`GEMINI_API_KEY` **no existe** en producción (ni en `functions/.env` ni en el entorno de la Function): `generateSocialMediaContent` hoy devuelve el contenido simulado ("simulación inteligente"), no texto de Gemini. El cambio a header es inocuo, pero la generación real no funciona hasta configurar esa clave (como secreto de Secret Manager, no en `.env`).

## Después del deploy
Mergear la rama a `main` (regla "todo deploy sale de un commit que se mergea a main"). Un merge directo fallaría mientras `functions/src/index.ts` tenga cambios sin commitear en `main` (el merge entre commits no tiene conflicto: verificado con `git merge-tree`). Requiere decidir qué hacer con esos cambios ajenos primero.
