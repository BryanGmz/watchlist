# Watchlist

Mi colección de anime, películas y series: **Pendientes · Viendo · Vistas**, con portadas, géneros, año y puntuación que se completan solos desde **AniList** (anime) y **TMDB** (películas y series).

- Lista pública de solo lectura; solo el dueño (con contraseña) puede editar.
- Orden por mejor valoradas, popularidad, año, título o calificación propia. Filtros por tipo, formato, géneros y favoritas.
- Agregar títulos buscándolos (autocompletado) o pegando varios a la vez, uno por línea.
- Franquicias agrupadas (temporadas, películas, OVAs relacionadas).
- Importación inicial de las listas en `data/raw/` con revisión de coincidencias dudosas.

## Arquitectura

```
src/
├── shared/                 Contrato compartido front ↔ back (tipos de dominio, esquemas Zod, etiquetas)
├── server/                 BACKEND (protegido con `server-only`, sin React ni Next)
│   ├── container.ts        Raíz de composición: decide implementaciones (inyección de dependencias)
│   ├── config/env.ts       Variables de entorno validadas con Zod
│   ├── auth/               Sesión de administrador (JWT HS256 en cookie httpOnly)
│   ├── services/           Casos de uso: títulos, importación, metadatos, franquicias, reglas de matching
│   ├── repositories/       Puerto TitleRepository + adaptadores Supabase y en memoria
│   ├── providers/          Adaptadores AniList (GraphQL, consultas en lote) y TMDB, + mock offline
│   ├── import/             Parser de las listas escritas a mano
│   └── lib/                Errores tipados y similitud de textos
├── app/
│   ├── api/**/route.ts     Controladores delgados: validan, verifican sesión y llaman al servicio
│   └── (páginas)           /, /estadisticas, /importar
├── features/               FRONTEND por funcionalidad (biblioteca, importación, estadísticas, auth)
├── components/ui/          Componentes visuales reutilizables
└── lib/                    Cliente HTTP tipado + hooks de TanStack Query
```

Reglas:
- El frontend **solo** habla con `/api/*`; nunca con la base de datos ni con AniList/TMDB.
- Los route handlers no tienen lógica de negocio: `parse → requireAdmin → service → respuesta`.
- Los servicios dependen de **interfaces** (`TitleRepository`, `AnimeProvider`, `GeneralProvider`); cambiar Supabase por otra base de datos, o mover `src/server` a NestJS, no toca el frontend.
- La base de datos tiene RLS activado sin políticas públicas: solo el servidor (con la service role key) puede leer o escribir.

## Puesta en marcha

### 1. Supabase
1. Crea un proyecto en [supabase.com](https://supabase.com).
2. Abre **SQL Editor** y ejecuta, en orden, cada archivo de `supabase/migrations/` (`0001_init.sql`, `0002_merged_inputs.sql`, …).
3. En **Project Settings → API** copia la *Project URL* y la clave **service_role**.

### 2. TMDB
En [themoviedb.org](https://www.themoviedb.org/settings/api) → *API*, copia la **API Read Access Token**.

### 3. Vercel
1. *Add New → Project* → importa este repositorio (Next.js se detecta solo).
2. En **Environment Variables** agrega las de `.env.example`:
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TMDB_API_KEY`, `ADMIN_PASSWORD`, `SESSION_SECRET`.
3. *Deploy*.

### 4. Cargar tus listas
1. Abre la app → **Entrar** con tu `ADMIN_PASSWORD`.
2. **Importar → Cargar lista inicial** (inserta las ~1100 líneas de `data/raw/`).
3. **Empezar**: la página completa los datos por lotes respetando el límite de AniList (deja la pestaña abierta; si la cierras, retoma donde quedó).
4. Revisa los marcados como **Por revisar** y elige el título correcto con un clic.
5. En **Verificar mi lista** comprueba que cada línea original esté en tu biblioteca; restaura las que falten o separa las fusionadas.

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # o usa DATA_DRIVER=memory y METADATA_DRIVER=mock para trabajar sin servicios
npm run dev
```

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build de producción |
| `npm test` | Tests unitarios (parser, matching, franquicias) |
| `npm run typecheck` / `npm run lint` | Tipos y lint |
| `npm run seed:build` | Regenera `data/seed.json` desde `data/raw/*.txt` |

## API

| Método | Ruta | Acceso |
| --- | --- | --- |
| GET | `/api/titles?status=&q=&genres=&kind=&format=&favorite=&needsReview=&sort=&page=&limit=` | público |
| GET | `/api/titles/:id` (incluye franquicia) | público |
| POST | `/api/titles` `{source, externalId, status}` o `{query, status}` | admin |
| PATCH / DELETE | `/api/titles/:id` | admin |
| GET / POST | `/api/titles/:id/match` (candidatos / fijar coincidencia) | admin |
| GET | `/api/search?q=&scope=all\|anime\|other` | admin |
| GET | `/api/stats` | público |
| POST | `/api/import/seed`, `/api/import/run`, `/api/import/requeue`, `/api/import/restore`, `/api/import/franchises` | admin |
| GET | `/api/import/verify` | admin |
| GET/POST | `/api/auth/session`, `/api/auth/login`, `/api/auth/logout` | — |
