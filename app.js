// ===== FlagMaster · lógica de la interfaz (Fase 2) =====
// En esta fase solo hay navegación entre pantallas y lectura del progreso guardado.
// Los modos de juego se programan en la Fase 3.

const STORAGE_KEY = "flagmaster-progress";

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

// Lee el progreso guardado en el iPhone (o el inicial si no hay nada)
function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Object.assign({}, DEFAULT_PROGRESS, saved || {});
  } catch (e) {
    return Object.assign({}, DEFAULT_PROGRESS);
  }
}

// XP necesaria para pasar del nivel actual al siguiente
function xpForNextLevel(level) {
  return 100 * level;
}

// Pinta el progreso y las estadísticas en la pantalla principal
function renderHome() {
  const p = loadProgress();
  const needed = xpForNextLevel(p.level);
  const known = Math.round((p.knownCountries.length / TOTAL_COUNTRIES) * 100);

  document.getElementById("level-badge").textContent = "Nivel " + p.level;
  document.getElementById("xp-text").textContent = p.xp + " / " + needed + " XP";
  document.getElementById("known-text").textContent = known + " %";
  document.getElementById("stat-correct").textContent = p.correct;
  document.getElementById("stat-wrong").textContent = p.wrong;
  document.getElementById("stat-streak").textContent = p.bestStreak;
  document.getElementById("stat-best").textContent = p.bestScore;

  // Pequeño retraso para que se vea la animación de las barras
  setTimeout(function () {
    document.getElementById("xp-bar").style.width = Math.min(100, (p.xp / needed) * 100) + "%";
    document.getElementById("known-bar").style.width = known + "%";
  }, 150);
}

// Información de cada pantalla provisional
const SCREENS = {
  "play":          { icon: "▶️", title: "Jugar",              phase: "Fase 3" },
  "guess-flag":    { icon: "🏳️", title: "Adivina la bandera", phase: "Fase 3" },
  "guess-country": { icon: "🌍", title: "Adivina el país",    phase: "Fase 3" },
  "time-attack":   { icon: "⏱️", title: "Contrarreloj",       phase: "Fase 3" },
  "continents":    { icon: "🗺️", title: "Continentes",        phase: "Fase 3" },
  "world":         { icon: "🏆", title: "Desafío mundial",    phase: "Fase 3" },
  "learn":         { icon: "📚", title: "Modo aprendizaje",   phase: "Fase 4" }
};

// Cambia de pantalla
function go(target) {
  document.querySelectorAll(".screen").forEach(function (s) {
    s.classList.remove("active");
  });

  if (target === "home") {
    document.getElementById("screen-home").classList.add("active");
    renderHome();
  } else {
    const info = SCREENS[target];
    document.getElementById("soon-icon").textContent = info.icon;
    document.getElementById("soon-title").textContent = info.title;
    document.getElementById("soon-phase").textContent = info.phase;
    document.getElementById("screen-soon").classList.add("active");
  }
  window.scrollTo(0, 0);
}

// Conecta todos los botones que tienen data-go="..."
document.addEventListener("click", function (event) {
  const button = event.target.closest("[data-go]");
  if (button) go(button.dataset.go);
});

renderHome();
