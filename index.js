const $ = id => document.getElementById(id);
const PAGINA = 24;
let negocios = [];
let mostrados = PAGINA;
let errorCarga = false;

// Rellenar los desplegables de filtros
TL.CATEGORIAS.forEach(c => $("filtro").add(new Option(c, c)));
TL.ZONAS.forEach(z => $("filtroZona").add(new Option(z, z)));

// Banda con icono para los anuncios sin foto (según la primera categoría)
function banda(cat) {
  const [icono, fondo] = TL.icono(cat);
  return `<div class="banda" style="background:${fondo}" aria-hidden="true">${icono}</div>`;
}

function ficha(n) {
  const cs = TL.cats(n.categoria);
  const nombre = TL.esc(n.nombre);
  const wa = TL.numWhatsApp(n.telefono);
  const enlace = TL.urlSegura(n.enlace);
  return `
    <article class="ficha">
      ${TL.fotoValida(n.foto)
        ? `<button type="button" class="foto-btn" data-cat="${TL.esc(cs[0])}" data-nombre="${nombre}" aria-label="Ampliar la foto de ${nombre}"><img src="${TL.esc(n.foto)}" alt="" loading="lazy"></button>`
        : banda(cs[0])}
      <div class="etiquetas">
        ${cs.map(c => `<span class="etiqueta">${TL.esc(c)}</span>`).join("")}
        ${n.zona ? `<span class="etiqueta zona">${TL.esc(n.zona)}</span>` : ""}
      </div>
      <h3>${nombre}</h3>
      ${n.descripcion ? `<p>${TL.esc(n.descripcion)}</p>` : ""}
      <div class="acciones">
        ${n.telefono ? `<a class="btn" href="tel:${TL.esc(TL.limpiaTel(n.telefono))}" aria-label="Llamar a ${nombre}"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11.4 11.4 0 003.6.57 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.45.57 3.57a1 1 0 01-.25 1z"/></svg> Llamar</a>` : ""}
        ${wa ? `<a class="btn wa" href="https://wa.me/${wa}?text=${encodeURIComponent("Hola, te he visto en Tajo Local.")}" target="_blank" rel="noopener noreferrer" aria-label="Enviar WhatsApp a ${nombre}"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20 2H4a2 2 0 00-2 2v18l4-4h14a2 2 0 002-2V4a2 2 0 00-2-2z"/></svg> WhatsApp</a>` : ""}
        ${n.telefono ? `<span class="numero">${TL.esc(n.telefono)}</span>` : ""}
        ${enlace ? `<a class="enlace" href="${TL.esc(enlace)}" target="_blank" rel="noopener noreferrer nofollow ugc">${TL.esc(TL.etiquetaEnlace(enlace))}<span class="solo-lector"> (se abre en otra pestaña)</span></a>` : ""}
      </div>
      <a class="informar" href="${TL.esc(TL.informarUrl(n))}" aria-label="Informar de un problema con ${nombre}">⚑ Informar de un problema</a>
    </article>`;
}

function hayFiltros() {
  return !!($("buscar").value.trim() || $("filtro").value || $("filtroZona").value);
}

function pinta() {
  if (errorCarga) return;
  const res = TL.filtra(negocios, { q: $("buscar").value, cat: $("filtro").value, zona: $("filtroZona").value });
  $("lista").innerHTML = res.slice(0, mostrados).map(ficha).join("");
  $("mas").hidden = res.length <= mostrados;
  $("estado").hidden = res.length > 0;
  $("resumen").textContent = res.length
    ? res.length + (res.length === 1 ? " anuncio" : " anuncios") + (res.length > mostrados ? " · mostrando " + mostrados : "")
    : "";
  if (!res.length) {
    $("estado").innerHTML = negocios.length
      ? 'Aún no hay nadie que encaje con esa búsqueda. ¿Eres tú? <a href="anunciar.html">Anúnciate gratis</a>' +
        (hayFiltros() ? '<br><button type="button" class="btn sec" id="limpia">Quitar filtros</button>' : "")
      : 'Todavía no hay anuncios. ¡Sé el primero! <a href="anunciar.html">Anúnciate gratis</a>';
  }
}

// fetch con límite de tiempo, para que "Cargando…" no se quede colgado si se cae la conexión
async function pide(url, opciones, ms = 30000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, Object.assign({ signal: c.signal }, opciones)); }
  finally { clearTimeout(t); }
}

// Supabase devuelve como mucho 1000 filas por petición: se pide por tandas hasta que no queden más
const TANDA = 500;
async function descarga() {
  const cab = { apikey: TL.SUPABASE_KEY, Authorization: "Bearer " + TL.SUPABASE_KEY };
  let todos = [];
  for (let desde = 0; desde < 20000; desde += TANDA) {
    const r = await pide(
      TL.SUPABASE_URL + "/rest/v1/negocios?select=nombre,categoria,zona,descripcion,telefono,enlace,foto" +
      "&aprobado=eq.true&order=nombre.asc&limit=" + TANDA + "&offset=" + desde,
      { headers: cab }
    );
    if (!r.ok) throw new Error(r.status);
    const lote = await r.json();
    if (!Array.isArray(lote)) throw new Error("respuesta no válida");
    todos = todos.concat(lote);
    if (lote.length < TANDA) break;
  }
  return todos;
}

async function carga() {
  errorCarga = false;
  $("estado").hidden = false;
  $("estado").textContent = "Cargando…";
  try {
    negocios = TL.baraja(await descarga()).map(TL.preparar);
    pinta();
  } catch (e) {
    errorCarga = true;
    $("estado").innerHTML = 'No se pudo cargar el directorio. Comprueba tu conexión e inténtalo de nuevo.<br><button type="button" class="btn sec" id="reintenta">Reintentar</button>';
  }
}

// Cualquier cambio de búsqueda o filtro vuelve a la primera página
const reinicia = () => { mostrados = PAGINA; pinta(); };
$("buscar").addEventListener("input", reinicia);
$("filtro").addEventListener("change", reinicia);
$("filtroZona").addEventListener("change", () => { reinicia(); pintaChips(); });
$("mas").addEventListener("click", () => { mostrados += PAGINA; pinta(); });
$("estado").addEventListener("click", e => {
  if (e.target.id === "reintenta") carga();
  if (e.target.id === "limpia") {
    $("buscar").value = ""; $("filtro").value = ""; $("filtroZona").value = "";
    reinicia(); pintaChips();
  }
});

// Ampliar la foto (es un botón: funciona con ratón, toque, Enter y Espacio); cerrar con clic fuera, botón o Esc
$("lista").addEventListener("click", e => {
  const b = e.target.closest(".foto-btn");
  if (!b) return;
  $("visorImg").src = b.querySelector("img").src;
  $("visorImg").alt = "Foto de " + b.dataset.nombre;
  $("visor").showModal();
});
$("visor").addEventListener("click", e => { if (e.target === $("visor")) $("visor").close(); });
$("visorCierra").addEventListener("click", () => $("visor").close());
// Si una foto no carga, se muestra la banda con el icono en su lugar
$("lista").addEventListener("error", e => {
  const b = e.target.closest && e.target.closest(".foto-btn");
  if (b) b.outerHTML = banda(b.dataset.cat);
}, true);

// Accesos rápidos por zona en la cabecera
function pintaChips() {
  const cont = $("chips");
  if (!cont.children.length) {
    ["", ...TL.ZONAS].forEach(z => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.dataset.zona = z;
      b.textContent = z || "Toda la zona";
      b.addEventListener("click", () => {
        $("filtroZona").value = z;
        reinicia();
        pintaChips();
        TL.desplaza($("buscador"));
      });
      cont.appendChild(b);
    });
  }
  cont.querySelectorAll(".chip").forEach(b => {
    const activa = b.dataset.zona === $("filtroZona").value;
    b.classList.toggle("activa", activa);
    b.setAttribute("aria-pressed", activa);
  });
}
pintaChips();

carga();

// Un logo apaisado se ve entero en la miniatura; los carteles verticales la rellenan
$("lista").addEventListener("load", e => {
  const i = e.target;
  if (i.tagName === "IMG" && i.naturalHeight && i.naturalWidth / i.naturalHeight > 1.6) i.classList.add("ancha");
}, true);
