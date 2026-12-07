//-----------------------------------
// CONFIGURACION Y CONSTANTES
//-----------------------------------
const API_BASE_URL = "./api"; // relativa a index.html: sirve en XAMPP (/huellitasfinal/) y en Render (/)
// ID de cliente de Google (Google Cloud Console > Credenciales > ID de cliente OAuth, tipo "Aplicación web")
const GOOGLE_CLIENT_ID = "TU_CLIENT_ID.apps.googleusercontent.com";
const GMAIL_REGEX = /^[A-Za-z0-9._%+\-]+@gmail\.com$/i;
// Las fotos se toman directamente de la URL guardada en la columna "foto" de la BD (ej. https://i.ibb.co/xxxx/Red.png).
// Ya no se usa la carpeta /uploads.

//-----------------------------------
// FOTOS Y AVATARES
//-----------------------------------
function fotoUrl(foto){
  let f = (foto || "").toString().trim();
  if(!f || f.toLowerCase() === "null") return null;
  if(f.startsWith("//")) f = "https:" + f;                       // //i.ibb.co/...
  else if(!/^https?:\/\//i.test(f)){
    if(/^[\w-]+(\.[\w-]+)+\//.test(f)) f = "https://" + f;      // i.ibb.co/... sin protocolo
    else return null;                                             // nombres de archivo sueltos ya no se soportan
  }
  return encodeURI(decodeURI(f));                                 // evita doble codificación
}
window.avatarImgError = function(img){
  console.warn("[fotos] No se pudo cargar la imagen:", img.src);
  const emoji = img.dataset.fallback || "🐾";
  const wrap = img.parentElement;
  img.remove();
  const span = document.createElement("span");
  span.className = "avatar-emoji";
  span.textContent = emoji;
  wrap.appendChild(span);
};

function avatarHTML(m, cssClass){
  // Acepta distintos nombres de campo por si el PHP lo devuelve diferente
  const crudo = m.foto ?? m.url_foto ?? m.imagen ?? m.foto_url ?? null;
  if(crudo === null && !("foto" in m)) console.warn("[fotos] El API no devolvió el campo 'foto' para", m.nombre_mascota, "-> revisa el SELECT del PHP");
  const url = fotoUrl(crudo);
  const emoji = iconFor(m.especie);
  const alt = (m.nombre_mascota || "Mascota").replace(/"/g, "&quot;");
  if(!url) return `<div class="${cssClass}"><span class="avatar-emoji">${emoji}</span></div>`;
  return `<div class="${cssClass}"><img class="pet-avatar-img" src="${url}" alt="${alt}" loading="lazy" data-fallback="${emoji}" onerror="window.avatarImgError(this)"></div>`;
}
function miniAvatarInner(m){
  const url = fotoUrl(m && (m.foto ?? m.url_foto ?? m.imagen ?? m.foto_url));
  const emoji = iconFor(m && m.especie);
  if(!url) return emoji;
  return `<img src="${url}" alt="" data-fallback="${emoji}" onerror="window.avatarImgError(this)" style="width:100%;height:100%;object-fit:cover;border-radius:50%;display:block;">`;
}

//-----------------------------------
// PETICIONES A LA API
//-----------------------------------
async function apiRequest(path, { method = "GET", body = null } = {}){
  const opts = { method, headers: {} };
  if(body !== null){
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  let res;
  try{
    res = await fetch(API_BASE_URL + path, opts);
  }catch(networkErr){
    throw new Error("No se pudo conectar con el servidor.");
  }
  let data = null;
  try{ data = await res.json(); }catch(parseErr){  }
  if(!res.ok || !data || data.ok === false){
    if(data && data.debug) console.error("[DEBUG " + path + "]", data.debug);
    throw new Error((data && data.mensaje) || "No se pudo completar la operación.");
  }
  return data;
}

const apiGet  = (path) => apiRequest(path, { method: "GET" });
const apiPost = (path, body) => apiRequest(path, { method: "POST", body });

//-----------------------------------
// SESION Y ROLES
//-----------------------------------
let currentUser = null;          
let currentAlbergue = null;      
let pendingAfterLogin = null;
let misPerfiles = [];           
let currentProfileId = null;   

function esGestor(){ return !!currentUser && currentUser.rol === "GESTOR_ALBERGUE"; }
function esParticular(){ return !!currentUser && currentUser.rol === "PARTICULAR"; }

function setSession(user, albergue){
  currentUser = user;
  currentAlbergue = albergue || null;
  currentProfileId = null;
  misPerfiles = [];
  tutorialRol = null;
  applyRoleVisibility();
  renderAccountArea();
  // Si ya está abierto el tablón de extravíos, recargarlo al cambiar de sesión.
  const vistaExtravios = document.getElementById("view-extravios");
  if(vistaExtravios && vistaExtravios.classList.contains("active")) renderExtravios();
}

async function refrescarPerfiles(){
  if(!currentUser) { misPerfiles = []; return; }
  try{
    const res = await apiGet(`/mis_mascotas.php?id_usuario=${currentUser.id_usuario}`);
    misPerfiles = res.mascotas;
    // Los perfiles amarillos (en regulación / traspasadas) ya no pueden ser el perfil activo.
    const activables = misPerfiles.filter(m => !m.traspaso);
    if(!activables.some(m => m.id_mascota === currentProfileId)){
      currentProfileId = activables.length ? activables[0].id_mascota : null;
    }
  }catch(err){ misPerfiles = []; }
}
function applyRoleVisibility(){
  const gestor = esGestor();
  ["gestion", "espacios", "saludAlbergue"].forEach(v => {
    const tab = document.querySelector(`.nav-tab[data-view="${v}"]`);
    if(tab) tab.style.display = gestor ? "" : "none";
    const sec = document.getElementById("view-" + v);
    if(!gestor && sec && sec.classList.contains("active")) goToView("inicio");
  });
  // Un albergue no adopta: en vez del catálogo "Mascotas" ve "Gestión".
  const tabMascotas = document.querySelector('.nav-tab[data-view="mascotas"]');
  if(tabMascotas) tabMascotas.style.display = gestor ? "none" : "";
  const vistaMascotas = document.getElementById("view-mascotas");
  if(gestor && vistaMascotas && vistaMascotas.classList.contains("active")) goToView("gestion");
}

//-----------------------------------
// NAVEGACION ENTRE VISTAS
//-----------------------------------
const viewLoaded = { inicio: false, mascotas: false, gestion: false, espacios: false, saludAlbergue: false, extravios: false };

function goToView(view){
  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  document.getElementById("view-" + view).classList.add("active");
  document.querySelectorAll(".nav-tab").forEach(t => t.classList.toggle("active", t.dataset.view === view));
  window.scrollTo({ top: 0, behavior: "smooth" });
  document.querySelector(".nav-inner").classList.remove("menu-open");
  loadView(view);
}

function loadView(view){
  if(view === "salud"){ goToView("inicio"); return; }   // la salud ahora es solo de albergues
  if((view === "gestion" || view === "espacios" || view === "saludAlbergue") && !esGestor()){ goToView("inicio"); return; }
  if(view === "mascotas" && esGestor()){ goToView("gestion"); return; }   // los albergues no adoptan
  if(view === "inicio") renderInicio();
  if(view === "mascotas") renderMascotas();
  if(view === "gestion" || view === "espacios") renderGestorPanel();
  if(view === "saludAlbergue") renderSaludAlbergue();
  if(view === "extravios") renderExtravios();
}

document.getElementById("navTabs").addEventListener("click", (e) => {
  const btn = e.target.closest(".nav-tab");
  if(!btn) return;
  goToView(btn.dataset.view);
});
document.getElementById("ctaConoce").addEventListener("click", () => goToView("mascotas"));
document.getElementById("navBurger").addEventListener("click", () => {
  document.querySelector(".nav-inner").classList.toggle("menu-open");
});

//-----------------------------------
// UTILIDADES GENERALES
//-----------------------------------
function toast(msg){
  const t = document.getElementById("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => t.classList.remove("show"), 2800);
}
function fmtDate(str){
  if(!str) return "—";
  const d = new Date(str + "T00:00:00");
  return d.toLocaleDateString("es-BO", { day:"2-digit", month:"short", year:"numeric" });
}
function daysUntil(str){
  if(!str) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  const target = new Date(str + "T00:00:00");
  return Math.round((target - today) / 86400000);
}
function iconFor(especie){ return especie === "perro" ? "🐕" : "🐈"; }

function loadingBlock(text){
  return `<div class="empty-state"><span class="empty-icon">🐾</span><p>${text || "Cargando..."}</p></div>`;
}
function errorBlock(text, retryLabel, retryFn){
  const id = "retry_" + Math.random().toString(36).slice(2,9);
  setTimeout(() => {
    const btn = document.getElementById(id);
    if(btn) btn.addEventListener("click", retryFn);
  }, 0);
  return `<div class="empty-state">
    <span class="empty-icon">🔌</span>
    <p>${text}</p>
    <button class="btn-primary" id="${id}" style="margin-top:6px;">${retryLabel || "Reintentar"}</button>
  </div>`;
}
function emptyBlock(text){
  return `<div class="empty-state"><span class="empty-icon">🐾</span><p>${text}</p></div>`;
}

//-----------------------------------
// AREA DE CUENTA DEL USUARIO
//-----------------------------------
function renderAccountArea(){
  const box = document.getElementById("accountArea");

  if(!currentUser){
    box.innerHTML = `<button class="account-btn login-cta" id="btnOpenLogin">🐾 Iniciar sesión</button>`;
    document.getElementById("btnOpenLogin").addEventListener("click", () => openAuthModal());
    return;
  }

  if(esGestor()){
    box.innerHTML = `
      <button class="account-btn" id="btnAccountToggle">
        <span class="account-avatar">🏠</span> ${currentUser.nombre_real} <span class="chev">⌄</span>
      </button>
      <div class="account-dropdown" id="accountDropdown">
        <div class="ad-name">${currentUser.nombre_real}</div>
        <div class="ad-meta">🏠 Gestor · ${currentAlbergue ? currentAlbergue.nombre : ""}</div>
        <button class="ad-logout" id="btnLogout">Cerrar sesión</button>
      </div>`;
    wireAccountDropdown();
    return;
  }

  const perfilActivo = misPerfiles.find(m => m.id_mascota === currentProfileId && !m.traspaso);
  const nombreMostrado = perfilActivo ? perfilActivo.nombre_mascota : currentUser.nombre_real;
  const avatar = perfilActivo ? miniAvatarInner(perfilActivo) : "🧑‍🦱";

  const listaPerfiles = misPerfiles.map(m => m.traspaso ? `
    <div class="profile-item profile-yellow" data-perfil-traspaso="${m.id_mascota}">
      <span class="mini-avatar">${miniAvatarInner(m)}</span> ${escHTML(m.nombre_mascota)}
      <span class="profile-tag">${m.traspaso.en_regulacion ? "En regulación" : "Traspasada"}</span>
    </div>` : `
    <div class="profile-item ${m.id_mascota === currentProfileId ? "active" : ""}" data-perfil="${m.id_mascota}">
      <span class="mini-avatar">${miniAvatarInner(m)}</span> ${m.nombre_mascota}
    </div>`).join("");

  box.innerHTML = `
    <button class="account-btn" id="btnAccountToggle">
      <span class="account-avatar">${avatar}</span> ${nombreMostrado} <span class="chev">⌄</span>
    </button>
    <div class="account-dropdown" id="accountDropdown">
      <div class="ad-name">${currentUser.nombre_real}</div>
      <div class="ad-meta">🏠 Adoptante · ${currentUser.zona}</div>
      ${misPerfiles.length ? `<div class="profile-list">${listaPerfiles}</div>` : `<p style="font-size:12px;margin:0 0 10px;">Aún no registraste ninguna mascota.</p>`}
      ${currentUser.correo && !Number(currentUser.correo_verificado) ? `<button class="ad-add-profile" id="btnVerificarCorreo">✉️ Verificar mi correo</button>` : ""}
      <button class="ad-add-profile" id="btnMisSolicitudesDD">📋 Mis solicitudes de adopción</button>
      <button class="ad-add-profile" id="btnMisTraspasosDD">🔁 Mis traspasos</button>
      <button class="ad-add-profile" id="btnAddPerfil">${misPerfiles.length ? "+ Registrar otra mascota" : "+ Registrar mi mascota"}</button>
      <button class="ad-logout" id="btnLogout">Cerrar sesión</button>
    </div>`;
  wireAccountDropdown();

  document.getElementById("btnMisSolicitudesDD").addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("accountDropdown").classList.remove("open");
    abrirMisSolicitudes();
  });
  const btnTraspasos = document.getElementById("btnMisTraspasosDD");
  if(btnTraspasos) btnTraspasos.addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("accountDropdown").classList.remove("open");
    abrirMisTraspasos();
  });
  const btnVerCorreo = document.getElementById("btnVerificarCorreo");
  if(btnVerCorreo) btnVerCorreo.addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("accountDropdown").classList.remove("open");
    abrirModalVerificar(currentUser.correo, false, false);
  });

  document.getElementById("btnAddPerfil").addEventListener("click", (e) => {
    e.stopPropagation();
    if(misPerfiles.length >= 5){ toast("Ya registraste el máximo de 5 mascotas por usuario."); return; }
    document.getElementById("accountDropdown").classList.remove("open");
    abrirModalRegistrarMascota(false);
  });

  document.querySelectorAll(".profile-item[data-perfil]").forEach(item => {
    item.addEventListener("click", (e) => {
      e.stopPropagation();
      currentProfileId = Number(item.dataset.perfil);
      renderAccountArea();
    });
  });
  document.querySelectorAll(".profile-item[data-perfil-traspaso]").forEach(item => {
    item.addEventListener("click", (e) => {
      e.stopPropagation();
      document.getElementById("accountDropdown").classList.remove("open");
      abrirPerfilTraspaso(Number(item.dataset.perfilTraspaso));
    });
  });
}
function wireAccountDropdown(){
  document.getElementById("btnAccountToggle").addEventListener("click", (e) => {
    e.stopPropagation();
    document.getElementById("accountDropdown").classList.toggle("open");
  });
  document.getElementById("btnLogout").addEventListener("click", () => {
    setSession(null);
    toast("Cerraste sesión. ¡Vuelve pronto! 🐾");
    loadView(document.querySelector(".view.active").id.replace("view-", ""));
  });
}
document.addEventListener("click", () => {
  const dd = document.getElementById("accountDropdown");
  if(dd) dd.classList.remove("open");
});

//-----------------------------------
// REGISTRO DE MASCOTA PROPIA
//-----------------------------------
function abrirModalRegistrarMascota(esPrimeraVez){
  document.getElementById("formRegistrarMascota").reset();
  document.getElementById("registrarMascotaTitle").textContent = esPrimeraVez ? "Registrar mascota" : "Registrar otra mascota";
  document.getElementById("registrarMascotaSub").textContent = esPrimeraVez
    ? "¡Ya casi! Cuéntanos sobre tu huellita para registrarla en tu cuenta."
    : "Puedes registrar hasta 5 mascotas por cuenta.";
  document.getElementById("registrarMascotaHint").style.display = misPerfiles.length ? "block" : "none";
  document.getElementById("modalRegistrarMascota").classList.add("open");
}

function asegurarModalPrimeraMascota(){
  let m = document.getElementById("modalPrimeraMascota");
  if(m) return m;
  m = document.createElement("div");
  m.className = "modal-overlay";
  m.id = "modalPrimeraMascota";
  m.innerHTML = `
    <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="primeraMascotaTitle">
      <button type="button" class="modal-close" data-close-primera aria-label="Cerrar">✕</button>
      <span class="modal-paw">🐾</span>
      <h2 class="modal-title" id="primeraMascotaTitle">¡Bienvenido/a a Huellitas!</h2>
      <p class="modal-sub">Cuéntanos, ¿ya tienes mascotas o esta será tu primera adopción?</p>
      <div class="app-form">
        <button type="button" class="btn-primary full" data-resp="tiene">🐶 Ya tengo mascotas</button>
        <button type="button" class="btn-outline" data-resp="primera">💛 Es mi primera adopción</button>
      </div>
    </div>`;
  document.body.appendChild(m);
  m.addEventListener("click", (e) => { if(e.target === m) m.classList.remove("open"); });
  m.querySelector("[data-close-primera]").addEventListener("click", () => m.classList.remove("open"));
  m.querySelectorAll("[data-resp]").forEach(btn => btn.addEventListener("click", () => {
    const resp = btn.dataset.resp;
    closeModals();
    if(currentUser) currentUser.primera_adopcion = (resp === "primera");
    if(resp === "tiene"){
      abrirModalRegistrarMascota(true);          // formulario de registro de mascota
    }else{
      toast("¡Qué emoción! Cuando adoptes a tu primera huellita podrás registrarla desde tu cuenta 💛");
      goToView("mascotas");                       // la llevamos a conocer mascotas en adopción
    }
  }));
  return m;
}
function preguntarPrimeraMascota(){
  // Si ya tiene mascotas registradas no hace falta preguntar: va directo al formulario
  if(misPerfiles.length){ abrirModalRegistrarMascota(false); return; }
  asegurarModalPrimeraMascota().classList.add("open");
}

//-----------------------------------
// LOGIN Y REGISTRO DE USUARIOS
//-----------------------------------
function openAuthModal(message){
  document.getElementById("authSub").textContent = message || "Ingresa para adoptar, apadrinar y registrar tus huellitas.";
  switchAuthTab("login");
  document.getElementById("modalAuth").classList.add("open");
}
function switchAuthTab(tab){
  document.querySelectorAll("#modalAuth .auth-tab").forEach(t => t.classList.toggle("active", t.dataset.auth === tab));
  document.getElementById("formLogin").style.display = tab === "login" ? "flex" : "none";
  document.getElementById("formRegister").style.display = tab === "register" ? "flex" : "none";
}
document.querySelectorAll("#modalAuth .auth-tab").forEach(btn => btn.addEventListener("click", () => switchAuthTab(btn.dataset.auth)));

document.getElementById("formLogin").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Entrando...";
  try{
    const res = await apiPost("/login.php", { nombre_real: data.nombre_real, contrasena: data.contrasena });
    setSession(res.usuario);
    await refrescarPerfiles();
    renderAccountArea();
    e.target.reset();
    closeModals();
    toast(`¡Bienvenido/a, ${res.usuario.nombre_real}! 🐾`);
    loadView(document.querySelector(".view.active").id.replace("view-", ""));
    if(pendingAfterLogin){ const fn = pendingAfterLogin; pendingAfterLogin = null; fn(); }
  }catch(err){
    toast(err.message || "No se pudo iniciar sesión.");
  }finally{
    btn.disabled = false; btn.textContent = "Entrar";
  }
});

document.getElementById("formRegister").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const btn = e.target.querySelector("button[type=submit]");
  const correo = (data.correo || "").trim().toLowerCase();
  if(!GMAIL_REGEX.test(correo)){ toast("Ingresa un correo de Gmail válido (@gmail.com)."); return; }
  btn.disabled = true; btn.textContent = "Creando...";
  try{
    const res = await apiPost("/registro.php", { nombre_real: data.nombre_real.trim(), zona: data.zona.trim(), contrasena: data.contrasena, correo });
    setSession(res.usuario);
    await refrescarPerfiles();
    renderAccountArea();
    e.target.reset();
    closeModals();
    // Envía un código de 6 dígitos al Gmail indicado; al confirmarlo se abre "Registrar Mascota".
    try{
      await apiPost("/enviar_verificacion.php", { id_usuario: res.usuario.id_usuario, correo });
      abrirModalVerificar(correo, true, true);
    }catch(mailErr){
      toast(`Cuenta creada, pero no se pudo enviar el código: ${mailErr.message}`);
      preguntarPrimeraMascota();
    }
    if(pendingAfterLogin){ const fn = pendingAfterLogin; pendingAfterLogin = null; fn(); }
  }catch(err){
    toast(err.message || "No se pudo crear la cuenta.");
  }finally{
    btn.disabled = false; btn.textContent = "Crear cuenta";
  }
});

//-----------------------------------
// FORMULARIO DE REGISTRO DE MASCOTA
//-----------------------------------
document.getElementById("formRegistrarMascota").addEventListener("submit", async (e) => {
  e.preventDefault();
  if(!currentUser) return;
  const data = Object.fromEntries(new FormData(e.target).entries());
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Registrando...";
  try{
    const res = await apiPost("/mascotas.php", {
      nombre_mascota: data.nombre_mascota, foto: data.foto || null, especie: data.especie, edad: data.edad,
      genero: data.genero, id_usuario: currentUser.id_usuario
    });
    e.target.reset();
    closeModals();
    await refrescarPerfiles();
    currentProfileId = res.id_mascota;
    renderAccountArea();
    toast(`${data.nombre_mascota} fue registrada. 🐾`);
  }catch(err){
    toast(err.message || "No se pudo registrar la mascota.");
  }finally{
    btn.disabled = false; btn.textContent = "Registrar mascota";
  }
});

//-----------------------------------
// ACCESO DE GESTORES
//-----------------------------------
document.getElementById("footerGestorLink").addEventListener("click", (e) => {
  e.preventDefault();
  switchAuthTabGestor("login");
  document.getElementById("modalAuthGestor").classList.add("open");
});
function switchAuthTabGestor(tab){
  document.querySelectorAll("#modalAuthGestor .auth-tab").forEach(t => t.classList.toggle("active", t.dataset.authGestor === tab));
  document.getElementById("formLoginGestor").style.display = tab === "login" ? "flex" : "none";
  document.getElementById("formRegisterGestor").style.display = tab === "register" ? "flex" : "none";
}
document.querySelectorAll("#modalAuthGestor .auth-tab").forEach(btn => btn.addEventListener("click", () => switchAuthTabGestor(btn.dataset.authGestor)));

document.getElementById("formLoginGestor").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Entrando...";
  try{
    const res = await apiPost("/gestor_login.php", { nombre_real: data.nombre_real, contrasena: data.contrasena });
    setSession(res.usuario, res.albergue);
    e.target.reset();
    closeModals();
    toast(`¡Bienvenido/a, ${res.usuario.nombre_real}! Gestionas ${res.albergue ? res.albergue.nombre : "tu albergue"}. 🏠`);
    goToView("gestion");
  }catch(err){
    toast(err.message || "No se pudo iniciar sesión.");
  }finally{
    btn.disabled = false; btn.textContent = "Entrar";
  }
});
document.getElementById("formRegisterGestor").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Creando...";
  try{
    const res = await apiPost("/gestor_registro.php", {
      nombre_real: data.nombre_real.trim(), nombre_albergue: data.nombre_albergue.trim(),
      codigo_acceso: data.codigo_acceso.trim(), contrasena: data.contrasena
    });
    setSession(res.usuario, res.albergue);
    e.target.reset();
    closeModals();
    toast(`Cuenta de gestor creada. ¡Bienvenido/a, ${res.usuario.nombre_real}! 🏠`);
    goToView("gestion");
  }catch(err){
    toast(err.message || "No se pudo crear la cuenta de gestor.");
  }finally{
    btn.disabled = false; btn.textContent = "Crear cuenta de gestor";
  }
});

//-----------------------------------
// ACCIONES QUE REQUIEREN LOGIN
//-----------------------------------
function requireLogin(message, action){
  if(currentUser){ action(); return; }
  pendingAfterLogin = action;
  openAuthModal(message);
}

//-----------------------------------
// PAGINA DE INICIO
//-----------------------------------
const TUTORIAL = {
  usuario: [
    { icon:"📝", titulo:"Crea tu cuenta", texto:"Regístrate con tu nombre, zona y contraseña, y verifica tu correo para activar todas las funciones.", donde:"Botón «Iniciar sesión»" },
    { icon:"🐾", titulo:"Registra tus mascotas", texto:"Desde el menú de tu cuenta puedes registrar hasta 5 mascotas y cambiar entre sus perfiles.", donde:"Menú de cuenta" },
    { icon:"💚", titulo:"Adopta a una huellita", texto:"Explora perros y gatos en adopción, abre su ficha y envía tu solicitud. Sigue su estado en «Mis solicitudes».", donde:"Pestaña Mascotas" },
    { icon:"🏠", titulo:"¿No puedes cuidarla? Entrégala", texto:"Solicita entregar tu mascota a un albergue. Si lo acepta, te presentas en el albergue y la mascota queda en regulación; al confirmar, ellos se encargan de su gestión.", donde:"Menú → Mis traspasos" }
  ],
  albergue: [
    { icon:"🔑", titulo:"Accede como gestor", texto:"Ingresa o registra tu albergue desde el acceso para gestores y se activa tu panel de control.", donde:"Pie de página" },
    { icon:"🐶", titulo:"Registra animales y espacios", texto:"Agrega los perros y gatos de tu albergue en Gestión y revisa cuánto está ocupado cada canil o gatera en Espacios.", donde:"Pestañas Gestión y Espacios" },
    { icon:"📣", titulo:"Publica adopciones", texto:"Publica a tus animales en adopción, acepta o rechaza solicitudes y da seguimiento durante 1 mes antes de confirmar la adopción.", donde:"Gestión → Solicitudes y Seguimiento" },
    { icon:"📥", titulo:"Recibe mascotas de usuarios", texto:"Acepta las solicitudes de traspaso: la mascota queda en regulación y, cuando decidas, pasa a ser de tu albergue sin ocupar espacio.", donde:"Gestión → Traspasos" }
  ]
};
let tutorialRol = null;   // null = elegir según la sesión

function rolTutorialActivo(){ return tutorialRol || (esGestor() ? "albergue" : "usuario"); }

function renderTutorial(){
  const caja = document.getElementById("tutoSteps");
  if(!caja) return;
  const rol = rolTutorialActivo();
  document.querySelectorAll("[data-tuto]").forEach(b => b.classList.toggle("active", b.dataset.tuto === rol));
  caja.innerHTML = TUTORIAL[rol].map((p, i) => `
    <div class="tuto-step">
      <span class="tuto-num">${i + 1}</span>
      <div class="tuto-icon">${p.icon}</div>
      <h3>${p.titulo}</h3>
      <p>${p.texto}</p>
      <span class="tuto-where">📍 ${p.donde}</span>
    </div>`).join("");

  const cta = document.getElementById("tutoCta");
  if(rol === "usuario"){
    cta.innerHTML = (currentUser && !esGestor() ? "" : `<button class="btn-primary" data-tuto-cta="registro">Crear mi cuenta</button>`)
                  + `<button class="btn-outline" data-tuto-cta="mascotas">Ver mascotas en adopción</button>`;
  }else{
    cta.innerHTML = esGestor()
      ? `<button class="btn-primary" data-tuto-cta="panel">Ir a mi panel</button>`
      : `<button class="btn-primary" data-tuto-cta="gestor">Acceso para gestores</button>`;
  }
}

document.getElementById("tutorialInicio").addEventListener("click", (e) => {
  const tab = e.target.closest("[data-tuto]");
  if(tab){ tutorialRol = tab.dataset.tuto; renderTutorial(); return; }
  const cta = e.target.closest("[data-tuto-cta]");
  if(!cta) return;
  const a = cta.dataset.tutoCta;
  if(a === "registro"){ openAuthModal(); switchAuthTab("register"); }
  if(a === "mascotas") goToView("mascotas");
  if(a === "panel") goToView("gestion");
  if(a === "gestor") document.getElementById("footerGestorLink").click();
});

async function renderInicio(){
  renderTutorial();
  const statsGrid = document.getElementById("statsGrid");
  const destacadosRow = document.getElementById("destacadosRow");
  statsGrid.innerHTML = loadingBlock("Cargando estadísticas...");
  destacadosRow.innerHTML = loadingBlock("Cargando adopciones destacadas...");

  try{
    const stats = await apiGet("/estadisticas.php");
    statsGrid.innerHTML = [
      { num: stats.total_mascotas, label: "Mascotas registradas" },
      { num: `${stats.porcentaje_perros}%`, label: "Perros en el sistema" },
      { num: `${stats.porcentaje_gatos}%`, label: "Gatos en el sistema" },
      { num: stats.en_adopcion, label: "Listas para adopción" }
    ].map(s => `<div class="stat-card"><div class="stat-num">${s.num}</div><div class="stat-label">${s.label}</div></div>`).join("");
  }catch(err){
    statsGrid.innerHTML = errorBlock("No se pudo conectar con el servidor de estadísticas.", "Reintentar", renderInicio);
  }

  try{
    const res = await apiGet("/mascotas.php?estado=Disponible&limit=3");
    destacadosRow.innerHTML = res.mascotas.length
      ? res.mascotas.map(m => petCardHTML(m)).join("")
      : emptyBlock("Todavía no hay adopciones publicadas.");
  }catch(err){
    destacadosRow.innerHTML = errorBlock("No se pudo conectar con el servidor para cargar las mascotas destacadas.", "Reintentar", renderInicio);
  }
}

//-----------------------------------
// SECCION MASCOTAS EN ADOPCION
//-----------------------------------
function petCardHTML(m){
  const adopcion = m.adopcion;
  const yaSolicitada = adopcion && m.solicitud_enviada;
  return `
    <div class="pet-card" data-id="${m.id_mascota}">
      <div class="pet-card-top">
        ${avatarHTML(m, "pet-avatar")}
        <div class="pet-card-top-right"><span class="paw-mini">🐾</span><span class="heart-mini">❤</span></div>
      </div>
      <h3>${m.nombre_mascota}</h3>
      <div class="pet-meta">${m.especie === "perro" ? "Perro" : "Gato"} · ${m.edad || "—"}</div>
      ${adopcion ? `
        <p class="pet-desc-link" data-solicitar="${adopcion.id_adopcion}" title="Toca para solicitar la adopción">
          ${adopcion.descripcion} <span class="cta-adopt">· Solicitar adopción →</span>
        </p>` : `<p class="pet-desc-link" style="cursor:default;">Sin descripción publicada.</p>`}
      ${yaSolicitada ? `<span class="badge-sent">✓ Solicitud enviada</span>` : `<span class="badge-estado">${m.estado}</span>`}
    </div>`;
}

let currentSpecies = "perro";

async function renderMascotas(){
  const grid = document.getElementById("petsGrid");
  grid.innerHTML = loadingBlock("Cargando mascotas en adopción...");
  try{
    const res = await apiGet(`/mascotas.php?especie=${currentSpecies}&estado=Disponible`);
    grid.innerHTML = res.mascotas.length
      ? res.mascotas.map(m => petCardHTML(m)).join("")
      : emptyBlock(`No hay ${currentSpecies === "perro" ? "perros" : "gatos"} en adopción por ahora.`);
  }catch(err){
    grid.innerHTML = errorBlock("No se pudo conectar con el servidor para cargar las mascotas.", "Reintentar", renderMascotas);
  }
}

document.querySelectorAll(".species-toggle .toggle-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".species-toggle .toggle-btn").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    currentSpecies = btn.dataset.species;
    renderMascotas();
  });
});

async function openFichaMascota(id){
  const body = document.getElementById("modalMascotaBody");
  document.getElementById("modalMascota").classList.add("open");
  body.innerHTML = loadingBlock("Cargando ficha...");
  try{
    const res = await apiGet(`/mascota.php?id_mascota=${id}`);
    const m = res.mascota, adopcion = res.adopcion, espacio = res.espacio, albergue = res.albergue;
    body.innerHTML = `
      <div class="ficha-header">
        ${avatarHTML(m, "ficha-avatar")}
        <div><h2 style="margin-bottom:2px;">${m.nombre_mascota}</h2><p style="margin:0;">${m.especie === "perro" ? "Perro" : "Gato"}</p></div>
      </div>
      <div class="ficha-tags">
        <span class="tag">${m.genero === "hembra" ? "Hembra" : "Macho"}</span>
        <span class="tag">${m.edad || "—"}</span>
        ${espacio && albergue ? `<span class="tag">${albergue.nombre} · ${espacio.tipo === "GATOS" ? "🐱" : "🐶"} ${espacio.numero}</span>` : ""}
      </div>
      <span class="badge-estado">${m.estado}</span>
      <div class="ficha-obs"><strong>Descripción:</strong> ${adopcion ? adopcion.descripcion : "Sin descripción pública."}</div>
      ${adopcion ? `<div class="ficha-actions"><button class="btn-primary full" data-solicitar="${adopcion.id_adopcion}">Solicitar adopción</button></div>` : ""}
    `;
  }catch(err){
    body.innerHTML = errorBlock("No se pudo conectar con el servidor para cargar la ficha.", "Reintentar", () => openFichaMascota(id));
  }
}

function cardClickHandler(e){
  const descLink = e.target.closest("[data-solicitar]");
  if(descLink){ e.stopPropagation(); openSolicitudModal(Number(descLink.dataset.solicitar)); return; }
  const card = e.target.closest(".pet-card");
  if(card) openFichaMascota(Number(card.dataset.id));
}
document.getElementById("destacadosRow").addEventListener("click", cardClickHandler);
document.getElementById("petsGrid").addEventListener("click", cardClickHandler);
document.getElementById("modalMascotaBody").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-solicitar]");
  if(btn) openSolicitudModal(Number(btn.dataset.solicitar));
});

function openSolicitudModal(idAdopcion){
  document.getElementById("modalMascota").classList.remove("open");
  requireLogin("Inicia sesión para solicitar la adopción de esta huellita.", async () => {
    const bodyEl = document.getElementById("solicitudBody");
    document.getElementById("modalSolicitud").classList.add("open");
    bodyEl.innerHTML = loadingBlock("Preparando solicitud...");
    bodyEl.innerHTML = `
      <p class="solicitud-note">Vas a enviar una solicitud de adopción para esta huellita. El albergue revisará tu petición y se pondrá en contacto contigo.</p>
      <button class="btn-primary full" id="btnConfirmarSolicitud">Confirmar solicitud de adopción</button>
    `;
    document.getElementById("btnConfirmarSolicitud").addEventListener("click", async () => {
      const btn = document.getElementById("btnConfirmarSolicitud");
      btn.disabled = true; btn.textContent = "Enviando...";
      try{
        await apiPost("/solicitudes_adopcion.php", { id_usuario: currentUser.id_usuario, id_adopcion: idAdopcion });
        toast("¡Solicitud enviada! El albergue revisará tu petición. 💚");
        closeModals();
        renderMascotas(); renderInicio();
      }catch(err){
        toast(err.message || "No se pudo enviar la solicitud.");
        btn.disabled = false; btn.textContent = "Confirmar solicitud de adopción";
      }
    });
  });
}

//-----------------------------------
// PANEL DE GESTION DEL ALBERGUE
//-----------------------------------
function gestorPetCardHTML(m){
  const reg = m.traspaso && m.traspaso.en_regulacion;      // traspaso aceptado, el albergue aún decide
  if(reg){
    return `
      <div class="pet-card gestor-card card-regulacion" data-id="${m.id_mascota}">
        <div class="pet-card-top">
          ${avatarHTML(m, "pet-avatar")}
          <div class="pet-card-top-right"><span class="paw-mini">🔁</span></div>
        </div>
        <h3>${escHTML(m.nombre_mascota)}</h3>
        <div class="pet-meta">${m.genero === "hembra" ? "Hembra" : "Macho"} · ${m.edad}</div>
        <span class="badge-estado badge-regulacion">En regulación</span>
        <div class="pet-meta" style="margin-top:6px;">Aceptada el ${fmtDate(m.traspaso.fecha_aceptacion)}</div>
        ${m.traspaso.usuario ? `<div class="pet-meta">Entregada por ${escHTML(m.traspaso.usuario)}</div>` : ""}
        <div class="reg-actions">
          <button class="glr-approve" data-reg-aceptar="${m.traspaso.id_traspaso}">Aceptar</button>
          <button class="glr-reject" data-reg-rechazar="${m.traspaso.id_traspaso}">Rechazar</button>
        </div>
      </div>`;
  }
  const yaPublicada = m.adopcion && m.adopcion.estado === "DISPONIBLE";
  const enProceso = m.adopcion && m.adopcion.estado === "EN_PROCESO";   // entrevista o seguimiento
  const finalizada = m.estado === "ADOPTADA" || m.estado === "EN_REGULACION";
  return `
    <div class="pet-card gestor-card" data-id="${m.id_mascota}">
      <div class="pet-card-top">
        ${avatarHTML(m, "pet-avatar")}
        <div class="pet-card-top-right"><span class="paw-mini">🐾</span></div>
      </div>
      <h3>${m.nombre_mascota}</h3>
      <div class="pet-meta">${m.genero === "hembra" ? "Hembra" : "Macho"} · ${m.edad}</div>
      <span class="badge-estado">${m.estado_texto}</span>
      ${enProceso ? `<div class="pet-meta" style="margin-top:6px;">Adopción en curso · ver Seguimiento</div>` : ""}
      <div class="gestor-card-actions">
        ${(!yaPublicada && !enProceso && !finalizada) ? `<button data-publicar="${m.id_mascota}">Publicar en adopción</button>` : ""}
      </div>
    </div>`;
}

function seguimientoTagHTML(s){
  const entrevista = s.fase === "ENTREVISTA";
  const detalle = entrevista
    ? `Solicitud del ${fmtDate(s.fecha_solicitud)}`
    : `Hasta el ${fmtDate(s.fecha_fin_seguimiento)}`;
  const accOk = entrevista ? "CONFIRMAR_ADOPCION" : "ADOPTAR";
  const accNo = entrevista ? "RECHAZAR_ENTREVISTA" : "RECHAZAR_ADOPCION";
  const dis = s.puede_resolver ? "" : "disabled";
  const tip = s.puede_resolver ? "" : `title="Disponible el ${fmtDate(s.fecha_fin_seguimiento)}"`;
  return `
    <div class="seg-tag">
      <span class="mini-avatar">${miniAvatarInner(s)}</span>
      <div class="seg-main">
        <b>${escHTML(s.nombre_mascota)}</b> · ${escHTML(s.usuario)}
        <div class="seg-meta">
          <span class="seg-fase ${entrevista ? "fase-entrevista" : "fase-seguimiento"}">${entrevista ? "Entrevista" : "Seguimiento"}</span>
          ${detalle}${(!entrevista && !s.puede_resolver) ? " · botones disponibles al terminar" : ""}
        </div>
      </div>
      <div class="seg-actions">
        <button class="glr-approve" data-seg="${accOk}" data-sol="${s.id_solicitud}" ${dis} ${tip}>Confirmar adopción</button>
        <button class="glr-reject" data-seg="${accNo}" data-sol="${s.id_solicitud}" ${dis} ${tip}>Rechazar</button>
      </div>
    </div>`;
}

async function renderGestorPanel(){
  if(!esGestor() || !currentAlbergue) return;
  document.getElementById("gestionTitle").textContent = `Gestión de ${currentAlbergue.nombre}`;
  document.getElementById("gestorAlbergueTitle").textContent = `Espacios de ${currentAlbergue.nombre}`;

  const perrosGrid = document.getElementById("gestorPerrosGrid");
  const gatosGrid = document.getElementById("gestorGatosGrid");
  const trPerrosGrid = document.getElementById("gestorTraspPerrosGrid");
  const trGatosGrid = document.getElementById("gestorTraspGatosGrid");
  const solicitudesBox = document.getElementById("gestorSolicitudesList");
  const seguimientoBox = document.getElementById("gestorSeguimientoList");
  const traspasosBox = document.getElementById("gestorTraspasosList");
  const groups = document.getElementById("albergueGroups");
  perrosGrid.innerHTML = loadingBlock("Cargando...");
  gatosGrid.innerHTML = loadingBlock("Cargando...");
  trPerrosGrid.innerHTML = "";
  trGatosGrid.innerHTML = "";
  solicitudesBox.innerHTML = loadingBlock("Cargando solicitudes...");
  seguimientoBox.innerHTML = loadingBlock("Cargando seguimiento...");
  traspasosBox.innerHTML = loadingBlock("Cargando traspasos...");
  groups.innerHTML = loadingBlock("Cargando ocupación...");

  try{
    const res = await apiGet(`/gestor_panel.php?id_albergue=${currentAlbergue.id_albergue}`);

    perrosGrid.innerHTML = res.perros.length ? res.perros.map(gestorPetCardHTML).join("") : emptyBlock("Aún no hay perros registrados en tu albergue.");
    gatosGrid.innerHTML = res.gatos.length ? res.gatos.map(gestorPetCardHTML).join("") : emptyBlock("Aún no hay gatos registrados en tu albergue.");
    trPerrosGrid.innerHTML = res.perros_traspasados.length ? res.perros_traspasados.map(gestorPetCardHTML).join("") : emptyBlock("Todavía no recibiste perros por traspaso.");
    trGatosGrid.innerHTML = res.gatos_traspasados.length ? res.gatos_traspasados.map(gestorPetCardHTML).join("") : emptyBlock("Todavía no recibiste gatos por traspaso.");

    solicitudesBox.innerHTML = res.solicitudes.length ? `<div class="gestor-list">${res.solicitudes.map(s => `
      <div class="gestor-list-row">
        <div class="glr-main"><b>${escHTML(s.mascota)}</b> — solicitado por ${escHTML(s.usuario)}
          <div class="glr-meta">${fmtDate(s.fecha_solicitud)}${s.en_espera ? " · En espera: la mascota ya tiene un adoptante en proceso" : ""}</div>
        </div>
        <div class="glr-actions">
          <button class="glr-approve" data-sol-aprobar="${s.id_solicitud}" ${s.en_espera ? 'disabled title="La mascota ya tiene un adoptante en entrevista o seguimiento"' : ""}>Aprobar</button>
          <button class="glr-reject" data-sol-rechazar="${s.id_solicitud}">Rechazar</button>
        </div>
      </div>`).join("")}</div>` : emptyBlock("No hay solicitudes de adopción pendientes.");

    seguimientoBox.innerHTML = res.seguimiento.length
      ? `<div class="seg-list">${res.seguimiento.map(seguimientoTagHTML).join("")}</div>`
      : emptyBlock("No hay adopciones en entrevista ni en seguimiento.");

    traspasosBox.innerHTML = res.traspasos.length ? `<div class="gestor-list">${res.traspasos.map(t => `
      <div class="gestor-list-row">
        <div class="glr-main"><b>${t.mascota}</b> — entregada por ${t.usuario || "un usuario"}
          <div class="glr-meta">Solicitado el ${fmtDate(t.fecha_solicitud)}</div>
        </div>
        <div class="glr-actions">
          ${t.estado === "SOLICITADO" ? `<button class="glr-approve" data-tr-aceptar="${t.id_traspaso}">Aceptar</button><button class="glr-reject" data-tr-rechazar="${t.id_traspaso}">Rechazar</button>` : ""}
        </div>
      </div>`).join("")}</div>` : emptyBlock("Nadie ha solicitado entregarte una mascota todavía.");

    groups.innerHTML = res.espacios.map(e => {
      const pct = Math.round((e.ocupacion / e.capacidad) * 100);
      return `
        <div class="espacio-card">
          <h4>Espacio ${e.numero} <span class="paw-mini">${e.tipo === "GATOS" ? "🐱" : "🐶"}</span></h4>
          <div class="esp-tipo">${e.tipo === "GATOS" ? "Gatera" : "Canil"}</div>
          <div class="bar-track"><div class="bar-fill ${pct>=100?'bar-full':''}" style="width:${pct}%"></div></div>
          <div class="esp-count">${e.ocupacion} / ${e.capacidad} ocupado${e.ocupacion===1?"":"s"}</div>
        </div>`;
    }).join("");

    const selEspacio = document.getElementById("gestorMascotaEspacio");
    selEspacio.innerHTML = res.espacios.map(e => `<option value="${e.id_espacio}">Espacio ${e.numero} (${e.tipo === "GATOS" ? "Gatera" : "Canil"}) — ${e.ocupacion}/${e.capacidad}</option>`).join("");
    gestorEspacios = res.espacios;
  }catch(err){
    perrosGrid.innerHTML = errorBlock("No se pudo conectar con el servidor.", "Reintentar", renderGestorPanel);
    gatosGrid.innerHTML = ""; solicitudesBox.innerHTML = ""; seguimientoBox.innerHTML = ""; traspasosBox.innerHTML = ""; groups.innerHTML = "";
  }
}

//-----------------------------------
// AGREGAR ANIMAL AL ALBERGUE
//-----------------------------------
document.getElementById("btnAgregarPerro").addEventListener("click", () => abrirModalGestorMascota("perro"));
document.getElementById("btnAgregarGato").addEventListener("click", () => abrirModalGestorMascota("gato"));
function abrirModalGestorMascota(especie){
  document.getElementById("formGestorMascota").reset();
  document.getElementById("gestorMascotaEspecie").value = especie;
  document.getElementById("gestorMascotaTitle").textContent = especie === "perro" ? "Agregar perro al albergue" : "Agregar gato al albergue";
  document.getElementById("modalGestorMascota").classList.add("open");
}
document.getElementById("formGestorMascota").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Agregando...";
  try{
    await apiPost("/gestor_agregar_animal.php", {
      id_albergue: currentAlbergue.id_albergue, nombre_mascota: data.nombre_mascota, foto: data.foto || null,
      especie: data.especie, edad: data.edad, genero: data.genero, id_espacio: data.id_espacio
    });
    e.target.reset();
    closeModals();
    toast(`${data.nombre_mascota} fue agregado a tu albergue.`);
    renderGestorPanel();
  }catch(err){
    toast(err.message || "No se pudo agregar el animal.");
  }finally{
    btn.disabled = false; btn.textContent = "Agregar al albergue";
  }
});

//-----------------------------------
// PUBLICAR EN ADOPCION
//-----------------------------------
let idMascotaAPublicar = null;
let gestorEspacios = [];

function gestorGridClickHandler(e){
  const regOk = e.target.closest("[data-reg-aceptar]");
  const regNo = e.target.closest("[data-reg-rechazar]");
  if(regOk){
    if(confirm("¿Aceptar definitivamente a esta mascota? Pasará a ser de tu albergue (sin ocupar espacio) y se avisará al usuario por correo.")){
      accionTraspaso(Number(regOk.dataset.regAceptar), "FINALIZADO");
    }
    return;
  }
  if(regNo){
    if(confirm("¿Rechazar a esta mascota? Volverá a ser de su dueño.")){
      accionTraspaso(Number(regNo.dataset.regRechazar), "RECHAZADO");
    }
    return;
  }
  const publicar = e.target.closest("[data-publicar]");
  if(publicar){
    idMascotaAPublicar = Number(publicar.dataset.publicar);
    document.getElementById("formPublicarAdopcion").reset();
    document.getElementById("publicarAdopcionSub").textContent = "Escribe una descripción para que los adoptantes la conozcan.";
    document.getElementById("modalPublicarAdopcion").classList.add("open");
    return;
  }
}
document.getElementById("gestorPerrosGrid").addEventListener("click", gestorGridClickHandler);
document.getElementById("gestorGatosGrid").addEventListener("click", gestorGridClickHandler);
document.getElementById("gestorTraspPerrosGrid").addEventListener("click", gestorGridClickHandler);
document.getElementById("gestorTraspGatosGrid").addEventListener("click", gestorGridClickHandler);

document.getElementById("formPublicarAdopcion").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Publicando...";
  try{
    await apiPost("/gestor_publicar_adopcion.php", { id_mascota: idMascotaAPublicar, id_albergue: currentAlbergue.id_albergue, descripcion: data.descripcion });
    closeModals();
    toast("¡Publicado! Ya aparece en la sección Mascotas.");
    renderGestorPanel();
  }catch(err){
    toast(err.message || "No se pudo publicar la adopción.");
  }finally{
    btn.disabled = false; btn.textContent = "Publicar adopción";
  }
});

//-----------------------------------
// SECCION SOLICITUDES DE ADOPCION
//-----------------------------------
document.getElementById("gestorSolicitudesList").addEventListener("click", (e) => {
  const aprobar = e.target.closest("[data-sol-aprobar]");
  const rechazar = e.target.closest("[data-sol-rechazar]");
  if(aprobar) accionSolicitud(Number(aprobar.dataset.solAprobar), "APROBADA");
  if(rechazar) accionSolicitud(Number(rechazar.dataset.solRechazar), "RECHAZADA");
});
function accionSolicitud(id_solicitud, estado){
  apiPost("/gestor_solicitud_estado.php", { id_solicitud, estado, id_albergue: currentAlbergue.id_albergue })
    .then((res) => {
      const base = estado === "APROBADA" ? "Solicitud aprobada: la mascota pasa a Seguimiento." : "Solicitud rechazada.";
      toast(res.correo_enviado ? `${base} Se avisó al adoptante por correo 📧` : base);
      renderGestorPanel();
    })
    .catch(err => toast(err.message || "No se pudo actualizar la solicitud."));
}

//-----------------------------------
// SECCION SEGUIMIENTO
//-----------------------------------
// ---- Seguimiento: entrevista -> confirmar adopción -> 1 mes -> adopción definitiva ----
const SEG_TEXTOS = {
  CONFIRMAR_ADOPCION:  { conf: "¿Confirmar la adopción? Comenzará 1 mes de seguimiento y se avisará al adoptante por correo.", ok: "Adopción confirmada. Seguimiento de 1 mes iniciado. 🐾" },
  RECHAZAR_ENTREVISTA: { conf: "¿Rechazar a este adoptante? La mascota volverá a la lista de solicitudes.", ok: "Adoptante rechazado. La mascota vuelve a estar disponible." },
  ADOPTAR:             { conf: "¿Confirmar la adopción definitiva? La mascota pasará a ser del usuario y saldrá de tu albergue.", ok: "¡Adopción definitiva confirmada! 💚" },
  RECHAZAR_ADOPCION:   { conf: "¿Rechazar la adopción? La mascota seguirá en tu albergue y volverán las solicitudes.", ok: "Adopción rechazada. La mascota vuelve a estar disponible." }
};
document.getElementById("gestorSeguimientoList").addEventListener("click", (e) => {
  const b = e.target.closest("[data-seg]");
  if(!b || b.disabled) return;
  const accion = b.dataset.seg;
  const t = SEG_TEXTOS[accion];
  if(!t || !confirm(t.conf)) return;
  b.disabled = true;
  apiPost("/gestor_adopcion_seguimiento.php", { id_solicitud: Number(b.dataset.sol), id_albergue: currentAlbergue.id_albergue, accion })
    .then(res => { toast(res.correo_enviado ? `${t.ok} Se avisó al adoptante por correo 📧` : t.ok); renderGestorPanel(); })
    .catch(err => { toast(err.message || "No se pudo completar la acción."); b.disabled = false; });
});

//-----------------------------------
// SECCION TRASPASOS DEL ALBERGUE
//-----------------------------------
document.getElementById("gestorTraspasosList").addEventListener("click", (e) => {
  const aceptar = e.target.closest("[data-tr-aceptar]");
  const rechazar = e.target.closest("[data-tr-rechazar]");
  if(aceptar) accionTraspaso(Number(aceptar.dataset.trAceptar), "ACEPTADO");
  if(rechazar) accionTraspaso(Number(rechazar.dataset.trRechazar), "RECHAZADO");
});
const TRASPASO_MSG = {
  ACEPTADO:   "Traspaso aceptado: la mascota quedó en regulación.",
  RECHAZADO:  "Traspaso rechazado.",
  FINALIZADO: "¡Listo! La mascota ahora pertenece a tu albergue. 🐾"
};
function accionTraspaso(id_traspaso, estado){
  return apiPost("/gestor_traspaso_estado.php", { id_traspaso, estado, id_albergue: currentAlbergue.id_albergue })
    .then(res => {
      const base = TRASPASO_MSG[estado] || "Traspaso actualizado.";
      toast(res.correo_enviado ? `${base} Se avisó al usuario por correo 📧` : base);
      renderGestorPanel();
    })
    .catch(err => toast(err.message || "No se pudo actualizar el traspaso."));
}

//-----------------------------------
// TRASPASOS DEL USUARIO
//-----------------------------------
const TRASPASO_ESTADO = {
  SOLICITADO: { cls: "chip-warn", label: "En proceso",  msg: "Esperando la respuesta del albergue." },
  ACEPTADO:   { cls: "chip-ok",   label: "Aceptado",    msg: "Preséntate en el albergue. Tu mascota está en regulación." },
  RECHAZADO:  { cls: "chip-late", label: "Rechazado",   msg: "El albergue no pudo recibir a tu mascota; sigue siendo tuya." },
  FINALIZADO: { cls: "chip-ok",   label: "Traspasada",  msg: "Ya pertenece al albergue y ellos se encargan de su gestión." },
  CANCELADO:  { cls: "chip-late", label: "Cancelado",   msg: "Cancelaste esta solicitud." }
};

async function abrirMisTraspasos(){
  if(esGestor()){ toast("Esta sección es para usuarios. Gestiona los traspasos desde Gestión → Traspasos."); return; }
  requireLogin("Inicia sesión para ver tus traspasos.", cargarMisTraspasos);
}
async function cargarMisTraspasos(){
  document.getElementById("modalMisTraspasos").classList.add("open");
  document.getElementById("traspasoFormBox").style.display = "none";
  const lista = document.getElementById("misTraspasosList");
  lista.innerHTML = loadingBlock("Cargando...");
  try{
    await refrescarPerfiles();
    renderAccountArea();
    const [albRes, trRes] = await Promise.all([apiGet("/albergues.php"), apiGet(`/mis_traspasos.php?id_usuario=${currentUser.id_usuario}`)]);
    const ocupadas = new Set(trRes.traspasos.filter(t => ["SOLICITADO","ACEPTADO"].includes(t.estado)).map(t => t.id_mascota));
    const libres = misPerfiles.filter(m => !m.traspaso && ["ACTIVA", "ADOPTADA"].includes(m.estado) && !ocupadas.has(m.id_mascota));
    document.getElementById("traspasoMascota").innerHTML = libres.map(m => `<option value="${m.id_mascota}">${escHTML(m.nombre_mascota)}</option>`).join("");
    document.getElementById("traspasoAlbergue").innerHTML = albRes.albergues.map(a => `<option value="${a.id_albergue}">${escHTML(a.nombre)}${a.zona ? " · " + escHTML(a.zona) : ""}</option>`).join("");
    document.getElementById("btnNuevoTraspaso").dataset.puede = (libres.length && albRes.albergues.length) ? "1" : "";
    lista.innerHTML = trRes.traspasos.length ? `<div class="gestor-list">${trRes.traspasos.map(t => {
      const st = TRASPASO_ESTADO[t.estado] || { cls: "chip-warn", label: t.estado, msg: "" };
      return `
      <div class="gestor-list-row">
        <div class="glr-main"><b>${escHTML(t.mascota)}</b> → ${escHTML(t.albergue_nombre)}${t.albergue_zona ? " · " + escHTML(t.albergue_zona) : ""}
          <div class="glr-meta">Solicitado el ${fmtDate(t.fecha_solicitud)}${t.fecha_aceptacion ? " · Aceptado el " + fmtDate(t.fecha_aceptacion) : ""}</div>
          <div class="glr-meta">${st.msg}</div>
        </div>
        <div class="glr-actions">
          <span class="status-chip ${st.cls}">${st.label}</span>
          ${t.estado === "SOLICITADO" ? `<button class="glr-reject" data-tr-cancelar="${t.id_traspaso}">Cancelar</button>` : ""}
        </div>
      </div>`;
    }).join("")}</div>` : emptyBlock("Aún no has solicitado ningún traspaso.");
  }catch(err){
    lista.innerHTML = errorBlock("No se pudo cargar tus traspasos.", "Reintentar", cargarMisTraspasos);
  }
}
document.getElementById("btnNuevoTraspaso").addEventListener("click", (e) => {
  if(!e.currentTarget.dataset.puede){ toast("No tienes mascotas disponibles para traspasar."); return; }
  const box = document.getElementById("traspasoFormBox");
  box.style.display = box.style.display === "none" ? "" : "none";
});
document.getElementById("btnMisTraspasos").addEventListener("click", abrirMisTraspasos);

function abrirPerfilTraspaso(id){
  const m = misPerfiles.find(x => x.id_mascota === id);
  if(!m || !m.traspaso) return;
  const t = m.traspaso;
  const body = document.getElementById("perfilTraspasoBody");
  body.innerHTML = `
    <div class="ficha-header">
      ${avatarHTML(m, "ficha-avatar")}
      <div>
        <h2 style="margin-bottom:2px;">${escHTML(m.nombre_mascota)}</h2>
        <p style="margin:0;">${m.especie === "perro" ? "Perro" : "Gato"} · ${escHTML(m.edad || "—")}</p>
      </div>
    </div>
    <div class="ficha-tags"><span class="estado-salud estado-observacion">${t.en_regulacion ? "En regulación" : "Traspasada"}</span></div>
    <div class="salud-block">
      <div class="record-row" style="grid-template-columns:1fr;">
        <div class="rec-main">
          <span class="rec-type">Albergue</span><br><b>${escHTML(t.albergue_nombre)}</b>${t.albergue_zona ? " · " + escHTML(t.albergue_zona) : ""}
          ${t.fecha_aceptacion ? `<br>Traspaso aceptado el ${fmtDate(t.fecha_aceptacion)}` : ""}
        </div>
      </div>
      <p style="font-size:13px; margin:10px 0 0;">${t.en_regulacion
        ? "El albergue está evaluando a tu mascota. Mientras tanto no puedes editar su perfil ni su salud. Te avisaremos por correo cuando haya una decisión."
        : "Tu mascota ya pertenece al albergue y ellos se encargan de su gestión."}</p>
    </div>`;
  document.getElementById("modalPerfilTraspaso").classList.add("open");
}

document.getElementById("formTraspasoUsuario").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Enviando...";
  try{
    await apiPost("/traspaso_solicitar.php", { id_usuario: currentUser.id_usuario, id_mascota: Number(data.id_mascota), id_albergue_destino: Number(data.id_albergue_destino) });
    toast("Solicitud enviada al albergue. 🐾");
    cargarMisTraspasos();
  }catch(err){
    toast(err.message || "No se pudo solicitar el traspaso.");
  }finally{
    btn.disabled = false; btn.textContent = "Solicitar traspaso";
  }
});
document.getElementById("misTraspasosList").addEventListener("click", async (e) => {
  const c = e.target.closest("[data-tr-cancelar]");
  if(!c) return;
  try{
    await apiPost("/traspaso_cancelar.php", { id_traspaso: Number(c.dataset.trCancelar), id_usuario: currentUser.id_usuario });
    toast("Traspaso cancelado.");
    cargarMisTraspasos();
  }catch(err){ toast(err.message || "No se pudo cancelar."); }
});

//-----------------------------------
// SECCION SALUD
//-----------------------------------
function parseTratamientos(saludRow){
  if(!saludRow || !saludRow.tratamientos_vigentes) return [];
  try{ const arr = JSON.parse(saludRow.tratamientos_vigentes); return Array.isArray(arr) ? arr : []; }
  catch(e){ return []; }
}

function recordStatus(r){
  if(r.tipo === "Alta") return { cls: "chip-ok", label: "Alta", dot: "dot-ok" };
  if(TIPOS_OBSERVACION.includes(r.tipo)){
    return r.activa === false
      ? { cls: "chip-ok", label: "Resuelta", dot: "dot-ok" }
      : { cls: "chip-warn", label: "En observación", dot: "dot-warn" };
  }
  if(r.tipo === "Vacuna"){
    if(!r.fecha_proxima) return { cls: "chip-ok", label: "Aplicada", dot: "dot-ok" };
    const d = daysUntil(r.fecha_proxima);
    if(d < 0) return { cls: "chip-late", label: "Vencida", dot: "dot-late" };
    if(d <= 30) return { cls: "chip-warn", label: "Próxima", dot: "dot-warn" };
    return { cls: "chip-ok", label: "Al día", dot: "dot-ok" };
  }
  if(r.fecha_fin){
    const d = daysUntil(r.fecha_fin);
    return d < 0 ? { cls: "chip-ok", label: "Finalizado", dot: "dot-ok" } : { cls: "chip-warn", label: "En curso", dot: "dot-warn" };
  }
  return { cls: "chip-warn", label: "En curso", dot: "dot-warn" };
}

document.getElementById("formSalud").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const m = saludAlbergueCache.find(x => x.id_mascota === saludAlbergueSelId);
  if(!m) return;

  const esObs = TIPOS_OBSERVACION.includes(data.tipo);
  if(data.tipo === "Tratamiento" && !data.fecha_fin){ toast("Los tratamientos necesitan una fecha de fin."); return; }
  if(data.fecha_fin && data.fecha_fin < data.fecha_inicio){ toast("La fecha de fin no puede ser anterior a la de inicio."); return; }

  const veterinario = (data.veterinario || "").trim();
  const matricula = (data.matricula || "").trim();
  if(!veterinario || !matricula){ toast("Todo registro de salud necesita el veterinario/a y su matrícula."); return; }

  const registros = parseTratamientos(m.salud);
  registros.push({
    tipo: data.tipo, nombre: (data.nombre || "").trim() || data.tipo,
    veterinario, matricula, clinica: (data.clinica || "").trim(),
    verificado: true, fecha_verificacion: new Date().toLocaleDateString("en-CA"),
    fecha_inicio: data.fecha_inicio, fecha_fin: esObs ? null : (data.fecha_fin || null),
    fecha_proxima: data.tipo === "Vacuna" ? (data.fecha_proxima || null) : null,
    observaciones: data.observaciones || "",
    ...(esObs ? { activa: true } : {})
  });

  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Guardando...";
  try{
    await apiPost("/salud_registro.php", { id_salud: m.salud.id_salud, tratamientos_vigentes: JSON.stringify(registros) });
    e.target.reset();
    closeModals();
    toast(data.tipo === "Vacuna" ? "Vacuna registrada correctamente."
        : data.tipo === "Tratamiento" ? "Tratamiento registrado correctamente."
        : `${data.tipo} registrada. La mascota queda en observación.`);
    await renderSaludAlbergue();
    document.getElementById("modalSaludMascota").classList.add("open");
    renderSaludMascotaModal();
  }catch(err){
    toast(err.message || "No se pudo guardar el registro.");
  }finally{
    btn.disabled = false; btn.textContent = "Guardar";
  }
});

function configurarFormSalud(){
  const form = document.getElementById("formSalud");
  const opciones = ["Vacuna", "Tratamiento", ...TIPOS_OBSERVACION];
  form.elements["tipo"].innerHTML = opciones.map(o => `<option value="${o}">${o}</option>`).join("");
  if(!form.elements["veterinario"]){
    const btn = form.querySelector("button[type=submit]");
    btn.insertAdjacentHTML("beforebegin", `
      <div class="form-row">
        <label>Veterinario/a responsable<input name="veterinario" type="text" required placeholder="Ej. Dra. Ana Rojas"></label>
        <label>N.º de matrícula<input name="matricula" type="text" required placeholder="Ej. MV-12345"></label>
      </div>
      <label>Clínica (opcional)<input name="clinica" type="text" placeholder="Ej. Veterinaria Patitas"></label>`);
  }
  aplicarTipoSalud();
}
function aplicarTipoSalud(){
  const form = document.getElementById("formSalud");
  const tipo = form.elements["tipo"].value;
  const esObs = TIPOS_OBSERVACION.includes(tipo);
  form.elements["fecha_fin"].closest("label").style.display = esObs ? "none" : "";
  form.elements["fecha_proxima"].closest("label").style.display = tipo === "Vacuna" ? "" : "none";
  form.elements["fecha_fin"].required = tipo === "Tratamiento";
  form.elements["nombre"].required = !esObs;
  form.elements["nombre"].placeholder = esObs ? "Opcional (ej. Castración con Dr. Pérez)" : "Ej. Antirrábica / Antibiótico";
}
document.getElementById("formSalud").elements["tipo"].addEventListener("change", aplicarTipoSalud);

//-----------------------------------
// SECCION SALUD DEL ALBERGUE
//-----------------------------------
const TIPOS_OBSERVACION = ["Operación", "Castración", "Esterilización", "Desparasitación"];
const SALUD_ESTADO_META = {
  EN_TRATAMIENTO: { cls: "estado-tratamiento", label: "En tratamiento" },
  EN_OBSERVACION: { cls: "estado-observacion", label: "En observación" },
  SALUDABLE:      { cls: "estado-saludable",   label: "Saludable" }
};
let saludAlbergueCache = [];
let saludAlbergueSelId = null;

function saludEstadoMeta(m){ return SALUD_ESTADO_META[m.salud && m.salud.estado] || SALUD_ESTADO_META.EN_OBSERVACION; }

function saludAlbergueCardHTML(m){
  const meta = saludEstadoMeta(m);
  return `
    <div class="pet-card salud-card" data-id="${m.id_mascota}" tabindex="0" role="button" aria-label="Ver salud de ${escHTML(m.nombre_mascota)}">
      <div class="pet-card-top">${avatarHTML(m, "pet-avatar")}</div>
      <h3>${escHTML(m.nombre_mascota)}</h3>
      <span class="estado-salud ${meta.cls}">${meta.label}</span>
      ${sinVerificarCount(m) ? `<small style="display:block;margin-top:6px;">⚠️ ${sinVerificarCount(m)} sin verificar</small>` : ""}
    </div>`;
}

async function renderSaludAlbergue(){
  if(!esGestor() || !currentAlbergue) return;
  document.getElementById("saludAlbergueTitle").textContent = `Salud de ${currentAlbergue.nombre}`;
  const perrosGrid = document.getElementById("saludPerrosGrid");
  const gatosGrid = document.getElementById("saludGatosGrid");
  perrosGrid.innerHTML = loadingBlock("Cargando...");
  gatosGrid.innerHTML = loadingBlock("Cargando...");
  try{
    const res = await apiGet(`/salud_albergue.php?id_albergue=${currentAlbergue.id_albergue}`);
    saludAlbergueCache = [...res.perros, ...res.gatos];
    perrosGrid.innerHTML = res.perros.length ? res.perros.map(saludAlbergueCardHTML).join("") : emptyBlock("Aún no hay perros registrados en tu albergue.");
    gatosGrid.innerHTML = res.gatos.length ? res.gatos.map(saludAlbergueCardHTML).join("") : emptyBlock("Aún no hay gatos registrados en tu albergue.");
  }catch(err){
    perrosGrid.innerHTML = errorBlock("No se pudo cargar la salud del albergue. " + escHTML(err.message || ""), "Reintentar", renderSaludAlbergue);
    gatosGrid.innerHTML = "";
  }
}

function saludGridClickHandler(e){
  const card = e.target.closest(".salud-card");
  if(card) abrirSaludMascota(Number(card.dataset.id));
}
function saludGridKeyHandler(e){
  if(e.key !== "Enter" && e.key !== " ") return;
  const card = e.target.closest(".salud-card");
  if(card){ e.preventDefault(); abrirSaludMascota(Number(card.dataset.id)); }
}
["saludPerrosGrid", "saludGatosGrid"].forEach(id => {
  const el = document.getElementById(id);
  el.addEventListener("click", saludGridClickHandler);
  el.addEventListener("keydown", saludGridKeyHandler);
});

function abrirSaludMascota(id){
  saludAlbergueSelId = id;
  document.getElementById("modalSaludMascota").classList.add("open");
  renderSaludMascotaModal();
}

function registroRowHTML(r){
  const s = recordStatus(r);
  let rango;
  if(r.tipo === "Vacuna"){
    rango = `Aplicada: ${fmtDate(r.fecha_inicio)}${r.fecha_fin ? ` · Vigente hasta: ${fmtDate(r.fecha_fin)}` : ""}${r.fecha_proxima ? ` · Próxima dosis: ${fmtDate(r.fecha_proxima)}` : ""}`;
  }else if(r.tipo === "Alta" || TIPOS_OBSERVACION.includes(r.tipo)){
    rango = `Fecha: ${fmtDate(r.fecha_inicio)}`;
  }else{
    rango = `Inicio: ${fmtDate(r.fecha_inicio)}${r.fecha_fin ? ` · Hasta: ${fmtDate(r.fecha_fin)}` : ""}`;
  }
  return `
    <div class="record-row">
      <div class="rec-date">${fmtDate(r.fecha_inicio)}</div>
      <div class="rec-main"><span class="rec-type">${escHTML(r.tipo)}</span><br><b>${escHTML(r.nombre)}</b><br>${rango}${r.observaciones ? `<br>${escHTML(r.observaciones)}` : ""}
        <br><small>${r.verificado && r.veterinario
          ? `🩺 ${escHTML(r.veterinario)} · Mat. ${escHTML(r.matricula || "—")}${r.clinica ? ` · ${escHTML(r.clinica)}` : ""} · <b>✔ Verificado</b>`
          : `⚠️ Sin verificación veterinaria`}</small></div>
      <span class="status-chip ${s.cls}">${s.label}</span>
    </div>`;
}

const GRUPOS_SALUD = [
  { titulo: "💉 Vacunas",                       match: r => r.tipo === "Vacuna" },
  { titulo: "💊 Tratamientos",                  match: r => r.tipo === "Tratamiento" },
  { titulo: "🩹 Procedimientos y observación",  match: r => TIPOS_OBSERVACION.includes(r.tipo) },
  { titulo: "💚 Altas médicas",                 match: r => r.tipo === "Alta" }
];
function sinVerificarCount(m){ return parseTratamientos(m.salud).filter(r => !(r.verificado && r.veterinario)).length; }

function resumenSaludHTML(registros){
  const vencidas = registros.filter(r => r.tipo === "Vacuna" && r.fecha_proxima && daysUntil(r.fecha_proxima) < 0).length;
  const proximas = registros.filter(r => r.tipo === "Vacuna" && r.fecha_proxima && daysUntil(r.fecha_proxima) >= 0 && daysUntil(r.fecha_proxima) <= 30).length;
  const enObs = registros.filter(r => TIPOS_OBSERVACION.includes(r.tipo) && r.activa !== false).length;
  const sinVer = registros.filter(r => !(r.verificado && r.veterinario)).length;
  const chip = (cls, txt) => `<span class="status-chip ${cls}" style="margin:0 6px 6px 0;">${txt}</span>`;
  return `<div style="margin:10px 0 14px;">
    ${chip(vencidas ? "chip-late" : "chip-ok", `Vacunas vencidas: ${vencidas}`)}
    ${chip(proximas ? "chip-warn" : "chip-ok", `Vacunas próximas: ${proximas}`)}
    ${chip(enObs ? "chip-warn" : "chip-ok", `En observación: ${enObs}`)}
    ${chip(sinVer ? "chip-warn" : "chip-ok", sinVer ? `Sin verificar: ${sinVer}` : "Todo verificado por veterinario")}
  </div>`;
}
function registrosAgrupadosHTML(registros){
  if(!registros.length) return `<p style="font-size:13px;">Sin registros todavía. Se encuentra en observación inicial hasta que la des de alta.</p>`;
  return GRUPOS_SALUD.map(g => {
    const items = registros.filter(g.match);
    if(!items.length) return "";
    return `<h4 style="margin:14px 0 6px;">${g.titulo} <small>(${items.length})</small></h4>${items.map(registroRowHTML).join("")}`;
  }).join("");
}

function renderSaludMascotaModal(){
  const body = document.getElementById("saludMascotaBody");
  const m = saludAlbergueCache.find(x => x.id_mascota === saludAlbergueSelId);
  if(!m){ body.innerHTML = emptyBlock("No se encontró la mascota."); return; }
  const meta = saludEstadoMeta(m);
  const registros = parseTratamientos(m.salud).slice().sort((a, b) => (b.fecha_inicio || "").localeCompare(a.fecha_inicio || ""));

  body.innerHTML = `
    <div class="ficha-header">
      ${avatarHTML(m, "ficha-avatar")}
      <div>
        <h2 style="margin-bottom:2px;">${escHTML(m.nombre_mascota)}</h2>
        <p style="margin:0;">${m.especie === "perro" ? "Perro" : "Gato"} · ${escHTML(m.edad || "—")}</p>
      </div>
    </div>
    <div class="ficha-tags"><span class="estado-salud ${meta.cls}">${meta.label}</span></div>
    <div class="salud-block">
      <div class="salud-block-head">
        <h3>Control de salud</h3>
        <div class="salud-modal-actions">
          ${m.salud.observacion_activa ? `<button class="add-mini-btn btn-alta" id="btnDarAlta">✅ Dar de alta</button>` : ""}
          <button class="add-mini-btn" id="btnAddRegistroSaludAlb">+ Nuevo registro</button>
        </div>
      </div>
      ${registros.length ? resumenSaludHTML(registros) : ""}
      <div>${registrosAgrupadosHTML(registros)}</div>
    </div>`;

  document.getElementById("btnAddRegistroSaludAlb").addEventListener("click", () => {
    document.getElementById("formSalud").reset();
    configurarFormSalud();
    document.getElementById("saludModalTitle").textContent = `Nuevo registro — ${m.nombre_mascota}`;
    document.getElementById("modalSalud").classList.add("open");
  });
  const btnAlta = document.getElementById("btnDarAlta");
  if(btnAlta) btnAlta.addEventListener("click", () => darDeAlta(m, btnAlta));
}

// La observación termina SOLO cuando el gestor da de alta (cada animal se recupera distinto)
async function darDeAlta(m, btn){
  if(!confirm(`¿Dar de alta a ${m.nombre_mascota}? Dejará de estar en observación.`)) return;
  const veterinario = (prompt("Veterinario/a que autoriza el alta:") || "").trim();
  if(!veterinario){ toast("El alta necesita el nombre del veterinario/a que la autoriza."); return; }
  const matricula = (prompt("N.º de matrícula del veterinario/a:") || "").trim();
  if(!matricula){ toast("El alta necesita la matrícula del veterinario/a."); return; }
  const hoy = new Date().toLocaleDateString("en-CA");
  const registros = parseTratamientos(m.salud).map(r => TIPOS_OBSERVACION.includes(r.tipo) ? { ...r, activa: false } : r);
  registros.push({ tipo: "Alta", nombre: "Alta médica", fecha_inicio: hoy, fecha_fin: null, fecha_proxima: null, observaciones: "",
    veterinario, matricula, clinica: "", verificado: true, fecha_verificacion: hoy });
  btn.disabled = true;
  try{
    await apiPost("/salud_registro.php", { id_salud: m.salud.id_salud, tratamientos_vigentes: JSON.stringify(registros) });
    toast(`${m.nombre_mascota} fue dado/a de alta. 💚`);
    await renderSaludAlbergue();
    renderSaludMascotaModal();
  }catch(err){
    toast(err.message || "No se pudo dar de alta.");
    btn.disabled = false;
  }
}

//-----------------------------------
// SECCION EXTRAVIOS
//-----------------------------------
const ESTADO_CLASS = { "Perdido": "status-perdido", "Reunificado": "status-reunificado" };

function reportFotoHTML(m){
  const emoji = (m && m.especie === "perro") ? "🐕" : "🐈";
  const url = fotoUrl(m && (m.foto ?? m.url_foto ?? m.imagen ?? m.foto_url));
  if(!url) return emoji;
  const alt = ((m && m.nombre_mascota) || "Mascota").replace(/"/g, "&quot;");
  return `<img src="${url}" alt="${alt}" loading="lazy" data-fallback="${emoji}" onerror="window.avatarImgError(this)" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;">`;
}

let extraviosZona = ""; // zona elegida en el selector ("" = todas las zonas)

function reportCardHTML(b){
  return `
    <div class="report-card">
      <div class="report-photo">
        ${reportFotoHTML(b.mascota)}
        <span class="report-status ${ESTADO_CLASS[b.estado] || "status-perdido"}" style="z-index:1;">${escHTML(b.estado)}</span>
      </div>
      <div class="report-body">
        <h4>${escHTML(b.mascota ? b.mascota.nombre_mascota : "Mascota")}</h4>
        <div class="report-meta">📍 ${escHTML(b.zona_perdida)} · Perdido el ${fmtDate(b.fecha_perdida)}</div>
        <p>${escHTML(b.descripcion)}</p>
        <div class="report-actions">
          <button class="btn-avistado" data-avistado="${b.id_busqueda}" ${b.estado === "Reunificado" ? "disabled" : ""}>Reporté un avistamiento</button>
          <button class="btn-contacto" data-contacto="${escHTML(b.contacto)}">📞 Contacto</button>
        </div>
      </div>
    </div>`;
}

async function renderExtravios(){
  const grid = document.getElementById("boardGrid");
  const barra = document.getElementById("extraviosFiltro");
  grid.innerHTML = loadingBlock("Cargando el tablón de extravíos...");

  const url = extraviosZona
    ? `/busquedas.php?zona=${encodeURIComponent(extraviosZona)}`
    : "/busquedas.php";

  try{
    const res = await apiGet(url);

    extraviosZona = res.zona_seleccionada || "";

    // La lista de zonas la arma el servidor con los reportes existentes:
    // una zona nueva aparece sola cuando alguien reporta un extravío allí.
    const zonas = res.zonas || [];
    const totalTodas = zonas.reduce((suma, z) => suma + z.total, 0);
    barra.style.display = "";
    barra.innerHTML = `
      <label style="display:inline-flex;align-items:center;gap:8px;font-weight:600;">
        📍 Zona:
        <select id="selectZonaExtravios" style="padding:8px 12px;border-radius:10px;border:1px solid #ccc;font:inherit;background:#fff;cursor:pointer;">
          <option value="">🌎 Todas las zonas (${totalTodas})</option>
          ${zonas.map(z => `<option value="${escHTML(z.zona)}" ${z.zona === extraviosZona ? "selected" : ""}>${escHTML(z.zona)} (${z.total})</option>`).join("")}
        </select>
      </label>`;

    grid.innerHTML = res.busquedas.length
      ? res.busquedas.map(reportCardHTML).join("")
      : emptyBlock(extraviosZona
          ? `No hay mascotas perdidas reportadas en ${escHTML(extraviosZona)}.`
          : "No hay reportes de mascotas perdidas por ahora.");
  }catch(err){
    grid.innerHTML = errorBlock("No se pudo conectar con el servidor.", "Reintentar", renderExtravios);
  }
}

document.getElementById("extraviosFiltro").addEventListener("change", (e) => {
  if(e.target.id !== "selectZonaExtravios") return;
  extraviosZona = e.target.value;
  renderExtravios();
});

document.getElementById("boardGrid").addEventListener("click", (e) => {
  const avistado = e.target.closest("[data-avistado]");
  const contacto = e.target.closest("[data-contacto]");
  if(avistado){
    requireLogin("Inicia sesión para reportar un avistamiento.", () => {
      const id = Number(avistado.dataset.avistado);
      document.getElementById("formEncuentro").dataset.busquedaId = id;
      document.getElementById("encuentroSub").textContent = "Estás reportando un posible avistamiento de esta mascota.";
      document.getElementById("modalEncuentro").classList.add("open");
    });
  }
  if(contacto) toast(`Contacto del reportante: ${contacto.dataset.contacto}`);
});

document.getElementById("btnNuevoReporte").addEventListener("click", () => {
  requireLogin("Inicia sesión para reportar una mascota perdida.", () => {
    document.getElementById("modalReporte").classList.add("open");
  });
});

document.getElementById("formReporte").addEventListener("submit", async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target).entries());
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Publicando...";
  try{
    await apiPost("/busquedas.php", {
      nombre_mascota: data.nombre_mascota, especie: data.especie,
      zona_perdida: data.zona_perdida, fecha_perdida: data.fecha_perdida,
      descripcion: data.descripcion, contacto: data.contacto, foto: data.foto || null,
      id_usuario: currentUser ? currentUser.id_usuario : null
    });
    e.target.reset();
    closeModals();
    toast("Reporte publicado en el tablón. ¡Ojalá vuelva pronto a casa! 🐾");
    renderExtravios();
  }catch(err){
    toast(err.message || "No se pudo publicar el reporte.");
  }finally{
    btn.disabled = false; btn.textContent = "Publicar en el tablón";
  }
});

document.getElementById("formEncuentro").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const id = Number(form.dataset.busquedaId);
  const btn = form.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Enviando...";
  try{
    await apiPost("/busqueda_estado.php", { id_busqueda: id, estado: "DESAPARECIDA" });
    form.reset();
    closeModals();
    toast("¡Gracias! El aviso fue enviado al reportante.");
  }catch(err){
    toast(err.message || "No se pudo enviar el aviso.");
  }finally{
    btn.disabled = false; btn.textContent = "Enviar aviso";
  }
});

//-----------------------------------
// MODALES Y BUSQUEDA GLOBAL
//-----------------------------------
function closeModals(){ document.querySelectorAll(".modal-overlay").forEach(m => m.classList.remove("open")); }
document.querySelectorAll("[data-close]").forEach(btn => btn.addEventListener("click", closeModals));
document.querySelectorAll(".modal-overlay").forEach(overlay => {
  overlay.addEventListener("click", (e) => { if(e.target === overlay) closeModals(); });
});
document.addEventListener("keydown", (e) => { if(e.key === "Escape") closeModals(); });

document.getElementById("globalSearch").addEventListener("keydown", async (e) => {
  if(e.key !== "Enter") return;
  const q = e.target.value.trim();
  if(!q) return;
  try{
    const res = await apiGet(`/mascotas.php?nombre=${encodeURIComponent(q)}`);
    const match = res.mascotas[0];
    if(!match){ toast("No encontramos ninguna mascota con ese nombre."); return; }
    currentSpecies = match.especie;
    document.querySelectorAll(".species-toggle .toggle-btn").forEach(b => b.classList.toggle("active", b.dataset.species === match.especie));
    goToView("mascotas");
    setTimeout(() => openFichaMascota(match.id_mascota), 250);
  }catch(err){
    toast(err.message || "No se pudo buscar en este momento.");
  }
});

//-----------------------------------
// UTILIDADES
//-----------------------------------
function escHTML(t){ return String(t ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c])); }

//-----------------------------------
// VERIFICACION DE CORREO
//-----------------------------------
let verificarCtx = { correo: "", abrirMascotaDespues: false };

async function abrirModalVerificar(correo, yaEnviado, abrirMascotaDespues){
  verificarCtx = { correo, abrirMascotaDespues: !!abrirMascotaDespues };
  document.getElementById("formVerificar").reset();
  document.getElementById("verificarSub").textContent = `Enviamos un código de 6 dígitos a ${correo}. Vence en 15 minutos.`;
  document.getElementById("modalVerificar").classList.add("open");
  if(!yaEnviado){
    try{ await apiPost("/enviar_verificacion.php", { id_usuario: currentUser.id_usuario, correo }); toast("Te enviamos un nuevo código 📧"); }
    catch(err){ toast(err.message || "No se pudo enviar el código."); }
  }
}
function cerrarVerificar(){
  closeModals();
  if(verificarCtx.abrirMascotaDespues){ verificarCtx.abrirMascotaDespues = false; preguntarPrimeraMascota(); }
}
document.getElementById("verificarCerrar").addEventListener("click", cerrarVerificar);
document.getElementById("btnVerificarDespues").addEventListener("click", cerrarVerificar);

document.getElementById("btnReenviarCodigo").addEventListener("click", async (e) => {
  const btn = e.currentTarget;
  btn.disabled = true;
  try{
    await apiPost("/enviar_verificacion.php", { id_usuario: currentUser.id_usuario, correo: verificarCtx.correo });
    toast("Código reenviado 📧");
  }catch(err){ toast(err.message || "No se pudo reenviar el código."); }
  setTimeout(() => { btn.disabled = false; }, 30000);
});

document.getElementById("formVerificar").addEventListener("submit", async (e) => {
  e.preventDefault();
  if(!currentUser) return;
  const codigo = new FormData(e.target).get("codigo").trim();
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Verificando...";
  try{
    await apiPost("/verificar_codigo.php", { id_usuario: currentUser.id_usuario, codigo });
    currentUser.correo = verificarCtx.correo;
    currentUser.correo_verificado = 1;
    toast("¡Correo confirmado! ✅");
    cerrarVerificar();
    renderAccountArea();
  }catch(err){
    toast(err.message || "No se pudo verificar el código.");
  }finally{
    btn.disabled = false; btn.textContent = "Confirmar correo";
  }
});

//-----------------------------------
// SECCION MIS SOLICITUDES DE ADOPCION
//-----------------------------------
const SOL_ESTADO = {
  PENDIENTE: { cls: "chip-warn", label: "⏳ En proceso", msg: "El albergue aún está revisando tu solicitud." },
  APROBADA:  { cls: "chip-ok",   label: "✅ Aprobada",   msg: "¡El albergue aceptó tu solicitud! Revisa tu correo." },
  RECHAZADA: { cls: "chip-late", label: "❌ Denegada",   msg: "El albergue no pudo aceptar esta solicitud en esta ocasión." }
};

function abrirMisSolicitudes(){
  if(esGestor()){ toast("Esta sección es para adoptantes. Revisa las solicitudes en tu panel de albergue."); return; }
  requireLogin("Inicia sesión para ver tus solicitudes de adopción.", async () => {
    const body = document.getElementById("misSolicitudesBody");
    document.getElementById("modalMisSolicitudes").classList.add("open");
    body.innerHTML = loadingBlock("Cargando tus solicitudes...");
    try{
      const res = await apiGet(`/mis_solicitudes.php?id_usuario=${currentUser.id_usuario}`);
      body.innerHTML = res.solicitudes.length ? `<div class="sol-list">${res.solicitudes.map(s => {
        let st = SOL_ESTADO[s.estado] || SOL_ESTADO.PENDIENTE;
        if(s.estado === "APROBADA" && s.fase === "ENTREVISTA"){
          st = { cls: "chip-ok", label: "✅ Aceptada", msg: "El albergue aceptó tu solicitud. Te contactará para la entrevista. Revisa tu correo." };
        }else if(s.estado === "APROBADA" && s.fase === "SEGUIMIENTO"){
          st = { cls: "chip-ok", label: "🐾 En seguimiento", msg: `Adopción confirmada: ya puedes recogerla. Seguimiento hasta el ${fmtDate(s.fecha_fin_seguimiento)}.` };
        }else if(s.estado === "APROBADA" && s.fase === "ADOPTADA"){
          st = { cls: "chip-ok", label: "💚 Adoptada", msg: "¡La adopción quedó confirmada! Ya es parte de tu familia." };
        }
        return `
        <div class="sol-row">
          <span class="mini-avatar">${miniAvatarInner(s)}</span>
          <div class="sol-main">
            <b>${escHTML(s.nombre_mascota)}</b>
            <div class="sol-meta">${escHTML(s.albergue)} · ${fmtDate(s.fecha_solicitud)}</div>
            <div class="sol-msg">${st.msg}</div>
          </div>
          <span class="status-chip ${st.cls}">${st.label}</span>
        </div>`;
      }).join("")}</div>` : emptyBlock("Aún no enviaste ninguna solicitud de adopción.");
    }catch(err){
      body.innerHTML = errorBlock("No se pudieron cargar tus solicitudes.", "Reintentar", abrirMisSolicitudes);
    }
  });
}
document.getElementById("btnMisSolicitudes").addEventListener("click", abrirMisSolicitudes);

//-----------------------------------
// INICIO DE SESION CON GOOGLE
//-----------------------------------
async function onGoogleCredential(response){
  try{
    // El servidor valida el token de Google, crea/busca al usuario y envía el correo de verificación si es nuevo
    const res = await apiPost("/google_login.php", { credential: response.credential });
    setSession(res.usuario);
    await refrescarPerfiles();
    renderAccountArea();
    closeModals();
    if(res.verificacion_enviada){
      toast(`Cuenta vinculada con Gmail. Enviamos un correo de verificación a ${res.usuario.correo} 📧`);
    }else{
      toast(`¡Bienvenido/a, ${res.usuario.nombre_real}! 🐾`);
    }
    if(res.nuevo) preguntarPrimeraMascota();
    loadView(document.querySelector(".view.active").id.replace("view-", ""));
    if(pendingAfterLogin){ const fn = pendingAfterLogin; pendingAfterLogin = null; fn(); }
  }catch(err){
    toast(err.message || "No se pudo iniciar sesión con Google.");
  }
}
function initGoogleSignIn(intentos = 0){
  if(!(window.google && google.accounts && google.accounts.id)){
    if(intentos < 20) setTimeout(() => initGoogleSignIn(intentos + 1), 300);
    return;
  }
  google.accounts.id.initialize({ client_id: GOOGLE_CLIENT_ID, callback: onGoogleCredential });
  ["googleBtnLogin", "googleBtnRegister"].forEach(id => {
    const el = document.getElementById(id);
    if(el) google.accounts.id.renderButton(el, { theme: "outline", size: "large", text: "continue_with", locale: "es" });
  });
}
initGoogleSignIn();

//-----------------------------------
// ARRANQUE DE LA APLICACION
//-----------------------------------
applyRoleVisibility();
renderAccountArea();
loadView("inicio");
viewLoaded.inicio = true;