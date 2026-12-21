// Pruebas de comun.js. Se ejecutan con:  node --test
const test = require("node:test");
const assert = require("node:assert/strict");
const TL = require("../comun.js");

test("esc neutraliza HTML y tolera null", () => {
  assert.equal(TL.esc(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  assert.equal(TL.esc(null), "");
  assert.equal(TL.esc(undefined), "");
});

test("cats separa hasta dos categorías", () => {
  assert.deepEqual(TL.cats("A, B"), ["A", "B"]);
  assert.deepEqual(TL.cats("Solo una"), ["Solo una"]);
  assert.deepEqual(TL.cats(""), []);
  assert.deepEqual(TL.cats(null), []);
});

test("normaliza quita tildes y pasa a minúsculas", () => {
  assert.equal(TL.normaliza("Fontanería Ñandú"), "fontaneria nandu");
  assert.equal(TL.normaliza(null), "");
});

test("icono: categorías conocidas, antiguas y desconocidas", () => {
  assert.equal(TL.icono("Fontanería")[0], "🔧");
  assert.deepEqual(TL.icono("Transporte"), TL.icono("Automoción y transporte"));
  assert.deepEqual(TL.icono("no existe"), TL.icono("Otros"));
  assert.deepEqual(TL.icono(undefined), TL.icono("Otros"));
});

test("icono: REGRESIÓN, nombres del prototipo no rompen el listado", () => {
  for (const malo of ["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf"]) {
    const r = TL.icono(malo);
    assert.ok(Array.isArray(r), malo + " debe devolver un array");
    assert.deepEqual(r, TL.icono("Otros"), malo + " debe caer en «Otros»");
    const [ico, fondo] = r;          // es lo que hace index.js; antes lanzaba TypeError
    assert.equal(typeof ico, "string");
    assert.equal(typeof fondo, "string");
  }
});

test("limpiaTel conserva solo dígitos y un + inicial", () => {
  assert.equal(TL.limpiaTel("+34 600 000 000"), "+34600000000");
  assert.equal(TL.limpiaTel("600-000-000"), "600000000");
  assert.equal(TL.limpiaTel("6+00"), "600");
  assert.equal(TL.limpiaTel(null), "");
});

test("telValido", () => {
  assert.equal(TL.telValido("600 000 000"), true);
  assert.equal(TL.telValido("+34 600 000 000"), true);
  assert.equal(TL.telValido("91 234 56 78"), true);
  assert.equal(TL.telValido("12345"), false);
  assert.equal(TL.telValido("abc123456789"), false);
  assert.equal(TL.telValido("1234567890123456"), false);
  assert.equal(TL.telValido(""), false);
});

test("numWhatsApp solo acepta móviles españoles", () => {
  assert.equal(TL.numWhatsApp("600 000 000"), "34600000000");
  assert.equal(TL.numWhatsApp("+34 700 000 000"), "34700000000");
  assert.equal(TL.numWhatsApp("0034600000000"), "34600000000");
  assert.equal(TL.numWhatsApp("912 345 678"), "");         // fijo
  assert.equal(TL.numWhatsApp("+44 7123 456789"), "");     // extranjero
  assert.equal(TL.numWhatsApp(""), "");
});

test("urlSegura rechaza esquemas peligrosos y credenciales", () => {
  assert.equal(TL.urlSegura("https://example.com"), "https://example.com/");
  assert.equal(TL.urlSegura("http://example.com/a?b=1"), "http://example.com/a?b=1");
  assert.equal(TL.urlSegura("javascript:alert(1)"), "");
  assert.equal(TL.urlSegura("data:text/html,<script>1</script>"), "");
  assert.equal(TL.urlSegura("ftp://example.com"), "");
  assert.equal(TL.urlSegura("https://correo@gmail.com"), "");
  assert.equal(TL.urlSegura(""), "");
});

test("normalizaUrl añade https:// y valida", () => {
  assert.equal(TL.normalizaUrl("instagram.com/foo"), "https://instagram.com/foo");
  assert.equal(TL.normalizaUrl("  "), "");
  assert.equal(TL.normalizaUrl("correo@gmail.com"), "");
  assert.equal(TL.normalizaUrl("javascript:alert(1)"), "");
});

test("pareceCorreo", () => {
  assert.equal(TL.pareceCorreo("a@b.es"), true);
  assert.equal(TL.pareceCorreo("https://a@b.es"), false);
  assert.equal(TL.pareceCorreo("no es correo"), false);
});

test("etiquetaEnlace", () => {
  assert.equal(TL.etiquetaEnlace("https://www.instagram.com/tunegocio"), "📸 Instagram @tunegocio");
  assert.equal(TL.etiquetaEnlace("https://www.instagram.com/p/abc"), "📸 Instagram");
  assert.equal(TL.etiquetaEnlace("https://www.tiktok.com/@user"), "🎵 TikTok @user");
  assert.equal(TL.etiquetaEnlace("https://m.facebook.com/algo"), "📘 Facebook");
  assert.equal(TL.etiquetaEnlace("https://www.example.com/x"), "🔗 example.com");
});

test("fotoValida solo acepta nuestro almacén", () => {
  assert.equal(TL.fotoValida(TL.FOTOS_URL + "a.jpg"), true);
  assert.equal(TL.fotoValida("https://evil.com/storage/v1/object/public/fotos/a.jpg"), false);
  assert.equal(TL.fotoValida(TL.FOTOS_URL.replace("https:", "http:") + "a.jpg"), false);
  assert.equal(TL.fotoValida(TL.SUPABASE_URL + ".evil.com/storage/v1/object/public/fotos/a.jpg"), false);
  assert.equal(TL.fotoValida(TL.FOTOS_URL + "../secreto.jpg"), false);   // escapar de la carpeta
  assert.equal(TL.fotoValida(""), false);
  assert.equal(TL.fotoValida(null), false);
});

test("informarUrl codifica el asunto", () => {
  const u = TL.informarUrl({ nombre: "Pepe & Hijos", categoria: "Limpieza", zona: "Aranjuez" });
  assert.ok(u.startsWith("mailto:" + TL.CORREO + "?subject="));
  assert.ok(u.includes(encodeURIComponent("Pepe & Hijos")));
  assert.ok(!u.includes(" "));
});

const lista = [
  { nombre: "Fontanería Pepe", categoria: "Fontanería", zona: "Aranjuez", descripcion: "Arreglos" },
  { nombre: "Clases Ana", categoria: "Clases y formación, Otros", zona: "Toda la zona", descripcion: "Inglés" },
  { nombre: "Limpieza Lola", categoria: "Limpieza", zona: "Chinchón" }
].map(TL.preparar);

test("filtra por texto, categoría y zona", () => {
  assert.equal(TL.filtra(lista, {}).length, 3);
  assert.equal(TL.filtra(lista).length, 3);
  assert.deepEqual(TL.filtra(lista, { q: "fontaneria" }).map(n => n.nombre), ["Fontanería Pepe"]);
  assert.deepEqual(TL.filtra(lista, { q: "ingles ana" }).map(n => n.nombre), ["Clases Ana"]);
  assert.deepEqual(TL.filtra(lista, { cat: "Otros" }).map(n => n.nombre), ["Clases Ana"]);
  // un anuncio de "Toda la zona" sale en cualquier zona
  assert.deepEqual(TL.filtra(lista, { zona: "Aranjuez" }).map(n => n.nombre), ["Fontanería Pepe", "Clases Ana"]);
  assert.equal(TL.filtra(lista, { q: "nada que ver" }).length, 0);
});

test("baraja no pierde elementos ni muta la lista original", () => {
  const original = [1, 2, 3, 4, 5, 6, 7, 8];
  const copia = original.slice();
  const b = TL.baraja(original);
  assert.deepEqual(original, copia);
  assert.deepEqual(b.slice().sort((x, y) => x - y), copia);
  assert.deepEqual(TL.baraja(null), []);
});

test("las categorías terminan en «Otros» y no hay zonas duplicadas", () => {
  assert.equal(TL.CATEGORIAS[TL.CATEGORIAS.length - 1], "Otros");
  assert.equal(new Set(TL.ZONAS).size, TL.ZONAS.length);
});
