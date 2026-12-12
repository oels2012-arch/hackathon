# Composio para WhatsApp e Instagram (11 dic)

**Respuesta corta:** Composio sirve para **conectar** la cuenta del negocio y para **mandar** mensajes.
**No avisa cuando llega un mensaje** ni en WhatsApp ni en Instagram. El recepcionista necesita esa entrada por otro lado.

## a) ¿Avisa cuando llega un mensaje?
| | WhatsApp (toolkit `whatsapp`) | Instagram (toolkit `instagram`) |
|---|---|---|
| Triggers | 1 solo: `WHATSAPP_MESSAGE_STATUS_UPDATED_TRIGGER` (estado de un mensaje enviado). La propia doc dice: "regresa vacío, WhatsApp no soporta esta operación". | **0 triggers.** |
| Leer mensajes que llegan | No hay acción para leerlos. Solo mandar, plantillas, números. | Sí hay `INSTAGRAM_LIST_ALL_CONVERSATIONS` y `INSTAGRAM_LIST_ALL_MESSAGES`: **se podría preguntar cada minuto** (polling hecho por nosotros con un Cron de Cloudflare). Lento y gasta llamadas. |
| Contestar | `WHATSAPP_SEND_MESSAGE` (pide WABA y `phone_number_id`) | `INSTAGRAM_SEND_TEXT_MESSAGE` (solo dentro de la ventana de 24 h, en una conversación que ya existe) |

Fuentes: docs.composio.dev/toolkits/whatsapp, docs.composio.dev/toolkits/instagram.

## b) ¿Cómo se conecta cada negocio?
- Un proyecto nuestro en Composio. Cada negocio es un **usuario** (`user_id` = id del negocio).
- Nuestro servidor pide una liga: `POST https://backend.composio.dev/api/v3.1/connected_accounts/link`
  con `user_id`, `auth_config_id` y `callback_url` (nuestra URL del panel). Devuelve `redirect_url` y `connected_account_id`.
- El dueño abre la liga, da permiso en Meta y **regresa a nuestro panel**. El panel pregunta el estado
  (`GET /api/v3.1/connected_accounts/{id}` → `ACTIVE`, `INITIATED`, `FAILED`, `EXPIRED`).
- **Marca propia (white label): sí.** Se crea un "auth config" con **nuestra app de Meta** (client id/secret) y en
  Meta se registra la vuelta `https://backend.composio.dev/api/v3/toolkits/auth/callback`. Así la pantalla de permiso dice ¡YAKéDO!.
  Ojo: la doc avisa que la conexión con la app *de Composio* para OAuth se está retirando (2026); con app propia no aplica.
- Fuentes: docs.composio.dev/docs/authentication/white-labeling-authentication, /reference/api-reference/connected-accounts/postConnectedAccountsLink.

## c) Qué pide Meta
- **WhatsApp:** cuenta de WhatsApp Business (WABA) con número verificado; nuestra app de Meta con permisos
  `whatsapp_business_management` y `whatsapp_business_messaging`; **verificación del negocio** y App Review para atender
  a negocios ajenos (ser *Tech Provider*). Mientras tanto: número de prueba de Meta (5 destinatarios).
- **Instagram:** cuenta Business o Creator; permisos `instagram_business_basic` + `instagram_business_manage_messages`
  con **Advanced Access** (App Review + verificación del negocio). La app debe estar **publicada (Live)** para recibir avisos.
  Meta exige una salida a humano. Sin Advanced Access solo funciona con gente que tenga rol en la app (sirve para la demo).
- Fuentes: developers.facebook.com/documentation/instagram-platform/webhooks/fields,
  developers.facebook.com/documentation/business-messaging/messenger-platform/overview.

## d) Precio de Composio (composio.dev/pricing/platform)
- **Hobby $0:** 100 mil llamadas al mes; cuentas conectadas ilimitadas con app propia (1 mil con apps de Composio). Al tope se pausa.
- **Pro $29/mes:** 100 mil llamadas, luego $0.0003 por llamada; con apps de Composio, $0.10 por cuenta extra (una vez).
- Hay reportes de cambios de precio en 2026 (otra página muestra $18 por asiento). Confirmar antes de cobrar.

## Decisión de Eddy (11 dic): RECIBIR es obligatorio, sin costo por mensaje
- **Recibir = webhook oficial de Meta** (gratis por mensaje). Los triggers de Composio cuestan y, de todos modos,
  para WhatsApp e Instagram no existen.
- **Composio = solo conectar (cada negocio solo, desde el panel) y mandar.**
- Condición clave: el auth config de Composio debe usar **nuestra app de Meta** (white label). Si usa la app de
  Composio, Meta le manda los mensajes a Composio y no a nosotros.
- **¿Alcanza Hobby ($0)?** Sí para empezar: 100 mil llamadas al mes (cada respuesta enviada = 1 llamada; recibir no
  gasta porque llega directo de Meta) y cuentas conectadas ilimitadas con app propia. Al llegar al tope se pausa → pasar a Pro ($29).
- Lo que sí cobra Meta en WhatsApp: plantillas que inicia el negocio (recordatorios). Contestar dentro de 24 h es gratis.
- Código listo: `apps/api-clientes/src/conexiones/meta.ts` (firma, verificación y lectura de avisos, con pruebas).
  **No montado** aún: el candado CSRF global (base) rechaza el POST de Meta porque no trae Origin → lo exenta infraestructura.

## Ruta alterna para RECIBIR (webhook oficial de Meta)
1. Nuestra app de Meta (la misma del white label) se suscribe al campo `messages` de WhatsApp e Instagram.
2. Meta manda cada mensaje nuevo a un Worker nuestro (`/meta/webhook` en api-clientes), firmado con `X-Hub-Signature-256`.
3. El Worker ubica el negocio por `phone_number_id` / id de Instagram y le pasa el mensaje al agente Recepcionista.
4. El Recepcionista agenda/mueve/cancela con nuestras rutas y **contesta con Composio** (o directo con la Graph API).
5. Conexión con Composio = el botón del panel y el permiso; entrada = webhook de Meta. Instagram puede arrancar con polling mientras llega el App Review.
