// ===== FlagMaster · lógica del juego (versión 1.0) =====
// Modos: Adivina la bandera, Adivina el país, Contrarreloj, Continentes,
// Desafío mundial y Aprendizaje.
// Fase 5: progreso guardado en el iPhone (experiencia, niveles, récords,
// rachas, aciertos y errores, países conocidos, desbloqueos y copia de seguridad).
// Fase 6: correcciones y optimizaciones.
// Fase 7: funciona sin Internet gracias a sw.js.

const STORAGE_KEY = "flagmaster-progress";
const QUESTIONS_PER_GAME = 10;
const POINTS_CORRECT = 10;      // puntos por acierto
const POINTS_STREAK = 5;        // bonus por acierto a partir de 3 seguidos
const NEXT_DELAY = 1200;        // espera antes de la siguiente pregunta (milisegundos)
const TIME_ATTACK_SECONDS = 60; // duración del contrarreloj
const TIME_ATTACK_DELAY = 600;  // en contrarreloj se pasa de pregunta más rápido
const WORLD_QUESTIONS = 20;     // preguntas del Desafío mundial
const XP_FINISH_BONUS = 20;     // experiencia extra por terminar una partida

// Nombre de cada modo de juego
const MODE_NAMES = {
  "guess-flag": "Adivina la bandera",
  "guess-country": "Adivina el país",
  "time-attack": "Contrarreloj",
  "continents": "Continentes",
  "world": "Desafío mundial"
};

// Nivel necesario para desbloquear cada modo (los demás están abiertos desde el principio)
const UNLOCK_LEVEL = {
  "time-attack": 2,
  "continents": 3,
  "world": 4
};

// Aspecto de cada continente en la pantalla de elegir continente
const CONTINENT_STYLE = {
  "Europa":  { icon: "🏰", c1: "#5b8cff", c2: "#3b6cf0" },
  "Asia":    { icon: "🏯", c1: "#ff5d7a", c2: "#e83e5c" },
  "África":  { icon: "🦁", c1: "#ff8a3d", c2: "#f0661a" },
  "América": { icon: "🗽", c1: "#22c58b", c2: "#10a874" },
  "Oceanía": { icon: "🏝️", c1: "#a46bff", c2: "#7c4dff" }
};

const TOTAL_COUNTRIES = COUNTRIES.length; // 195 países

// Banderas prácticamente idénticas: nunca aparecen juntas como opciones
const LOOKALIKES = {
  "td": ["ro"], "ro": ["td"],   // Chad y Rumanía
  "id": ["mc"], "mc": ["id"]    // Indonesia y Mónaco
};

// ---------- Utilidades ----------

// Devuelve una copia de la lista desordenada al azar
function shuffle(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

// Convierte cada bandera en imagen una sola vez y la reutiliza (más rápido)
const flagCache = {};
function flagUrl(country) {
  if (!flagCache[country.code]) {
    flagCache[country.code] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(country.flag);
  }
  return flagCache[country.code];
}

// Crea una imagen a partir del dibujo SVG de una bandera
function flagImage(country) {
  const img = document.createElement("img");
  img.src = flagUrl(country);
  img.alt = "Bandera";
  img.draggable = false;
  return img;
}

function $(id) {
  return document.getElementById(id);
}

// Crea un elemento con una clase y un texto
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

// Aviso breve en la parte de abajo de la pantalla
let toastTimer = null;
function toast(message) {
  const t = $("toast");
  t.textContent = message;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { t.hidden = true; }, 2500);
}

// ---------- Progreso guardado ----------

function defaultProgress() {
  return {
    version: 1,
    totalXp: 0,       // experiencia acumulada desde el principio
    games: 0,         // partidas terminadas
    correct: 0,       // aciertos totales
    wrong: 0,         // errores totales
    bestStreak: 0,    // mejor racha de aciertos seguidos
    records: {},      // mejor puntuación de cada modo
    countries: {}     // por país: { c: aciertos, w: errores, k: true si lo conoces }
  };
}

let progress = loadProgress();

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return cleanProgress(saved);
  } catch (e) {
    return defaultProgress();
  }
}

// Asegura que los datos tienen el formato correcto
function cleanProgress(data) {
  const p = defaultProgress();
  if (!data || typeof data !== "object") return p;
  ["totalXp", "games", "correct", "wrong", "bestStreak"].forEach(function (key) {
    if (typeof data[key] === "number" && data[key] >= 0) p[key] = Math.floor(data[key]);
  });
  if (data.records && typeof data.records === "object") p.records = data.records;
  if (data.countries && typeof data.countries === "object") p.countries = data.countries;
  return p;
}

function saveProgress() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (e) {
    toast("No se ha podido guardar el progreso");
  }
}

// Pide a Safari que no borre los datos del juego (si lo permite)
if (navigator.storage && navigator.storage.persist) {
  navigator.storage.persist().catch(function () {});
}

// Calcula el nivel a partir de la experiencia total.
// Para pasar del nivel N al siguiente hacen falta 100 × N puntos de experiencia.
function levelInfo(totalXp) {
  let level = 1;
  let rest = totalXp;
  while (rest >= 100 * level) {
    rest -= 100 * level;
    level++;
  }
  return { level: level, xp: rest, needed: 100 * level };
}

function currentLevel() {
  return levelInfo(progress.totalXp).level;
}

function isUnlocked(mode) {
  return currentLevel() >= (UNLOCK_LEVEL[mode] || 1);
}

function knownCount(continent) {
  return COUNTRIES.filter(function (c) {
    const s = progress.countries[c.code];
    return s && s.k && (!continent || c.continent === continent);
  }).length;
}

function bestRecord() {
  let best = 0;
  Object.keys(progress.records).forEach(function (k) {
    best = Math.max(best, progress.records[k]);
  });
  return best;
}

// Guarda el resultado de cada respuesta
function recordAnswer(country, isCorrect) {
  const s = progress.countries[country.code] || { c: 0, w: 0, k: false };
  if (isCorrect) {
    s.c++;
    s.k = true;       // aciertas: lo conoces
    progress.correct++;
  } else {
    s.w++;
    s.k = false;      // fallas: hay que volver a acertarlo
    progress.wrong++;
  }
  progress.countries[country.code] = s;
  progress.bestStreak = Math.max(progress.bestStreak, game.streak);
  saveProgress();
}

// ---------- Pantalla principal ----------

function renderHome() {
  const info = levelInfo(progress.totalXp);
  const known = Math.round((knownCount() / TOTAL_COUNTRIES) * 100);

  $("level-badge").textContent = "Nivel " + info.level;
  $("xp-text").textContent = info.xp + " / " + info.needed + " XP";
  $("known-text").textContent = knownCount() + " de " + TOTAL_COUNTRIES + " · " + known + " %";
  $("stat-correct").textContent = progress.correct;
  $("stat-wrong").textContent = progress.wrong;
  $("stat-streak").textContent = progress.bestStreak;
  $("stat-best").textContent = bestRecord();

  // Modos bloqueados
  document.querySelectorAll(".mode[data-mode]").forEach(function (card) {
    const mode = card.dataset.mode;
    const locked = !isUnlocked(mode);
    card.classList.toggle("locked", locked);
    let tag = card.querySelector(".lock-tag");
    if (locked && !tag) {
      tag = el("span", "lock-tag", "🔒 Nivel " + UNLOCK_LEVEL[mode]);
      card.appendChild(tag);
    } else if (!locked && tag) {
      tag.remove();
    }
  });

  $("xp-bar").style.width = "0%";
  $("known-bar").style.width = "0%";
  setTimeout(function () {
    $("xp-bar").style.width = (info.xp / info.needed) * 100 + "%";
    $("known-bar").style.width = known + "%";
  }, 150);
}

// ---------- Navegación ----------

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(function (s) {
    s.classList.remove("active");
  });
  $(id).classList.add("active");
  window.scrollTo(0, 0);
}

function go(target) {
  stopGame();

  if (UNLOCK_LEVEL[target] && !isUnlocked(target)) {
    toast("🔒 " + MODE_NAMES[target] + " se desbloquea en el nivel " + UNLOCK_LEVEL[target]);
    return;
  }

  if (target === "home") {
    showScreen("screen-home");
    renderHome();

// Activa el funcionamiento sin Internet (Fase 7)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  });
}
  } else if (target === "stats") {
    openStats();
  } else if (target === "continents") {
    openContinents();
  } else if (target === "learn") {
    openLearn();
  } else if (target === "play") {
    startGame("guess-flag");
  } else if (MODE_NAMES[target]) {
    startGame(target);
  }
}

// ---------- Partida ----------

let game = null;
let lastMode = "guess-flag";
let lastContinent = null;
let nextTimer = null;
let clockTimer = null;

// continent: solo para el modo Continentes (por ejemplo "Europa")
function startGame(mode, continent) {
  const timed = mode === "time-attack";
  lastMode = mode;
  lastContinent = continent || null;

  // Países con los que se juega
  const pool = continent
    ? COUNTRIES.filter(function (c) { return c.continent === continent; })
    : COUNTRIES;
  const howMany = mode === "world" ? WORLD_QUESTIONS : QUESTIONS_PER_GAME;

  game = {
    mode: mode,
    timed: timed,
    continent: continent || null,
    pool: pool,
    // En contrarreloj se usan todos los países; en los demás, un número fijo de preguntas
    questions: timed ? shuffle(pool) : shuffle(pool).slice(0, Math.min(howMany, pool.length)),
    index: 0,
    score: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    bestStreak: 0,
    finished: false,
    endTime: timed ? Date.now() + TIME_ATTACK_SECONDS * 1000 : 0
  };
  $("game-count").classList.remove("danger");
  showScreen("screen-game");
  showQuestion();
  if (timed) {
    updateClock();
    clockTimer = setInterval(updateClock, 200);
  }
}

function stopGame() {
  clearTimeout(nextTimer);
  clearInterval(clockTimer);
  game = null;
}

// Reloj del contrarreloj
function updateClock() {
  if (!game || game.finished) return;
  const left = Math.max(0, game.endTime - Date.now());
  const seconds = Math.ceil(left / 1000);
  $("game-count").textContent = "⏱ " + seconds + " s";
  $("game-count").classList.toggle("danger", seconds <= 10);
  $("game-bar").style.width = (left / (TIME_ATTACK_SECONDS * 1000)) * 100 + "%";
  if (left <= 0) {
    clearTimeout(nextTimer);
    clearInterval(clockTimer);
    finishGame();
  }
}

// Elige 3 respuestas incorrectas, mejor del mismo continente para que sea más difícil
function pickWrongAnswers(answer) {
  const avoid = LOOKALIKES[answer.code] || [];
  const others = shuffle(game.pool.filter(function (c) {
    return c.code !== answer.code && avoid.indexOf(c.code) === -1;
  }));
  const sameContinent = others.filter(function (c) { return c.continent === answer.continent; });
  const rest = others.filter(function (c) { return c.continent !== answer.continent; });
  return sameContinent.concat(rest).slice(0, 3);
}

function showQuestion() {
  // En contrarreloj, cuando se acaban los países se vuelven a barajar
  if (game.timed && game.index >= game.questions.length) {
    const last = game.questions[game.questions.length - 1];
    const again = shuffle(game.pool);
    if (again[0].code === last.code) again.push(again.shift());
    game.questions = again;
    game.index = 0;
  }

  const answer = game.questions[game.index];
  const options = shuffle([answer].concat(pickWrongAnswers(answer)));
  // ¿Las respuestas son banderas? En el Desafío mundial se mezclan los dos tipos al azar
  const byFlag = game.mode === "guess-country" || (game.mode === "world" && Math.random() < 0.5);

  // Barra y contador (en contrarreloj los controla el reloj)
  if (!game.timed) {
    const total = game.questions.length;
    $("game-count").textContent = (game.index + 1) + "/" + total;
    $("game-bar").style.width = (game.index / total) * 100 + "%";
  }
  $("game-score").textContent = game.score;
  updateStreak();

  // Pregunta
  const question = $("game-question");
  if (byFlag) {
    question.textContent = "¿Cuál es la bandera de…";
    question.appendChild(el("strong", "", answer.name + "?"));
  } else {
    question.textContent = "¿De qué país es esta bandera?";
  }

  // Bandera grande (se vuelve a crear para repetir la animación)
  const oldBox = $("game-flag");
  const box = oldBox.cloneNode(false);
  box.classList.toggle("hidden", byFlag);
  if (!byFlag) box.appendChild(flagImage(answer));
  oldBox.replaceWith(box);

  // Respuestas
  const list = $("game-options");
  list.innerHTML = "";
  list.classList.remove("locked");
  list.classList.toggle("flags", byFlag);
  options.forEach(function (country) {
    const btn = document.createElement("button");
    btn.dataset.code = country.code;
    if (byFlag) {
      btn.className = "option flag-option";
      btn.setAttribute("aria-label", "Bandera");
      btn.appendChild(flagImage(country));
    } else {
      btn.className = "option";
      btn.textContent = country.name;
    }
    btn.addEventListener("click", function () {
      answerQuestion(btn, country.code === answer.code, answer);
    });
    list.appendChild(btn);
  });
}

function answerQuestion(button, isCorrect, answer) {
  const list = $("game-options");
  if (!game || game.finished || list.classList.contains("locked")) return;
  list.classList.add("locked");

  if (isCorrect) {
    game.correct++;
    game.streak++;
    game.bestStreak = Math.max(game.bestStreak, game.streak);
    game.score += POINTS_CORRECT + (game.streak >= 3 ? POINTS_STREAK : 0);
    button.classList.add("correct");
  } else {
    game.wrong++;
    game.streak = 0;
    button.classList.add("wrong");
  }
  recordAnswer(answer, isCorrect);

  // Marca la respuesta correcta y atenúa el resto
  list.querySelectorAll(".option").forEach(function (b) {
    if (b.dataset.code === answer.code) b.classList.add("correct");
    else if (b !== button) b.classList.add("dim");
  });

  $("game-score").textContent = game.score;
  updateStreak();

  nextTimer = setTimeout(function () {
    if (!game) return;
    game.index++;
    if (game.timed || game.index < game.questions.length) showQuestion();
    else finishGame();
  }, game.timed ? TIME_ATTACK_DELAY : NEXT_DELAY);
}

function updateStreak() {
  const e = $("game-streak");
  e.textContent = "🔥 " + game.streak;
  e.classList.toggle("hot", game.streak >= 3);
}

// Al terminar: suma experiencia, guarda el récord y muestra los resultados
function finishGame() {
  if (!game || game.finished) return;
  game.finished = true;

  const levelBefore = currentLevel();
  const xpGained = game.score + XP_FINISH_BONUS;
  const recordKey = game.mode + (game.continent ? ":" + game.continent : "");
  const oldRecord = progress.records[recordKey] || 0;
  const newRecord = game.score > oldRecord;

  progress.totalXp += xpGained;
  progress.games++;
  if (newRecord) progress.records[recordKey] = game.score;
  saveProgress();

  const levelAfter = currentLevel();
  const unlocked = Object.keys(UNLOCK_LEVEL).filter(function (mode) {
    return UNLOCK_LEVEL[mode] > levelBefore && UNLOCK_LEVEL[mode] <= levelAfter;
  });

  showResult({
    xpGained: xpGained,
    newRecord: newRecord,
    record: Math.max(oldRecord, game.score),
    levelUp: levelAfter > levelBefore ? levelAfter : 0,
    unlocked: unlocked
  });
}

function showResult(extra) {
  let emoji = "💪", title = "¡Sigue practicando!", sub;

  if (game.timed) {
    // En contrarreloj se valora cuántas aciertas en 60 segundos
    sub = "Contrarreloj · " + game.correct + " aciertos en " + TIME_ATTACK_SECONDS + " s";
    if (game.correct >= 20) { emoji = "🏆"; title = "¡Increíble!"; }
    else if (game.correct >= 12) { emoji = "🎉"; title = "¡Muy bien!"; }
    else if (game.correct >= 6) { emoji = "👍"; title = "¡Buen trabajo!"; }
  } else {
    const total = game.questions.length;
    const ratio = game.correct / total;
    sub = MODE_NAMES[game.mode] + (game.continent ? " · " + game.continent : "") +
          " · " + game.correct + " de " + total;
    if (ratio === 1) { emoji = "🏆"; title = "¡Perfecto!"; }
    else if (ratio >= 0.7) { emoji = "🎉"; title = "¡Muy bien!"; }
    else if (ratio >= 0.4) { emoji = "👍"; title = "¡Buen trabajo!"; }
  }

  $("result-emoji").textContent = emoji;
  $("result-title").textContent = title;
  $("result-sub").textContent = sub;
  $("result-score").textContent = game.score;
  $("result-correct").textContent = game.correct;
  $("result-wrong").textContent = game.wrong;
  $("result-streak").textContent = game.bestStreak;

  // Experiencia, récord, subida de nivel y desbloqueos
  const box = $("result-extra");
  box.innerHTML = "";
  box.appendChild(el("span", "pill blue", "+" + extra.xpGained + " XP"));
  if (extra.newRecord) box.appendChild(el("span", "pill gold", "🏅 ¡Nuevo récord!"));
  else box.appendChild(el("span", "pill", "Récord: " + extra.record));
  if (extra.levelUp) box.appendChild(el("span", "pill gold", "⬆️ ¡Nivel " + extra.levelUp + "!"));
  extra.unlocked.forEach(function (mode) {
    box.appendChild(el("span", "pill green", "🔓 " + MODE_NAMES[mode] + " desbloqueado"));
  });

  showScreen("screen-result");
}

// ---------- Estadísticas ----------

function openStats() {
  const info = levelInfo(progress.totalXp);
  const answered = progress.correct + progress.wrong;
  const percent = answered ? Math.round((progress.correct / answered) * 100) : 0;

  // Resumen
  const summary = $("st-summary");
  summary.innerHTML = "";
  [
    [info.level, "Nivel"],
    [progress.games, "Partidas"],
    [percent + " %", "Acierto"],
    [progress.correct, "Aciertos"],
    [progress.wrong, "Errores"],
    [progress.bestStreak, "Mejor racha"]
  ].forEach(function (item) {
    const box = el("div", "stat");
    box.appendChild(el("span", "stat-num", String(item[0])));
    box.appendChild(el("span", "stat-label", item[1]));
    summary.appendChild(box);
  });

  // Países conocidos, en total y por continente
  const known = $("st-known");
  known.innerHTML = "";
  [null].concat(Object.keys(CONTINENT_STYLE)).forEach(function (continent) {
    const total = continent
      ? COUNTRIES.filter(function (c) { return c.continent === continent; }).length
      : TOTAL_COUNTRIES;
    const count = knownCount(continent);
    const row = el("div", "known-row");
    const head = el("div", "xp-row");
    head.appendChild(el("span", "", continent ? CONTINENT_STYLE[continent].icon + " " + continent : "🌍 Todo el mundo"));
    head.appendChild(el("span", "", count + " / " + total));
    const bar = el("div", "bar");
    const fill = el("div", "bar-fill" + (continent ? " alt" : ""));
    fill.style.width = (count / total) * 100 + "%";
    bar.appendChild(fill);
    row.appendChild(head);
    row.appendChild(bar);
    known.appendChild(row);
  });

  // Récords por modo
  const records = $("st-records");
  records.innerHTML = "";
  const recordRows = [
    ["guess-flag", "🏳️ Adivina la bandera"],
    ["guess-country", "🌍 Adivina el país"],
    ["time-attack", "⏱️ Contrarreloj"],
    ["world", "🏆 Desafío mundial"]
  ];
  Object.keys(CONTINENT_STYLE).forEach(function (c) {
    recordRows.push(["continents:" + c, "🗺️ Continentes · " + c]);
  });
  recordRows.forEach(function (r) {
    const row = el("div", "row");
    row.appendChild(el("span", "", r[1]));
    const value = progress.records[r[0]];
    row.appendChild(el("strong", value ? "" : "muted", value ? String(value) : "—"));
    records.appendChild(row);
  });

  // Banderas que más fallas
  const hard = $("st-hard");
  hard.innerHTML = "";
  const worst = COUNTRIES.filter(function (c) {
    const s = progress.countries[c.code];
    return s && s.w > 0;
  }).sort(function (a, b) {
    return progress.countries[b.code].w - progress.countries[a.code].w;
  }).slice(0, 5);
  if (worst.length === 0) {
    hard.appendChild(el("p", "help", "Todavía no has fallado ninguna bandera. ¡Juega una partida!"));
  }
  worst.forEach(function (c) {
    const s = progress.countries[c.code];
    const row = el("div", "row");
    row.appendChild(flagImage(c));
    row.appendChild(el("span", "", c.name));
    row.appendChild(el("span", "muted", s.w + (s.w === 1 ? " fallo" : " fallos")));
    hard.appendChild(row);
  });

  $("backup-msg").textContent = "";
  resetConfirm();
  showScreen("screen-stats");
}

// ---------- Copia de seguridad ----------

function exportCode() {
  const json = JSON.stringify(progress);
  return "FM1:" + btoa(unescape(encodeURIComponent(json)));
}

$("btn-export").addEventListener("click", function () {
  const code = exportCode();
  const box = $("backup-text");
  box.value = code;
  const done = function () {
    $("backup-msg").textContent = "✅ Copiado. Pégalo en una nota de tu iPhone para guardarlo.";
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).then(done, function () {
      box.select();
      $("backup-msg").textContent = "Mantén pulsado el código de arriba y elige Copiar.";
    });
  } else {
    box.select();
    $("backup-msg").textContent = "Mantén pulsado el código de arriba y elige Copiar.";
  }
});

$("btn-import").addEventListener("click", function () {
  const text = $("backup-text").value.trim();
  try {
    if (text.indexOf("FM1:") !== 0) throw new Error("formato");
    const json = decodeURIComponent(escape(atob(text.slice(4))));
    progress = cleanProgress(JSON.parse(json));
    saveProgress();
    learnReady = false;
    $("learn-grid").innerHTML = "";
    $("learn-chips").innerHTML = "";
    openStats();
    $("backup-msg").textContent = "✅ Progreso restaurado.";
  } catch (e) {
    $("backup-msg").textContent = "❌ El código no es válido. Comprueba que lo has pegado entero.";
  }
});

// Borrar todo: hay que pulsar dos veces para evitar sustos
let resetArmed = false;
let resetTimer = null;

function resetConfirm() {
  resetArmed = false;
  clearTimeout(resetTimer);
  $("btn-reset").classList.remove("confirm");
  $("btn-reset").textContent = "Borrar todo el progreso";
}

$("btn-reset").addEventListener("click", function () {
  if (!resetArmed) {
    resetArmed = true;
    this.classList.add("confirm");
    this.textContent = "¿Seguro? Pulsa otra vez para borrarlo todo";
    resetTimer = setTimeout(resetConfirm, 4000);
    return;
  }
  progress = defaultProgress();
  saveProgress();
  learnReady = false;
  $("learn-grid").innerHTML = "";
  $("learn-chips").innerHTML = "";
  toast("Progreso borrado");
  go("home");
});

// ---------- Elegir continente ----------

let continentsReady = false;

function openContinents() {
  if (!continentsReady) {
    const list = $("continent-list");
    Object.keys(CONTINENT_STYLE).forEach(function (name, i) {
      const style = CONTINENT_STYLE[name];
      const count = COUNTRIES.filter(function (c) { return c.continent === name; }).length;
      const btn = el("button", "continent");
      btn.style.setProperty("--c1", style.c1);
      btn.style.setProperty("--c2", style.c2);
      btn.style.animationDelay = (i * 0.05) + "s";

      const text = el("span", "continent-text");
      text.appendChild(el("strong", "", name));
      text.appendChild(el("small", "", count + " países"));
      const chev = el("span", "chev", "›");
      chev.style.color = "#fff";

      btn.appendChild(el("span", "continent-icon", style.icon));
      btn.appendChild(text);
      btn.appendChild(chev);
      btn.addEventListener("click", function () {
        startGame("continents", name);
      });
      list.appendChild(btn);
    });
    continentsReady = true;
  }
  showScreen("screen-continents");
}

// ---------- Modo aprendizaje ----------

const CONTINENTS = ["Todos", "Europa", "Asia", "África", "América", "Oceanía"];
let learnReady = false;
let learnContinent = "Todos";

// Quita tildes y mayúsculas para que la búsqueda sea más fácil
function normalize(text) {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Crea las tarjetas de todos los países
function buildLearn() {
  const chips = $("learn-chips");
  CONTINENTS.forEach(function (name) {
    const chip = el("button", "chip" + (name === learnContinent ? " active" : ""), name);
    chip.addEventListener("click", function () {
      learnContinent = name;
      chips.querySelectorAll(".chip").forEach(function (c) {
        c.classList.toggle("active", c === chip);
      });
      filterLearn();
    });
    chips.appendChild(chip);
  });

  const grid = $("learn-grid");
  const sorted = COUNTRIES.slice().sort(function (a, b) {
    return a.name.localeCompare(b.name, "es");
  });
  sorted.forEach(function (country) {
    const card = el("button", "country-card");
    card.dataset.continent = country.continent;
    card.dataset.search = normalize(country.name);
    const img = flagImage(country);
    img.loading = "lazy";
    card.appendChild(img);
    card.appendChild(el("strong", "", country.name));
    card.appendChild(el("small", "", country.continent));
    card.dataset.code = country.code;
    card.addEventListener("click", function () {
      openSheet(country);
    });
    grid.appendChild(card);
  });

  learnReady = true;
}

// Muestra solo los países que coinciden con la búsqueda y el continente
function filterLearn() {
  const text = normalize($("learn-search").value.trim());
  let visible = 0;
  $("learn-grid").querySelectorAll(".country-card").forEach(function (card) {
    const show = (learnContinent === "Todos" || card.dataset.continent === learnContinent) &&
                 card.dataset.search.indexOf(text) !== -1;
    card.hidden = !show;
    if (show) visible++;
  });
  $("learn-count").textContent = visible + (visible === 1 ? " país" : " países");
  $("learn-empty").hidden = visible > 0;
}

// Pone o quita la marca ✓ de los países que conoces
function refreshKnownMarks() {
  $("learn-grid").querySelectorAll(".country-card").forEach(function (card) {
    const s = progress.countries[card.dataset.code];
    const mark = card.querySelector(".known-mark");
    if (s && s.k && !mark) card.appendChild(el("span", "known-mark", "✓"));
    else if (!(s && s.k) && mark) mark.remove();
  });
}

function openLearn() {
  // Las tarjetas se crean solo la primera vez; después solo se actualizan las marcas
  if (!learnReady) buildLearn();
  refreshKnownMarks();
  showScreen("screen-learn");
  filterLearn();
}

// Ficha con la bandera en grande
function openSheet(country) {
  const box = $("sheet-flag");
  box.innerHTML = "";
  box.appendChild(flagImage(country));
  $("sheet-name").textContent = country.name;
  const s = progress.countries[country.code];
  let detail = country.continent;
  if (s) detail += " · " + s.c + (s.c === 1 ? " acierto" : " aciertos") + ", " + s.w + (s.w === 1 ? " fallo" : " fallos");
  $("sheet-continent").textContent = detail;
  $("flag-sheet").hidden = false;
}

function closeSheet() {
  $("flag-sheet").hidden = true;
}

// ---------- Botones ----------

$("learn-search").addEventListener("input", filterLearn);

document.addEventListener("click", function (event) {
  const button = event.target.closest("[data-go]");
  if (button) go(button.dataset.go);
});

$("sheet-close").addEventListener("click", closeSheet);
$("flag-sheet").addEventListener("click", function (event) {
  if (event.target.id === "flag-sheet") closeSheet(); // tocar fuera de la ficha la cierra
});

$("btn-quit").addEventListener("click", function () {
  go("home");
});

$("btn-again").addEventListener("click", function () {
  stopGame();
  startGame(lastMode, lastContinent);
});

renderHome();

// Activa el funcionamiento sin Internet (Fase 7)
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  });
}
