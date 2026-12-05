// app.js
// Connects the pieces: voice, whiteboard, GraphSense (graphs and shapes by
// sound and keyboard), the tutor, the learning profile, worksheet uploads,
// screen sharing, and accessibility settings.
//
// Data flow:  math object (Scene) → GraphSense / tutor → speech, sound,
// haptics, and the whiteboard → the student's answer → learning profile.

import { Whiteboard } from './whiteboard.js';
import { Voice } from './voice.js';
import { ScreenWatcher } from './screen.js';
import { Tutor } from './tutor.js';
import { Progress, expectedMastery, MASTERY, STATUS_LABEL } from './progress.js';
import { TOPICS, topicById, SUBJECTS, gradeLabel, gradeShort } from './curriculum.js';
import { Scene, createFunction } from './math/objects.js';
import { readExpression, fmt } from './math/expr.js';
import { pt, featureName } from './math/analysis.js';
import { describePart } from './math/geometry.js';
import { parseMathCommand } from './math/commands.js';
import { AudioEngine, DEFAULT_AUDIO } from './audio/sonify.js';
import { Haptics } from './haptics.js';
import { GraphSense } from './graphsense.js';
import { drawScene } from './sceneview.js';
import { readWorksheet } from './worksheet.js';
import { CONCEPT_NAMES } from './progress.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const progress = new Progress();
const board = new Whiteboard($('#board'), $('#tutor-pen'));
let chartTopic = null;
let idleCheckIns = true;
let sessionStart = null;
let lastScreenText = '';
let skillFilter = progress.focus || 'All';

/* ================= accessibility settings (remembered in this browser) ================= */
const A11Y_KEY = 'chalkline.a11y.v1';
const loadJSON = (k) => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
// One object holds every accessibility choice; the audio engine reads its sound settings directly.
const a11y = { contrast: false, text: 1, large: false, motion: false, sr: false, verbosity: 'auto', singleKey: true, haptics: false, steps: 20, ...DEFAULT_AUDIO, ...loadJSON(A11Y_KEY) };
const saveA11y = () => localStorage.setItem(A11Y_KEY, JSON.stringify(a11y));

/* ================= GraphSense: one shared scene for sight, sound, speech, and touch ================= */
const scene = new Scene();
const audio = new AudioEngine(a11y);
const haptics = new Haptics();
const gsSettings = { stepDivisions: a11y.steps, verbosity: 'standard', onChange: () => { saveA11y(); syncA11yForm(); } };
const gs = new GraphSense({ scene, audio, haptics, announce: (t) => announce(t, { assertive: true }), settings: gsSettings });

/* ================= toasts (clearly visible warnings) ================= */
function toast(message, { type = 'warn', timeout = 0, action } = {}) {
  const zone = $('#toasts');
  zone.querySelectorAll(`.toast[data-key="${type}:${message.slice(0, 20)}"]`).forEach((t) => t.remove());
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.dataset.key = `${type}:${message.slice(0, 20)}`;
  el.setAttribute('role', type === 'warn' ? 'alert' : 'status');
  el.innerHTML = `<span class="toast-icon" aria-hidden="true">${type === 'warn' ? '⚠️' : 'ℹ️'}</span><span class="toast-msg">${esc(message)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.className = 'btn small'; b.textContent = action.label;
    b.addEventListener('click', () => { action.run(); close(); });
    el.appendChild(b);
  }
  const x = document.createElement('button');
  x.className = 'toast-close'; x.setAttribute('aria-label', 'Dismiss'); x.textContent = '×';
  x.addEventListener('click', () => close());
  el.appendChild(x);
  zone.appendChild(el);
  if (type === 'warn') audio.earcon('error');
  requestAnimationFrame(() => el.classList.add('show'));
  function close() { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }
  if (timeout) setTimeout(close, timeout);
  return close;
}

const MIC_WARNINGS = {
  unsupported: "Voice isn't available in this browser. Use Chrome or Edge on a computer, or type your messages below.",
  insecure: 'The microphone only works on a secure (https) page. Open the site from its https address, or type below.',
  nomic: 'No microphone was found. Plug one in or turn it on in your system settings, then try again. You can also type below.',
  denied: 'Microphone access is blocked. Click the lock icon in the address bar, allow the microphone, then try again. You can also type below.',
  busy: 'Your microphone is being used by another app. Close that app and try again, or type below.',
  lost: 'Your microphone was disconnected. Reconnect it and press Start talking, or type below.',
  network: "Voice recognition lost its connection. Check your internet. You can keep typing in the meantime.",
};
const typeInstead = { label: 'Type instead', run: () => { const i = $('#chat-input'); i.focus(); i.classList.add('pulse'); setTimeout(() => i.classList.remove('pulse'), 1600); } };

/* ================= conversation log ================= */
function addMessage(who, text) {
  const div = document.createElement('div');
  div.className = `msg ${who}`;
  // Only long pasted text is shortened. The tutor's words are always shown in full,
  // because screen reader users hear the conversation log.
  const shown = who === 'you' && text.length > 420 ? `${text.slice(0, 400)}… (${text.split(/\s+/).length} words)` : text;
  div.innerHTML = `<span class="who">${who === 'tutor' ? 'Tutor' : 'You'}</span>${esc(shown)}`;
  const chat = $('#chat');
  chat.appendChild(div);
  chat.scrollTo({ top: chat.scrollHeight, behavior: 'smooth' });
}

/* ================= voice + orb ================= */
const orb = $('#orb');
const STATE_TEXT = {
  off: 'Tap the orb or press <kbd>M</kbd> to talk',
  listening: 'Listening…',
  hearing: 'Hearing you…',
  thinking: 'Thinking…',
  speaking: 'Speaking · just start talking to cut in',
};
let speakingPulse = 0;
let captionText = '';

const voice = new Voice({
  onFinal: (text, meta) => { $('#interim').textContent = ''; handleInput(text, { spoken: true, interrupted: meta.interrupted }); },
  onInterim: (text) => { $('#interim').textContent = `“${text}…”`; },
  onState: (state) => {
    orb.dataset.state = state;
    orb.setAttribute('aria-label', `Voice: ${state}. ${voice.listening ? 'Click to stop listening' : 'Click to start talking'}`);
    $('#dock-state').innerHTML = voice.listening || state === 'speaking' || state === 'thinking' ? STATE_TEXT[state] : STATE_TEXT.off;
    const pill = $('#pill-mic');
    pill.className = `pill ${voice.listening ? 'on' : ''} ${state === 'speaking' ? 'busy' : ''}`;
    pill.lastChild.textContent = voice.listening ? { listening: 'Listening', hearing: 'Hearing you', thinking: 'Thinking', speaking: 'Tutor speaking' }[state] || 'Listening' : 'Mic off';
    $('#btn-mic').innerHTML = voice.listening ? '⏹️ Stop talking' : '🎙️ Start talking';
    $('#btn-mic').classList.toggle('primary', !voice.listening);
    if (state !== 'hearing') $('#interim').textContent = '';
  },
  onLevel: (lvl) => { if (voice.state !== 'speaking') orb.style.setProperty('--level', lvl.toFixed(3)); },
  onInterrupt: () => {
    tutor.interrupt(voice.spokenIndex);
    renderCaption(voice.spokenIndex, true);
  },
  onBackchannel: () => {
    orb.classList.remove('nod'); void orb.offsetWidth; orb.classList.add('nod');
    // Treat it as an answer if the tutor is just finishing a question.
    return !!tutor.pendingOffer && voice.spokenText.length - voice.spokenIndex < 60;
  },
  onWord: (idx) => { speakingPulse = 1; renderCaption(idx); },
  onError: (kind) => { toast(MIC_WARNINGS[kind] || MIC_WARNINGS.nomic, { action: typeInstead }); voice.setState(voice.speaking ? 'speaking' : 'off'); },
});

// Speaking animation: pulse on each spoken word, decaying smoothly.
(function animateSpeaking() {
  if (voice.state === 'speaking') {
    speakingPulse *= 0.86;
    orb.style.setProperty('--level', (0.25 + speakingPulse * 0.6 + Math.random() * 0.08).toFixed(3));
  }
  requestAnimationFrame(animateSpeaking);
})();

/** Live caption: words already spoken are bright, the rest dim. */
function renderCaption(idx, cut = false) {
  const t = captionText;
  if (!t) return;
  const i = Math.max(0, Math.min(t.length, idx));
  $('#caption').innerHTML = `<span class="said">${esc(t.slice(0, i))}</span><span class="${cut ? 'cut' : 'unsaid'}">${esc(t.slice(i))}</span>`;
}

/* ================= tutor ================= */
const tutor = new Tutor({
  board,
  progress,
  graphsense: gs,
  screenText: () => lastScreenText,
  say: async (text) => {
    addMessage('tutor', text);
    captionText = text;
    renderCaption(voice.muted || !voice.canSpeak ? text.length : 0);
    await voice.speak(text);
  },
  onUpdate: (u) => {
    if (u.rate) { voice.rate = Math.max(0.6, Math.min(1.5, voice.rate + u.rate)); $('#set-rate').value = voice.rate; }
    if (u.topic) { chartTopic = u.topic; $('#topic-chip').textContent = topicById(u.topic).name; renderProgress(); }
    if (u.recorded || u.showProgress) renderProgress();
    if (u.readScreen) readScreen(true);
    if (u.scene) { drawNow(); showSideTab('explore', false); }
  },
});

let queue = Promise.resolve();
function handleInput(text, { spoken = false, interrupted = false } = {}) {
  addMessage('you', text);
  if (!sessionStart) startSession();
  // Typing while the tutor talks counts as cutting in, too.
  if (voice.speaking || tutor.presenting) {
    if (!interrupted) tutor.interrupt(voice.spokenIndex);
    voice.cancelSpeech();
    interrupted = true;
  }
  if (spoken || voice.listening) voice.setState('thinking');
  queue = queue.then(async () => {
    const r = await tutor.hear(text, { interrupted });
    if (r === 'stop') voice.cancelSpeech();
    if (voice.state === 'thinking') voice.setState(voice.listening ? 'listening' : 'off');
  }).catch((e) => console.error(e));
}

const input = $('#chat-input');
function sendTyped() {
  const v = input.value.trim();
  if (v) handleInput(v);
  input.value = '';
  autosize();
}
function autosize() { input.style.height = 'auto'; input.style.height = `${Math.min(160, input.scrollHeight)}px`; }
$('#chat-form').addEventListener('submit', (e) => { e.preventDefault(); sendTyped(); });
input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendTyped(); } });
input.addEventListener('input', autosize);
$$('.chip[data-say]').forEach((b) => b.addEventListener('click', () => handleInput(b.dataset.say)));

/* ================= session timer ================= */
function startSession() {
  sessionStart = Date.now();
  setInterval(() => {
    const s = Math.floor((Date.now() - sessionStart) / 1000);
    $('#pill-time').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }, 1000);
}
window.addEventListener('pagehide', () => { if (sessionStart) progress.logSession((Date.now() - sessionStart) / 60000); });

/* ================= microphone ================= */
let micStarting = false;
async function toggleMic() {
  if (micStarting) return;
  if (voice.listening) { voice.stop(); audio.earcon('listen-off'); return; }
  micStarting = true;
  $('#btn-mic').innerHTML = '⏳ Starting…';
  const ok = await voice.start();
  micStarting = false;
  if (!ok) {
    $('#btn-mic').innerHTML = '🎙️ Start talking';
    $('#btn-mic').classList.add('primary');
    voice.setState(voice.speaking ? 'speaking' : 'off');
    return;
  }
  if (!sessionStart) startSession();
  audio.earcon('listen-on');
  toast("I'm listening. Talk naturally, and feel free to cut me off any time.", { type: 'info', timeout: 4000 });
}
$('#btn-mic').addEventListener('click', toggleMic);
orb.addEventListener('click', () => {
  if (voice.speaking) { tutor.interrupt(voice.spokenIndex); voice.cancelSpeech(); renderCaption(voice.spokenIndex, true); return; }
  toggleMic();
});

/* ================= screen sharing ================= */
const screen = new ScreenWatcher($('#screen-video'), {
  onActivity: (lvl) => { $('#activity-bar').style.width = `${Math.min(100, lvl * 2500)}%`; },
  onIdle: () => { if (idleCheckIns && !voice.speaking) queue = queue.then(() => tutor.noticeIdle()); },
  onText: (text, forced) => { lastScreenText = text; if (!voice.speaking || forced) queue = queue.then(() => tutor.noticeScreen(text, forced)); },
  onStop: () => setScreenUI(false),
  onOcrState: (s) => { $('#ocr-state').textContent = { loading: 'Getting ready to read your screen…', ready: '', error: 'Screen reading unavailable' }[s] || ''; },
});

function setScreenUI(on) {
  $('#pill-screen').className = `pill ${on ? 'on' : ''}`;
  $('#pill-screen').lastChild.textContent = on ? 'Screen shared' : 'Screen off';
  $('#btn-screen').innerHTML = on ? '⏹️ Stop sharing' : '🖥️ Share screen';
  $('#screen-empty').hidden = on;
  $('#btn-read').disabled = !on;
  $('#btn-snap').disabled = !on;
}

async function toggleScreen() {
  if (screen.active) { screen.stop(); return; }
  if (!screen.supported) { toast("Screen sharing isn't supported in this browser. Try a desktop version of Chrome, Edge, or Firefox."); return; }
  try {
    await screen.start();
    setScreenUI(true);
    if (!sessionStart) startSession();
    tutor.begin();
    tutor.say(pick(["Thanks, I can see your screen now. Keep working, and I'll jump in if I notice something I can help with.", "Got it, I can see your screen. Just keep going, I'll follow along."]));
  } catch {
    toast('Screen sharing was cancelled. You can try again any time.', { type: 'info', timeout: 4000 });
  }
}
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
$('#btn-screen').addEventListener('click', toggleScreen);

async function readScreen(forced) {
  tutor.begin();
  if (!screen.active) { tutor.say("Your screen isn't shared yet. Click Share screen and I'll take a look."); return; }
  const text = await screen.read(true);
  if (!text && forced) tutor.say("I couldn't make out any text on your screen. Try zooming in on what you're working on.");
}
$('#btn-read').addEventListener('click', () => { addMessage('you', 'Look at my screen.'); readScreen(true); });
$('#btn-snap').addEventListener('click', () => {
  const frame = screen.snapshot();
  if (!frame) return;
  board.pasteImage(frame);
  tutor.begin();
  tutor.say("I put your screen on the board. Use the pen or highlighter to point at what you're stuck on, then ask me about it.");
});

/* ================= whiteboard tools ================= */
$$('.tool[data-tool]').forEach((b) => b.addEventListener('click', () => {
  $$('.tool[data-tool]').forEach((x) => { x.classList.remove('active'); x.setAttribute('aria-pressed', 'false'); });
  b.classList.add('active'); b.setAttribute('aria-pressed', 'true');
  board.setTool(b.dataset.tool);
}));
$$('.swatch').forEach((b) => b.addEventListener('click', () => {
  $$('.swatch').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  board.setUserColor(b.dataset.color);
  if (board.tool !== 'pen') $('.tool[data-tool="pen"]').click();
}));
$('#btn-undo').addEventListener('click', () => board.undo());
$('#btn-clear').addEventListener('click', () => board.clear());
$('#btn-save').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = board.toPNG(); a.download = `chalkline-board-${new Date().toISOString().slice(0, 10)}.png`; a.click();
});

/* ================= progress dashboard ================= */
const STATUS_CLASS = { new: '', ahead: 'good', 'on-track': 'ok', behind: 'warn' };

function renderTabs() {
  const tabs = ['All', ...SUBJECTS.filter((s) => TOPICS.some((t) => t.subject === s))];
  $('#subject-tabs').innerHTML = tabs.map((s) => `<button class="tab ${s === skillFilter ? 'active' : ''}" aria-pressed="${s === skillFilter}" data-s="${esc(s)}">${s === 'All' ? 'All math' : s}</button>`).join('');
}
$('#subject-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('.tab');
  if (!b) return;
  skillFilter = b.dataset.s;
  renderProgress();
});

function renderProgress() {
  const ov = progress.overview();
  const id = chartTopic || progress.recommend().id;
  const pace = progress.pace(id);
  const topic = topicById(id);

  $('#ring').style.setProperty('--p', Math.round(pace.mastery * 100));
  $('#ring-num').textContent = `${Math.round(pace.mastery * 100)}%`;
  const st = $('#pace-status');
  st.textContent = STATUS_LABEL[ov.status];
  st.className = `pace-status ${STATUS_CLASS[ov.status]}`;
  $('#pace-detail').textContent = ov.total < 3
    ? `${topic.name}: do a few problems and I'll compare you to the grade-level pace.`
    : `${topic.name}: ${Math.round(pace.mastery * 100)}% mastery vs. ${Math.round(pace.expected * 100)}% expected after ${pace.n} problem${pace.n === 1 ? '' : 's'}. ${gradeLabel(ov.grade)} readiness: ${ov.mastered.length}/${ov.gradeTopics.length} skills.`;

  $('#stat-total').textContent = ov.total;
  $('#stat-acc').textContent = ov.accuracy === null ? '–' : `${Math.round(ov.accuracy * 100)}%`;
  $('#stat-speed').textContent = ov.speed === null ? '–' : ov.speed <= 1 ? `${Math.round((1 - ov.speed) * 100)}% faster` : `${Math.round((ov.speed - 1) * 100)}% slower`;
  $('#grade-label').textContent = `· ${gradeLabel(ov.grade).toLowerCase()}`;
  $('#chart-topic').textContent = `· ${topic.name}`;

  renderTabs();
  const ul = $('#skills');
  ul.innerHTML = '';
  const list = TOPICS.filter((t) => skillFilter === 'All' || t.subject === skillFilter).sort((a, b) => a.grade - b.grade);
  for (const t of list) {
    const p = progress.pace(t.id);
    const locked = !t.prereqs.every((q) => progress.skill(q).mastery >= 0.6);
    const li = document.createElement('li');
    li.className = `${t.id === id ? 'current' : ''} ${locked ? 'locked' : ''}`;
    li.innerHTML = `
      <button class="skill" data-id="${t.id}" title="${locked ? 'Recommended after: ' + t.prereqs.map((q) => topicById(q)?.name).join(', ') : 'Learn ' + esc(t.name)}">
        <span class="skill-name"><span>${locked ? '🔒 ' : ''}${esc(t.name)}</span><small>${skillFilter === 'All' ? esc(t.subject) + ' · ' : ''}${gradeShort(t.grade)}${t.grade > ov.grade ? ' · stretch' : ''}</small></span>
        <span class="bar"><span class="fill ${STATUS_CLASS[p.status]}" style="width:${Math.round(p.mastery * 100)}%"></span><span class="mark" style="left:${Math.round(p.expected * 100)}%" title="Expected"></span><span class="goal" style="left:${MASTERY * 100}%"></span></span>
      </button>`;
    ul.appendChild(li);
  }
  drawChart(id);
  const hist = progress.skill(id).history;
  $('#chart-text').textContent = hist.length ? `${topic.name}: mastery went from 20 percent to ${Math.round(hist[hist.length - 1] * 100)} percent over ${hist.length} problems. A typical learner would be at ${Math.round(expectedMastery(hist.length) * 100)} percent. The mastery goal is ${MASTERY * 100} percent.` : `${topic.name}: no problems yet.`;
  renderProfile();
}

/** The learning profile: evidence about what the student understands and how they learn. */
function renderProfile() {
  const d = progress.data;
  const concepts = Object.entries(d.concepts);
  const mis = progress.recurringMisconceptions(1);
  const practice = progress.needsPractice();
  const method = progress.preferredMethod(), level = progress.explanationLevel();
  const methodsTried = Object.values(d.methods).reduce((n, m) => n + m.n, 0);
  let html = '';
  html += concepts.length
    ? `<table class="concepts"><caption class="sr-only">Concept mastery</caption><thead><tr><th scope="col">Concept</th><th scope="col">First try</th><th scope="col">Mastery</th></tr></thead><tbody>${concepts.map(([k, c]) => `<tr><th scope="row">${esc(CONCEPT_NAMES[k] || k)}</th><td>${c.firstTry} of ${c.n}</td><td><span class="mini-bar" aria-hidden="true"><span style="width:${Math.round(c.mastery * 100)}%"></span></span> ${Math.round(c.mastery * 100)}%</td></tr>`).join('')}</tbody></table>`
    : '<p class="muted small">Concept-by-concept results appear after the parabola lesson or graph practice.</p>';
  html += '<h4>Mistakes to watch</h4>';
  html += mis.length ? `<ul class="plain">${mis.map((m) => `<li><strong>${esc(m.label)}</strong> (${m.count}×). ${esc(m.tip)}</li>`).join('')}</ul>` : '<p class="muted small">None recorded yet.</p>';
  html += '<h4>How you learn best</h4><ul class="plain">';
  html += `<li>Explanations: <strong>${{ brief: 'short and simple', standard: 'standard length', detailed: 'detailed' }[level]}</strong>${d.requests.simpler || d.requests.detail ? ` (you asked for simpler ${d.requests.simpler || 0}×, more detail ${d.requests.detail || 0}×)` : ''}.</li>`;
  html += `<li>Teaching order: <strong>${method === 'explore' ? 'explore first, then explain' : 'explain first, then explore'}</strong>${methodsTried ? ` (based on ${methodsTried} questions)` : ' (default until there is evidence)'}.</li>`;
  html += `<li>Speech: <strong>${a11y.sr ? 'through your screen reader' : voice.muted ? 'captions only' : 'tutor voice'}</strong>; graph sound ${fmt(a11y.sweepSeconds, 1)} seconds across${a11y.haptics ? '; vibration on' : ''}.</li></ul>`;
  html += '<h4>Practice next</h4>';
  html += practice.length ? `<ul class="plain">${practice.map((p) => `<li>${p.id && topicById(p.id) ? `<button class="link" data-teach="${p.id}">${esc(p.name)}</button>` : `<strong>${esc(p.name)}</strong>`}: ${esc(p.reason)}</li>`).join('')}</ul>` : '<p class="muted small">Nothing urgent. Keep going!</p>';
  $('#profile').innerHTML = html;
}
$('#profile').addEventListener('click', (e) => { const b = e.target.closest('[data-teach]'); if (b) handleInput(`teach me ${topicById(b.dataset.teach).name}`); });

$('#skills').addEventListener('click', (e) => {
  const b = e.target.closest('.skill');
  if (!b) return;
  chartTopic = b.dataset.id;
  renderProgress();
  handleInput(`teach me ${topicById(b.dataset.id).name}`);
});

function drawChart(id) {
  const cv = $('#chart'), c = cv.getContext('2d'), W = cv.width, H = cv.height, P = 34;
  const hist = progress.skill(id).history;
  const n = Math.max(10, hist.length + 2);
  const X = (i) => P + (i / n) * (W - P - 12), Y = (v) => H - P - v * (H - P - 14);
  c.clearRect(0, 0, W, H);
  c.font = '18px Inter, system-ui, sans-serif';
  c.fillStyle = '#8b97ad';
  c.strokeStyle = 'rgba(148,163,184,0.14)';
  c.lineWidth = 1;
  for (const v of [0, 0.5, 1]) { c.beginPath(); c.moveTo(P, Y(v)); c.lineTo(W - 12, Y(v)); c.stroke(); c.fillText(`${v * 100}`, 2, Y(v) + 6); }
  c.fillText('problems →', W - 120, H - 6);
  c.setLineDash([2, 6]); c.strokeStyle = '#facc15'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(P, Y(MASTERY)); c.lineTo(W - 12, Y(MASTERY)); c.stroke();
  c.setLineDash([8, 6]); c.strokeStyle = '#94a3b8'; c.lineWidth = 3;
  c.beginPath();
  for (let i = 0; i <= n; i++) { const x = X(i), y = Y(expectedMastery(i)); i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.stroke();
  c.setLineDash([]);
  const pts = [0.2, ...hist];
  const grad = c.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, '#34d399'); grad.addColorStop(1, '#60a5fa');
  c.strokeStyle = grad; c.lineWidth = 4;
  c.beginPath();
  pts.forEach((v, i) => { const x = X(i), y = Y(v); i ? c.lineTo(x, y) : c.moveTo(x, y); });
  c.stroke();
  c.fillStyle = '#34d399';
  pts.forEach((v, i) => { c.beginPath(); c.arc(X(i), Y(v), 4.5, 0, Math.PI * 2); c.fill(); });
}

$('#btn-export').addEventListener('click', () => {
  const blob = new Blob([progress.export()], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'chalkline-progress.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#btn-reset').addEventListener('click', () => {
  if (confirm('Reset all of your progress? This cannot be undone.')) { progress.reset(); chartTopic = null; renderProgress(); }
});

/* ================= settings (remembered in this browser) ================= */
const settings = $('#settings');
const SETTINGS_KEY = 'chalkline.settings.v1';
const saved = (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch { return {}; } })();
function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({
    mute: userMute, rate: voice.rate, draw: board.speed, barge: voice.allowInterruptions,
    ocr: screen.ocrEnabled, idle: idleCheckIns, voice: voice.userPickedVoice ? voice.voice?.name : undefined,
  }));
}
let userMute = !!saved.mute;
$('#set-mute').checked = userMute;
if (saved.rate) { voice.rate = saved.rate; $('#set-rate').value = saved.rate; }
if (saved.draw) { board.speed = saved.draw; $('#set-draw').value = saved.draw; }
if (saved.barge !== undefined) { voice.allowInterruptions = saved.barge; $('#set-barge').checked = saved.barge; }
if (saved.ocr !== undefined) { screen.ocrEnabled = saved.ocr; $('#set-ocr').checked = saved.ocr; }
if (saved.idle !== undefined) { idleCheckIns = saved.idle; $('#set-idle').checked = saved.idle; }
if (saved.voice) { voice.setVoiceByName(saved.voice); speechSynthesis?.addEventListener?.('voiceschanged', () => voice.setVoiceByName(saved.voice), { once: true }); }
settings.addEventListener('close', saveSettings);
$('#btn-settings').addEventListener('click', () => {
  const sel = $('#set-voice');
  sel.innerHTML = voice.voices().map((v) => `<option ${voice.voice?.name === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('') || '<option>Default</option>';
  $('#set-grade').value = String(progress.profile?.grade ?? 8);
  $('#set-focus').value = progress.focus || 'All';
  settings.showModal();
});
$('#set-voice').addEventListener('change', (e) => voice.setVoiceByName(e.target.value));
$('#set-rate').addEventListener('input', (e) => { voice.rate = Number(e.target.value); });
$('#set-draw').addEventListener('input', (e) => { board.speed = Number(e.target.value); });
$('#set-mute').addEventListener('change', (e) => { userMute = e.target.checked; applyA11y(); if (voice.muted) voice.cancelSpeech(); saveSettings(); });
$('#set-barge').addEventListener('change', (e) => { voice.allowInterruptions = e.target.checked; });
$('#set-ocr').addEventListener('change', (e) => { screen.ocrEnabled = e.target.checked; });
$('#set-idle').addEventListener('change', (e) => { idleCheckIns = e.target.checked; });
$('#set-grade').addEventListener('change', (e) => { progress.setProfile({ ...progress.profile, grade: Number(e.target.value) }); renderProgress(); });
$('#set-focus').addEventListener('change', (e) => { progress.setProfile({ ...progress.profile, focus: e.target.value }); skillFilter = e.target.value; chartTopic = null; renderProgress(); });

/* ================= announcements ================= */
/**
 * Short updates while exploring ("x 1, y negative 4. Vertex.").
 * Screen reader mode sends them to a live region; otherwise the tutor's voice says them.
 */
function announce(text, { assertive = false } = {}) {
  if (!text) return;
  if (a11y.sr) {
    const el = $(assertive ? '#sr-assertive' : '#sr-polite');
    el.textContent = '';
    setTimeout(() => { el.textContent = text; }, 40);
    return;
  }
  if (voice.speaking || tutor.presenting) { tutor.interrupt(voice.spokenIndex); renderCaption(voice.spokenIndex, true); }
  if (voice.muted) { captionText = text; renderCaption(text.length); return; }
  captionText = text;
  renderCaption(text.length);
  voice.announce(text);
}

/* ================= GraphSense: drawing, readout, and the details panel ================= */
let drawQueued = false;
function drawNow() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => {
    drawQueued = false;
    if (scene.objects.length) drawScene(board, scene, { large: a11y.large, contrast: a11y.contrast });
  });
}

scene.addEventListener('change', (e) => {
  const { reason } = e.detail;
  if (reason === 'clear') board.clear();
  else drawNow();
  updateReadout();
  if (reason === 'cursor' || reason === 'play') markCurrentFeature();
  else renderScenePanel();
  if (reason === 'add') showSideTab('explore', false);
});

function updateReadout() {
  const o = scene.active, surface = $('#graph-surface'), out = $('#graph-readout');
  if (!o) {
    out.textContent = 'Nothing to explore yet. Graph something, then use the arrow keys here.';
    surface.setAttribute('aria-label', 'Graph explorer, empty. Type or say an equation to graph.');
    return;
  }
  if (o.kind === 'function') {
    const x = o.cursorX ?? 0, y = o.fn(x);
    out.textContent = `${o.name}(x) = ${o.text}   ·   cursor ${Number.isFinite(y) ? pt(x, y) : `x = ${fmt(x)}, undefined`}`;
    surface.setAttribute('aria-label', `Graph explorer: ${o.name} of x equals ${o.speech}. Arrow keys to explore, Enter for the current point, D to describe.`);
  } else {
    out.textContent = `${o.name}   ·   ${describePart(o, o.parts[o.cursor]).split('.')[0]}`;
    surface.setAttribute('aria-label', `Shape explorer: ${o.name}. Left and right arrows walk around it, D to describe.`);
  }
}

function renderScenePanel() {
  const o = scene.active;
  $('#scene-empty').hidden = !!o;
  $('#features-title').hidden = !o;
  if (!o) { $('#scene-title').textContent = 'Nothing graphed yet'; $('#scene-objects').innerHTML = ''; $('#scene-desc').innerHTML = ''; $('#scene-features').innerHTML = ''; return; }
  $('#scene-title').textContent = o.kind === 'function' ? `${o.name}(x) = ${o.text}` : cap(o.name);
  $('#scene-objects').innerHTML = scene.objects.length > 1
    ? scene.objects.map((x) => `<button class="obj-chip" aria-pressed="${x.id === o.id}" data-id="${x.id}" style="--c:${x.color || '#2563eb'}">${esc(x.kind === 'function' ? `${x.name}(x) = ${x.text}` : x.name)}</button>`).join('')
    : '';
  $('#scene-desc').innerHTML = gs.describe('standard').map((line) => `<p>${esc(line)}</p>`).join('');
  const items = o.kind === 'function'
    ? o.analysis.points.filter((p) => p.x >= o.view.xmin && p.x <= o.view.xmax).map((p) => ({ key: `x:${p.x}`, text: `${cap(featureName(p).split(',')[0])}${Number.isFinite(p.y) ? ` at ${pt(p.x, p.y)}` : ` at x = ${fmt(p.x)}`}` }))
    : o.parts.map((part, i) => ({ key: `part:${i}`, text: describePart(o, part).split('.').slice(0, 2).join('.') }));
  $('#scene-features').innerHTML = items.length ? items.map((it) => `<li><button class="feature" data-go="${it.key}">${esc(it.text)}</button></li>`).join('') : '<li class="muted small">No roots, turning points, or breaks in this window.</li>';
  markCurrentFeature();
}

function markCurrentFeature() {
  const o = scene.active;
  if (!o) return;
  const key = o.kind === 'function' ? null : `part:${o.cursor}`;
  for (const b of $$('#scene-features .feature')) {
    const on = key ? b.dataset.go === key : Math.abs(Number(b.dataset.go.slice(2)) - (o.cursorX ?? NaN)) < 1e-9;
    b.classList.toggle('current', on);
    if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
  }
}

$('#scene-features').addEventListener('click', (e) => {
  const b = e.target.closest('[data-go]');
  const o = scene.active;
  if (!b || !o) return;
  const [kind, v] = b.dataset.go.split(':');
  if (kind === 'x') announce(gs.land(o, Number(v)), { assertive: true });
  else { o.cursor = (Number(v) - 1 + o.parts.length) % o.parts.length; announce(gs.movePart(1), { assertive: true }); }
});
$('#scene-objects').addEventListener('click', (e) => { const b = e.target.closest('[data-id]'); if (b) announce(gs.select(scene.objects.find((x) => x.id === b.dataset.id).name)); });

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// The explorer surface: arrow keys, brackets, space, enter…
const surface = $('#graph-surface');
surface.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (!sessionStart) startSession();
  if (gs.handleKey(e)) { e.preventDefault(); e.stopPropagation(); }
});
surface.addEventListener('focus', () => { if (scene.objects.length && !board.sceneShown) drawNow(); });
surface.addEventListener('click', () => surface.focus());

// Typing an equation or shape under the board.
const graphInput = $('#graph-input');
function submitGraph(keep) {
  const v = graphInput.value.trim();
  if (!v) { announce('Type an equation first, like y equals x squared minus 4.'); graphInput.focus(); return; }
  const text = /^(graph|plot|draw|make|also|add)\b/i.test(v) ? v : `${keep ? 'also graph' : 'graph'} ${v}`;
  const cmd = parseMathCommand(text);
  if (!cmd || (cmd.type !== 'graph' && cmd.type !== 'shape')) {
    let why = `I couldn't read "${v}" as an equation or a shape.`;
    try { readExpression(v); } catch (err) { why = err.message; }
    toast(`${why} Examples: y = x^2 - 4, y = 2x + 1, rectangle 4 by 6, circle radius 3.`);
    announce(why, { assertive: true });
    return;
  }
  graphInput.value = '';
  handleInput(text);
}
$('#graph-form').addEventListener('submit', (e) => { e.preventDefault(); submitGraph(false); });
$('#btn-graph-also').addEventListener('click', () => submitGraph(true));

function togglePlay() {
  if (!scene.active) { announce(gs.nothing()); return; }
  if (gs.playing) { gs.stop(); announce('Stopped.'); return; }
  if (voice.speaking || tutor.presenting) { tutor.interrupt(voice.spokenIndex); voice.cancelSpeech(); }
  const r = gs.play();
  if (typeof r === 'string') announce(r);
}
$('#btn-play').addEventListener('click', togglePlay);
setInterval(() => { const b = $('#btn-play'); const label = gs.playing ? '■ Stop' : '▶ Play'; if (b.dataset.l !== label) { b.dataset.l = label; b.innerHTML = `<span aria-hidden="true">${label.slice(0, 1)}</span> ${label.slice(2)}`; } }, 200);
$('#btn-describe').addEventListener('click', () => handleInput('describe the graph'));

/* ================= worksheet upload ================= */
$('#worksheet-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!sessionStart) startSession();
  $('#ocr-state').textContent = 'Reading your worksheet…';
  announce('Reading your worksheet. This can take a few seconds.');
  try {
    showWorksheet(await readWorksheet(file));
  } catch (err) {
    toast(err.message || 'I could not read that file.');
  } finally {
    $('#ocr-state').textContent = '';
  }
});

function showWorksheet(r) {
  tutor.loadWorksheet(r.items);
  const kindWord = { equation: 'Equation', problem: 'Problem', shape: 'Shape', text: 'Text' };
  $('#worksheet-box').hidden = false;
  $('#worksheet-list').innerHTML = r.items.map((it, i) => `<li><span>${kindWord[it.kind]}: ${esc(it.kind === 'equation' ? `y = ${it.expr}` : it.source || it.text)}</span>${it.notes?.length ? ` <span class="muted small">(${esc(it.notes.join('; '))})</span>` : ''} <button class="btn small" data-item="${i + 1}">Explore</button></li>`).join('');
  const notes = [];
  if (r.diagram?.likelyDiagram) notes.push("This page also seems to have a picture, graph, or diagram. I can't read pictures reliably, so I won't guess at it. If it's a graph, ask for its equation and type it in, or ask your teacher for a tactile or text version.");
  if (r.figureRefs?.length && !r.diagram?.likelyDiagram) notes.push(`${r.figureRefs.length === 1 ? 'One question refers' : `${r.figureRefs.length} questions refer`} to a diagram or figure ("${r.figureRefs[0].slice(0, 80)}"). I can't see that diagram, so I won't guess at it. Ask your teacher for a tactile or text version, or tell me its measurements and I'll build it for you to explore.`);
  if (r.lowConfidence) notes.push('Some of the text was hard to read, so double-check what I found.');
  $('#worksheet-note').textContent = notes.join(' ');
  showSideTab('explore', false);
  let msg = r.items.length
    ? `I found ${r.items.length} thing${r.items.length > 1 ? 's' : ''} on your worksheet. ${r.items.slice(0, 5).map((it, i) => `${i + 1}: ${it.kind === 'equation' ? `the equation y equals ${it.speech}` : it.speech}.`).join(' ')} Say "explore item 1", or use the Explore buttons.`
    : "I couldn't find any equations or problems I can work with on this page.";
  if (notes.length) msg += ` ${notes.join(' ')}`;
  addMessage('you', '📄 Uploaded a worksheet.');
  queue = queue.then(() => { tutor.begin(); return tutor.say(msg); });
}
$('#worksheet-list').addEventListener('click', (e) => { const b = e.target.closest('[data-item]'); if (b) handleInput(`explore item ${b.dataset.item}`); });

/* ================= side panel tabs ================= */
function showSideTab(which, focus = true) {
  for (const [id, panel] of [['explore', '#panel-explore'], ['progress', '#panel-progress']]) {
    const tab = $(`#tab-${id}`), on = id === which;
    tab.setAttribute('aria-selected', String(on)); tab.tabIndex = on ? 0 : -1; tab.classList.toggle('active', on);
    $(panel).hidden = !on;
    if (on && focus) tab.focus();
  }
  if (which === 'progress') renderProgress();
}
$('#tab-explore').addEventListener('click', () => showSideTab('explore'));
$('#tab-progress').addEventListener('click', () => showSideTab('progress'));
$('.side-tabs').addEventListener('keydown', (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
    e.preventDefault();
    showSideTab($('#tab-explore').getAttribute('aria-selected') === 'true' ? 'progress' : 'explore');
  }
});

/* ================= accessibility dialog ================= */
function applyA11y() {
  document.documentElement.style.fontSize = `${Math.round(a11y.text * 100)}%`;
  document.body.classList.toggle('hc', !!a11y.contrast);
  document.body.classList.toggle('reduce-motion', !!a11y.motion);
  $('#chat').setAttribute('aria-live', a11y.sr ? 'polite' : 'off');
  voice.muted = userMute || a11y.sr;
  gsSettings.stepDivisions = Number(a11y.steps) || 20;
  gsSettings.verbosity = a11y.verbosity === 'auto' ? progress.explanationLevel() : a11y.verbosity;
  haptics.enabled = !!a11y.haptics;
  audio.setVolume(a11y.volume);
  if (scene.objects.length && board.sceneShown) drawNow();
}

function syncA11yForm() {
  const set = (id, v) => { const el = $(id); if (el.type === 'checkbox') el.checked = !!v; else el.value = v; };
  set('#a-contrast', a11y.contrast); set('#a-text', a11y.text); set('#a-large', a11y.large); set('#a-motion', a11y.motion);
  set('#a-sr', a11y.sr); set('#a-verbosity', a11y.verbosity); set('#a-singlekey', a11y.singleKey);
  set('#a-volume', a11y.volume); set('#a-fmin', a11y.fmin); set('#a-fmax', a11y.fmax); set('#a-speed', a11y.sweepSeconds);
  set('#a-steps', String(a11y.steps)); set('#a-stereo', a11y.stereo); set('#a-width', a11y.stereoWidth); set('#a-cues', a11y.cues); set('#a-haptics', a11y.haptics);
  $('#a-text-out').textContent = `${Math.round(a11y.text * 100)}%`;
  $('#a-fmin-out').textContent = `${a11y.fmin} Hz`;
  $('#a-fmax-out').textContent = `${a11y.fmax} Hz`;
  $('#a-speed-out').textContent = `${fmt(a11y.sweepSeconds, 1)} seconds`;
  $('#a-width').disabled = !a11y.stereo;
  const hs = haptics.status();
  $('#a-haptics-status').textContent = hs.message;
  $('#a-haptics-test').disabled = !hs.available;
}
haptics.onChange(() => syncA11yForm());

const A11Y_FIELDS = { '#a-contrast': 'contrast', '#a-text': 'text', '#a-large': 'large', '#a-motion': 'motion', '#a-sr': 'sr', '#a-verbosity': 'verbosity', '#a-singlekey': 'singleKey',
  '#a-volume': 'volume', '#a-fmin': 'fmin', '#a-fmax': 'fmax', '#a-speed': 'sweepSeconds', '#a-steps': 'steps', '#a-stereo': 'stereo', '#a-width': 'stereoWidth', '#a-cues': 'cues', '#a-haptics': 'haptics' };
for (const [sel, key] of Object.entries(A11Y_FIELDS)) {
  $(sel).addEventListener(sel === '#a-verbosity' || sel === '#a-steps' ? 'change' : 'input', (e) => {
    const el = e.target;
    a11y[key] = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' && key !== 'steps' ? el.value : Number(el.value);
    if (key === 'fmin' && a11y.fmin >= a11y.fmax - 100) a11y.fmin = a11y.fmax - 100;
    if (key === 'fmax' && a11y.fmax <= a11y.fmin + 100) a11y.fmax = a11y.fmin + 100;
    applyA11y(); syncA11yForm(); saveA11y();
    previewSetting(key);
    if (key === 'sr') { renderProgress(); announce(a11y.sr ? 'Screen reader mode on. The tutor will speak through your screen reader.' : 'Screen reader mode off. The tutor will use its own voice.'); }
  });
}
function playTestSweep() {
  const o = scene.active?.kind === 'function' ? scene.active : createFunction('x^2 - 4');
  audio.sweep([o]);
}
// Each sound setting plays a short sample once the slider settles, so the change can be heard right away.
let previewTimer = 0;
function previewSetting(key) {
  clearTimeout(previewTimer);
  previewTimer = setTimeout(() => {
    const side = a11y.stereo ? a11y.stereoWidth : 0;
    switch (key) {
      case 'volume': audio.tone({ freq: Math.sqrt(a11y.fmin * a11y.fmax), dur: 0.35 }); break;
      case 'fmin': audio.tone({ freq: a11y.fmin, dur: 0.4 }); break;
      case 'fmax': audio.tone({ freq: a11y.fmax, dur: 0.4 }); break;
      case 'stereo': case 'stereoWidth':
        audio.tone({ freq: 520, pan: -side, dur: 0.25 }); audio.tone({ freq: 520, pan: side, dur: 0.25, at: 0.35 }); break;
      case 'cues': if (a11y.cues) { audio.cue('root'); audio.cue('vertex', 0, 0.4); } break;
      case 'sweepSeconds': playTestSweep(); break;
      case 'steps': announce(`Arrow keys now move ${a11y.steps} steps across the graph.`); break;
      default: break;
    }
  }, 250);
}
$('#a-test-sound').addEventListener('click', playTestSweep);
$('#a-haptics-test').addEventListener('click', () => haptics.connected().forEach((d) => d.play([120, 80, 120])));
$('#btn-a11y').addEventListener('click', () => { syncA11yForm(); $('#a11y').showModal(); });
$('#btn-keys').addEventListener('click', () => $('#keys').showModal());

/* ================= keyboard shortcuts ================= */
// Single letters work when "single-key shortcuts" is on (the default). Alt+Shift+letter
// always works, so screen reader users can turn single keys off without losing anything.
function stopEverything() { tutor.interrupt(voice.spokenIndex); voice.cancelSpeech(); gs.stop(); renderCaption(voice.spokenIndex, true); }
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea') || document.querySelector('dialog[open]')) return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); board.undo(); return; }
  if (e.key === 'Escape') { stopEverything(); return; }
  const combo = e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey;
  const single = a11y.singleKey && !e.altKey && !e.ctrlKey && !e.metaKey;
  if (!combo && !single) return;
  if (e.target.closest('button, a, [role="tab"]') && (e.key === ' ' || e.key === 'Enter')) return;
  const k = e.code?.startsWith('Key') ? e.code.slice(3).toLowerCase() : e.key.toLowerCase();
  const actions = {
    m: toggleMic, s: toggleScreen, h: () => handleInput('hint'),
    g: () => { surface.focus(); if (scene.objects.length) drawNow(); announce(scene.active ? (scene.active.kind === 'function' ? `Graph explorer. ${gs.where()}` : `Shape explorer. ${gs.where()}`) : 'Graph explorer. Nothing graphed yet.'); },
    p: togglePlay, t: () => input.focus(), r: () => handleInput('repeat that'),
    a: () => { syncA11yForm(); $('#a11y').showModal(); },
  };
  if (e.key === '?' || (combo && e.code === 'Slash')) { e.preventDefault(); $('#keys').showModal(); return; }
  if (actions[k]) { e.preventDefault(); actions[k](); }
});

/* ================= start ================= */
function begin() {
  skillFilter = progress.focus || 'All';
  applyA11y();
  renderProgress();
  queue = queue.then(() => tutor.greet());
}

if (!progress.profile) {
  const dlg = $('#welcome');
  dlg.showModal();
  dlg.addEventListener('close', () => {
    const f = new FormData($('#welcome-form'));
    progress.setProfile({ name: String(f.get('name') || '').trim().slice(0, 24), grade: Number(f.get('grade') ?? 8), focus: String(f.get('focus') || 'All') });
    a11y.sr = f.get('speech') === 'sr';
    a11y.text = Number(f.get('text') || 1);
    a11y.contrast = f.get('contrast') === 'on';
    applyA11y(); saveA11y();
    begin();
  }, { once: true });
} else {
  begin();
}
