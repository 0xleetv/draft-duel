(() => {
  'use strict';

  const ROLES = ['ENTRY', 'FLEX', 'IGL', 'LURKER', 'ANCHOR'];
  const MAPS = ['ASCENT', 'BIND', 'HAVEN'];
  const DRAFT_SECONDS = 60;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 27;
  const LB_KEY = 'draft_duel_booth_lb_v1';

  const DECK_TEMPLATE = [
    { id: 'kestrel', name: 'KESTREL', role: 'ENTRY',  aim: 95, clutch: 84, macro: 76 },
    { id: 'vex',     name: 'VEX',     role: 'ENTRY',  aim: 91, clutch: 88, macro: 79 },
    { id: 'aero',    name: 'AERO',    role: 'FLEX',   aim: 88, clutch: 86, macro: 89 },
    { id: 'nyx',     name: 'NYX',     role: 'FLEX',   aim: 85, clutch: 90, macro: 84 },
    { id: 'sable',   name: 'SABLE',   role: 'IGL',    aim: 79, clutch: 85, macro: 97 },
    { id: 'zerox',   name: 'ZEROX',   role: 'IGL',    aim: 82, clutch: 83, macro: 94 },
    { id: 'pulse',   name: 'PULSE',   role: 'LURKER', aim: 89, clutch: 93, macro: 82 },
    { id: 'orbit',   name: 'ORBIT',   role: 'LURKER', aim: 86, clutch: 91, macro: 85 },
    { id: 'kai',     name: 'KAI',     role: 'ANCHOR', aim: 84, clutch: 92, macro: 88 },
    { id: 'frost',   name: 'FROST',   role: 'ANCHOR', aim: 87, clutch: 89, macro: 86 },
    { id: 'drift',   name: 'DRIFT',   role: 'FLEX',   aim: 90, clutch: 82, macro: 87 },
    { id: 'echo',    name: 'ECHO',    role: 'ENTRY',  aim: 93, clutch: 85, macro: 78 }
  ];

  const DEFAULT_LB = [
    { tag: 'C9_KAI',   series: '2-0', points: 2740 },
    { tag: 'JET_ACE',  series: '2-0', points: 2610 },
    { tag: 'NOVA9',    series: '2-1', points: 2420 },
    { tag: 'BLITZ',    series: '2-1', points: 2290 },
    { tag: 'SKYLINE',  series: '1-2', points: 1840 }
  ];

  const $ = id => document.getElementById(id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ovr = p => Math.round((p.aim + p.clutch + p.macro) / 3);

  let state = null;
  let timerInterval = null;
  let autoScrollRaf = null;
  let lastFrameTs = 0;

  function loadLeaderboard() {
    try {
      const raw = localStorage.getItem(LB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (_) {}
    return DEFAULT_LB.map(x => ({ ...x }));
  }

  function saveLeaderboard(entries) {
    try { localStorage.setItem(LB_KEY, JSON.stringify(entries.slice(0, 6))); } catch (_) {}
  }

  function freshState() {
    const deck = DECK_TEMPLATE.map(c => ({ ...c, picked: false }));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return {
      phase: 'draft', // draft | series | win
      turn: 'you',    // you | rival
      busy: false,
      draftFinishing: false,
      transitionStarted: false,
      timeLeft: DRAFT_SECONDS,
      deck,
      you: Object.fromEntries(ROLES.map(r => [r, null])),
      rival: Object.fromEntries(ROLES.map(r => [r, null])),
      laneOffset: 0,
      lanePaused: false,
      series: { youWins: 0, rivalWins: 0, points: 0, crowd: 0 },
      playerPosted: false
    };
  }

  function filledCount(roster) {
    return ROLES.filter(r => roster[r] !== null).length;
  }

  function rosterStats(roster) {
    const players = ROLES.map(r => roster[r]).filter(Boolean);
    if (!players.length) return { aim: 0, clutch: 0, macro: 0, power: 0 };
    let aim = 0, clutch = 0, macro = 0, roleMatch = 0;
    for (const r of ROLES) {
      const p = roster[r];
      if (!p) continue;
      aim += p.aim;
      clutch += p.clutch;
      macro += p.macro;
      if (p.role === r) roleMatch += 1;
    }
    const n = players.length;
    const avgAim = Math.round(aim / n);
    const avgClutch = Math.round(clutch / n);
    const avgMacro = Math.round(macro / n);
    const synergyBonus = roleMatch * 2;
    const power = Math.min(99, Math.round((avgAim + avgClutch + avgMacro) / 3 + synergyBonus));
    return { aim: avgAim, clutch: avgClutch, macro: avgMacro, power, roleMatch };
  }

  function pickTargetSlot(roster, card) {
    if (!roster[card.role]) return card.role;
    return ROLES.find(r => !roster[r]) || null;
  }

  function renderSlots(side) {
    const container = $(side === 'you' ? 'you-slots' : 'rival-slots');
    const roster = state[side];
    container.innerHTML = ROLES.map(role => {
      const p = roster[role];
      if (!p) {
        return `<div class="role-slot" data-side="${side}" data-role="${role}">
          <span class="slot-role">${role}</span>
          <span class="slot-empty-dash">OPEN</span>
        </div>`;
      }
      return `<div class="role-slot filled" data-side="${side}" data-role="${role}">
        <div class="slot-player">
          <span class="slot-role">${role}</span>
          <span class="slot-player-name">${p.name}</span>
        </div>
        <span class="slot-ovr">${ovr(p)}</span>
      </div>`;
    }).join('');

    const count = filledCount(roster);
    const stats = rosterStats(roster);
    $(side === 'you' ? 'you-count' : 'rival-count').textContent = `${count} / 5`;
    $(side === 'you' ? 'you-power-val' : 'rival-power-val').textContent = stats.power;
    $(side === 'you' ? 'you-power-fill' : 'rival-power-fill').style.width = `${stats.power}%`;
  }

  function renderDeck() {
    const track = $('deck-track');
    const available = state.deck.filter(c => !c.picked);
    $('deck-remaining').textContent = `${available.length} LEFT`;

    const disabled = state.turn !== 'you' || state.busy || state.draftFinishing;
    track.innerHTML = available.map(c => `
      <button type="button" class="pro-card ${disabled ? 'disabled' : ''}" data-card-id="${c.id}" ${disabled ? 'disabled' : ''}>
        <div class="card-top">
          <span class="role-chip">${c.role}</span>
          <span class="card-ovr">${ovr(c)}</span>
        </div>
        <div class="card-name">${c.name}</div>
        <div class="card-stats">
          <div class="stat-row">
            <span class="stat-lbl">AIM</span>
            <div class="stat-bar"><div class="stat-fill" style="width:${c.aim}%"></div></div>
            <span class="stat-num">${c.aim}</span>
          </div>
          <div class="stat-row">
            <span class="stat-lbl">CLUTCH</span>
            <div class="stat-bar"><div class="stat-fill" style="width:${c.clutch}%"></div></div>
            <span class="stat-num">${c.clutch}</span>
          </div>
          <div class="stat-row">
            <span class="stat-lbl">MACRO</span>
            <div class="stat-bar"><div class="stat-fill" style="width:${c.macro}%"></div></div>
            <span class="stat-num">${c.macro}</span>
          </div>
        </div>
      </button>
    `).join('');

    track.querySelectorAll('.pro-card').forEach(btn => {
      btn.addEventListener('click', () => {
        if (state.phase !== 'draft' || state.turn !== 'you' || state.busy || state.draftFinishing) return;
        const card = state.deck.find(c => c.id === btn.dataset.cardId && !c.picked);
        if (card) executePick('you', card, btn);
      });
    });

    clampLaneOffset();
  }

  function clampLaneOffset() {
    const vp = $('deck-viewport');
    const track = $('deck-track');
    if (!vp || !track) return;
    const maxOffset = Math.max(0, track.scrollWidth - vp.clientWidth);
    if (state.laneOffset > maxOffset) state.laneOffset = maxOffset;
    if (state.laneOffset < 0) state.laneOffset = 0;
    track.style.transform = `translate3d(${-state.laneOffset}px, 0, 0)`;
  }

  function startLaneLoop() {
    cancelAnimationFrame(autoScrollRaf);
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    lastFrameTs = performance.now();
    let dir = 1;
    const step = ts => {
      const dt = Math.min(0.05, (ts - lastFrameTs) / 1000);
      lastFrameTs = ts;
      if (state && state.phase === 'draft' && !state.lanePaused && !state.busy) {
        const vp = $('deck-viewport');
        const track = $('deck-track');
        if (vp && track) {
          const maxOffset = Math.max(0, track.scrollWidth - vp.clientWidth);
          if (maxOffset > 10) {
            state.laneOffset += dir * 24 * dt;
            if (state.laneOffset >= maxOffset) { state.laneOffset = maxOffset; dir = -1; }
            else if (state.laneOffset <= 0) { state.laneOffset = 0; dir = 1; }
            track.style.transform = `translate3d(${-state.laneOffset}px, 0, 0)`;
          }
        }
      }
      autoScrollRaf = requestAnimationFrame(step);
    };
    autoScrollRaf = requestAnimationFrame(step);
  }

  function updateTurnHud() {
    const pill = $('turn-pill');
    const label = $('turn-label');
    const hint = $('lane-hint');
    if (state.phase !== 'draft') {
      pill.classList.remove('rival-turn');
      label.textContent = state.phase === 'series' ? 'LIVE SERIES' : 'FINAL SCORE';
      return;
    }
    if (state.turn === 'you') {
      pill.classList.remove('rival-turn');
      label.textContent = 'YOUR PICK';
      hint.textContent = 'PICK A CARD FOR YOUR LINEUP';
    } else {
      pill.classList.add('rival-turn');
      label.textContent = 'RIVAL DRAFTING';
      hint.textContent = 'RIVAL AI COACH IS PICKING';
    }
  }

  function updateTimerRing() {
    const ring = $('timer-ring');
    const num = $('timer-num');
    const wrap = ring.closest('.timer-wrap');
    const ratio = Math.max(0, state.timeLeft / DRAFT_SECONDS);
    ring.style.strokeDasharray = `${RING_CIRCUMFERENCE}`;
    ring.style.strokeDashoffset = `${RING_CIRCUMFERENCE * (1 - ratio)}`;
    num.textContent = Math.ceil(state.timeLeft);
    wrap.classList.toggle('urgent', state.timeLeft <= 10);
  }

  function startTimer() {
    clearInterval(timerInterval);
    updateTimerRing();
    timerInterval = setInterval(() => {
      if (state.phase !== 'draft') { clearInterval(timerInterval); return; }
      state.timeLeft = Math.max(0, state.timeLeft - 0.2);
      updateTimerRing();
      if (state.timeLeft <= 0) {
        clearInterval(timerInterval);
        state.draftFinishing = true;
        finishDraftAutoFill();
      }
    }, 200);
  }

  async function animateCardFlight(sourceEl, targetEl) {
    if (!sourceEl || !targetEl) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = sourceEl.getBoundingClientRect();
    const to = targetEl.getBoundingClientRect();
    const clone = sourceEl.cloneNode(true);
    clone.classList.add('flying-card');
    clone.style.left = `${from.left}px`;
    clone.style.top = `${from.top}px`;
    clone.style.width = `${from.width}px`;
    clone.style.height = `${from.height}px`;
    $('flight-layer').appendChild(clone);

    const dx = (to.left + to.width / 2) - (from.left + from.width / 2);
    const dy = (to.top + to.height / 2) - (from.top + from.height / 2);

    const anim = clone.animate([
      { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
      { transform: `translate3d(${dx * 0.5}px, ${dy * 0.5 - 38}px, 0) scale(0.92)`, opacity: 0.96, offset: 0.5 },
      { transform: `translate3d(${dx}px, ${dy}px, 0) scale(0.55)`, opacity: 0.15 }
    ], {
      duration: 440,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
      fill: 'forwards'
    });

    await anim.finished;
    clone.remove();
  }

  async function executePick(side, card, cardEl) {
    state.busy = true;
    const slotRole = pickTargetSlot(state[side], card);
    if (!slotRole) {
      state.busy = false;
      return;
    }

    const slotEl = document.querySelector(`.role-slot[data-side="${side}"][data-role="${slotRole}"]`);
    if (cardEl) cardEl.classList.add('picked-out');

    await animateCardFlight(cardEl, slotEl);

    card.picked = true;
    state[side][slotRole] = card;
    renderSlots(side);

    if (filledCount(state.you) >= 5 && filledCount(state.rival) >= 5) {
      state.busy = false;
      await beginSeriesTransition();
      return;
    }

    state.turn = side === 'you' ? 'rival' : 'you';
    state.busy = false;
    updateTurnHud();
    renderDeck();

    if (state.turn === 'rival' && state.phase === 'draft' && !state.draftFinishing) {
      await sleep(520);
      if (state.phase !== 'draft' || state.draftFinishing) return;
      const aiCard = chooseRivalCard();
      if (aiCard) {
        const el = document.querySelector(`.pro-card[data-card-id="${aiCard.id}"]`);
        await executePick('rival', aiCard, el);
      }
    }
  }

  function chooseRivalCard() {
    const avail = state.deck.filter(c => !c.picked);
    if (!avail.length) return null;
    const openRoles = ROLES.filter(r => !state.rival[r]);
    let best = avail[0];
    let bestScore = -1;
    for (const c of avail) {
      const matchBonus = openRoles.includes(c.role) ? 10 : 0;
      const score = ovr(c) + matchBonus + Math.random() * 4;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }

  async function finishDraftAutoFill() {
    if (state.phase !== 'draft' || state.transitionStarted) return;
    state.draftFinishing = true;
    while (state.busy && state.phase === 'draft' && !state.transitionStarted) await sleep(50);
    if (state.phase !== 'draft' || state.transitionStarted) return;
    state.busy = true;
    for (const side of ['you', 'rival']) {
      while (filledCount(state[side]) < 5) {
        const avail = state.deck.filter(c => !c.picked);
        if (!avail.length) break;
        const pick = avail[0];
        const role = pickTargetSlot(state[side], pick);
        pick.picked = true;
        state[side][role] = pick;
      }
      renderSlots(side);
    }
    state.busy = false;
    await beginSeriesTransition();
  }

  async function showBanner(kicker, title, ms = 1150) {
    const banner = $('phase-banner');
    $('phase-kicker').textContent = kicker;
    $('phase-title').textContent = title;
    banner.classList.add('show');
    banner.setAttribute('aria-hidden', 'false');
    await sleep(ms);
    banner.classList.remove('show');
    banner.setAttribute('aria-hidden', 'true');
    await sleep(280);
  }

  function switchScreen(name) {
    state.phase = name;
    updateTurnHud();
    ['draft', 'series', 'win'].forEach(s => {
      $(`screen-${s}`).classList.toggle('active', s === name);
    });
    $(`screen-${name}`).focus();
  }

  async function beginSeriesTransition() {
    if (state.phase !== 'draft' || state.transitionStarted) return;
    state.transitionStarted = true;
    clearInterval(timerInterval);
    await showBanner('DRAFT COMPLETE', 'BEST OF THREE', 1100);
    switchScreen('series');
    await runBestOfThree();
  }

  async function runBestOfThree() {
    const youStats = rosterStats(state.you);
    const rivalStats = rosterStats(state.rival);
    let youWins = 0;
    let rivalWins = 0;

    $('series-you-score').textContent = '0';
    $('series-rival-score').textContent = '0';
    for (let i = 0; i < 3; i++) {
      const pip = $(`pip-${i}`);
      pip.className = 'map-pip';
    }

    for (let mapIdx = 0; mapIdx < 3; mapIdx++) {
      if (youWins === 2 || rivalWins === 2) break;

      $('series-map-badge').textContent = `MAP ${mapIdx + 1} OF 3`;
      $('series-map-name').textContent = MAPS[mapIdx];
      $('map-you-rounds').textContent = '0';
      $('map-rival-rounds').textContent = '0';
      $('beat-call').textContent = `LOADING ${MAPS[mapIdx]}`;

      ['aim', 'clutch', 'macro'].forEach(st => {
        $(`clash-you-${st}`).textContent = '0';
        $(`clash-rival-${st}`).textContent = '0';
        $(`bar-you-${st}`).style.width = '0%';
        $(`bar-rival-${st}`).style.width = '0%';
      });

      await sleep(450);

      let youRounds = 0;
      let rivalRounds = 0;
      const beats = [
        { key: 'aim',    label: 'AIM DUELS' },
        { key: 'clutch', label: 'CLUTCH ROUNDS' },
        { key: 'macro',  label: 'MACRO CALLS' }
      ];

      for (let bIdx = 0; bIdx < beats.length; bIdx++) {
        const beat = beats[bIdx];
        const row = document.querySelector(`.clash-row[data-stat="${beat.key}"]`);
        row.classList.add('active-beat');
        $('beat-call').textContent = beat.label;

        const yVal = Math.min(99, Math.max(60, youStats[beat.key] + Math.round((Math.random() - 0.45) * 10)));
        const rVal = Math.min(99, Math.max(60, rivalStats[beat.key] + Math.round((Math.random() - 0.5) * 10)));

        $(`clash-you-${beat.key}`).textContent = yVal;
        $(`clash-rival-${beat.key}`).textContent = rVal;
        $(`bar-you-${beat.key}`).style.width = `${yVal}%`;
        $(`bar-rival-${beat.key}`).style.width = `${rVal}%`;

        if (yVal >= rVal) {
          youRounds += 4 + Math.floor(Math.random() * 2);
          rivalRounds += 2 + Math.floor(Math.random() * 2);
        } else {
          rivalRounds += 4 + Math.floor(Math.random() * 2);
          youRounds += 2 + Math.floor(Math.random() * 2);
        }

        if (bIdx < beats.length - 1) {
          youRounds = Math.min(11, youRounds);
          rivalRounds = Math.min(11, rivalRounds);
        } else {
          if (youRounds >= rivalRounds) {
            youRounds = 13;
            rivalRounds = Math.min(11, rivalRounds);
          } else {
            rivalRounds = 13;
            youRounds = Math.min(11, youRounds);
          }
        }

        $('map-you-rounds').textContent = youRounds;
        $('map-rival-rounds').textContent = rivalRounds;
        await sleep(780);
        row.classList.remove('active-beat');
      }

      const youWonMap = youRounds === 13;
      if (youWonMap) {
        youWins += 1;
        $(`pip-${mapIdx}`).classList.add('won-you');
      } else {
        rivalWins += 1;
        $(`pip-${mapIdx}`).classList.add('won-rival');
      }

      $('series-you-score').textContent = youWins;
      $('series-rival-score').textContent = rivalWins;
      $('beat-call').textContent = youWonMap ? `${MAPS[mapIdx]} WON` : `${MAPS[mapIdx]} DROPPED`;

      await showBanner(
        youWonMap ? 'SERIES POINT WON' : 'RIVAL TAKES MAP',
        `${MAPS[mapIdx]}  ${youRounds} : ${rivalRounds}`,
        950
      );
    }

    const baseScore = youStats.power * 20 + (youWins * 360) - (rivalWins * 120) + Math.round(state.timeLeft * 6);
    const crowd = Math.min(100, Math.max(42, youWins === 2 ? 84 + Math.round(Math.random() * 15) : 54 + Math.round(Math.random() * 14)));
    state.series = { youWins, rivalWins, points: Math.max(1200, baseScore), crowd };

    showWinScreen();
  }

  function renderLeaderboard(highlightTag = null) {
    const entries = loadLeaderboard().sort((a, b) => b.points - a.points).slice(0, 6);
    $('lb-list').innerHTML = entries.map((e, idx) => `
      <li class="lb-row ${highlightTag && e.tag === highlightTag ? 'is-player' : ''}">
        <span class="lb-rank">#${idx + 1}</span>
        <span class="lb-name">${e.tag}</span>
        <span class="lb-series">${e.series}</span>
        <span class="lb-pts">${e.points.toLocaleString()}</span>
      </li>
    `).join('');
  }

  function showWinScreen() {
    switchScreen('win');
    const { youWins, rivalWins, points, crowd } = state.series;
    const won = youWins > rivalWins;

    $('win-kicker').textContent = won ? 'CLOUD9 BOOTH CHAMPION' : 'SERIES COMPLETE';
    $('win-headline').textContent = won ? 'VICTORY' : 'DEFEAT';
    $('win-you-score').textContent = youWins;
    $('win-rival-score').textContent = rivalWins;
    $('win-points').textContent = `BOOTH SCORE ${points.toLocaleString()}`;

    const eqWrap = $('crowd-bars');
    eqWrap.innerHTML = Array.from({ length: 18 }, () => '<span class="crowd-eq"></span>').join('');
    $('crowd-fill').style.width = '0%';
    $('crowd-pct').textContent = '0%';

    requestAnimationFrame(() => {
      setTimeout(() => {
        $('crowd-fill').style.width = `${crowd}%`;
        $('crowd-pct').textContent = `${crowd}%`;
        const eqs = eqWrap.querySelectorAll('.crowd-eq');
        const litCount = Math.round((crowd / 100) * eqs.length);
        eqs.forEach((bar, i) => {
          const h = 24 + Math.round(Math.sin(i * 0.7 + 1) * 32 + 34);
          bar.style.height = `${Math.min(100, h)}%`;
          bar.classList.toggle('lit', i < litCount);
        });
      }, 120);
    });

    $('player-tag').value = '';
    $('player-tag').disabled = false;
    $('save-tag-btn').disabled = false;
    $('save-tag-btn').textContent = 'POST SCORE';
    renderLeaderboard();
  }

  function startNewGame() {
    state = freshState();
    switchScreen('draft');
    renderSlots('you');
    renderSlots('rival');
    renderDeck();
    updateTurnHud();
    startTimer();
    startLaneLoop();
  }

  function bindControls() {
    const vp = $('deck-viewport');
    const updateLanePause = () => {
      if (state) state.lanePaused = vp.matches(':hover') || vp.contains(document.activeElement);
    };
    vp.addEventListener('mouseenter', updateLanePause);
    vp.addEventListener('mouseleave', updateLanePause);
    vp.addEventListener('focusin', updateLanePause);
    vp.addEventListener('focusout', event => {
      if (!vp.contains(event.relatedTarget)) updateLanePause();
    });

    $('lane-prev').addEventListener('click', () => {
      if (!state) return;
      state.laneOffset = Math.max(0, state.laneOffset - 240);
      clampLaneOffset();
    });
    $('lane-next').addEventListener('click', () => {
      if (!state) return;
      state.laneOffset += 240;
      clampLaneOffset();
    });

    $('tag-form').addEventListener('submit', e => {
      e.preventDefault();
      if (!state || state.playerPosted) return;
      const raw = $('player-tag').value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      const tag = raw || 'C9_FAN';
      const entries = loadLeaderboard();
      entries.push({
        tag,
        series: `${state.series.youWins}-${state.series.rivalWins}`,
        points: state.series.points
      });
      entries.sort((a, b) => b.points - a.points);
      saveLeaderboard(entries);
      state.playerPosted = true;
      $('player-tag').disabled = true;
      $('save-tag-btn').disabled = true;
      $('save-tag-btn').textContent = 'POSTED';
      renderLeaderboard(tag);
    });

    $('play-again-btn').addEventListener('click', startNewGame);
    window.addEventListener('resize', clampLaneOffset);
  }

  bindControls();
  startNewGame();
})();
