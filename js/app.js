/*
 * Tienda de plugins: lo que ve el cliente.
 *
 * Reglas del plano que este archivo respeta:
 *  - El navegador solo envía QUÉ plugin quiere (su id), el correo, el nombre, el país
 *    y la pasarela. Nunca el precio: el servidor lo lee de la base de datos.
 *  - La página de gracias no entrega nada. La entrega depende solo del webhook.
 *
 * Mientras no exista el servidor (/api/...), la tienda funciona en "modo demostración".
 */
(() => {
'use strict';

// ---------- Configuración ----------
const CONFIG = {
  api: '/api',                 // rutas del servidor: /api/plugins, /api/checkout, /api/reenviar
  tipoCambioPEN: 3.75,         // solo para mostrar el equivalente en soles; actualízalo o tráelo del servidor
};

// Catálogo de ejemplo. Cuando exista /api/plugins, se reemplaza por el de la base de datos.
// Estos plugins son de muestra: cámbialos por los tuyos.
const CATALOGO_DEMO = [
  { id: 'cad-capas', app: 'AutoCAD', nombre: 'Gestor de capas por norma',
    resumen: 'Crea, renombra y limpia capas según tu norma de dibujo con un clic.',
    detalle: ['Plantillas de capas por especialidad', 'Corrige colores y tipos de línea fuera de norma', 'Informe de capas vacías y sin uso'],
    precio: 19, version: '1.2.0', compat: 'AutoCAD 2021–2026' },
  { id: 'cad-cotas', app: 'AutoCAD', nombre: 'Cotas automáticas',
    resumen: 'Acota polilíneas y bloques completos sin hacerlo segmento por segmento.',
    detalle: ['Acotado en cadena o acumulado', 'Respeta el estilo de cota actual', 'Funciona con polilíneas con arcos'],
    precio: 15, version: '2.0.1', compat: 'AutoCAD 2020–2026' },
  { id: 'rvt-planos', app: 'Revit', nombre: 'Planos en lote',
    resumen: 'Genera y numera decenas de planos con sus vistas a partir de una hoja de Excel.',
    detalle: ['Importa la lista de planos desde Excel', 'Coloca vistas y leyendas por plantilla', 'Renumera sin romper referencias'],
    precio: 39, version: '1.0.4', compat: 'Revit 2022–2026' },
  { id: 'rvt-metrados', app: 'Revit', nombre: 'Metrados a Excel',
    resumen: 'Exporta metrados por partida, nivel y material en un formato listo para presupuestar.',
    detalle: ['Agrupa por partida y nivel', 'Plantillas de exportación editables', 'Compara dos versiones del modelo'],
    precio: 29, version: '1.3.0', compat: 'Revit 2021–2026' },
  { id: 'c3d-perfiles', app: 'Civil 3D', nombre: 'Perfiles y secciones express',
    resumen: 'Dibuja perfiles longitudinales y secciones con cuadros de datos listos para imprimir.',
    detalle: ['Cuadro de cotas de terreno y rasante', 'Secciones cada N metros', 'Estilos configurables'],
    precio: 45, version: '0.9.2', compat: 'Civil 3D 2022–2026' },
];

const PAISES = [
  ['PE', 'Perú'], ['MX', 'México'], ['CO', 'Colombia'], ['CL', 'Chile'], ['AR', 'Argentina'],
  ['EC', 'Ecuador'], ['BO', 'Bolivia'], ['ES', 'España'], ['US', 'Estados Unidos'], ['OTRO', 'Otro país'],
];

// ---------- Utilidades ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = n => `US$ ${Number(n).toFixed(2)}`;
const pen = n => `S/ ${(n * CONFIG.tipoCambioPEN).toFixed(2)}`;
const emailOk = s => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s).trim());

async function api(ruta, datos) {
  const r = await fetch(CONFIG.api + ruta, datos === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos),
  });
  if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status, body: await r.json().catch(() => null) });
  return r.json();
}

// ---------- Estado ----------
const estado = { plugins: [], demo: false, filtroApp: 'Todos', q: '' };

async function cargarCatalogo() {
  try {
    const d = await api('/plugins');
    if (!Array.isArray(d) || !d.length) throw new Error('vacío');
    estado.plugins = d;
  } catch (_) {
    estado.plugins = CATALOGO_DEMO;
    estado.demo = true;
    $('#demo-note').hidden = false;
  }
}

// ---------- Vistas ----------
const VISTAS = ['v-tienda', 'v-plugin', 'v-gracias', 'v-error', 'v-reenviar'];
function mostrar(id) {
  VISTAS.forEach(v => { $('#' + v).hidden = v !== id; });
}

function renderFiltros() {
  const apps = ['Todos', ...new Set(estado.plugins.map(p => p.app))];
  $('#f-app').innerHTML = apps.map(a =>
    `<button type="button" role="radio" aria-checked="${a === estado.filtroApp}" data-app="${esc(a)}">${esc(a)}</button>`).join('');
}

function renderCatalogo() {
  const q = estado.q.toLowerCase();
  const lista = estado.plugins.filter(p =>
    (estado.filtroApp === 'Todos' || p.app === estado.filtroApp) &&
    (!q || (p.nombre + ' ' + p.resumen + ' ' + p.app).toLowerCase().includes(q)));
  $('#catalogo').innerHTML = lista.length ? lista.map(p => `
    <article class="card">
      <span class="app">${esc(p.app)}</span>
      <h3><a href="#p/${encodeURIComponent(p.id)}">${esc(p.nombre)}</a></h3>
      <p>${esc(p.resumen)}</p>
      <div class="precio"><b>${usd(p.precio)}</b><span>≈ ${pen(p.precio)}</span></div>
      <a class="btn" href="#p/${encodeURIComponent(p.id)}">Ver y comprar</a>
    </article>`).join('')
    : '<p class="muted">No hay plugins que coincidan con la búsqueda.</p>';
}

function renderPlugin(p) {
  const el = $('#v-plugin');
  if (!p) {
    el.innerHTML = `<div class="msgbox g"><h1>Plugin no encontrado</h1><a class="btn" href="#">Volver al catálogo</a></div>`;
    return;
  }
  el.innerHTML = `
  <div class="detalle g">
    <div>
      <a class="volver" href="#catalogo">← Catálogo</a>
      <span class="app">${esc(p.app)}</span>
      <h1>${esc(p.nombre)}</h1>
      <p class="lead">${esc(p.resumen)}</p>
      <ul class="check">${(p.detalle || []).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
      <dl class="meta">
        <dt>Versión</dt><dd>${esc(p.version || '—')}</dd>
        <dt>Compatible con</dt><dd>${esc(p.compat || '—')}</dd>
        <dt>Entrega</dt><dd>Archivo .zip por correo, enlace válido 48 h o 5 descargas</dd>
      </dl>
    </div>

    <form class="compra" id="f-compra" novalidate>
      <div class="precio grande"><b>${usd(p.precio)}</b><span>≈ ${pen(p.precio)}</span></div>
      <label for="c-mail">Correo <span class="muted">(ahí llega el plugin)</span></label>
      <input id="c-mail" name="email" type="email" required autocomplete="email" placeholder="tu@correo.com">
      <label for="c-nombre">Nombre</label>
      <input id="c-nombre" name="nombre" type="text" required autocomplete="name">
      <label for="c-pais">País</label>
      <select id="c-pais" name="pais" required>
        ${PAISES.map(([c, n]) => `<option value="${c}">${n}</option>`).join('')}
      </select>
      <p class="err" id="c-err" role="alert"></p>
      <div class="pagos">
        <button type="submit" class="btn pay mp" value="mercadopago">Pagar con Mercado Pago</button>
        <button type="submit" class="btn pay pp" value="paypal">Pagar con PayPal</button>
      </div>
      <p class="muted small" id="c-tip"></p>
    </form>
  </div>`;

  const pais = $('#c-pais'), tip = $('#c-tip');
  const sugerir = () => {
    const pe = pais.value === 'PE';
    $('.pay.mp').classList.toggle('sug', pe);
    $('.pay.pp').classList.toggle('sug', !pe);
    tip.textContent = pe
      ? 'Desde Perú: tarjetas peruanas y PagoEfectivo con Mercado Pago.'
      : 'Desde fuera del Perú: PayPal acepta tu cuenta o tarjetas internacionales.';
  };
  pais.value = adivinarPais();
  pais.addEventListener('change', sugerir);
  sugerir();

  $('#f-compra').addEventListener('submit', e => comprar(e, p));
}

function adivinarPais() {
  const idioma = (navigator.language || '').toUpperCase();
  const m = idioma.match(/-([A-Z]{2})$/);
  return m && PAISES.some(([c]) => c === m[1]) ? m[1] : 'PE';
}

// ---------- Compra ----------
async function comprar(e, p) {
  e.preventDefault();
  const f = e.currentTarget, err = $('#c-err');
  const pasarela = e.submitter?.value || 'mercadopago';
  const datos = {
    pluginId: p.id,                      // solo el id: el precio lo pone el servidor
    email: f.email.value.trim(),
    nombre: f.nombre.value.trim(),
    pais: f.pais.value,
    pasarela,
  };

  if (!emailOk(datos.email)) { err.textContent = 'Revisa tu correo: ahí te enviaremos el plugin.'; f.email.focus(); return; }
  if (!datos.nombre) { err.textContent = 'Escribe tu nombre.'; f.nombre.focus(); return; }
  err.textContent = '';
  sessionStorage.setItem('ultimoPlugin', p.id);

  const botones = f.querySelectorAll('button');
  botones.forEach(b => (b.disabled = true));
  e.submitter && (e.submitter.textContent = 'Preparando el pago…');

  try {
    if (estado.demo) {
      // Sin servidor: simula la redirección a la pasarela y la vuelta a "gracias".
      await new Promise(r => setTimeout(r, 700));
      sessionStorage.setItem('ultimoCorreo', datos.email);
      location.hash = '#gracias?pedido=DEMO';
      return;
    }
    const r = await api('/checkout', datos);   // → { url: 'https://pasarela/...' }
    if (!r || !r.url) throw new Error('Sin URL de pago');
    sessionStorage.setItem('ultimoCorreo', datos.email);
    location.href = r.url;                      // página de pago de la pasarela
  } catch (x) {
    err.textContent = x.body?.error || 'No pudimos iniciar el pago. Inténtalo de nuevo en un momento.';
    botones.forEach(b => (b.disabled = false));
    $('.pay.mp').textContent = 'Pagar con Mercado Pago';
    $('.pay.pp').textContent = 'Pagar con PayPal';
  }
}

// ---------- Reenviar enlace ----------
$('#f-reenviar').addEventListener('submit', async e => {
  e.preventDefault();
  const mail = $('#r-mail').value.trim(), err = $('#r-err'), ok = $('#r-ok');
  err.textContent = ok.textContent = '';
  if (!emailOk(mail)) { err.textContent = 'Escribe un correo válido.'; return; }
  const b = e.currentTarget.querySelector('button');
  b.disabled = true;
  try {
    if (!estado.demo) await api('/reenviar', { email: mail });
  } catch (_) { /* misma respuesta siempre, para no revelar qué correos compraron */ }
  ok.textContent = 'Si ese correo tiene compras, en unos minutos recibirá enlaces nuevos.';
  b.disabled = false;
});

// ---------- Filtros ----------
$('#f-app').addEventListener('click', e => {
  const b = e.target.closest('[data-app]');
  if (!b) return;
  estado.filtroApp = b.dataset.app;
  renderFiltros();
  renderCatalogo();
});
$('#f-q').addEventListener('input', e => { estado.q = e.target.value; renderCatalogo(); });

// ---------- Rutas (#p/id, #gracias, #error, #reenviar) ----------
function ruta() {
  const h = decodeURIComponent(location.hash.slice(1));
  const [camino] = h.split('?');

  if (camino.startsWith('p/')) {
    const id = camino.slice(2);
    renderPlugin(estado.plugins.find(p => p.id === id));
    mostrar('v-plugin');
    scrollTo(0, 0);
    return;
  }
  if (camino === 'gracias') {
    const m = sessionStorage.getItem('ultimoCorreo');
    $('#g-mail').textContent = m || 'tu correo';
    mostrar('v-gracias'); scrollTo(0, 0); return;
  }
  if (camino === 'error') { mostrar('v-error'); scrollTo(0, 0); return; }
  if (camino === 'reenviar') {
    const m = sessionStorage.getItem('ultimoCorreo');
    if (m && !$('#r-mail').value) $('#r-mail').value = m;
    mostrar('v-reenviar'); scrollTo(0, 0); return;
  }

  mostrar('v-tienda');
  if (camino === 'catalogo' || camino === 'como') $('#' + camino)?.scrollIntoView();
  else scrollTo(0, 0);
}
$('#e-retry').addEventListener('click', e => {
  e.preventDefault();
  const id = sessionStorage.getItem('ultimoPlugin');
  location.hash = id ? '#p/' + encodeURIComponent(id) : '#catalogo';
});
addEventListener('hashchange', ruta);

// ---------- Inicio ----------
(async () => {
  await cargarCatalogo();
  renderFiltros();
  renderCatalogo();
  ruta();
})();
})();
