const $ = id => document.getElementById(id);
const abierta = Date.now();   // para la trampa de tiempo mínimo (los bots envían al instante)

TL.CATEGORIAS.forEach(c => {
  $("categoria").add(new Option(c, c));
  $("categoria2").add(new Option(c, c));
});
TL.ZONAS.forEach(z => $("zona").add(new Option(z, z)));
$("zona").add(new Option(TL.TODA + " (Vegas del Tajo)", TL.TODA));

// Confirmación grande tras enviar (y botón para enviar otro anuncio)
function muestraHecho() {
  $("formulario").hidden = true;
  $("hecho").hidden = false;
  $("hechoTitulo").focus();
  TL.desplaza($("hecho"), { block: "start" });
}
$("otro").addEventListener("click", () => {
  $("hecho").hidden = true;
  $("formulario").hidden = false;
  $("msg").className = "msg";
  $("nombre").focus();
});

// Contador de caracteres de la descripción
function actualizaContador() {
  $("contador").textContent = $("descripcion").value.length + "/300";
}
$("descripcion").addEventListener("input", actualizaContador);

// Error de validación: se muestra el mensaje, se marca el campo y se lleva el cursor a él
function falla(campo, texto) {
  const msg = $("msg");
  msg.className = "msg err";
  msg.textContent = texto;
  campo.setAttribute("aria-invalid", "true");
  campo.focus();
}
// Al corregir un campo se le quita la marca de error
$("form").addEventListener("input", e => e.target.removeAttribute("aria-invalid"));

// Foto: se reduce a 900 px como máximo y se convierte a JPEG antes de subirla
let fotoBlob = null;
let fotoSubida = null;   // si la foto ya se subió y falló el envío, no se vuelve a subir
let previaUrl = null;

function codifica(canvas, calidad) {
  return new Promise(ok => canvas.toBlob(ok, "image/jpeg", calidad));
}

function reduce(file) {
  return new Promise((ok, ko) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = async () => {
      const k = Math.min(1, 900 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      const ctx = c.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      let b = await codifica(c, 0.82);
      if (b && b.size > 900000) b = await codifica(c, 0.6);
      b ? ok(b) : ko(new Error("no se pudo reducir"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("imagen no válida")); };
    img.src = url;
  });
}

// fetch con límite de tiempo, para que el botón no se quede bloqueado si se cae la conexión
async function pide(url, opciones, ms = 40000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, Object.assign({ signal: c.signal }, opciones)); }
  finally { clearTimeout(t); }
}

async function subeFoto(blob) {
  const nombreArchivo = (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2)) + ".jpg";
  const r = await pide(TL.SUPABASE_URL + "/storage/v1/object/fotos/" + nombreArchivo, {
    method: "POST",
    headers: {
      apikey: TL.SUPABASE_KEY,
      Authorization: "Bearer " + TL.SUPABASE_KEY,
      "Content-Type": "image/jpeg",
      "x-upsert": "false"
    },
    body: blob
  });
  if (!r.ok) throw new Error("foto " + r.status);
  return TL.FOTOS_URL + nombreArchivo;
}

function quitaPrevia() {
  if (previaUrl) URL.revokeObjectURL(previaUrl);
  previaUrl = null;
  fotoBlob = null;
  fotoSubida = null;
  $("previa").hidden = true;
  $("quitaFoto").hidden = true;
}
$("quitaFoto").addEventListener("click", () => { quitaPrevia(); $("foto").value = ""; $("foto").focus(); });

$("foto").addEventListener("change", async () => {
  const f = $("foto").files[0];
  const msg = $("msg");
  quitaPrevia();
  msg.className = "msg";
  if (!f) return;
  if (f.size > 15 * 1024 * 1024) {
    $("foto").value = "";
    msg.className = "msg err";
    msg.textContent = "La foto es demasiado grande (máximo 15 MB).";
    return;
  }
  try {
    fotoBlob = await reduce(f);
    previaUrl = URL.createObjectURL(fotoBlob);
    $("previa").src = previaUrl;
    $("previa").hidden = false;
    $("quitaFoto").hidden = false;
  } catch (e) {
    $("foto").value = "";
    msg.className = "msg err";
    msg.textContent = "No se pudo leer esa imagen. Prueba con otra (JPG, PNG o WebP).";
  }
});

$("form").addEventListener("submit", async ev => {
  ev.preventDefault();
  const msg = $("msg");
  msg.className = "msg";

  // Si un bot rellena el campo trampa, fingimos éxito y no enviamos nada
  if ($("web").value) { muestraHecho(); return; }

  // Un formulario completo en menos de 3 segundos no lo ha rellenado una persona
  if (Date.now() - abierta < 3000) {
    msg.className = "msg err";
    msg.textContent = "Un momento: revisa los datos y vuelve a pulsar «Enviar anuncio».";
    return;
  }

  // Los campos obligatorios los comprueba el navegador; aquí solo se evita un nombre en blanco ("   ")
  if (!$("nombre").value.trim()) return falla($("nombre"), "Escribe el nombre o el negocio.");

  const tel = $("telefono").value.trim();
  if (!TL.telValido(tel)) {
    return falla($("telefono"), "Revisa el teléfono: usa solo números (de 9 a 15 cifras), por ejemplo 600 000 000.");
  }

  const enlaceTexto = $("enlace").value.trim();
  if (TL.pareceCorreo(enlaceTexto)) {
    return falla($("enlace"), "Eso parece un correo electrónico. Aquí va una página web o red social. Si quieres que te contacten por correo, escríbelo en la descripción.");
  }
  const enlace = TL.normalizaUrl(enlaceTexto);
  if (enlaceTexto && !enlace) {
    return falla($("enlace"), "Revisa el enlace: no parece una dirección web válida.");
  }

  const datos = {
    nombre: $("nombre").value.trim(),
    categoria: [$("categoria").value, $("categoria2").value]
      .filter((c, i, a) => c && a.indexOf(c) === i).join(", "),
    zona: $("zona").value,
    descripcion: $("descripcion").value.trim().slice(0, 300) || null,
    telefono: tel,
    enlace: enlace || null
  };

  $("enviar").disabled = true;
  $("enviar").textContent = "Enviando…";
  try {
    if (fotoBlob) {
      if (!fotoSubida) fotoSubida = await subeFoto(fotoBlob);
      datos.foto = fotoSubida;
    }
    const r = await pide(TL.SUPABASE_URL + "/rest/v1/negocios", {
      method: "POST",
      headers: {
        apikey: TL.SUPABASE_KEY,
        Authorization: "Bearer " + TL.SUPABASE_KEY,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify(datos)
    });
    if (!r.ok) throw new Error(r.status);
    $("form").reset();
    quitaPrevia();
    $("foto").value = "";
    actualizaContador();
    muestraHecho();
  } catch (e) {
    msg.className = "msg err";
    msg.textContent = "No se pudo enviar el anuncio. Inténtalo de nuevo en unos minutos.";
  } finally {
    $("enviar").disabled = false;
    $("enviar").textContent = "Enviar anuncio";
  }
});
