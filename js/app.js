// app.js
// Connects the pieces: screen watcher, voice, whiteboard, tutor engine,
// and the progress dashboard.

import { Whiteboard } from './whiteboard.js';
import { Voice } from './voice.js';
import { ScreenWatcher } from './screen.js';
import { Tutor } from './tutor.js';
import { Progress, expectedMastery, MASTERY, STATUS_LABEL } from './progress.js';
import { TOPICS, topicById, SUBJECTS, gradeLabel, gradeShort } from './curriculum.js';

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
  const shown = text.length > 420 ? `${text.slice(0, 400)}… (${text.split(/\s+/).length} words)` : text;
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
  if (voice.listening) { voice.stop(); return; }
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
  $('#subject-tabs').innerHTML = tabs.map((s) => `<button role="tab" class="tab ${s === skillFilter ? 'active' : ''}" aria-selected="${s === skillFilter}" data-s="${esc(s)}">${s === 'Computer Science' ? 'CS' : s}</button>`).join('');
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
        <span class="skill-name"><span>${locked ? '🔒 ' : ''}${esc(t.name)}</span><small>${skillFilter === 'All' ? esc(t.subject === 'Computer Science' ? 'CS' : t.subject) + ' · ' : ''}${gradeShort(t.grade)}${t.grade > ov.grade ? ' · stretch' : ''}</small></span>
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
    mute: voice.muted, rate: voice.rate, draw: board.speed, barge: voice.allowInterruptions,
    ocr: screen.ocrEnabled, idle: idleCheckIns, voice: voice.userPickedVoice ? voice.voice?.name : undefined,
  }));
}
if (saved.mute !== undefined) { voice.muted = saved.mute; $('#set-mute').checked = saved.mute; }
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
  $('#set-focus').value = progress.profile?.focus || 'All';
  settings.showModal();
});
$('#set-voice').addEventListener('change', (e) => voice.setVoiceByName(e.target.value));
$('#set-rate').addEventListener('input', (e) => { voice.rate = Number(e.target.value); });
$('#set-draw').addEventListener('input', (e) => { board.speed = Number(e.target.value); });
$('#set-mute').addEventListener('change', (e) => { voice.muted = e.target.checked; if (voice.muted) voice.cancelSpeech(); saveSettings(); });
$('#set-barge').addEventListener('change', (e) => { voice.allowInterruptions = e.target.checked; });
$('#set-ocr').addEventListener('change', (e) => { screen.ocrEnabled = e.target.checked; });
$('#set-idle').addEventListener('change', (e) => { idleCheckIns = e.target.checked; });
$('#set-grade').addEventListener('change', (e) => { progress.setProfile({ ...progress.profile, grade: Number(e.target.value) }); renderProgress(); });
$('#set-focus').addEventListener('change', (e) => { progress.setProfile({ ...progress.profile, focus: e.target.value }); skillFilter = e.target.value; chartTopic = null; renderProgress(); });

/* ================= keyboard shortcuts ================= */
document.addEventListener('keydown', (e) => {
  if (e.target.matches('input, select, textarea') || document.querySelector('dialog[open]')) return;
  if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); board.undo(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'm') toggleMic();
  else if (k === 's') toggleScreen();
  else if (k === 'h') handleInput('hint');
  else if (e.key === 'Escape') { tutor.interrupt(voice.spokenIndex); voice.cancelSpeech(); }
});

/* ================= start ================= */
function begin() {
  skillFilter = progress.focus || 'All';
  renderProgress();
  queue = queue.then(() => tutor.greet());
}

if (!progress.profile) {
  const dlg = $('#welcome');
  dlg.showModal();
  dlg.addEventListener('close', () => {
    const f = new FormData($('#welcome-form'));
    progress.setProfile({ name: String(f.get('name') || '').trim().slice(0, 24), grade: Number(f.get('grade') ?? 8), focus: String(f.get('focus') || 'All') });
    begin();
  }, { once: true });
} else {
  begin();
}
