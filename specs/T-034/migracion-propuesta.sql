-- T-034 — PROPUESTA para la sesión de infraestructura (db/). No aplicar desde este carril.
-- Conexiones de cada negocio con apps externas vía Composio. Nunca guarda tokens: viven en Composio.
create table if not exists conexion (
  negocio_id   uuid        not null references negocio(id) on delete cascade,
  app          text        not null check (app in ('whatsapp', 'instagram')),
  estado       text        not null check (estado in ('conectando', 'conectado', 'error')),
  cuenta_id    text,       -- connected_account_id de Composio (ca_...)
  desde        timestamptz not null default now(),
  actualizado  timestamptz not null default now(),
  primary key (negocio_id, app)
);

alter table conexion enable row level security;
alter table conexion force row level security;

-- Mismo patrón que el resto de tablas del dueño: solo ve y escribe su negocio.
create policy conexion_del_negocio on conexion
  using (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid)
  with check (negocio_id = nullif(current_setting('app.negocio_id', true), '')::uuid);

grant select, insert, update, delete on conexion to app_clientes;
