// ===== FlagMaster · lógica del juego (Fase 3) =====
// Fase 3 (parte 1): modo "Adivina la bandera" jugable.
// Los demás modos se programarán en las siguientes partes de la Fase 3.
// Los récords y estadísticas se guardarán a partir de la Fase 5.

const STORAGE_KEY = "flagmaster-progress";
const QUESTIONS_PER_GAME = 10;
const POINTS_CORRECT = 10;   // puntos por acierto
const POINTS_STREAK = 5;     // bonus por acierto a partir de 3 seguidos
const NEXT_DELAY = 1200;     // milisegundos antes de pasar a la siguiente pregunta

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

const TOTAL_COUNTRIES = 195; // Se ajustará en la Fase 4 con la lista real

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

// Pantallas que todavía no están programadas
const SOON = {
  "guess-country": { icon: "🌍", title: "Adivina el país",  phase: "Fase 3" },
  "time-attack":   { icon: "⏱️", title: "Contrarreloj",     phase: "Fase 3" },
  "continents":    { icon: "🗺️", title: "Continentes",      phase: "Fase 3" },
  "world":         { icon: "🏆", title: "Desafío mundial",  phase: "Fase 3" },
  "learn":         { icon: "📚", title: "Modo aprendizaje", phase: "Fase 4" }
};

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
  } else if (target === "play" || target === "guess-flag") {
    startGame("guess-flag");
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
let nextTimer = null;

function startGame(mode) {
  const count = Math.min(QUESTIONS_PER_GAME, COUNTRIES.length);
  lastMode = mode;
  game = {
    mode: mode,
    questions: shuffle(COUNTRIES).slice(0, count),
    index: 0,
    score: 0,
    correct: 0,
    wrong: 0,
    streak: 0,
    bestStreak: 0
  };
  showScreen("screen-game");
  showQuestion();
}

function stopGame() {
  clearTimeout(nextTimer);
  game = null;
}

// Elige 3 respuestas incorrectas, mejor del mismo continente para que sea más difícil
function pickWrongAnswers(answer) {
  const others = shuffle(COUNTRIES.filter(function (c) { return c.code !== answer.code; }));
  const sameContinent = others.filter(function (c) { return c.continent === answer.continent; });
  const rest = others.filter(function (c) { return c.continent !== answer.continent; });
  return sameContinent.concat(rest).slice(0, 3);
}

function showQuestion() {
  const answer = game.questions[game.index];
  const options = shuffle([answer].concat(pickWrongAnswers(answer)));
  const total = game.questions.length;

  // Barra y contador
  $("game-count").textContent = (game.index + 1) + "/" + total;
  $("game-bar").style.width = (game.index / total) * 100 + "%";
  $("game-score").textContent = game.score;
  updateStreak();

  // Bandera (se vuelve a crear para repetir la animación)
  const oldBox = $("game-flag");
  const box = oldBox.cloneNode(false);
  box.appendChild(flagImage(answer));
  oldBox.replaceWith(box);

  // Respuestas
  const list = $("game-options");
  list.innerHTML = "";
  list.classList.remove("locked");
  options.forEach(function (country) {
    const btn = document.createElement("button");
    btn.className = "option";
    btn.textContent = country.name;
    btn.dataset.code = country.code;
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
    game.index++;
    if (game.index < game.questions.length) showQuestion();
    else showResult();
  }, NEXT_DELAY);
}

function updateStreak() {
  const el = $("game-streak");
  el.textContent = "🔥 " + game.streak;
  el.classList.toggle("hot", game.streak >= 3);
}

function showResult() {
  const total = game.questions.length;
  const ratio = game.correct / total;

  let emoji = "💪", title = "¡Sigue practicando!";
  if (ratio === 1) { emoji = "🏆"; title = "¡Perfecto!"; }
  else if (ratio >= 0.7) { emoji = "🎉"; title = "¡Muy bien!"; }
  else if (ratio >= 0.4) { emoji = "👍"; title = "¡Buen trabajo!"; }

  $("result-emoji").textContent = emoji;
  $("result-title").textContent = title;
  $("result-sub").textContent = "Adivina la bandera · " + game.correct + " de " + total;
  $("result-score").textContent = game.score;
  $("result-correct").textContent = game.correct;
  $("result-wrong").textContent = game.wrong;
  $("result-streak").textContent = game.bestStreak;

  showScreen("screen-result");
}

// ---------- Botones ----------

document.addEventListener("click", function (event) {
  const button = event.target.closest("[data-go]");
  if (button) go(button.dataset.go);
});

$("btn-quit").addEventListener("click", function () {
  go("home");
});

$("btn-again").addEventListener("click", function () {
  stopGame();
  startGame(lastMode);
});

renderHome();
