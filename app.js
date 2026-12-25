const TMDB_API_KEY = "a7bd9f5be44e1af949861d31deb3681a";
const STORAGE_KEY = "cineroulette_watched_ids";

let allMovies = [];
let currentMovie = null;

// Recupera gli ID già visti dal localStorage del browser
function getWatchedIds() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? JSON.parse(saved) : [];
}

// Salva un nuovo ID tra i già visti
function addWatchedId(id) {
  const ids = getWatchedIds();
  if (!ids.includes(id)) {
    ids.push(id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  }
  updateWatchedCount();
}

// Rimuove un ID dai già visti
function removeWatchedId(id) {
  const ids = getWatchedIds().filter((item) => item !== id);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  updateWatchedCount();
  renderWatchedList();
}

function updateWatchedCount() {
  document.getElementById("watched-count").textContent = getWatchedIds().length;
}

// Chiama TMDB per locandina, anno e disponibilità su Amazon Prime in Italia
async function fetchMovieDetails(tmdbId) {
  try {
    const [infoRes, providersRes] = await Promise.all([
      fetch(`https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${TMDB_API_KEY}&language=it-IT`),
      fetch(`https://api.themoviedb.org/3/movie/${tmdbId}/watch/providers?api_key=${TMDB_API_KEY}`)
    ]);

    const info = await infoRes.json();
    const providers = await providersRes.json();

    const posterUrl = info.poster_path
      ? `https://image.tmdb.org/t/p/w500${info.poster_path}`
      : null;

    const year = info.release_date ? info.release_date.slice(0, 4) : "";

    // Controlla se è incluso in abbonamento (flatrate) su Amazon Prime Video in Italia
    const flatrateIT = providers.results?.IT?.flatrate || [];
    const onPrime = flatrateIT.some(
      (p) => p.provider_id === 119 || p.provider_name.toLowerCase().includes("prime video")
    );

    return {
      title: info.title || null,
      year,
      posterUrl,
      onPrime
    };
  } catch (err) {
    console.error("Errore chiamata TMDB:", err);
    return { title: null, year: "", posterUrl: null, onPrime: null };
  }
}

// Sceglie un film casuale tra quelli non ancora visti
// Crea l'HTML del riquadro saga (solo se il film fa parte di una saga con almeno 1 film)
function buildSagaHtml(movie, watchedIds) {
  if (!movie.saga) return "";

  const sagaMovies = allMovies
    .filter((m) => m.saga === movie.saga)
    .sort((a, b) => (a.sagaOrder || 0) - (b.sagaOrder || 0));

  // Se c'è solo quel film della saga, mostra solo il badge del capitolo
  const positionText = movie.sagaOrder
    ? `Parte ${movie.sagaOrder} di ${sagaMovies.length}`
    : `${sagaMovies.length} film`;

  const itemsHtml = sagaMovies
    .map((m) => {
      const isCurrent = m.tmdbId === movie.tmdbId;
      const isWatched = watchedIds.includes(m.tmdbId);
      const orderLabel = m.sagaOrder ? `#${m.sagaOrder} ` : "";
      const statusLabel = isCurrent
        ? "In visione"
        : isWatched
        ? "✓ Già visto"
        : "Apri →";

      return `
        <button class="saga-item ${isCurrent ? "current" : ""}" data-id="${m.tmdbId}" ${isCurrent ? "disabled" : ""}>
          <span>${orderLabel}${m.title}</span>
          <span class="saga-item-meta">${statusLabel}</span>
        </button>
      `;
    })
    .join("");

  return `
    <div class="saga-box">
      <div class="saga-title">
        <span>Saga: ${movie.saga}</span>
        <span>${positionText}</span>
      </div>
      <div class="saga-list">
        ${itemsHtml}
      </div>
    </div>
  `;
}

// Mostra la scheda di un film specifico (sia scelto a caso, sia cliccato dalla saga)
async function showMovie(chosen) {
  currentMovie = chosen;
  const container = document.getElementById("movie-container");
  const watchedIds = getWatchedIds();

  container.innerHTML = `<div class="empty-state">Controllo disponibilità su Amazon Prime...</div>`;

  const details = await fetchMovieDetails(chosen.tmdbId);
  const displayTitle = details.title || chosen.title;

  let primeBadgeHtml = `<span class="prime-badge prime-no">Stato Prime non disponibile</span>`;
  if (details.onPrime === true) {
    primeBadgeHtml = `<span class="prime-badge prime-yes">✓ Incluso in Amazon Prime Video</span>`;
  } else if (details.onPrime === false) {
    primeBadgeHtml = `<span class="prime-badge prime-no">✕ Non incluso in Prime Video (IT)</span>`;
  }

  const sagaHtml = buildSagaHtml(chosen, watchedIds);
  const isAlreadyWatched = watchedIds.includes(chosen.tmdbId);

  container.innerHTML = `
    <div class="movie-card">
      <div class="poster-wrapper">
        ${details.posterUrl ? `<img src="${details.posterUrl}" alt="${displayTitle}">` : "Locandina non disponibile"}
      </div>
      <div class="movie-info">
        <div>
          <div class="movie-header">
            <h2>${displayTitle}</h2>
            <div class="meta">
              ${details.year ? `<span>${details.year}</span>` : ""}
              <span class="rating">★ ${chosen.rating}</span>
            </div>
          </div>
          ${primeBadgeHtml}
          <div class="review-box">
            <strong>La mia recensione:</strong><br>
            ${chosen.review}
          </div>
          ${sagaHtml}
        </div>
        <div class="actions">
          <button id="btn-seen" class="btn btn-seen">${isAlreadyWatched ? "Già in lista ✓" : "Già visto"}</button>
          <button id="btn-next" class="btn btn-next">Proponi un altro</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById("btn-seen").addEventListener("click", () => {
    addWatchedId(chosen.tmdbId);
    pickRandomMovie();
  });

  document.getElementById("btn-next").addEventListener("click", () => {
    pickRandomMovie();
  });

  // Collega il clic su ogni altro film della saga
  container.querySelectorAll(".saga-item:not(.current)").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetId = Number(btn.dataset.id);
      const targetMovie = allMovies.find((m) => m.tmdbId === targetId);
      if (targetMovie) showMovie(targetMovie);
    });
  });
}

// Sceglie un film casuale tra quelli non ancora visti
function pickRandomMovie() {
  const watchedIds = getWatchedIds();
  const available = allMovies.filter((m) => !watchedIds.includes(m.tmdbId));
  const container = document.getElementById("movie-container");

  if (available.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <h2>Hai visto tutti i film della lista!</h2>
        <p style="margin-top: 8px;">Vai nella scheda "Già visti" per rimuoverne qualcuno e rivederlo.</p>
      </div>
    `;
    return;
  }

  let pool = available;
  if (available.length > 1 && currentMovie) {
    pool = available.filter((m) => m.tmdbId !== currentMovie.tmdbId);
  }

  const chosen = pool[Math.floor(Math.random() * pool.length)];
  showMovie(chosen);
}
// Disegna la lista dei film già visti
function renderWatchedList() {
  const watchedIds = getWatchedIds();
  const container = document.getElementById("watched-container");
  const watchedMovies = allMovies.filter((m) => watchedIds.includes(m.tmdbId));

  if (watchedMovies.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <p>Non hai ancora segnato nessun film come già visto.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = watchedMovies
    .map(
      (m) => `
      <div class="watched-item">
        <div>
          <h3>${m.title}</h3>
          <p>Voto: ${m.rating} — ${m.review}</p>
        </div>
        <button class="btn-remove" data-id="${m.tmdbId}">Rimuovi</button>
      </div>
    `
    )
    .join("");

  container.querySelectorAll(".btn-remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      removeWatchedId(Number(btn.dataset.id));
    });
  });
}

// Gestione cambio schede (Tabs)
const tabSuggest = document.getElementById("tab-suggest");
const tabWatched = document.getElementById("tab-watched");
const viewSuggest = document.getElementById("view-suggest");
const viewWatched = document.getElementById("view-watched");

tabSuggest.addEventListener("click", () => {
  tabSuggest.classList.add("active");
  tabWatched.classList.remove("active");
  viewSuggest.classList.remove("hidden");
  viewWatched.classList.add("hidden");
});

tabWatched.addEventListener("click", () => {
  tabWatched.classList.add("active");
  tabSuggest.classList.remove("active");
  viewWatched.classList.remove("hidden");
  viewSuggest.classList.add("hidden");
  renderWatchedList();
});

// Avvio dell'app
async function init() {
  updateWatchedCount();
  try {
    const res = await fetch("movies.json?v=" + Date.now());
    allMovies = await res.json();
    pickRandomMovie();
  } catch (err) {
    document.getElementById("movie-container").innerHTML = `
      <div class="empty-state">
        <p>Errore nel caricamento di <code>movies.json</code>. Assicurati di aprire l'app tramite un server locale (es. <code>python -m http.server</code>).</p>
      </div>
    `;
  }
}

init();
