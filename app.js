(() => {
  'use strict';

  const STORAGE_KEY = 'flip7-scorekeeper-v1';
  const TARGET_DEFAULT = 200;
  const FLIP7_BONUS = 15;
  const MAX_PLAYERS = 18;
  const ROSTER_MAX = 40;
  const ARCHIVE_MAX = 100;

  const app = document.getElementById('app');
  const gameInfo = document.getElementById('game-info');

  let state = loadState();
  let winShown = null;
  let deferredInstall = null;

  /* ---------- install prompt ---------- */

  function updateInstallButton() {
    const btn = document.getElementById('install-btn');
    if (btn) btn.hidden = !deferredInstall;
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstall = e;
    updateInstallButton();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstall = null;
    updateInstallButton();
  });

  /* ---------- state ---------- */

  function initialState() {
    return {
      phase: 'setup',
      players: [],
      target: TARGET_DEFAULT,
      rounds: [],
      pending: {},
      gameId: null,
      roster: [],
      archive: [],
    };
  }

  function normalizeName(name) {
    return String(name).trim().toLowerCase();
  }

  function cleanRoster(list) {
    const out = [];
    const seen = new Set();
    if (!Array.isArray(list)) return out;
    for (const item of list) {
      if (typeof item !== 'string') continue;
      const name = item.trim().slice(0, 24);
      const key = normalizeName(name);
      if (!name || seen.has(key)) continue;
      seen.add(key);
      out.push(name);
      if (out.length >= ROSTER_MAX) break;
    }
    return out;
  }

  function cleanArchive(list) {
    if (!Array.isArray(list)) return [];
    return list
      .filter((g) => g && typeof g.id === 'string' && Array.isArray(g.players) && Array.isArray(g.rounds))
      .map((g) => ({
        id: g.id,
        date: typeof g.date === 'string' ? g.date : new Date().toISOString(),
        target: Math.floor(Number(g.target)) >= 10 ? Math.floor(Number(g.target)) : TARGET_DEFAULT,
        players: g.players.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string'),
        rounds: g.rounds.filter((r) => r && typeof r === 'object'),
        over: !!g.over,
      }));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return initialState();
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object' || !Array.isArray(data.players)) return initialState();
      const target = Math.floor(Number(data.target));
      return {
        phase: data.phase === 'play' ? 'play' : 'setup',
        players: data.players.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string'),
        target: target >= 10 ? target : TARGET_DEFAULT,
        rounds: Array.isArray(data.rounds) ? data.rounds : [],
        pending: data.pending && typeof data.pending === 'object' ? data.pending : {},
        gameId: typeof data.gameId === 'string' ? data.gameId : (data.phase === 'play' ? uid() : null),
        roster: cleanRoster(data.roster),
        archive: cleanArchive(data.archive),
      };
    } catch (_) {
      return initialState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      /* storage unavailable: the game still works in memory */
    }
  }

  function uid() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function ensurePending() {
    for (const p of state.players) {
      const cur = state.pending[p.id];
      if (!cur || typeof cur !== 'object') {
        state.pending[p.id] = { points: '', flip7: false };
      } else {
        cur.points = typeof cur.points === 'string' ? cur.points : String(cur.points == null ? '' : cur.points);
        cur.flip7 = !!cur.flip7;
      }
    }
  }

  function pendingScore(pend) {
    const pts = Math.max(0, Math.floor(Number(pend && pend.points) || 0));
    return pts + (pend && pend.flip7 ? FLIP7_BONUS : 0);
  }

  function roundScore(entry) {
    if (!entry) return 0;
    const pts = Math.max(0, Math.floor(Number(entry.points) || 0));
    return pts + (entry.flip7 ? FLIP7_BONUS : 0);
  }

  function totalFor(id) {
    let total = 0;
    for (const round of state.rounds) total += roundScore(round[id]);
    return total;
  }

  function isGameOver() {
    return state.players.some((p) => totalFor(p.id) >= state.target);
  }

  function esc(value) {
    return String(value).replace(/[&<>"']/g, (c) => (
      { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
  }

  /* ---------- memorized players ---------- */

  function addToRoster(name) {
    const clean = String(name).trim().slice(0, 24);
    if (!clean) return;
    const key = normalizeName(clean);
    state.roster = [clean, ...state.roster.filter((n) => normalizeName(n) !== key)].slice(0, ROSTER_MAX);
  }

  function forgetFromRoster(name) {
    const key = normalizeName(name);
    state.roster = state.roster.filter((n) => normalizeName(n) !== key);
  }

  function rememberCurrentPlayers() {
    for (let i = state.players.length - 1; i >= 0; i--) addToRoster(state.players[i].name);
  }

  function addKnownPlayer(name) {
    const clean = String(name).trim().slice(0, 24);
    if (!clean || state.players.length >= MAX_PLAYERS) return;
    if (state.players.some((p) => normalizeName(p.name) === normalizeName(clean))) return;
    state.players.push({ id: uid(), name: clean });
    saveState();
    renderSetupList();
    renderRoster();
  }

  /* ---------- saved games ---------- */

  function archiveCurrent(over) {
    if (!state.players.length || !state.rounds.length) return;
    if (!state.gameId) state.gameId = uid();
    const entry = {
      id: state.gameId,
      date: new Date().toISOString(),
      target: state.target,
      players: state.players.map((p) => ({ id: p.id, name: p.name })),
      rounds: JSON.parse(JSON.stringify(state.rounds)),
      over: !!over,
    };
    const idx = state.archive.findIndex((g) => g.id === state.gameId);
    if (idx >= 0) state.archive[idx] = entry;
    else state.archive.unshift(entry);
    if (state.archive.length > ARCHIVE_MAX) state.archive.length = ARCHIVE_MAX;
  }

  function dropCurrentArchive() {
    if (!state.gameId) return;
    state.archive = state.archive.filter((g) => g.id !== state.gameId);
  }

  /* ---------- setup screen ---------- */

  function renderSetupList() {
    const list = document.getElementById('setup-list');
    const startBtn = document.getElementById('start-btn');
    if (!list || !startBtn) return;

    if (!state.players.length) {
      list.innerHTML = '<li class="empty">Aucun joueur pour le moment.</li>';
    } else {
      list.innerHTML = state.players.map((p) => `
        <li class="setup-item">
          <span class="setup-name">${esc(p.name)}</span>
          <button type="button" class="icon-btn remove-player" data-id="${p.id}" aria-label="Retirer ${esc(p.name)}">✕</button>
        </li>`).join('');
    }

    const count = state.players.length;
    startBtn.disabled = count === 0;
    startBtn.textContent = count
      ? `Commencer la partie (${count} joueur${count > 1 ? 's' : ''})`
      : 'Commencer la partie';
  }

  function renderRoster() {
    const box = document.getElementById('roster-box');
    const list = document.getElementById('roster-list');
    if (!box || !list) return;
    if (!state.roster.length) {
      box.hidden = true;
      list.innerHTML = '';
      return;
    }
    box.hidden = false;
    const inGame = new Set(state.players.map((p) => normalizeName(p.name)));
    list.innerHTML = state.roster.map((name) => {
      const active = inGame.has(normalizeName(name));
      return `
        <span class="roster-chip${active ? ' in' : ''}">
          <button type="button" class="roster-add" data-name="${esc(name)}"${active ? ' disabled' : ''}>${active ? '✓ ' : '+ '}${esc(name)}</button>
          <button type="button" class="roster-forget" data-name="${esc(name)}" title="Oublier ce joueur" aria-label="Oublier ${esc(name)}">✕</button>
        </span>`;
    }).join('');
  }

  function formatDate(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const day = d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    return `${day} à ${time}`;
  }

  function archiveTotals(game) {
    const totals = {};
    for (const p of game.players) {
      let t = 0;
      for (const round of game.rounds) t += roundScore(round[p.id]);
      totals[p.id] = t;
    }
    return totals;
  }

  function renderArchive() {
    const box = document.getElementById('archive-box');
    if (!box) return;
    if (!state.archive.length) {
      box.innerHTML = '';
      return;
    }

    const items = state.archive.map((game) => {
      const totals = archiveTotals(game);
      const top = game.players.length ? Math.max(0, ...game.players.map((p) => totals[p.id])) : 0;
      const winners = game.over ? game.players.filter((p) => totals[p.id] === top) : [];
      const titleHtml = game.over
        ? `🏆 ${winners.map((p) => esc(p.name)).join(' et ')} — ${top} pts`
        : 'Partie interrompue';
      const head = game.players.map((p) => `<th>${esc(p.name)}</th>`).join('');
      const rows = game.rounds.map((round, i) => {
        const cells = game.players.map((p) => `<td>${roundScore(round[p.id])}</td>`).join('');
        return `<tr><th scope="row">${i + 1}</th>${cells}</tr>`;
      }).join('');
      const totalCells = game.players.map((p) => `<td>${totals[p.id]}</td>`).join('');
      const meta = [
        formatDate(game.date),
        `${game.players.length} joueur${game.players.length > 1 ? 's' : ''}`,
        `cible ${game.target}`,
        `${game.rounds.length} manche${game.rounds.length > 1 ? 's' : ''}`,
      ].join(' · ');
      return `
        <details class="game-record">
          <summary>
            <span class="rec-title">${titleHtml}</span>
            <span class="rec-meta">${esc(meta)}</span>
          </summary>
          <div class="rec-body">
            <div class="table-wrap history">
              <table>
                <thead><tr><th>Manche</th>${head}</tr></thead>
                <tbody>${rows}<tr class="rec-total"><th scope="row">Total</th>${totalCells}</tr></tbody>
              </table>
            </div>
            <button type="button" class="btn btn-ghost delete-game" data-id="${esc(game.id)}">Supprimer cette partie</button>
          </div>
        </details>`;
    }).join('');

    box.innerHTML = `
      <h2>Parties enregistrées</h2>
      <p class="muted small">Toutes les parties sont gardées dans ce navigateur.</p>
      <div class="records">${items}</div>`;
  }

  function renderSetup() {
    gameInfo.hidden = true;
    app.innerHTML = `
      <section class="setup">
        <h1>Préparer la partie</h1>
        <p class="muted">Ajoute les joueurs (1 à ${MAX_PLAYERS}). À chaque manche, tu saisis les points de chacun.</p>
        <form id="add-form" class="add-form" autocomplete="off">
          <input id="player-name" type="text" maxlength="24" placeholder="Nom du joueur" aria-label="Nom du joueur">
          <button type="submit" class="btn btn-primary">Ajouter</button>
        </form>
        <ul id="setup-list" class="setup-list"></ul>
        <div id="roster-box" class="roster-box" hidden>
          <h2>Joueurs mémorisés</h2>
          <p class="roster-hint">Clique sur un nom pour l'ajouter à la partie.</p>
          <div id="roster-list" class="roster-list"></div>
        </div>
        <div class="setup-foot">
          <label class="target-field">Score cible
            <input id="target" type="number" min="10" step="10" value="${state.target}">
          </label>
          <button id="start-btn" class="btn btn-go" disabled>Commencer la partie</button>
        </div>
        <p class="hint">1 bust = 0 point. Un Flip 7 (7 cartes différentes) donne +15 points. Le premier joueur à atteindre le score cible gagne.</p>
        <button id="install-btn" type="button" class="btn btn-install" hidden>Installer l'application</button>
      </section>
      <section id="archive-box" class="archive"></section>`;

    const form = document.getElementById('add-form');
    const nameInput = document.getElementById('player-name');
    const targetInput = document.getElementById('target');
    const list = document.getElementById('setup-list');
    const installBtn = document.getElementById('install-btn');

    updateInstallButton();
    installBtn.addEventListener('click', async () => {
      if (!deferredInstall) return;
      const promptEvent = deferredInstall;
      deferredInstall = null;
      installBtn.hidden = true;
      promptEvent.prompt();
      try {
        await promptEvent.userChoice;
      } catch (_) { /* ignored */ }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = nameInput.value.trim();
      if (!name || state.players.length >= MAX_PLAYERS) {
        nameInput.focus();
        return;
      }
      state.players.push({ id: uid(), name });
      addToRoster(name);
      saveState();
      nameInput.value = '';
      nameInput.focus();
      renderSetupList();
      renderRoster();
    });

    list.addEventListener('click', (e) => {
      const btn = e.target.closest('.remove-player');
      if (!btn) return;
      state.players = state.players.filter((p) => p.id !== btn.dataset.id);
      saveState();
      renderSetupList();
      renderRoster();
    });

    document.getElementById('roster-list').addEventListener('click', (e) => {
      const forget = e.target.closest('.roster-forget');
      if (forget) {
        forgetFromRoster(forget.dataset.name);
        saveState();
        renderRoster();
        return;
      }
      const add = e.target.closest('.roster-add');
      if (!add || add.disabled) return;
      addKnownPlayer(add.dataset.name);
    });

    document.getElementById('archive-box').addEventListener('click', (e) => {
      const btn = e.target.closest('.delete-game');
      if (!btn) return;
      if (!window.confirm('Supprimer cette partie enregistrée ?')) return;
      state.archive = state.archive.filter((g) => g.id !== btn.dataset.id);
      saveState();
      renderArchive();
    });

    targetInput.addEventListener('input', () => {
      const v = Math.floor(Number(targetInput.value));
      if (Number.isFinite(v) && v >= 10) {
        state.target = v;
        saveState();
      }
    });
    targetInput.addEventListener('blur', () => {
      const v = Math.floor(Number(targetInput.value));
      if (!Number.isFinite(v) || v < 10) {
        state.target = TARGET_DEFAULT;
        targetInput.value = TARGET_DEFAULT;
        saveState();
      }
    });

    document.getElementById('start-btn').addEventListener('click', () => {
      if (!state.players.length) return;
      const v = Math.floor(Number(targetInput.value));
      state.target = Number.isFinite(v) && v >= 10 ? v : TARGET_DEFAULT;
      state.phase = 'play';
      state.rounds = [];
      state.pending = {};
      state.gameId = uid();
      winShown = null;
      rememberCurrentPlayers();
      ensurePending();
      saveState();
      render();
    });

    renderSetupList();
    renderRoster();
    renderArchive();
  }

  /* ---------- victory animation ---------- */

  function launchConfetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = document.createElement('div');
    layer.className = 'confetti-layer';
    layer.setAttribute('aria-hidden', 'true');
    const colors = ['#ffc247', '#ff5d5d', '#35d0c0', '#7c4dff', '#ff8ad8', '#7bd88f', '#ffffff'];
    for (let i = 0; i < 90; i++) {
      const piece = document.createElement('i');
      piece.className = 'confetti' + (i % 3 === 0 ? ' round' : '');
      piece.style.left = (Math.random() * 100).toFixed(1) + '%';
      piece.style.background = colors[i % colors.length];
      piece.style.setProperty('--dx', (Math.random() * 200 - 100).toFixed(0) + 'px');
      piece.style.setProperty('--rot', (360 + Math.random() * 1080).toFixed(0) + 'deg');
      piece.style.animationDuration = (2.4 + Math.random() * 1.8).toFixed(2) + 's';
      piece.style.animationDelay = (Math.random() * 0.5).toFixed(2) + 's';
      layer.appendChild(piece);
    }
    document.body.appendChild(layer);
    window.setTimeout(() => layer.remove(), 5200);
  }

  /* ---------- game screen ---------- */

  function renderHistory() {
    if (!state.rounds.length) return '';
    const head = state.players.map((p) => `<th>${esc(p.name)}</th>`).join('');
    const rows = state.rounds.map((round, i) => {
      const cells = state.players.map((p) => {
        const entry = round[p.id];
        const pts = entry ? Math.max(0, Math.floor(Number(entry.points) || 0)) : 0;
        if (entry && entry.flip7) {
          return `<td><span class="f7">${pts}<em>+${FLIP7_BONUS}</em></span></td>`;
        }
        return pts === 0 ? '<td><span class="zero">0</span></td>' : `<td>${pts}</td>`;
      }).join('');
      return `<tr><th scope="row">${i + 1}</th>${cells}</tr>`;
    }).join('');

    return `
      <section class="history">
        <h2>Historique des manches</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Manche</th>${head}</tr></thead>
            <tbody>${rows}</tbody>
          </table>
        </div>
      </section>`;
  }

  function renderGame() {
    ensurePending();

    const roundNo = state.rounds.length + 1;
    const over = isGameOver();

    const totals = {};
    for (const p of state.players) totals[p.id] = totalFor(p.id);

    const sorted = [...state.players].sort((a, b) => totals[b.id] - totals[a.id]);
    const rankOf = {};
    sorted.forEach((p, i) => {
      const prev = sorted[i - 1];
      rankOf[p.id] = prev && totals[prev.id] === totals[p.id] ? rankOf[prev.id] : i + 1;
    });

    const maxTotal = sorted.length ? totals[sorted[0].id] : 0;
    const leaders = over ? sorted.filter((p) => totals[p.id] === maxTotal) : [];

    gameInfo.hidden = false;
    gameInfo.innerHTML = `<span class="pill">Manche ${roundNo}</span><span class="pill">Cible ${state.target} pts</span>`;

    let banner;
    if (over) {
      const names = leaders.map((p) => esc(p.name)).join(' et ');
      const verb = leaders.length > 1 ? 'remportent' : 'remporte';
      banner = `<div class="banner winner-banner" role="status">🏆 <strong>${names}</strong> ${verb} la partie avec ${maxTotal} points !</div>`;
    } else {
      banner = `<div class="banner">Manche ${roundNo} — saisis les points de chaque joueur, puis valide.</div>`;
    }

    const cards = state.players.map((p) => {
      const pend = state.pending[p.id];
      const rank = rankOf[p.id];
      const isChampion = over && totals[p.id] === maxTotal;
      const dis = over ? ' disabled' : '';
      return `
        <article class="player-card${isChampion ? ' champion' : ''}" data-id="${p.id}">
          <div class="card-head">
            <span class="rank${rank === 1 ? ' first' : ''}" title="Classement">${rank}</span>
            <span class="p-name">${esc(p.name)}</span>
            <span class="p-total">${totals[p.id]}<small>pts</small></span>
          </div>
          <div class="card-entry">
            <label class="field">
              <span>Points manche ${roundNo}</span>
              <input class="score-input" type="text" inputmode="numeric" maxlength="3" placeholder="0" value="${esc(pend.points)}"${dis}>
            </label>
            <label class="flip7">
              <input class="flip7-input" type="checkbox"${pend.flip7 ? ' checked' : ''}${dis}>
              <span class="flip7-box">Flip 7 <b>+${FLIP7_BONUS}</b></span>
            </label>
          </div>
          <div class="card-foot">Total après cette manche : <b class="preview">${totals[p.id] + pendingScore(pend)}</b></div>
        </article>`;
    }).join('');

    app.innerHTML = `
      <section class="game">
        ${banner}
        <div class="players">${cards}</div>
        <div class="game-actions">
          <button id="validate-btn" class="btn btn-primary"${over ? ' disabled' : ''}>Valider la manche ${roundNo}</button>
          <button id="undo-btn" class="btn btn-ghost"${state.rounds.length ? '' : ' disabled'}>Annuler la dernière manche</button>
        </div>
        ${renderHistory()}
        <div class="game-foot">
          <button id="new-game-btn" class="btn ${over ? 'btn-go' : 'btn-ghost'}">Nouvelle partie (mêmes joueurs)</button>
          <button id="change-players-btn" class="btn btn-ghost">Changer de joueurs</button>
        </div>
      </section>`;

    /* live updates: typed points and Flip 7 toggle */
    app.querySelectorAll('.player-card').forEach((card) => {
      const id = card.dataset.id;
      const pend = state.pending[id];
      const input = card.querySelector('.score-input');
      const check = card.querySelector('.flip7-input');
      const preview = card.querySelector('.preview');
      if (!input || !check || !preview) return;

      const update = () => {
        input.value = input.value.replace(/\D/g, '').slice(0, 3);
        pend.points = input.value;
        pend.flip7 = check.checked;
        preview.textContent = String(totals[id] + pendingScore(pend));
        saveState();
      };
      input.addEventListener('input', update);
      check.addEventListener('change', update);
    });

    document.getElementById('validate-btn').addEventListener('click', () => {
      if (isGameOver()) return;
      ensurePending();
      const round = {};
      for (const p of state.players) {
        const pend = state.pending[p.id];
        round[p.id] = {
          points: Math.max(0, Math.floor(Number(pend.points) || 0)),
          flip7: !!pend.flip7,
        };
      }
      state.rounds.push(round);
      state.pending = {};
      ensurePending();
      if (isGameOver()) archiveCurrent(true);
      saveState();
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    document.getElementById('undo-btn').addEventListener('click', () => {
      if (!state.rounds.length) return;
      state.rounds.pop();
      state.pending = {};
      ensurePending();
      if (isGameOver()) archiveCurrent(true);
      else dropCurrentArchive();
      saveState();
      render();
    });

    document.getElementById('new-game-btn').addEventListener('click', () => {
      if (state.rounds.length && !window.confirm('Effacer les scores et commencer une nouvelle partie ?')) return;
      if (state.rounds.length) archiveCurrent(isGameOver());
      state.rounds = [];
      state.pending = {};
      state.gameId = uid();
      winShown = null;
      rememberCurrentPlayers();
      ensurePending();
      saveState();
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    document.getElementById('change-players-btn').addEventListener('click', () => {
      if (state.rounds.length && !window.confirm('Effacer la partie en cours et changer de joueurs ?')) return;
      if (state.rounds.length) archiveCurrent(isGameOver());
      rememberCurrentPlayers();
      state.phase = 'setup';
      state.rounds = [];
      state.pending = {};
      state.gameId = null;
      winShown = null;
      saveState();
      render();
    });

    /* victory animation: run once per win */
    if (over) {
      const winKey = `${state.gameId || ''}|${state.rounds.length}`;
      if (winShown !== winKey) {
        winShown = winKey;
        launchConfetti();
      }
    } else {
      winShown = null;
    }
  }

  /* ---------- boot ---------- */

  /* Keep games and players saved before these features existed. */
  function backfill() {
    let changed = false;
    if (state.phase === 'play' && state.rounds.length && state.gameId
      && !state.archive.some((g) => g.id === state.gameId)) {
      archiveCurrent(isGameOver());
      changed = true;
    }
    if (state.players.length) {
      const known = new Set(state.roster.map(normalizeName));
      if (state.players.some((p) => !known.has(normalizeName(p.name)))) {
        rememberCurrentPlayers();
        changed = true;
      }
    }
    if (changed) saveState();
  }

  function render() {
    if (state.phase === 'play' && state.players.length) {
      renderGame();
    } else {
      state.phase = 'setup';
      renderSetup();
    }
  }

  backfill();
  render();
})();
