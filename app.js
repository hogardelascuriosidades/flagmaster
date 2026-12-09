// ===== FlagMaster · lógica del juego (Fase 3 completa) =====
// Modos jugables: Adivina la bandera, Adivina el país, Contrarreloj,
// Continentes y Desafío mundial. Modo aprendizaje con los 195 países.
// Los récords y estadísticas se guardarán a partir de la Fase 5.

const STORAGE_KEY = "flagmaster-progress";
const QUESTIONS_PER_GAME = 10;
const POINTS_CORRECT = 10;      // puntos por acierto
const POINTS_STREAK = 5;        // bonus por acierto a partir de 3 seguidos
const NEXT_DELAY = 1200;        // espera antes de la siguiente pregunta (milisegundos)
const TIME_ATTACK_SECONDS = 60; // duración del contrarreloj
const TIME_ATTACK_DELAY = 600;  // en contrarreloj se pasa de pregunta más rápido
const WORLD_QUESTIONS = 20;     // preguntas del Desafío mundial

// Nombre de cada modo de juego
const MODE_NAMES = {
  "guess-flag": "Adivina la bandera",
  "guess-country": "Adivina el país",
  "time-attack": "Contrarreloj",
  "continents": "Continentes",
  "world": "Desafío mundial"
};

// Aspecto de cada continente en la pantalla de elegir continente
const CONTINENT_STYLE = {
  "Europa":  { icon: "🏰", c1: "#5b8cff", c2: "#3b6cf0" },
  "Asia":    { icon: "🏯", c1: "#ff5d7a", c2: "#e83e5c" },
  "África":  { icon: "🦁", c1: "#ff8a3d", c2: "#f0661a" },
  "América": { icon: "🗽", c1: "#22c58b", c2: "#10a874" },
  "Oceanía": { icon: "🏝️", c1: "#a46bff", c2: "#7c4dff" }
};

// Progreso inicial de un jugador nuevo
const DEFAULT_PROGRESS = {
  level: 1,
  xp: 0,
  correct: 0,
  wrong: 0,
  bestStreak: 0,
  bestScore: 0,
  knownCountries: []
};

const TOTAL_COUNTRIES = COUNTRIES.length; // 195 países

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

// Crea una imagen a partir del dibujo SVG de una bandera
function flagImage(country) {
  const img = document.createElement("img");
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(country.flag);
  img.alt = "Bandera";
  img.draggable = false;
  return img;
}

function $(id) {
  return document.getElementById(id);
}

// ---------- Progreso guardado ----------

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Object.assign({}, DEFAULT_PROGRESS, saved || {});
  } catch (e) {
    return Object.assign({}, DEFAULT_PROGRESS);
  }
}

function xpForNextLevel(level) {
  return 100 * level;
}

function renderHome() {
  const p = loadProgress();
  const needed = xpForNextLevel(p.level);
  const known = Math.round((p.knownCountries.length / TOTAL_COUNTRIES) * 100);

  $("level-badge").textContent = "Nivel " + p.level;
  $("xp-text").textContent = p.xp + " / " + needed + " XP";
  $("known-text").textContent = known + " %";
  $("stat-correct").textContent = p.correct;
  $("stat-wrong").textContent = p.wrong;
  $("stat-streak").textContent = p.bestStreak;
  $("stat-best").textContent = p.bestScore;

  setTimeout(function () {
    $("xp-bar").style.width = Math.min(100, (p.xp / needed) * 100) + "%";
    $("known-bar").style.width = known + "%";
  }, 150);
}

// ---------- Navegación ----------

// Pantallas que todavía no están programadas (ahora mismo, ninguna)
const SOON = {};

function showScreen(id) {
  document.querySelectorAll(".screen").forEach(function (s) {
    s.classList.remove("active");
  });
  $(id).classList.add("active");
  window.scrollTo(0, 0);
}

function go(target) {
  stopGame();

  if (target === "home") {
    showScreen("screen-home");
    renderHome();
  } else if (target === "continents") {
    openContinents();
  } else if (target === "learn") {
    openLearn();
  } else if (target === "play") {
    startGame("guess-flag");
  } else if (MODE_NAMES[target]) {
    startGame(target);
  } else {
    const info = SOON[target];
    $("soon-icon").textContent = info.icon;
    $("soon-title").textContent = info.title;
    $("soon-phase").textContent = info.phase;
    showScreen("screen-soon");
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
  if (!game) return;
  const left = Math.max(0, game.endTime - Date.now());
  const seconds = Math.ceil(left / 1000);
  $("game-count").textContent = "⏱ " + seconds + " s";
  $("game-count").classList.toggle("danger", seconds <= 10);
  $("game-bar").style.width = (left / (TIME_ATTACK_SECONDS * 1000)) * 100 + "%";
  if (left <= 0) {
    clearTimeout(nextTimer);
    clearInterval(clockTimer);
    showResult();
  }
}

// Elige 3 respuestas incorrectas, mejor del mismo continente para que sea más difícil
function pickWrongAnswers(answer) {
  const others = shuffle(game.pool.filter(function (c) { return c.code !== answer.code; }));
  const sameContinent = others.filter(function (c) { return c.continent === answer.continent; });
  const rest = others.filter(function (c) { return c.continent !== answer.continent; });
  return sameContinent.concat(rest).slice(0, 3);
}

function showQuestion() {
  // En contrarreloj, cuando se acaban los países se vuelven a barajar
  if (game.timed && game.index >= game.questions.length) {
    const last = game.questions[game.questions.length - 1];
    let again = shuffle(game.pool);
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
    const name = document.createElement("strong");
    name.textContent = answer.name + "?";
    question.appendChild(name);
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
      answerQuestion(btn, country.code === answer.code, answer.code);
    });
    list.appendChild(btn);
  });
}

function answerQuestion(button, isCorrect, correctCode) {
  const list = $("game-options");
  if (!game || list.classList.contains("locked")) return;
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

  // Marca la respuesta correcta y atenúa el resto
  list.querySelectorAll(".option").forEach(function (b) {
    if (b.dataset.code === correctCode) b.classList.add("correct");
    else if (b !== button) b.classList.add("dim");
  });

  $("game-score").textContent = game.score;
  updateStreak();

  nextTimer = setTimeout(function () {
    if (!game) return;
    game.index++;
    if (game.timed || game.index < game.questions.length) showQuestion();
    else showResult();
  }, game.timed ? TIME_ATTACK_DELAY : NEXT_DELAY);
}

function updateStreak() {
  const el = $("game-streak");
  el.textContent = "🔥 " + game.streak;
  el.classList.toggle("hot", game.streak >= 3);
}

function showResult() {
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

  showScreen("screen-result");
}

// ---------- Elegir continente ----------

let continentsReady = false;

function openContinents() {
  if (!continentsReady) {
    const list = $("continent-list");
    Object.keys(CONTINENT_STYLE).forEach(function (name, i) {
      const style = CONTINENT_STYLE[name];
      const count = COUNTRIES.filter(function (c) { return c.continent === name; }).length;
      const btn = document.createElement("button");
      btn.className = "continent";
      btn.style.setProperty("--c1", style.c1);
      btn.style.setProperty("--c2", style.c2);
      btn.style.animationDelay = (i * 0.05) + "s";

      const icon = document.createElement("span");
      icon.className = "continent-icon";
      icon.textContent = style.icon;
      const text = document.createElement("span");
      text.className = "continent-text";
      const title = document.createElement("strong");
      title.textContent = name;
      const small = document.createElement("small");
      small.textContent = count + " países";
      text.appendChild(title);
      text.appendChild(small);
      const chev = document.createElement("span");
      chev.className = "chev";
      chev.style.color = "#fff";
      chev.textContent = "›";

      btn.appendChild(icon);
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
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Crea las tarjetas de todos los países (solo la primera vez)
function buildLearn() {
  const chips = $("learn-chips");
  CONTINENTS.forEach(function (name) {
    const chip = document.createElement("button");
    chip.className = "chip" + (name === learnContinent ? " active" : "");
    chip.textContent = name;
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
    const card = document.createElement("button");
    card.className = "country-card";
    card.dataset.continent = country.continent;
    card.dataset.search = normalize(country.name);
    const img = flagImage(country);
    img.loading = "lazy";
    const name = document.createElement("strong");
    name.textContent = country.name;
    const continent = document.createElement("small");
    continent.textContent = country.continent;
    card.appendChild(img);
    card.appendChild(name);
    card.appendChild(continent);
    card.addEventListener("click", function () {
      openSheet(country);
    });
    grid.appendChild(card);
  });

  $("learn-search").addEventListener("input", filterLearn);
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

function openLearn() {
  if (!learnReady) buildLearn();
  showScreen("screen-learn");
  filterLearn();
}

// Ficha con la bandera en grande
function openSheet(country) {
  const box = $("sheet-flag");
  box.innerHTML = "";
  box.appendChild(flagImage(country));
  $("sheet-name").textContent = country.name;
  $("sheet-continent").textContent = country.continent;
  $("flag-sheet").hidden = false;
}

function closeSheet() {
  $("flag-sheet").hidden = true;
}

// ---------- Botones ----------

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
