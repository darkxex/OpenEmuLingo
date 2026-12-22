// Servidor mínimo: sirve /public y expone POST /api/translate.
// Sin dependencias (Node 18+). Elige el modelo con variables de entorno:
//   (por defecto) Ollama local con Gemma 4 E4B:  ollama pull gemma4:e4b
//       [OLLAMA_URL=http://localhost:11434] [OLLAMA_MODEL=gemma4:e4b]
//   PROVIDER=gemini  GEMINI_API_KEY=...   [GEMINI_MODEL=gemini-2.5-flash]   (opcional, en la nube)
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const PROVIDER = process.env.PROVIDER || "ollama";
const PUBLIC = path.join(__dirname, "public");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".bin": "application/octet-stream", ".png": "image/png" };

// ---- Prompt: pide texto + traducción separados por región (speaker / dialogue / choice)
// Con learn=true añade material para APRENDER el idioma del juego (glosas, nota, vocabulario).
function learnPrompt(source, target) {
  const lang = source === "auto" ? "the language of the text" : source;
  return `
For every "dialogue" and "choice" region ALSO add these fields (never for "speaker"). Write all explanations in ${target}:
- "words": the original text split, in order, into words or short fixed expressions: [{"w":"<exact original word>","g":"<very short ${target} gloss, meaning in this context>","r":"<romanization/pronunciation ONLY if the text is not in Latin script, else \\"\\">"}]
- "note": ONE short tip (max 2 sentences) about an idiom, grammar point or cultural detail useful for someone learning ${lang}. It MUST be written in ${target}, not in ${lang}, and in plain text without markdown. Use "" if nothing is worth noting.
- "vocab": 2 to 4 useful words or phrases taken from the text, as [{"term":"<in the original language>","meaning":"<${target}>","reading":"<romanization if not Latin script, else \\"\\">","kind":"word|expression","partOfSpeech":"<noun, verb, adjective...>"}]. Prefer content words and set phrases over "the", "a", "is".`;
}

function buildPrompt(source, target, learn) {
  return `You are reading a screenshot of a Game Boy Advance game (240x160 upscaled).
Find every piece of readable on-screen text that belongs to the game UI or story:
- "speaker": the name label of whoever is talking
- "dialogue": the main text box
- "choice": menu options the player can pick
- "other": any other text (HUD, signs, etc.)
Ignore decorations. Keep the original text exactly as written, line breaks as spaces.
Transcribe EVERY word of each text box completely, including ALL-CAPS names and the last words of a line; never cut a sentence short.
List each distinct piece of text only ONCE; never repeat an entry. Ignore pictures, signs, sprites and drawn emoticons (like T_T, ^_^ or O_O): they are not text.\nDo NOT transcribe non-text symbols: the little "continue" arrow (▼), cursors, hearts, music notes, stars, box borders or any other icon. Only real words, numbers and punctuation.
Translate each region into ${target}. Source language: ${source === "auto" ? "detect it" : source}.${learn ? learnPrompt(source, target) : ""}
Answer ONLY with JSON in this shape:
{"detectedLanguage":"<language>","confidence":<0..1>,
 "regions":[{"kind":"speaker|dialogue|choice|other","original":"...","translation":"..."${learn ? ',"words":[{"w":"...","g":"..."}],"note":"...","vocab":[{"term":"...","meaning":"..."}]' : ""}}]}
If there is no readable text, return {"detectedLanguage":"","confidence":0,"regions":[]}.`;
}

// ---- Proveedores de visión
async function callGemini(b64, prompt) {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY || "" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, ...(b64 ? [{ inline_data: { mime_type: "image/png", data: b64 } }] : [])] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0.1 },
    }),
  });
  if (!r.ok) throw Object.assign(new Error("gemini " + r.status + " " + (await r.text()).slice(0, 200)), { status: r.status });
  const j = await r.json();
  return j.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
}

async function callOllama(b64, prompt) {
  const base = process.env.OLLAMA_URL || "http://localhost:11434";
  const ask = (extra) =>
    fetch(base + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OLLAMA_MODEL || "gemma4:e4b",
        stream: false,
        format: "json",
        keep_alive: "30m", // deja el modelo cargado entre traducciones
        options: { temperature: 0.1, top_k: 64, top_p: 0.95, repeat_penalty: 1.1 },
        messages: [{ role: "user", content: prompt, ...(b64 ? { images: [b64] } : {}) }],
        ...extra,
      }),
    });
  // Gemma 4 piensa por defecto: lo apagamos para que responda en segundos.
  let r = await ask({ think: false }).catch(() => {
    throw Object.assign(new Error("Could not connect to Ollama at " + base + " (is it running?)"), { status: 503, code: "ollama_down", model: process.env.OLLAMA_MODEL || "gemma4:e4b" });
  });
  if (r.status === 400) r = await ask({}); // versiones de Ollama sin soporte de "think"
  if (r.status === 404) throw Object.assign(new Error("Model not installed: run  ollama pull " + (process.env.OLLAMA_MODEL || "gemma4:e4b")), { status: 404, code: "model_missing", model: process.env.OLLAMA_MODEL || "gemma4:e4b" });
  if (!r.ok) throw Object.assign(new Error("ollama " + r.status), { status: r.status });
  return (await r.json()).message?.content || "";
}

// Quita iconos y símbolos que no son texto (▼ de "continuar", ♥, ♪, flechas, ★...). Aunque el prompt lo pide,
// el modelo a veces los transcribe y entonces se leen en voz alta ("triángulo apuntando hacia abajo").
const SYMBOLS = /[\p{So}\p{Cf}\uFE0F\u2190-\u21FF]/gu;
const stripSymbols = (v) => String(v ?? "").replace(SYMBOLS, "").replace(/\s{2,}/g, " ").trim();
const hasText = (v) => /[\p{L}\p{N}]/u.test(v);

// ---- Normaliza lo que devuelva el modelo
// Dibujos leídos como texto ("T-T", "A.A", "O_O"): solo letras latinas sueltas separadas por signos, sin números.
function isJunk(original) {
  const o = String(original || "");
  if (!o || /[^\p{Script=Latin}\p{P}\p{S}\s]/u.test(o) || /\d/.test(o)) return false; // no latino o con números: se conserva
  const words = o.match(/\p{L}+/gu) || [];
  return words.length >= 2 && words.every((w) => w.length === 1);
}

function normalize(raw) {
  let data;
  try { data = JSON.parse(raw.replace(/^```json\s*|```$/g, "").trim()); } catch { data = {}; }
  const regions = (Array.isArray(data.regions) ? data.regions : [])
    .map((x) => {
      const kind = ["speaker", "dialogue", "choice"].includes(x?.kind) ? x.kind : "other";
      const r = { kind, original: stripSymbols(x?.original), translation: stripSymbols(x?.translation) };
      if (kind !== "speaker") {
        // campos de aprendizaje: opcionales y saneados (el modelo pequeño a veces los devuelve mal formados)
        const s = (v, n = 120) => stripSymbols(String(v ?? "").replace(/[*_`#]/g, "")).slice(0, n); // sin markdown ni iconos
        const list = (a) => (Array.isArray(a) ? a : []);
        // una "palabra" sin ninguna letra ni número (p. ej. solo "▼" o "…") no es seleccionable ni se pronuncia
        const words = list(x?.words).map((p) => ({ w: s(p?.w, 60), g: s(p?.g), r: s(p?.r, 60) })).filter((p) => hasText(p.w)).slice(0, 80);
        const vocab = list(x?.vocab)
          .map((p) => ({ term: s(p?.term, 60), meaning: s(p?.meaning), reading: s(p?.reading, 60), kind: p?.kind === "expression" ? "expression" : "word", partOfSpeech: s(p?.partOfSpeech, 40) }))
          .filter((p) => hasText(p.term)).slice(0, 5);
        const note = s(x?.note, 300);
        if (words.length) r.words = words;
        if (vocab.length) r.vocab = vocab;
        if (note) r.note = note;
      }
      return r;
    })
    .filter((x) => x.original || x.translation)
    .filter((x) => !isJunk(x.original));
  // el modelo pequeño a veces entra en bucle y repite la misma región: nos quedamos con la primera
  const seen = new Set();
  const unique = regions.filter((x) => {
    const k = x.kind + "|" + x.original.toLowerCase().replace(/\s+/g, " ").trim();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  regions.length = 0; regions.push(...unique);
  const join = (kinds, f) => regions.filter((x) => kinds.includes(x.kind)).map((x) => x[f]).join("\n");
  return {
    original: join(["dialogue", "choice", "other"], "original"),
    translation: join(["dialogue", "choice", "other"], "translation"),
    detectedLanguage: String(data.detectedLanguage || ""),
    confidence: Math.max(0, Math.min(1, Number(data.confidence) || 0)),
    regions,
  };
}

// ---- Caché simple por requestId (el cliente reintenta con el mismo id) y por imagen
const byImage = new Map();
async function handleTranslate(body) {
  const { imageBase64, sourceLanguage = "auto", targetLanguage = "English" } = body;
  const learn = body.learn === true;
  if (typeof imageBase64 !== "string" || !imageBase64) throw Object.assign(new Error("imageBase64 required"), { status: 400 });
  const b64 = imageBase64.replace(/^data:image\/\w+;base64,/, "");
  const key = b64.length + ":" + b64.slice(-64) + sourceLanguage + targetLanguage + (learn ? ":learn" : "");
  if (byImage.has(key)) return byImage.get(key);
  const prompt = buildPrompt(sourceLanguage, targetLanguage, learn);
  const raw = PROVIDER === "gemini" ? await callGemini(b64, prompt) : await callOllama(b64, prompt);
  const out = normalize(raw);
  if (out.regions.length > 0) byImage.set(key, out); // un resultado vacío no se cachea: así se puede reintentar
  if (byImage.size > 200) byImage.delete(byImage.keys().next().value);
  return out;
}

// ---- Detalle de una palabra (solo texto, sin imagen: responde rápido)
const byWord = new Map();
async function handleWord(body) {
  const clean = (v, n) => String(v || "").replace(/\s+/g, " ").trim().slice(0, n);
  const word = clean(body.word, 80);
  if (!word) throw Object.assign(new Error("word required"), { status: 400 });
  const sentence = clean(body.sentence, 400);
  const translation = clean(body.translation, 400);
  const source = clean(body.sourceLanguage, 30) || "auto";
  const target = clean(body.targetLanguage, 30) || "English";
  const key = [word, sentence, source, target].join("|");
  if (byWord.has(key)) return byWord.get(key);

  const lang = source === "auto" ? "the language of the sentence" : source;
  const prompt = `You are a language tutor. The learner is studying ${lang} through a video game.
Explain the word or expression "${word}" as used in this sentence: "${sentence}"${translation ? ` (translation: "${translation}")` : ""}.
Write every explanation in ${target}; write the example sentences in ${lang}.
Answer ONLY with JSON:
{"word":"${word}","reading":"<pronunciation or romanization if the script is not Latin, else empty>","partOfSpeech":"<noun, verb, idiom...>",
 "meaning":"<what it means in THIS sentence>","otherMeanings":"<other common meanings, short, or empty>",
 "examples":[{"text":"<new example sentence using it>","translation":"<in ${target}>"}],"note":"<short usage tip or empty>"}
Give 2 or 3 examples, simple and natural.`;
  const raw = PROVIDER === "gemini" ? await callGemini(null, prompt) : await callOllama(null, prompt);
  let d; try { d = JSON.parse(raw.replace(/^```json\s*|```$/g, "").trim()); } catch { d = {}; }
  const out = {
    word: clean(d.word, 80) || word,
    reading: clean(d.reading, 80),
    partOfSpeech: clean(d.partOfSpeech, 60),
    meaning: clean(d.meaning, 300),
    otherMeanings: clean(d.otherMeanings, 300),
    note: clean(d.note, 300),
    examples: (Array.isArray(d.examples) ? d.examples : [])
      .map((e) => ({ text: clean(e?.text, 200), translation: clean(e?.translation, 200) }))
      .filter((e) => e.text).slice(0, 3),
  };
  if (!out.meaning && !out.examples.length) throw Object.assign(new Error("The model returned no useful information. Try again."), { status: 502 });
  byWord.set(key, out);
  if (byWord.size > 500) byWord.delete(byWord.keys().next().value);
  return out;
}

// ---- CORS: lets the GitHub Pages build (or another allowed origin) call this local server.
// Localhost origins are always allowed; add more with ALLOWED_ORIGINS="https://a.example,https://b.example".
const ALLOWED = (process.env.ALLOWED_ORIGINS || "https://darkxex.github.io").split(",").map((x) => x.trim()).filter(Boolean);
function applyCors(req, res) {
  const o = req.headers.origin;
  if (!o) return;
  let ok = ALLOWED.includes(o);
  try { const h = new URL(o).hostname; ok = ok || h === "localhost" || h === "127.0.0.1" || h === "[::1]"; } catch {}
  if (!ok) return;
  res.setHeader("Access-Control-Allow-Origin", o);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Private-Network", "true"); // Chrome: public page -> localhost
}

// ---- HTTP
const server = http.createServer(async (req, res) => {
  const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
  applyCors(req, res);
  if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  try {
    if (req.method === "POST" && (req.url === "/api/translate" || req.url === "/api/word")) {
      let size = 0; const chunks = [];
      for await (const c of req) { size += c.length; if (size > 8e6) return send(413, { error: "too big" }); chunks.push(c); }
      const body = JSON.parse(Buffer.concat(chunks).toString() || "{}");
      return send(200, await (req.url === "/api/word" ? handleWord(body) : handleTranslate(body)));
    }
    // archivos estáticos
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p === "/") p = "/index.html";
    const file = path.normalize(path.join(PUBLIC, p));
    if (!file.startsWith(PUBLIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("not found"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" }); // siempre revalida: nunca sirve un app.js viejo en local
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error(e.message);
    const status = e.status === 429 ? 429 : e.status && e.status < 500 ? e.status : 502;
    send(status, { error: e.message, code: e.code, model: e.model });
  }
});
server.listen(PORT, () => console.log(`http://localhost:${PORT}  (modelo: ${PROVIDER})`));
