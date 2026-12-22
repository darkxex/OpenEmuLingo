// Flujo (igual que el de Emulingo):
//   1) pulsar Traducir / Espacio
//   2) copiar el canvas de 240x160 a uno de 720x480 SIN suavizado y exportarlo a PNG base64
//   3) POST /api/translate { imageBase64, requestId, sourceLanguage, targetLanguage }
//   4) el servidor devuelve { original, translation, detectedLanguage, confidence, regions[] }
//   5) mostrar cada región (speaker / dialogue / choice) en el panel

const $ = (id) => document.getElementById(id);
const canvas = $("screen");

// ---------- Idioma de la interfaz (inglés por defecto) ----------
// {nombre} se sustituye por los parámetros de t(). Para añadir un idioma basta otra entrada aquí.
const I18N = {
  en: {
    hold2x: "hold = 2× speed", empty1: "Load a .gba ROM to start", empty2: "(click here)", hide: "Hide",
    saveTitle: "Save game state", loadTitle: "Load saved state", save: "Save", load: "Load",
    translate: "Translate", space: "Space", sound: "Sound", menu: "Menu", resume: "Resume",
    playing: "Playing", paused: "Paused", learn: "Learning mode", gloss: "Glosses", voice: "Auto voice",
    keys: "Keys", touchPad: "Touch controls", fullscreen: "Fullscreen", on: "On", off: "Off", speed: "Game speed", textSize: "Text size",
    normal: "Normal", theme: "Theme", auto: "Auto", light: "Light", dark: "Dark", panel: "Panel",
    beside: "Beside", below: "Below", uiLang: "Interface language", game: "Game", saveState: "Save state",
    loadState: "Load state", startOver: "Start over", files: "Files", loadRom: "Load ROM", loadSav: "Load .sav",
    downloadSav: "Download .sav", from: "From", to: "To", oldest: "Oldest", newest: "Newest", deleteAll: "🗑 Delete all", deleteAllTip: "Delete all saved dialogs", confirmDeleteAll: "Delete all {n} saved dialogs? This can't be undone.",
    helpServerTitle: "Can't reach the translation server", helpOllamaTitle: "Ollama isn't running", helpModelTitle: "Model not installed",
    helpServerIntro: "OpenEmuLingo translates with an AI model that runs on your computer, and the app can't reach it. Follow these steps:",
    helpOllamaIntro: "The translation server is running, but it can't connect to Ollama.",
    helpModelIntro: "Ollama is running, but the model OpenEmuLingo uses isn't installed yet.",
    stepInstall: "Install Ollama (skip this if you already have it).", stepInstallBtn: "Download Ollama",
    stepPull: "Download the model (only needed once; it takes a few GB).", stepServe: "Start the translation server from the project folder:",
    stepServeNote: "Keep it running while you play. It listens at {url}.", stepStartOllama: "Start Ollama: open the Ollama app, or run:",
    stepStartNote: "If it says the port is in use, Ollama is already running.", stepRetry: "Come back here and press Try again.",
    copy: "Copy", copied: "Copied", tryAgain: "Try again",
    vocabTitle: "Saved vocabulary", exportAnki: "Export for Anki", sourceCode: "Source code on GitHub", clear: "Clear", ready: "Ready",
    "lang.auto": "Auto", "lang.Japanese": "Japanese", "lang.English": "English", "lang.Spanish": "Spanish",
    "lang.French": "French", "lang.German": "German", "lang.Italian": "Italian", "lang.Portuguese": "Portuguese",
    "lang.Korean": "Korean", "lang.Chinese": "Chinese",
    badRom: "Invalid ROM", playingRom: "Playing · {name}",
    needRomThenSave: "Load the ROM first, then the save", noSramYet: "This game has no save yet",
    savLoaded: "Save loaded · {name}", needRom: "Load a ROM first", stateSaved: "State saved · {time}",
    stateSaveFail: "Could not save the state: {err}", noState: "No saved state for this game yet",
    stateLoadFail: "The saved state could not be loaded", stateLoaded: "State loaded · saved at {time}",
    restarted: "Game restarted from scratch · {name}", noStates: "(no states)",
    tooFast: "You're going too fast: wait a few seconds.", transFail: "Translation failed ({status}). {err}",
    noServer: "Can't reach the translation server at {url}. Run \"node server.js\" and make sure Ollama is running.",
    badResp: "Unreadable server response.", noText: "No readable text found on screen.",
    translating: "Translating…", done: "Done · {lang} · confidence {pct}%",
    vocabEmpty: "Tap “+” on a key word to save it here.", noWordsSaved: "You haven't saved any words yet",
    confirmClear: "Delete all saved vocabulary?", remove: "Remove", listen: "Listen", close: "Close",
    lookingUp: "Looking it up…", also: "Also: ", examples: "Examples", clickListen: "Click to listen",
    saveVocab: "+ Save to vocabulary", saved: "✓ Saved", wordFail: "Could not get the information ({status})",
    wordTip: "Tap for meaning and examples", delTitle: "Delete this translation",
  },
  es: {
    hold2x: "mantener = velocidad 2×", empty1: "Carga una ROM .gba para empezar", empty2: "(clic aquí)", hide: "Ocultar",
    saveTitle: "Guardar estado de la partida", loadTitle: "Cargar el estado guardado", save: "Guardar", load: "Cargar",
    translate: "Traducir", space: "Espacio", sound: "Sonido", menu: "Menú", resume: "Reanudar",
    playing: "Jugando", paused: "Pausado", learn: "Modo aprendizaje", gloss: "Glosas", voice: "Voz auto",
    keys: "Teclas", touchPad: "Controles táctiles", fullscreen: "Pantalla completa", on: "Activado", off: "Desactivado", speed: "Velocidad",
    textSize: "Tamaño de texto", normal: "Normal", theme: "Tema", auto: "Auto", light: "Claro", dark: "Oscuro",
    panel: "Panel", beside: "Al lado", below: "Debajo", uiLang: "Idioma de la interfaz", game: "Partida",
    saveState: "Guardar estado", loadState: "Cargar estado", startOver: "Empezar de cero", files: "Archivos",
    loadRom: "Cargar ROM", loadSav: "Cargar .sav", downloadSav: "Bajar .sav", from: "De", to: "A",
    helpServerTitle: "No se puede conectar con el servidor de traducción", helpOllamaTitle: "Ollama no está activo", helpModelTitle: "Modelo no instalado",
    helpServerIntro: "OpenEmuLingo traduce con un modelo de IA que corre en tu computadora y la app no puede conectarse. Sigue estos pasos:",
    helpOllamaIntro: "El servidor de traducción está activo, pero no puede conectarse a Ollama.",
    helpModelIntro: "Ollama está activo, pero el modelo que usa OpenEmuLingo todavía no está instalado.",
    stepInstall: "Instala Ollama (omítelo si ya lo tienes).", stepInstallBtn: "Descargar Ollama",
    stepPull: "Descarga el modelo (solo una vez; pesa unos GB).", stepServe: "Inicia el servidor de traducción desde la carpeta del proyecto:",
    stepServeNote: "Déjalo abierto mientras juegas. Escucha en {url}.", stepStartOllama: "Inicia Ollama: abre la app de Ollama o ejecuta:",
    stepStartNote: "Si dice que el puerto está en uso, Ollama ya está corriendo.", stepRetry: "Vuelve aquí y pulsa Reintentar.",
    copy: "Copiar", copied: "Copiado", tryAgain: "Reintentar",
    oldest: "Más antigua", newest: "Más reciente", deleteAll: "🗑 Borrar todo", deleteAllTip: "Borrar todos los diálogos guardados", confirmDeleteAll: "¿Borrar los {n} diálogos guardados? No se puede deshacer.", vocabTitle: "Vocabulario guardado",
    exportAnki: "Exportar para Anki", sourceCode: "Código fuente en GitHub", clear: "Vaciar", ready: "Listo",
    "lang.auto": "Auto", "lang.Japanese": "Japonés", "lang.English": "Inglés", "lang.Spanish": "Español",
    "lang.French": "Francés", "lang.German": "Alemán", "lang.Italian": "Italiano", "lang.Portuguese": "Portugués",
    "lang.Korean": "Coreano", "lang.Chinese": "Chino",
    badRom: "ROM inválida", playingRom: "Jugando · {name}",
    needRomThenSave: "Carga primero la ROM y luego el save", noSramYet: "Este juego aún no tiene save",
    savLoaded: "Save cargado · {name}", needRom: "Carga primero una ROM", stateSaved: "Estado guardado · {time}",
    stateSaveFail: "No se pudo guardar el estado: {err}", noState: "Todavía no hay un estado guardado para este juego",
    stateLoadFail: "El estado guardado no se pudo cargar", stateLoaded: "Estado cargado · guardado a las {time}",
    restarted: "Juego reiniciado desde cero · {name}", noStates: "(sin estados)",
    tooFast: "Vas muy rápido: espera unos segundos.", transFail: "Falló la traducción ({status}). {err}",
    noServer: "No se pudo conectar con el servidor de traducción en {url}. Ejecuta \"node server.js\" y verifica que Ollama esté activo.",
    badResp: "Respuesta ilegible del servidor.", noText: "No se encontró texto legible en la pantalla.",
    translating: "Traduciendo…", done: "Listo · {lang} · confianza {pct}%",
    vocabEmpty: "Toca «+» en una palabra clave para guardarla aquí.", noWordsSaved: "Todavía no has guardado palabras",
    confirmClear: "¿Borrar todo el vocabulario guardado?", remove: "Quitar", listen: "Escuchar", close: "Cerrar",
    lookingUp: "Buscando información…", also: "También: ", examples: "Ejemplos", clickListen: "Clic para escuchar",
    saveVocab: "+ Guardar en vocabulario", saved: "✓ Guardada", wordFail: "No se pudo obtener la información ({status})",
    wordTip: "Toca para ver significado y ejemplos", delTitle: "Borrar esta traducción",
  },
};
// t() lee prefs.ui al llamarse, así que cambiar de idioma no exige recargar.
function t(key, vars) {
  const dict = I18N[prefs.ui] || I18N.en;
  let s = dict[key] ?? I18N.en[key] ?? key;
  if (vars) for (const k in vars) s = s.replaceAll("{" + k + "}", vars[k]);
  return s;
}
function applyI18n() {
  document.documentElement.lang = prefs.ui;
  document.querySelectorAll("[data-i18n]").forEach((n) => { n.textContent = t(n.dataset.i18n); });
  document.querySelectorAll("[data-i18n-title]").forEach((n) => { n.title = t(n.dataset.i18nTitle); });
  document.querySelectorAll("#src option, #dst option").forEach((o) => { o.textContent = t("lang." + o.value); });
}

let gba = null;
let frameCanvas = null;
let romBuffer = null; // ROM en memoria, para poder reiniciarla al cargar un save
let romName = "";

// ---------- Velocidad del juego ----------
// Bucle propio, con el mismo enfoque que Emulingo: requestAnimationFrame + acumulador de tiempo.
// A 2×/3× se ejecutan varios frames por tick (hasta 6) y a ½× se saltan ticks. El setTimeout de gbajs no sirve
// para esto: tiene un mínimo de ~4 ms y va derivando.
const FRAME_MS = 1000 / 60;
let boost = false; // Alt pulsado: 2× mientras se mantenga. No toca prefs.speed, así al soltar vuelve a lo que tenías.
const speedNow = () => (boost ? 2 : prefs.speed);
function installFrameLoop() {
  let acc = 0;
  let last = null;
  let gen = 0; // cada pausa invalida los ticks que seguían esperando, para no duplicar el bucle al reanudar
  const origPause = gba.pause;
  gba.pause = function () {
    gen++;
    acc = 0;
    last = null;
    return origPause.apply(this, arguments);
  };
  window.queueFrame = (f) => {
    const myGen = gen;
    let done = false;
    let raf = 0;
    let to = 0;
    const tick = () => {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      clearTimeout(to);
      if (myGen !== gen) return;
      const now = performance.now();
      acc += (last === null ? FRAME_MS : Math.min(now - last, 250)) * speedNow();
      last = now;
      if (acc < FRAME_MS) return window.queueFrame(f); // ½×: todavía no toca un frame nuevo
      let extra = Math.min(Math.floor(acc / FRAME_MS) - 1, 5);
      while (extra-- > 0 && !gba.paused) {
        gba.advanceFrame();
        acc -= FRAME_MS;
      }
      acc = Math.min(acc - FRAME_MS, FRAME_MS);
      f(); // runFunc de gbajs: vuelve a encolarse y avanza un frame
    };
    raf = requestAnimationFrame(tick);
    to = setTimeout(tick, 34); // por si rAF se retrasa
  };
}

// ---------- Emulador ----------
function startEmulator() {
  gba = new GameBoyAdvance();
  installFrameLoop();
  gba.keypad.eatInput = true;
  gba.setLogger((level, err) => console.error(err));
  // El emulador dibuja en un canvas oculto de 240x160 reales; en cada frame lo copiamos
  // al canvas visible (que el CSS agranda sin suavizar). Así la captura siempre es 240x160 exactos.
  frameCanvas = document.createElement("canvas");
  frameCanvas.width = 240;
  frameCanvas.height = 160;
  gba.setCanvasDirect(frameCanvas);
  const view = canvas.getContext("2d");
  gba.video.drawCallback = () => view.drawImage(frameCanvas, 0, 0);
  gba.logLevel = gba.LOG_ERROR;
  fetch("resources/bios.bin")
    .then((r) => r.arrayBuffer())
    .then((bios) => gba.setBios(bios));
}

// Chrome crea el AudioContext "suspended" hasta que hay un gesto del usuario; gbajs nunca llama a resume().
function unlockAudio() {
  const ctx = gba && gba.audio && gba.audio.context;
  if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
}
["pointerdown", "keydown", "touchstart"].forEach((ev) => window.addEventListener(ev, unlockAudio));

// ---------- Preferencias + menú ----------
const DEFAULTS = { ui: "en", src: "auto", dst: "Spanish", sound: true, voice: true, learn: true, gloss: true, keys: true, touch: window.matchMedia("(pointer: coarse)").matches, speed: 1, text: 1, theme: "auto", panel: "beside" };
let prefs = { ...DEFAULTS };
let storedPrefs = {};
try { storedPrefs = JSON.parse(localStorage.getItem("gbat-prefs") || "{}"); } catch {}
Object.assign(prefs, storedPrefs);
// Migración: antes la voz automática venía desactivada y savePrefs() guardaba ese false. Se activa una sola vez
// (marca voiceDefault en lo GUARDADO, no en DEFAULTS); si luego la apagas, queda apagada.
if (storedPrefs.voiceDefault !== 2) prefs.voice = true;
prefs.voiceDefault = 2;
const savePrefs = () => localStorage.setItem("gbat-prefs", JSON.stringify(prefs));
const parseVal = (v) => { try { return JSON.parse(v); } catch { return v; } };

function applyPrefs() {
  const root = document.documentElement;
  if (prefs.theme === "auto") delete root.dataset.theme; else root.dataset.theme = prefs.theme;
  root.style.setProperty("--ts", prefs.text);
  document.querySelector("main").classList.toggle("below", prefs.panel === "below");
  $("keybar").hidden = !prefs.keys;
  $("pad").hidden = !prefs.touch;
  if (!prefs.touch) releasePad();
  $("padturbo").classList.toggle("on", boost);
  $("soundbtn").textContent = prefs.sound ? "🔊" : "🔇";
  $("boost").hidden = !boost;
  if (gba) {
    const a = gba.audio;
    a.masterVolume = prefs.sound ? 1 : 0;
    // El sonido NO se silencia al cambiar la velocidad: se consume al mismo ritmo al que el juego lo produce
    // (a 2× suena más rápido y agudo, como un avance rápido), así el buffer no se desborda ni se corta.
    if (a.baseResampleRatio === undefined) a.baseResampleRatio = a.resampleRatio;
    a.resampleRatio = a.baseResampleRatio * speedNow();
  }
  document.querySelectorAll("[data-toggle]").forEach((tile) => {
    const on = !!prefs[tile.dataset.toggle];
    tile.classList.toggle("on", on);
    tile.querySelector("small").textContent = on ? t("on") : t("off");
  });
  $("fs").querySelector("small").textContent = document.fullscreenElement ? t("on") : t("off");
  $("fs").classList.toggle("on", !!document.fullscreenElement);
  document.querySelectorAll(".seg[data-pref]").forEach((seg) => {
    seg.querySelectorAll("button").forEach((b) =>
      b.classList.toggle("on", parseVal(b.dataset.val) === prefs[seg.dataset.pref]));
  });
}
function setPref(k, v) {
  prefs[k] = v;
  savePrefs();
  if (k === "ui") { // cambiar de idioma: repintar todo lo que tiene texto
    applyI18n();
    renderEntry();
    renderVocab();
    syncRun();
    refreshStateInfo();
    if (!busy) setStatus(t("ready"));
  }
  applyPrefs();
  if (k === "gloss") renderEntry(); // las glosas cambian el aspecto de la tarjeta actual
}

// Los idiomas De / A se recuerdan entre visitas (localStorage, dentro de gbat-prefs).
for (const k of ["src", "dst"]) $(k).addEventListener("change", (e) => setPref(k, e.target.value));

document.querySelectorAll("[data-toggle]").forEach((tile) =>
  tile.addEventListener("click", () => setPref(tile.dataset.toggle, !prefs[tile.dataset.toggle])));
document.querySelectorAll(".seg[data-pref] button").forEach((b) =>
  b.addEventListener("click", () => setPref(b.parentElement.dataset.pref, parseVal(b.dataset.val))));
$("soundbtn").addEventListener("click", () => setPref("sound", !prefs.sound));
$("keyclose").addEventListener("click", () => setPref("keys", false));
$("fs").addEventListener("click", () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.querySelector(".screen-wrap").requestFullscreen().catch(() => {});
});
document.addEventListener("fullscreenchange", applyPrefs);

// Mantener Alt = juego a 2×; al soltarlo vuelve a la velocidad elegida (1× por defecto).
function setBoost(on) {
  if (boost === on) return;
  boost = on;
  applyPrefs();
}
window.addEventListener("keydown", (e) => {
  if (e.key !== "Alt") return;
  e.preventDefault(); // Alt suelto activa la barra de menús del navegador en Windows
  if (!e.repeat) setBoost(true);
});
window.addEventListener("keyup", (e) => {
  if (e.key !== "Alt") return;
  e.preventDefault();
  setBoost(false);
});
// si la ventana pierde el foco con Alt pulsado (Alt+Tab) nunca llegará el keyup: se suelta aquí
window.addEventListener("blur", () => setBoost(false));
document.addEventListener("visibilitychange", () => { if (document.hidden) setBoost(false); });

// ---------- Controles táctiles ----------
// Escriben directamente en el registro de teclas del emulador (como si fueran el teclado).
const KEYBIT = { A: 0, B: 1, SELECT: 2, START: 3, RIGHT: 4, LEFT: 5, UP: 6, DOWN: 7, R: 8, L: 9 };
const padHeld = new Set(); // teclas que mantiene el dedo ahora mismo
function padKey(name, down) {
  if (!gba || !(name in KEYBIT)) return;
  const m = 1 << KEYBIT[name];
  if (down) gba.keypad.currentDown &= ~m; else gba.keypad.currentDown |= m;
  if (down) padHeld.add(name); else padHeld.delete(name);
}
function releasePad() { [...padHeld].forEach((k) => padKey(k, false)); document.querySelectorAll(".pbtn.down").forEach((b) => b.classList.remove("down")); }
const buzz = () => { try { navigator.vibrate && navigator.vibrate(8); } catch {} };

document.querySelectorAll(".pbtn").forEach((b) => {
  const k = b.dataset.k;
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    unlockAudio();
    b.setPointerCapture(e.pointerId);
    b.classList.add("down");
    buzz();
    if (k === "TURBO") return setBoost(!boost);
    padKey(k, true);
  });
  const up = () => { b.classList.remove("down"); if (k !== "TURBO") padKey(k, false); };
  b.addEventListener("pointerup", up);
  b.addEventListener("pointercancel", up);
});

// La cruceta es una sola zona: según dónde esté el dedo se activan una o dos direcciones (diagonales),
// y se puede deslizar de una a otra sin levantarlo.
const dpad = $("dpad");
let dpadPointer = null;
function dpadUpdate(e) {
  const r = dpad.getBoundingClientRect();
  const dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5;
  const dead = 0.12;
  const want = { LEFT: dx < -dead, RIGHT: dx > dead, UP: dy < -dead, DOWN: dy > dead };
  for (const d of ["LEFT", "RIGHT", "UP", "DOWN"]) {
    if (want[d] !== padHeld.has(d)) padKey(d, want[d]);
    dpad.classList.toggle(d.toLowerCase(), want[d]);
  }
}
function dpadRelease() {
  dpadPointer = null;
  for (const d of ["LEFT", "RIGHT", "UP", "DOWN"]) { padKey(d, false); dpad.classList.remove(d.toLowerCase()); }
}
dpad.addEventListener("pointerdown", (e) => { e.preventDefault(); unlockAudio(); dpadPointer = e.pointerId; dpad.setPointerCapture(e.pointerId); buzz(); dpadUpdate(e); });
dpad.addEventListener("pointermove", (e) => { if (e.pointerId === dpadPointer) dpadUpdate(e); });
dpad.addEventListener("pointerup", dpadRelease);
dpad.addEventListener("pointercancel", dpadRelease);
$("pad").addEventListener("contextmenu", (e) => e.preventDefault());
$("pad").addEventListener("selectstart", (e) => e.preventDefault());
$("pad").addEventListener("touchstart", (e) => e.preventDefault(), { passive: false }); // sin scroll, zoom ni selección al jugar
// si se pierde el foco con un dedo apoyado, nunca llegará el "soltar": se sueltan todas aquí
window.addEventListener("blur", () => { dpadRelease(); releasePad(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) { dpadRelease(); releasePad(); } });

// Una sola función decide si el juego corre: ni menú abierto ni ventana oculta/minimizada.
// gba.pause() corta el audio (desconecta el ScriptProcessor) y detiene el bucle de frames.
let menuOpen = false;
function syncRun() {
  if (!gba || !romBuffer) {
    $("menu").querySelector(".menu-head small").textContent = t("paused");
    return;
  }
  const shouldRun = !menuOpen && !document.hidden;
  if (shouldRun && gba.paused) { unlockAudio(); gba.runStable(); }
  else if (!shouldRun && !gba.paused) gba.pause();
  $("menu").querySelector(".menu-head small").textContent = shouldRun ? t("playing") : t("paused");
}
function openMenu() {
  menuOpen = true;
  $("menu").hidden = false;
  $("menutitle").textContent = romName || "OpenEmuLingo";
  syncRun();
  refreshStateInfo();
}
function closeMenu() {
  menuOpen = false;
  $("menu").hidden = true;
  syncRun();
  canvas.focus();
}
$("menubtn").addEventListener("click", () => (menuOpen ? closeMenu() : openMenu()));
$("resume").addEventListener("click", closeMenu);
document.addEventListener("visibilitychange", () => {
  syncRun();
});
window.addEventListener("keydown", (e) => { if (e.key === "Escape" && menuOpen) closeMenu(); });

$("rom").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  unlockAudio();
  file.arrayBuffer().then((buf) => {
    romBuffer = buf;
    romName = file.name;
    gba.pause();
    const ok = gba.setRom(buf.slice(0));
    if (!ok) return setStatus(t("badRom"), true);
    romId = fingerprint(buf);
    unlockAudio();
    $("empty").style.display = "none";
    setStatus(t("playingRom", { name: file.name }));
    // La ROM siempre arranca desde cero: los save states se cargan solo a mano (Load / Ctrl+L).
    idb("readwrite", (st) => st.delete(stateKey("auto"))).catch(() => {}); // limpia autosaves de versiones anteriores
    closeMenu(); // cierra el menú (si estaba abierto) y arranca vía syncRun()
  });
  e.target.value = "";
});

// El juego lee la SRAM al arrancar, así que un .sav cargado en caliente no se vería:
// reiniciamos la ROM, inyectamos el save y volvemos a arrancar.
$("sav").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (!romBuffer) return setStatus(t("needRomThenSave"), true);
  const data = await file.arrayBuffer();
  gba.pause();
  if (!gba.setRom(romBuffer.slice(0))) return setStatus(t("badRom"), true);
  gba.setSavedata(data);
  gba.storeSavedata(); // lo guarda también en localStorage para próximas sesiones
  unlockAudio();
  setStatus(t("savLoaded", { name: romName }));
  closeMenu();
});

$("dlsave").addEventListener("click", () => {
  const sram = gba.mmu && gba.mmu.save;
  if (!sram) return setStatus(t("noSramYet"), true);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([sram.buffer]));
  a.download = (gba.rom && gba.rom.code ? gba.rom.code : "game") + ".sav";
  a.click();
});

// ---------- Save states (instantáneas completas, como el Save de Emulingo) ----------
// Se guardan en IndexedDB (aguanta cientos de KB por estado, localStorage no). Dos ranuras por ROM:
// Solo la ranura "manual" (botón Save / Ctrl+S): nada se guarda ni se carga solo.
let romId = "";
function fingerprint(buf) { // identifica la ROM: tamaño + muestreo de bytes (distingue parches y versiones)
  const v = new Uint8Array(buf);
  let h = 2166136261 ^ v.length;
  for (let i = 0; i < v.length; i += 4093) h = Math.imul(h ^ v[i], 16777619) >>> 0;
  return v.length.toString(36) + "-" + h.toString(36);
}
const stateDB = new Promise((res, rej) => {
  const r = indexedDB.open("gba-translator", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("states");
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const idb = (mode, fn) => stateDB.then((db) => new Promise((res, rej) => {
  const tx = db.transaction("states", mode);
  const req = fn(tx.objectStore("states"));
  tx.oncomplete = () => res(req.result);
  tx.onerror = tx.onabort = () => rej(tx.error);
}));
const stateKey = (slot) => romId + ":" + slot;
const getState = (slot) => idb("readonly", (st) => st.get(stateKey(slot)));
const putState = (slot) => {
  const s = gba.saveState();
  s.savedAt = Date.now();
  return idb("readwrite", (st) => st.put(s, stateKey(slot)));
};
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

// Reinicia la ROM y vuelca el estado encima (lo que no se guarda, como los canales de audio, se reconstruye).
function applyState(s) {
  gba.pause();
  gba.setRom(romBuffer.slice(0));
  try {
    gba.loadState(s);
    return true;
  } catch (e) {
    console.error("No se pudo restaurar el estado, se arranca de cero:", e);
    gba.setRom(romBuffer.slice(0));
    return false;
  }
}

async function saveManual() {
  if (!romBuffer) return setStatus(t("needRom"), true);
  try {
    await putState("manual");
    setStatus(t("stateSaved", { time: clock(Date.now()) }));
  } catch (e) { setStatus(t("stateSaveFail", { err: e.message }), true); }
}

async function loadManual() {
  if (!romBuffer) return setStatus(t("needRom"), true);
  const s = await getState("manual").catch(() => null);
  if (!s) return setStatus(t("noState"), true);
  if (!applyState(s)) return setStatus(t("stateLoadFail"), true);
  setStatus(t("stateLoaded", { time: clock(s.savedAt) }));
  closeMenu();
}

async function restartGame() {
  if (!romBuffer) return;
  gba.pause();
  gba.setRom(romBuffer.slice(0));
  setStatus(t("restarted", { name: romName }));
  closeMenu();
}

async function refreshStateInfo() {
  const el = $("stateinfo");
  if (!romBuffer) return (el.textContent = "");
  const m = await getState("manual").catch(() => null);
  el.textContent = m ? "(" + clock(m.savedAt) + ")" : t("noStates");
}

$("savestate").addEventListener("click", saveManual);
$("loadstate").addEventListener("click", loadManual);
$("menusave").addEventListener("click", async () => { await saveManual(); refreshStateInfo(); });
$("menuload").addEventListener("click", loadManual);
$("restart").addEventListener("click", restartGame);

// ---------- Captura ----------
function captureScreen() {
  const src = frameCanvas;
  const out = document.createElement("canvas");
  out.width = 720; // 3x entero => píxeles nítidos para el OCR
  out.height = 480;
  const ctx = out.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

// ---------- API base: same origin when served by server.js; localhost:3000 when hosted on GitHub Pages ----------
// Override with ?api=http://host:port (saved in localStorage); ?api= (empty) clears it.
const API = (() => {
  try {
    const q = new URLSearchParams(location.search).get("api");
    if (q !== null) { q ? localStorage.setItem("gbat-api", q) : localStorage.removeItem("gbat-api"); }
    const saved = localStorage.getItem("gbat-api");
    if (saved) return saved.replace(/\/+$/, "");
  } catch {}
  return location.hostname.endsWith(".github.io") ? "http://localhost:3000" : "";
})();

// ---------- Cliente de /api/translate ----------
class TranslationError extends Error {
  constructor(msg, retryable = false, code = null, model = null) {
    super(msg);
    this.retryable = retryable;
    this.code = code; // "server_down" | "ollama_down" | "model_missing" | null
    this.model = model;
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

function post(imageBase64, requestId, src, dst) {
  return fetch(API + "/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ imageBase64, requestId, sourceLanguage: src, targetLanguage: dst, learn: prefs.learn }),
  });
}

async function translateImage(imageBase64, src, dst) {
  const requestId = uid();
  let r;
  try {
    r = await post(imageBase64, requestId, src, dst);
  } catch {
    await sleep(750); // un reintento si falla la red
    try { r = await post(imageBase64, requestId, src, dst); }
    catch { throw new TranslationError(t("noServer", { url: API || location.origin }), true, "server_down"); }
  }
  if (r.status >= 500) { await sleep(750); r = await post(imageBase64, requestId, src, dst); }
  for (let i = 0; r.status === 409 && i < 4; i++) { await sleep(750); r = await post(imageBase64, requestId, src, dst); }

  if (r.status === 429) throw new TranslationError(t("tooFast"), true);
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new TranslationError(t("transFail", { status: r.status, err: j.error || "" }), r.status >= 500, j.code || null, j.model || null);
  }
  const data = await r.json().catch(() => null);
  if (!data) throw new TranslationError(t("badResp"), true);
  if (!data.original && !data.translation) throw new TranslationError(t("noText"));
  return data;
}

// ---------- UI ----------
function setStatus(msg, isErr = false) {
  $("status").textContent = msg;
  $("status").className = isErr ? "err" : "";
}

// ---------- Entradas con paginador, tarjetas de aprendizaje, panel de palabra y vocabulario ----------
// Todo el texto del modelo entra con textContent (nunca innerHTML).
const loadJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let entries = loadJSON("gbat-entries", []); // { at, src, dst, data }
let cur = entries.length - 1;
let vocab = loadJSON("gbat-vocab", []); // { term, meaning, reading, partOfSpeech, example, exampleTr, lang }
function persist() {
  try {
    localStorage.setItem("gbat-entries", JSON.stringify(entries));
    localStorage.setItem("gbat-vocab", JSON.stringify(vocab));
  } catch { /* cuota llena: seguimos sin persistir */ }
}
// Iconos que no son texto (▼ de "continuar", ♥, ♪, flechas...). El servidor ya los filtra, pero esto limpia también
// lo guardado antes y lo que se pronuncia: sin ello la voz dice "triángulo apuntando hacia abajo".
const SYMBOLS = /[\p{So}\p{Cf}\uFE0F\u2190-\u21FF]/gu;
const stripSymbols = (v) => String(v ?? "").replace(SYMBOLS, "").replace(/\s{2,}/g, " ").trim();
const hasText = (v) => /[\p{L}\p{N}]/u.test(v);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

// -- vocabulario
const vkey = (t) => String(t).trim().toLowerCase();
const isSaved = (t) => vocab.some((v) => vkey(v.term) === vkey(t));
function toggleVocab(item) {
  const i = vocab.findIndex((v) => vkey(v.term) === vkey(item.term));
  if (i >= 0) vocab.splice(i, 1);
  else vocab.unshift({ ...item, at: Date.now() });
  persist();
  renderVocab();
  return i < 0; // true = quedó guardada
}
function renderVocab() {
  $("vocabn").textContent = vocab.length;
  const list = $("vocablist");
  list.replaceChildren();
  if (!vocab.length) list.append(el("p", "empty", t("vocabEmpty")));
  for (const v of vocab) {
    const row = el("div", "vitem");
    const main = el("div", "vmain");
    main.append(el("b", null, v.term));
    if (v.reading) main.append(el("span", "rd", " " + v.reading));
    main.append(el("div", "vm", v.meaning || ""));
    if (v.example) main.append(el("div", "vex", "“" + v.example + "”"));
    const x = el("button", "x", "×");
    x.title = t("remove");
    x.addEventListener("click", () => toggleVocab(v));
    row.append(main, x);
    list.append(row);
  }
}
// Exporta tabulado (frente / reverso): en Anki, Archivo → Importar.
$("vocabcsv").addEventListener("click", () => {
  if (!vocab.length) return setStatus(t("noWordsSaved"), true);
  const f = (s) => String(s || "").replace(/[\t\r\n]+/g, " ").trim();
  const lines = vocab.map((v) => [f(v.term + (v.reading ? " (" + v.reading + ")" : "")), f(v.meaning + (v.partOfSpeech ? " [" + v.partOfSpeech + "]" : "") + (v.example ? " — " + v.example + (v.exampleTr ? " = " + v.exampleTr : "") : ""))].join("\t"));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" }));
  a.download = "vocabulary-anki.txt";
  a.click();
});
$("vocabclear").addEventListener("click", () => {
  if (vocab.length && confirm(t("confirmClear"))) { vocab = []; persist(); renderVocab(); }
});

// -- pronunciación (síntesis de voz del navegador)
function say(text, langName) {
  text = stripSymbols(text);
  if (!window.speechSynthesis || !text) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  // el modelo devuelve nombres como "English" o "japanese": se compara sin distinguir mayúsculas.
  // Si no se reconoce el idioma no se fuerza ninguno y el navegador elige su voz por defecto.
  const key = Object.keys(VOICE_LANG).find((k) => k.toLowerCase() === String(langName || "").trim().toLowerCase());
  if (key) u.lang = VOICE_LANG[key];
  speechSynthesis.speak(u);
}

// -- panel con el detalle de una palabra (significado, otros usos y ejemplos)
let wordReq = 0;
const wordCache = new Map();
function closeWord() {
  wordReq++;
  $("wordpanel").hidden = true;
  document.querySelectorAll(".w.sel").forEach((b) => b.classList.remove("sel"));
}
async function fetchWord(word, r, e) {
  const sourceLanguage = e.src === "auto" ? e.data.detectedLanguage || "auto" : e.src;
  const key = [word, r.original, sourceLanguage, e.dst].join("|");
  if (wordCache.has(key)) return wordCache.get(key);
  const res = await fetch(API + "/api/word", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ word, sentence: r.original, translation: r.translation, sourceLanguage, targetLanguage: e.dst }),
  }).catch(() => { throw new Error(t("noServer", { url: API || location.origin })); });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || t("wordFail", { status: res.status }));
  wordCache.set(key, j);
  return j;
}
async function openWord(word, r, e, btn) {
  const panel = $("wordpanel");
  const id = ++wordReq;
  document.querySelectorAll(".w.sel").forEach((b) => b.classList.remove("sel"));
  if (btn) btn.classList.add("sel");
  panel.hidden = false;
  panel.replaceChildren();
  const lang = e.src === "auto" ? e.data.detectedLanguage : e.src;
  const head = el("div", "wp-head");
  const listen = el("button", "ico", "🔊");
  listen.title = t("listen");
  listen.addEventListener("click", () => say(word, lang));
  const close = el("button", "ico", "×");
  close.title = t("close");
  close.addEventListener("click", closeWord);
  head.append(el("b", "wp-word", word), listen, close);
  const body = el("div", "wp-body", t("lookingUp"));
  panel.append(head, body);
  try {
    const d = await fetchWord(word, r, e);
    if (id !== wordReq) return; // el usuario ya tocó otra palabra
    body.replaceChildren();
    const meta = [d.reading, d.partOfSpeech].filter(Boolean).join(" · ");
    if (meta) body.append(el("div", "wp-meta", meta));
    if (d.meaning) body.append(el("div", "wp-meaning", d.meaning));
    if (d.otherMeanings) body.append(el("div", "wp-other", t("also") + d.otherMeanings));
    if (d.examples.length) {
      body.append(el("div", "wp-h", t("examples")));
      for (const ex of d.examples) {
        const row = el("div", "wp-ex");
        const line = el("div", "wp-ext", ex.text);
        line.title = t("clickListen");
        line.addEventListener("click", () => say(ex.text, lang));
        row.append(line);
        if (ex.translation) row.append(el("div", "wp-exm", ex.translation));
        body.append(row);
      }
    }
    if (d.note) body.append(el("div", "note", "💡 " + d.note));
    const item = { term: word, meaning: d.meaning, reading: d.reading, partOfSpeech: d.partOfSpeech, example: d.examples[0]?.text || r.original, exampleTr: d.examples[0]?.translation || r.translation, lang };
    const save = el("button", "btn save", isSaved(word) ? t("saved") : t("saveVocab"));
    save.addEventListener("click", () => { save.textContent = toggleVocab(item) ? t("saved") : t("saveVocab"); });
    body.append(save);
  } catch (err) {
    if (id !== wordReq) return;
    body.className = "wp-body err";
    body.textContent = err.message;
  }
}

// -- tarjeta de una región (speaker + original con glosas + traducción + nota + palabras clave)
function card(r, speaker, e) {
  const c = el("div", "region " + r.kind);
  if (speaker) {
    const s = el("div", "speaker");
    s.append(el("b", null, "👤 " + speaker.original), el("span", null, " " + speaker.translation));
    c.append(s);
  }
  const o = el("div", "o");
  const words = (r.words || []).filter((w) => hasText(w.w)); // un icono suelto no es una palabra
  if (words.length) {
    for (const w of words) {
      const b = el("button", "w");
      b.type = "button";
      if (prefs.gloss) b.append(el("span", "g", w.g || "\u00a0"));
      b.append(el("span", "wt", w.w));
      if (w.r) b.append(el("span", "rd", w.r));
      b.title = t("wordTip");
      b.addEventListener("click", () => openWord(w.w, r, e, b));
      o.append(b);
    }
  } else {
    o.textContent = stripSymbols(r.original);
  }
  c.append(o, el("div", "t", stripSymbols(r.translation)));
  if (r.note) c.append(el("div", "note", "💡 " + r.note));
  if (r.vocab && r.vocab.length) {
    const chips = el("div", "chips");
    for (const v of r.vocab.filter((v) => hasText(v.term))) {
      const b = el("button", "chip" + (isSaved(v.term) ? " on" : ""), (isSaved(v.term) ? "✓ " : "+ ") + v.term);
      b.type = "button";
      b.title = [v.reading, v.partOfSpeech, v.meaning].filter(Boolean).join(" · ");
      const lang = e.src === "auto" ? e.data.detectedLanguage : e.src;
      b.addEventListener("click", () => {
        const on = toggleVocab({ term: v.term, meaning: v.meaning, reading: v.reading, partOfSpeech: v.partOfSpeech, example: r.original, exampleTr: r.translation, lang });
        b.textContent = (on ? "✓ " : "+ ") + v.term;
        b.classList.toggle("on", on);
      });
      chips.append(b);
    }
    c.append(chips);
  }
  return c;
}

function renderEntry() {
  const out = $("out");
  out.replaceChildren();
  closeWord();
  $("pager").hidden = !entries.length;
  if (!entries.length) return;
  cur = Math.max(0, Math.min(cur, entries.length - 1));
  $("ppos").textContent = cur + 1 + " / " + entries.length;
  $("pfirst").disabled = $("pprev").disabled = cur === 0;
  $("pnext").disabled = $("plast").disabled = cur === entries.length - 1;
  const e = entries[cur];
  const d = e.data;
  const regions = d.regions && d.regions.length ? d.regions : [{ kind: "dialogue", original: d.original, translation: d.translation }];
  let speaker = null;
  for (const r of regions) {
    if (r.kind === "speaker") {
      if (speaker) out.append(card(speaker, null, e)); // dos nombres seguidos: el primero va solo
      speaker = r;
      continue;
    }
    out.append(card(r, speaker, e));
    speaker = null;
  }
  if (speaker) out.append(card(speaker, null, e));
  const row = el("div", "actions");
  const del = el("button", "ico", "🗑");
  del.title = t("delTitle");
  del.addEventListener("click", () => { entries.splice(cur, 1); cur = Math.min(cur, entries.length - 1); persist(); renderEntry(); });
  row.append(del);
  out.append(row);
}
function addEntry(data, src, dst) {
  entries.push({ at: Date.now(), src, dst, data });
  if (entries.length > 50) entries.shift();
  cur = entries.length - 1;
  persist();
  renderEntry();
}
$("pfirst").addEventListener("click", () => { cur = 0; renderEntry(); });
$("pprev").addEventListener("click", () => { cur--; renderEntry(); });
$("pnext").addEventListener("click", () => { cur++; renderEntry(); });
$("plast").addEventListener("click", () => { cur = entries.length - 1; renderEntry(); });
$("pclear").addEventListener("click", () => {
  if (entries.length && confirm(t("confirmDeleteAll", { n: entries.length }))) { entries = []; cur = -1; persist(); renderEntry(); setStatus(t("ready")); }
});

let busy = false;
async function doTranslate() {
  if (busy || !gba || !gba.hasRom()) return setStatus(t("needRom"), true);
  busy = true;
  $("translate").disabled = true;
  setStatus(t("translating"));
  try {
    const img = captureScreen(); // se captura al instante, el juego sigue corriendo
    const data = await translateImage(img, $("src").value, $("dst").value);
    addEntry(data, $("src").value, $("dst").value);
    speak(data);
    setStatus(t("done", { lang: data.detectedLanguage || "?", pct: Math.round(data.confidence * 100) }));
  } catch (e) {
    setStatus(e.message, true);
    if (["server_down", "ollama_down", "model_missing"].includes(e.code)) showHelp(e.code, e.model);
  } finally {
    busy = false;
    $("translate").disabled = false;
  }
}

// ---------- Ayuda cuando el servidor / Ollama / el modelo no responden ----------
const DEFAULT_MODEL = "gemma4:e4b";
function helpStep(text, { cmd, link, note } = {}) {
  const li = el("li", "", text);
  if (link) { const a = el("a", "link", link.label); a.href = link.href; a.target = "_blank"; a.rel = "noopener"; li.append(document.createElement("br"), a); }
  if (cmd) {
    const row = el("div", "cmd");
    const code = el("code", "", cmd);
    const b = el("button", "copy", t("copy"));
    b.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(cmd); b.textContent = t("copied"); setTimeout(() => (b.textContent = t("copy")), 1500); } catch {}
    });
    row.append(code, b);
    li.append(row);
  }
  if (note) li.append(el("small", "", note));
  return li;
}
function showHelp(kind, model) {
  model = model || DEFAULT_MODEL;
  const steps = $("helpsteps");
  steps.replaceChildren();
  const pull = { cmd: "ollama pull " + model };
  if (kind === "server_down") {
    $("helptitle").textContent = t("helpServerTitle");
    $("helpintro").textContent = t("helpServerIntro");
    steps.append(
      helpStep(t("stepInstall"), { link: { href: "https://ollama.com/download", label: t("stepInstallBtn") } }),
      helpStep(t("stepPull"), pull),
      helpStep(t("stepServe"), { cmd: "node server.js", note: t("stepServeNote", { url: API || location.origin }) }),
    );
  } else if (kind === "ollama_down") {
    $("helptitle").textContent = t("helpOllamaTitle");
    $("helpintro").textContent = t("helpOllamaIntro");
    steps.append(
      helpStep(t("stepStartOllama"), { cmd: "ollama serve", note: t("stepStartNote") }),
      helpStep(t("stepPull"), pull),
    );
  } else {
    $("helptitle").textContent = t("helpModelTitle");
    $("helpintro").textContent = t("helpModelIntro");
    steps.append(helpStep(t("stepPull"), pull));
  }
  steps.append(helpStep(t("stepRetry")));
  $("help").hidden = false;
  $("helpretry").focus();
}
const closeHelp = () => { $("help").hidden = true; };
$("helpclose").addEventListener("click", closeHelp);
$("helpretry").addEventListener("click", () => { closeHelp(); doTranslate(); });
$("help").addEventListener("click", (e) => { if (e.target === $("help")) closeHelp(); });

// Voz automática: lee con la síntesis de voz del navegador (ver speak()).
const VOICE_LANG = { Spanish: "es-ES", English: "en-US", French: "fr-FR", German: "de-DE", Italian: "it-IT", Portuguese: "pt-PT", Japanese: "ja-JP", Korean: "ko-KR", Chinese: "zh-CN" };
// Lee el texto ORIGINAL del juego, con la voz del idioma de entrada (no el de la traducción): sirve para
// oír cómo suena lo que estás aprendiendo. Con "De: Auto" se usa el idioma que detectó el modelo.
function speak(data) {
  if (!prefs.voice || !window.speechSynthesis) return;
  const regions = data.regions && data.regions.length ? data.regions : [data];
  const text = regions.filter((r) => r.kind !== "speaker").map((r) => r.original).filter(Boolean).join(". ");
  if (!text) return;
  const src = $("src").value;
  say(text, src === "auto" ? data.detectedLanguage : src);
}

$("translate").addEventListener("click", doTranslate);
window.addEventListener("keydown", (e) => {
  const typing = /SELECT|INPUT|TEXTAREA/.test(e.target.tagName);
  if (!$("help").hidden) { if (e.key === "Escape") closeHelp(); return; } // con el modal abierto no se juega ni se traduce
  if (e.code === "Space" && !typing && !menuOpen) {
    e.preventDefault();
    doTranslate();
  } else if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") {
    e.preventDefault(); // evita el "Guardar página" del navegador
    saveManual();
  } else if ((e.ctrlKey || e.metaKey) && e.code === "KeyL") {
    e.preventDefault(); // evita que el navegador salte a la barra de direcciones
    loadManual();
  }
});

applyI18n();
// restaura los idiomas De / A elegidos en visitas anteriores (si siguen existiendo en la lista)
for (const k of ["src", "dst"]) if ([...$(k).options].some((o) => o.value === prefs[k])) $(k).value = prefs[k];
setStatus(t("ready"));
renderEntry();
renderVocab();
applyPrefs();
startEmulator();
applyPrefs(); // otra vez: ahora gba existe y puede recibir volumen y velocidad
