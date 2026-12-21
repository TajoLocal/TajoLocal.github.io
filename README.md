# Tajo Local

Directorio vecinal gratuito de servicios y negocios de las Vegas del Tajo (Aranjuez, Chinchón,
Ciempozuelos, Colmenar de Oreja, Titulcia, Villaconejos y urbanizaciones).
Web estática en GitHub Pages que usa [Supabase](https://supabase.com) como base de datos y almacén de fotos.

## Estructura

| Archivo | Qué es |
|---|---|
| `index.html` / `index.js` | Directorio: carga los anuncios aprobados, con búsqueda y filtros |
| `anunciar.html` / `anunciar.js` | Formulario para anunciarse (con foto opcional) |
| `comun.js` | Datos y funciones compartidas: zonas, categorías, validaciones, texto de privacidad |
| `estilos.css` | Estilos |
| `tests/comun.test.js` | Pruebas de `comun.js` |
| `supabase/seguridad.sql` | RLS, permisos, restricciones y límites del bucket (**se ejecuta a mano en Supabase**) |
| `404.html`, `robots.txt`, `sitemap.xml` | Página de error y SEO |

Para añadir una zona o una categoría, cámbiala en `comun.js` **y** en las restricciones de `supabase/seguridad.sql`.

## Desarrollo

```bash
python3 -m http.server 8080   # abre http://localhost:8080
node --test                   # pruebas (Node 18 o superior; no hay dependencias)
```

## Puesta en marcha de Supabase

1. Crea la tabla `negocios` (`nombre`, `categoria`, `zona`, `descripcion`, `telefono`, `enlace`, `foto`, `aprobado`) y un bucket **público** `fotos`.
2. Ejecuta `supabase/seguridad.sql` en el SQL Editor. Lee antes los supuestos de la cabecera.
3. Haz las comprobaciones del final del script. Los intentos de crear un anuncio aprobado, de usar una categoría inventada o de borrar deben fallar.

La clave `sb_publishable_…` de `comun.js` es pública por diseño. **Nunca** pongas aquí una clave `service_role` o `sb_secret_…`.

## Moderar anuncios

Los anuncios nuevos entran con `aprobado = false`. Para publicarlos: Supabase → Table Editor → `negocios` → marca `aprobado`.
Antes de aprobar, comprueba que el teléfono sea de quien se anuncia y que el enlace y la foto sean adecuados.

## Seguridad

- Todo el contenido que viene de la base de datos se escapa antes de pintarse (`TL.esc`); los enlaces solo admiten `http(s)` y las fotos solo las de nuestro bucket.
- Hay una Content-Security-Policy en `<meta>` (GitHub Pages no permite cabeceras): solo scripts propios y conexiones a Supabase. Por eso no hay JavaScript en línea en las páginas.
- La validación del formulario se repite en la base de datos (`seguridad.sql`), porque cualquiera puede llamar a la API sin pasar por la web.
- Para informar de un fallo de seguridad, escribe a tajolocal@gmail.com.

## Limitaciones conocidas

- **Spam:** hay un campo trampa y un tiempo mínimo de envío, que frenan bots simples. Un captcha de verdad (por ejemplo Cloudflare Turnstile) exige verificar el token en el servidor, con una Supabase Edge Function.
- **Fotos huérfanas:** la foto se sube antes de crear el anuncio. Si el envío falla, o se rechaza el anuncio, la foto queda en el bucket. Conviene limpiarlas de vez en cuando desde Supabase → Storage.
- **SEO:** el listado se pinta con JavaScript, así que los buscadores indexan poco de cada anuncio.
- **Escala:** la portada descarga todos los anuncios aprobados (por tandas de 500). Si llegan a ser miles, habrá que paginar en el servidor.

## Licencia

MIT, ver `LICENSE`. Es la licencia del código; los anuncios son de quienes los publican.
