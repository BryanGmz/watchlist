# Watchlist

Listas personales de anime, películas y series: **Pendientes · Viendo · Vistas**. Cada usuario tiene su cuenta, su lista, sus importaciones y un perfil público opcional (`/u/usuario`). Las portadas, géneros, año y puntuación se completan solos desde **AniList** (anime) y **TMDB** (películas y series).

- Cuentas con correo y contraseña (y Google, opcional) vía Supabase Auth.
- **Catálogo compartido**: cada título se consulta una sola vez en AniList/TMDB y lo reutilizan todos los usuarios.
- **Importar por usuario**: pega o sube un `.txt` (un título por línea, con notas, temporadas o enlaces), vista previa, identificación por lotes y **Verificar mi lista** para comprobar que cada línea quedó.
- Perfil público de solo lectura o privado.
- Orden por mejor valoradas, popularidad, año, título o calificación propia; filtros por tipo, formato, géneros y favoritas; franquicias agrupadas; estadísticas.

## Arquitectura

```
src/
├── shared/                 Contrato front ↔ back: tipos de dominio, esquemas Zod, etiquetas
├── server/                 BACKEND (con `server-only`; sin React ni Next salvo cookies en auth)
│   ├── container.ts        Raíz de composición (elige Supabase o memoria, AniList/TMDB o mock)
│   ├── auth/               Puerto AuthGateway + Supabase Auth (@supabase/ssr) + versión local
│   ├── services/           Casos de uso: títulos, importación, perfiles, metadatos, franquicias,
│   │                       biblioteca anterior; reglas puras de matching
│   ├── repositories/       ports.ts (interfaces) + supabase.ts + memory.ts
│   ├── providers/          AniList (GraphQL en lote), TMDB y mock offline
│   └── import/             Parser de listas escritas a mano
├── app/api/**/route.ts     Controladores delgados: validan, obtienen el usuario y llaman al servicio
├── app/                    Páginas: /, /entrar, /importar, /estadisticas, /u/[usuario]
├── features/               FRONTEND por funcionalidad (auth, biblioteca, importación, estadísticas)
├── components/ui/          Componentes visuales reutilizables
└── lib/                    Cliente HTTP tipado + hooks de TanStack Query
```

Modelo de datos (`supabase/migrations/0003_multiuser.sql`):

| Tabla | Qué guarda |
| --- | --- |
| `profiles` | usuario (`/u/usuario`), nombre visible, público/privado |
| `media` | catálogo compartido: una fila por título de AniList/TMDB |
| `entries` | la lista de cada usuario: estado, nota, notas, episodio, favorita, línea original |
| `imports`, `import_lines` | cada importación y sus líneas originales (para verificar y restaurar) |
| vista `library_items` | `entries` + `media` aplanados para filtrar y ordenar |

Reglas:
- El frontend **solo** habla con `/api/*`.
- La propiedad y la visibilidad se comprueban en los servicios (`ProfileService.view`, `TitleService.get(id, ownerId)`), no en los controladores.
- La base de datos tiene RLS activado sin políticas públicas: solo el servidor (clave secreta) accede.

## Puesta en marcha

1. **Supabase → SQL Editor**: ejecuta en orden `supabase/migrations/0001_init.sql`, `0002_merged_inputs.sql` y `0003_multiuser.sql`.
2. **Supabase → Authentication → URL Configuration**: *Site URL* = tu dominio de Vercel; en *Redirect URLs* agrega `https://TU-DOMINIO/auth/callback`.
   - Si no quieres confirmar correos: *Authentication → Sign In / Providers → Email* → desactiva *Confirm email*.
   - Google (opcional): crea un cliente OAuth «Aplicación web» en Google Cloud con
     *Authorized JavaScript origins* = tu dominio y *Authorized redirect URIs* = `https://<ref>.supabase.co/auth/v1/callback`
     (Supabase la muestra en *Providers → Google*). Pega ahí el Client ID y Secret y actívalo: el botón aparece solo.
3. **Vercel → Environment Variables** (ver `.env.example`): la integración de Supabase ya crea `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Agrega `TMDB_API_KEY` y, si tienes una biblioteca anterior, `LEGACY_OWNER_EMAIL`. Redeploy.
4. Crea tu cuenta en `/entrar`, ve a **Importar** y pega tu lista (o trae tu biblioteca anterior).

## Desarrollo local

```bash
npm install
# Sin servicios externos:
printf "DATA_DRIVER=memory\nMETADATA_DRIVER=mock\n" > .env.local
npm run dev
```

| Script | Qué hace |
| --- | --- |
| `npm run dev` / `npm run build` | Desarrollo / build de producción |
| `npm test` | Tests (parser, matching, franquicias, listas por usuario, permisos, migración) |
| `npm run typecheck` / `npm run lint` | Tipos y lint |
| `npm run seed:build` | Regenera `data/legacy-seed.json` desde `data/raw/*.txt` |

## API

| Método | Ruta | Acceso |
| --- | --- | --- |
| GET | `/api/titles?user=&status=&q=&genres=&kind=&format=&favorite=&needsReview=&sort=&page=&limit=` | tu lista, o la de un perfil público con `user` |
| GET | `/api/titles/:id` | dueño o perfil público |
| POST · PATCH · DELETE | `/api/titles`, `/api/titles/:id`, `/api/titles/:id/match` | dueño |
| GET | `/api/search?q=&scope=` | con sesión |
| GET | `/api/stats?user=` | igual que la lista |
| GET · PATCH | `/api/me` | con sesión |
| GET | `/api/profiles/:username` | público (404 si es privado) |
| GET · POST | `/api/import` (historial · pegar lista, `dryRun` para vista previa) | con sesión |
| POST | `/api/import/run`, `/restore`, `/requeue`, `/legacy`, `/franchises` · GET `/api/import/verify` | con sesión |
| GET · POST | `/api/auth/session`, `/signup`, `/signin`, `/logout`, `/google` · GET `/auth/callback` | — |
