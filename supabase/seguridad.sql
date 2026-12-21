-- =====================================================================================
-- Tajo Local · endurecimiento de Supabase
-- Ejecutar en Supabase → SQL Editor. Está en una transacción: si algo falla (por ejemplo
-- porque una columna se llama distinto), no se aplica nada.
--
-- SUPUESTOS (revísalos antes de ejecutar). Tabla public.negocios con columnas:
--   nombre, categoria, zona, descripcion, telefono, enlace, foto, aprobado
-- y un bucket de Storage público llamado "fotos".
--
-- QUÉ HACE
--   1. Activa RLS: el público solo LEE anuncios aprobados y solo PUEDE CREAR anuncios
--      sin aprobar. No puede editar ni borrar nada.
--   2. Restringe por columna: nadie desde la web puede escribir "aprobado".
--   3. Restricciones CHECK: la validación de la web también se aplica en la base de datos,
--      por si alguien se salta el formulario y llama directamente a la API.
--   4. Bucket de fotos: solo JPEG, máximo 2 MB, nombres con formato esperado.
--
-- Las restricciones se crean NOT VALID: se aplican a anuncios nuevos y a modificaciones,
-- pero no revisan los que ya existen (así no falla si hay datos antiguos).
-- Moderar = poner aprobado = true desde Table Editor (o con service_role).
-- =====================================================================================
begin;

-- ---------- 1) RLS y valor por defecto ----------
update public.negocios set aprobado = false where aprobado is null;
alter table public.negocios alter column aprobado set default false;
alter table public.negocios alter column aprobado set not null;
alter table public.negocios enable row level security;

-- Empezar de cero con las políticas de esta tabla, para dejar un estado conocido.
-- (Si tenías alguna política propia, por ejemplo para un panel de administración,
--  vuelve a crearla después.)
do $$
declare p record;
begin
  for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'negocios' loop
    execute format('drop policy %I on public.negocios', p.policyname);
  end loop;
end $$;

create policy negocios_lectura_publica on public.negocios
  for select to anon, authenticated
  using (aprobado = true);

create policy negocios_alta_anonima on public.negocios
  for insert to anon
  with check (aprobado = false);

-- ---------- 2) Permisos por columna ----------
revoke all on public.negocios from anon, authenticated;
grant select (nombre, categoria, zona, descripcion, telefono, enlace, foto, aprobado)
  on public.negocios to anon, authenticated;
grant insert (nombre, categoria, zona, descripcion, telefono, enlace, foto)
  on public.negocios to anon;
-- Nota: si "id" fuese un serial (no identity) y falla el alta, concede USAGE sobre su secuencia:
--   grant usage on sequence public.negocios_id_seq to anon;

-- ---------- 3) Restricciones de formato ----------
alter table public.negocios drop constraint if exists negocios_nombre_ck;
alter table public.negocios add constraint negocios_nombre_ck
  check (char_length(btrim(nombre)) between 1 and 80) not valid;

alter table public.negocios drop constraint if exists negocios_descripcion_ck;
alter table public.negocios add constraint negocios_descripcion_ck
  check (descripcion is null or char_length(descripcion) <= 300) not valid;

-- Una o dos categorías de la lista, guardadas como "A, B" ("Transporte" es el nombre antiguo)
alter table public.negocios drop constraint if exists negocios_categoria_ck;
alter table public.negocios add constraint negocios_categoria_ck
  check (
    categoria is not null
    and cardinality(string_to_array(categoria, ', ')) between 1 and 2
    and string_to_array(categoria, ', ') <@ array[
      'Fontanería','Electricidad','Cerrajería','Obras y reformas','Jardinería y piscinas',
      'Limpieza','Cuidado de niños y mayores','Clases y formación','Belleza y bienestar',
      'Salud y terapias','Mascotas','Comida y reparto','Comercio y tiendas',
      'Inmobiliaria y asesoría','Automoción y transporte','Informática y tecnología',
      'Eventos y ocio','Otros','Transporte']
  ) not valid;

alter table public.negocios drop constraint if exists negocios_zona_ck;
alter table public.negocios add constraint negocios_zona_ck
  check (zona in ('Aranjuez','Chinchón','Ciempozuelos','Colmenar de Oreja','Titulcia',
                  'Villaconejos','Urbanizaciones de Colmenar','Toda la zona')) not valid;

alter table public.negocios drop constraint if exists negocios_telefono_ck;
alter table public.negocios add constraint negocios_telefono_ck
  check (
    char_length(telefono) <= 20
    and telefono ~ '^\+?[0-9 ().-]+$'
    and char_length(regexp_replace(telefono, '\D', '', 'g')) between 9 and 15
  ) not valid;

-- Solo http/https, sin usuario:contraseña@ y sin espacios
alter table public.negocios drop constraint if exists negocios_enlace_ck;
alter table public.negocios add constraint negocios_enlace_ck
  check (enlace is null or (char_length(enlace) <= 200 and enlace ~* '^https?://[^\s@/]+(/\S*)?$')) not valid;

-- La foto, si existe, tiene que estar en nuestro bucket (y sin ".." para salir de él)
alter table public.negocios drop constraint if exists negocios_foto_ck;
alter table public.negocios add constraint negocios_foto_ck
  check (foto is null or (
    char_length(foto) <= 300
    and foto like 'https://czlkxadbxltirtlbxyko.supabase.co/storage/v1/object/public/fotos/%'
    and foto !~ '\.\.'
    and foto !~ '\s'
  )) not valid;

-- ---------- 4) Bucket de fotos ----------
update storage.buckets
   set public = true,
       file_size_limit = 2097152,                 -- 2 MB (la web reduce a 900 px, ~100-300 KB)
       allowed_mime_types = array['image/jpeg']
 where id = 'fotos';

drop policy if exists fotos_subida_anonima on storage.objects;
create policy fotos_subida_anonima on storage.objects
  for insert to anon
  with check (bucket_id = 'fotos' and name ~ '^[A-Za-z0-9-]{8,64}\.jpg$');
-- Sin políticas de UPDATE ni DELETE para anon: nadie puede sobrescribir ni borrar fotos.

commit;

-- =====================================================================================
-- COMPROBACIONES (ejecútalas aparte, después)
--
-- a) Revisa que no queden políticas antiguas más permisivas en el almacenamiento
--    (las políticas se suman: basta una permisiva para abrir el acceso):
--      select policyname, cmd, roles, qual, with_check
--        from pg_policies where schemaname = 'storage' and tablename = 'objects';
--
-- b) Desde un terminal, con tu URL y tu clave pública. Todo esto debe FALLAR (401/403/4xx):
--      # crear un anuncio ya aprobado
--      curl -X POST "$URL/rest/v1/negocios" -H "apikey: $KEY" -H "Content-Type: application/json" \
--           -d '{"nombre":"x","categoria":"Otros","zona":"Aranjuez","telefono":"600000000","aprobado":true}'
--      # categoría inventada
--      curl -X POST "$URL/rest/v1/negocios" -H "apikey: $KEY" -H "Content-Type: application/json" \
--           -d '{"nombre":"x","categoria":"constructor","zona":"Aranjuez","telefono":"600000000"}'
--      # borrar o editar
--      curl -X DELETE "$URL/rest/v1/negocios?nombre=eq.x" -H "apikey: $KEY"
--    Y esto debe devolver SOLO anuncios aprobados:
--      curl "$URL/rest/v1/negocios?select=nombre,aprobado" -H "apikey: $KEY"
-- =====================================================================================
