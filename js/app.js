// app.js
// Connects the pieces: screen watcher, voice, whiteboard, tutor engine,
// and the progress dashboard.

import { Whiteboard } from './whiteboard.js';
import { Voice } from './voice.js';
import { ScreenWatcher } from './screen.js';
import { Tutor } from './tutor.js';
import { Progress, expectedMastery, MASTERY, STATUS_LABEL } from './progress.js';
import { TOPICS, topicById } from './curriculum.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const progress = new Progress();
const board = new Whiteboard($('#board'), $('#tutor-pen'));
let chartTopic = null;
let idleCheckIns = true;
let sessionStart = null;

/* ---------- conversation ---------- */
function addMessage(who, text) {
  const div = document.createElement('div');
  div.className = `msg ${who}`;
  div.innerHTML = `<span class="who">${who === 'tutor' ? 'Tutor' : 'You'}</span>${esc(text)}`;
  const chat = $('#chat');
  chat.appendChild(div);
  chat.scrollTop = chat.scrollHeight;
}

const voice = new Voice({
  onFinal: (text) => { $('#interim').textContent = ''; handleInput(text); },
  onInterim: (text) => { $('#interim').textContent = `“${text}…”`; },
  onState: (state) => {
    const pill = $('#pill-mic');
    pill.className = `pill ${state === 'listening' ? 'on' : state === 'speaking' ? 'busy' : state === 'denied' ? 'err' : ''}`;
    pill.lastChild.textContent = { listening: 'Listening', speaking: 'Tutor speaking', denied: 'Mic blocked', off: 'Mic off' }[state] || 'Mic off';
    $('#btn-mic').textContent = voice.listening ? '⏹️ Stop talking' : '🎙️ Start talking';
    $('#btn-mic').classList.toggle('primary', !voice.listening);
    if (state === 'denied') addMessage('tutor', 'I could not use your microphone. Check your browser permissions, or just type to me.');
  },
});

const tutor = new Tutor({
  board,
  progress,
  say: async (text) => {
    addMessage('tutor', text);
    $('#caption').textContent = text;
    await voice.speak(text);
  },
  onUpdate: (u) => {
    if (u.rate) { voice.rate = Math.max(0.6, Math.min(1.5, voice.rate + u.rate)); $('#set-rate').value = voice.rate; }
    if (u.topic) { chartTopic = u.topic; $('#topic-chip').textContent = topicById(u.topic).name; renderProgress(); }
    if (u.recorded || u.showProgress) renderProgress();
    if (u.readScreen) readScreen(true);
  },
});

let queue = Promise.resolve();
function handleInput(text) {
  addMessage('you', text);
  if (!sessionStart) startSession();
  // If the learner talks while the tutor is mid-explanation, stop and listen.
  tutor.interrupt();
  voice.cancelSpeech();
  queue = queue.then(async () => {
    const r = await tutor.hear(text);
    if (r === 'stop') { voice.cancelSpeech(); }
  }).catch((e) => console.error(e));
}

$('#chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#chat-input');
  if (input.value.trim()) handleInput(input.value.trim());
  input.value = '';
});
$$('.chip[data-say]').forEach((b) => b.addEventListener('click', () => handleInput(b.dataset.say)));

/* ---------- session timer ---------- */
function startSession() {
  sessionStart = Date.now();
  setInterval(() => {
    const s = Math.floor((Date.now() - sessionStart) / 1000);
    $('#pill-time').textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }, 1000);
}
window.addEventListener('pagehide', () => { if (sessionStart) progress.logSession((Date.now() - sessionStart) / 60000); });

/* ---------- microphone ---------- */
function toggleMic() {
  if (!voice.canListen) {
    addMessage('tutor', "Your browser doesn't support voice input. Try Chrome or Edge, or just type your messages.");
    return;
  }
  if (voice.listening) voice.stop(); else { voice.start(); if (!sessionStart) startSession(); }
}
$('#btn-mic').addEventListener('click', toggleMic);

/* ---------- screen sharing ---------- */
const screen = new ScreenWatcher($('#screen-video'), {
  onActivity: (lvl) => { $('#activity-bar').style.width = `${Math.min(100, lvl * 2500)}%`; },
  onIdle: () => { if (idleCheckIns && !voice.speaking) queue = queue.then(() => tutor.noticeIdle()); },
  onText: (text, forced) => { if (!voice.speaking || forced) queue = queue.then(() => tutor.noticeScreen(text, forced)); },
  onStop: () => setScreenUI(false),
  onOcrState: (s) => { $('#ocr-state').textContent = { loading: 'Getting ready to read your screen…', ready: '', error: 'Screen reading unavailable' }[s] || ''; },
});

function setScreenUI(on) {
  $('#pill-screen').className = `pill ${on ? 'on' : ''}`;
  $('#pill-screen').lastChild.textContent = on ? 'Screen shared' : 'Screen off';
  $('#btn-screen').textContent = on ? '⏹️ Stop sharing' : '🖥️ Share screen';
  $('#screen-empty').hidden = on;
  $('#btn-read').disabled = !on;
  $('#btn-snap').disabled = !on;
}

async function toggleScreen() {
  if (screen.active) { screen.stop(); return; }
  if (!screen.supported) { addMessage('tutor', "Screen sharing isn't supported in this browser. Try a desktop version of Chrome, Edge, or Firefox."); return; }
  try {
    await screen.start();
    setScreenUI(true);
    if (!sessionStart) startSession();
    tutor.begin();
    tutor.say("Thanks, I can see your screen now. Keep working, and I'll jump in if I notice something I can help with.");
  } catch {
    addMessage('tutor', 'Screen sharing was cancelled. You can try again any time.');
  }
}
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

/* ---------- whiteboard tools ---------- */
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

/* ---------- progress dashboard ---------- */
const STATUS_CLASS = { new: '', ahead: 'good', 'on-track': 'ok', behind: 'warn' };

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
    : `${topic.name}: ${Math.round(pace.mastery * 100)}% mastery vs. ${Math.round(pace.expected * 100)}% expected after ${pace.n} problem${pace.n === 1 ? '' : 's'}. Grade ${ov.grade} readiness: ${ov.mastered.length}/${ov.gradeTopics.length} skills.`;

  $('#stat-total').textContent = ov.total;
  $('#stat-acc').textContent = ov.accuracy === null ? '–' : `${Math.round(ov.accuracy * 100)}%`;
  $('#stat-speed').textContent = ov.speed === null ? '–' : ov.speed <= 1 ? `${Math.round((1 - ov.speed) * 100)}% faster` : `${Math.round((ov.speed - 1) * 100)}% slower`;
  $('#grade-label').textContent = `· grade ${ov.grade}`;
  $('#chart-topic').textContent = `· ${topic.name}`;

  const ul = $('#skills');
  ul.innerHTML = '';
  for (const t of TOPICS) {
    const p = progress.pace(t.id);
    const locked = !t.prereqs.every((q) => progress.skill(q).mastery >= 0.6);
    const li = document.createElement('li');
    li.className = `${t.id === id ? 'current' : ''} ${locked ? 'locked' : ''}`;
    li.innerHTML = `
      <button class="skill" data-id="${t.id}" title="${locked ? 'Recommended after: ' + t.prereqs.map((q) => topicById(q).name).join(', ') : 'Learn ' + t.name}">
        <span class="skill-name">${locked ? '🔒 ' : ''}${t.name}<small>${t.subject} · gr ${t.grade}${t.grade > ov.grade ? ' · stretch' : ''}</small></span>
        <span class="bar"><span class="fill ${STATUS_CLASS[p.status]}" style="width:${Math.round(p.mastery * 100)}%"></span><span class="mark" style="left:${Math.round(p.expected * 100)}%" title="Expected"></span><span class="goal" style="left:${MASTERY * 100}%"></span></span>
      </button>`;
    ul.appendChild(li);
  }
  drawChart(id);
}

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
  const dark = window.matchMedia('(prefers-color-scheme: dark)').matches || document.body.classList.contains('studio');
  c.clearRect(0, 0, W, H);
  c.font = '18px Inter, system-ui, sans-serif';
  c.fillStyle = dark ? '#94a3b8' : '#475569';
  c.strokeStyle = dark ? 'rgba(148,163,184,0.18)' : 'rgba(71,85,105,0.15)';
  c.lineWidth = 1;
  for (const v of [0, 0.5, 1]) { c.beginPath(); c.moveTo(P, Y(v)); c.lineTo(W - 12, Y(v)); c.stroke(); c.fillText(`${v * 100}`, 2, Y(v) + 6); }
  c.fillText('problems →', W - 120, H - 6);
  // goal line
  c.setLineDash([2, 6]); c.strokeStyle = '#facc15'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(P, Y(MASTERY)); c.lineTo(W - 12, Y(MASTERY)); c.stroke();
  // expected
  c.setLineDash([8, 6]); c.strokeStyle = '#94a3b8'; c.lineWidth = 3;
  c.beginPath();
  for (let i = 0; i <= n; i++) { const x = X(i), y = Y(expectedMastery(i)); i ? c.lineTo(x, y) : c.moveTo(x, y); }
  c.stroke();
  c.setLineDash([]);
  // actual
  const pts = [0.2, ...hist];
  c.strokeStyle = '#34d399'; c.lineWidth = 4;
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

/* ---------- settings ---------- */
const settings = $('#settings');
$('#btn-settings').addEventListener('click', () => {
  const sel = $('#set-voice');
  sel.innerHTML = voice.voices().map((v) => `<option ${voice.voice?.name === v.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('') || '<option>Default</option>';
  $('#set-grade').value = String(progress.profile?.grade ?? 8);
  settings.showModal();
});
$('#set-voice').addEventListener('change', (e) => voice.setVoiceByName(e.target.value));
$('#set-rate').addEventListener('input', (e) => { voice.rate = Number(e.target.value); });
$('#set-draw').addEventListener('input', (e) => { board.speed = Number(e.target.value); });
$('#set-mute').addEventListener('change', (e) => { voice.muted = e.target.checked; if (voice.muted) voice.cancelSpeech(); });
$('#set-barge').addEventListener('change', (e) => { voice.bargeIn = e.target.checked; });
$('#set-ocr').addEventListener('change', (e) => { screen.ocrEnabled = e.target.checked; });
$('#set-idle').addEventListener('change', (e) => { idleCheckIns = e.target.checked; });
$('#set-grade').addEventListener('change', (e) => { progress.setProfile({ ...progress.profile, grade: Number(e.target.value) }); renderProgress(); });

/* ---------- keyboard shortcuts ---------- */
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea') || document.querySelector('dialog[open]')) return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); board.undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'm') toggleMic();
  else if (k === 's') toggleScreen();
  else if (k === 'h') handleInput('hint');
  else if (e.key === 'Escape') voice.cancelSpeech();
});

/* ---------- start ---------- */
function begin() {
  renderProgress();
  queue = queue.then(() => tutor.greet());
}

if (!progress.profile) {
  const dlg = $('#welcome');
  dlg.showModal();
  dlg.addEventListener('close', () => {
    const f = new FormData($('#welcome-form'));
    progress.setProfile({ name: String(f.get('name') || '').trim().slice(0, 24), grade: Number(f.get('grade') || 8) });
    begin();
  }, { once: true });
} else {
  begin();
}
