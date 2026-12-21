'use strict';
const TARGET_MS = 7000;
const TOLERANCE_MS = 50;
const $ = selector => document.querySelector(selector);
const body = document.body;
const action = $('#action');
const sound = $('#sound');
const help = $('#help');
const dialog = $('dialog');
const planet = $('.planet');
const shadow = $('#shadow');
const middle = $('#middle');
const inner = $('#inner');
let startTime, frame, completed, audio, output;
let enabled = true;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
function syncOrbit() {
  const orbit = $('.orbit');
  if (motion.matches || body.dataset.state !== 'idle') orbit.pauseAnimations();
  else orbit.unpauseAnimations();
}
motion.addEventListener('change',syncOrbit);
syncOrbit();

$('#range').textContent = '±' + (TOLERANCE_MS / 1000).toFixed(3) + '초';
help.onclick = () => dialog.showModal();
dialog.onclick = e => {
  const box = dialog.getBoundingClientRect();
  if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) dialog.close();
};

function enableAudio() {
  if (!enabled || !window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    output = audio.createGain();
    output.connect(audio.destination);
  }
  if (audio.state === 'suspended') audio.resume();
}

function chord(notes, duration, delay = 0, spacing = .12) {
  if (!audio || !enabled || document.hidden) return;
  notes.forEach((hz, index) => {
    const t = audio.currentTime + delay + index * spacing;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(.064, t + .022);
    gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
    osc.connect(gain).connect(output);
    osc.start(t);
    osc.stop(t + duration);
  });
}

function clearAudio() {
  if (!audio) return;
  output.disconnect();
  output = audio.createGain();
  output.connect(audio.destination);
}
sound.onclick = () => {
  enabled = !enabled;
  sound.setAttribute('aria-pressed', String(enabled));
  clearAudio();
  enableAudio();
  chord([660, 880], .32);
};

// The three circles reproduce the arcs in the original 300-unit SVG.
function drawMoon(progress) {
  shadow.setAttribute('cx', 380 - 140 * progress);
  middle.setAttribute('opacity', .81 * progress ** 1.45);
  inner.setAttribute('opacity', .71 * progress ** 1.8);
}

function illuminate() {
  if (completed) return;
  completed = true;
  planet.classList.add('lit');
  chord([1046.5, 1568], 1.3);
}

const timer = $('#timer');

function seconds(ms) {
  return (Math.round(ms) / 1000).toFixed(3).padStart(6, '0');
}

// Rendering never advances the clock. Stop always samples the input time independently.
function renderFrame() {
  const elapsed = performance.now() - startTime;
  timer.textContent = seconds(elapsed);
  if (!completed) {
    drawMoon(Math.min(1, elapsed / TARGET_MS));
    if (elapsed >= TARGET_MS) illuminate();
  }
  frame = requestAnimationFrame(renderFrame);
}

function start(now) {
  startTime = now;
  body.dataset.state = 'running';
  syncOrbit();
  help.disabled = true;
  $('h2').replaceChildren();
  $('#message').replaceChildren();
  $('#score').replaceChildren();

  action.focus({preventScroll:true});
  action.querySelector('b').textContent = '정지';
  renderFrame();
  enableAudio();
  chord([329.63,493.88,659.25], .72, 0, .085);
}

function stop(now) {
  cancelAnimationFrame(frame);
  const elapsed = Math.round(now - startTime);
  timer.textContent = seconds(elapsed);
  const delta = elapsed - TARGET_MS;
  const won = Math.abs(delta) <= TOLERANCE_MS;
  drawMoon(won ? 1 : Math.min(1, elapsed / TARGET_MS));
  body.dataset.timing = delta > 0 ? 'late' : 'early';
  body.dataset.state = won ? 'won' : 'lost';
  help.disabled = false;
  if (won) {
    illuminate();

    chord([261.63,392,523.25,659.25,987.77], 3.8, .92, .24);
  } else {
    chord([329.63,246.94,164.81], 3.1, .5, .36);
    timer.textContent = '';
    $('h2').textContent = '달에 데려다주지 못해 미안해….';
    $('#message').textContent = '내가 널 달에 데려다줄게';
    action.querySelector('b').textContent = '다시 도전';
    return;
  }
  $('h2').textContent = '“이번엔, 달에 닿았어.”';
  $('#message').textContent = 'LUNA는 기술로 일상의 불편을 해결합니다.';
  const time = document.createElement('strong');
  const status = document.createElement('span');
  status.textContent = '성공';
  const unit = document.createElement('small');
  unit.textContent = '초';
  time.append(seconds(elapsed), unit);
  const difference = delta === 0 ? '정확히 일치' :
    (Math.abs(delta)/1000).toFixed(3) + '초 ' + (delta < 0 ? '빠름' : '늦음');
  const offset = document.createElement('span');
  offset.textContent = difference;
  $('#score').append(status, time, offset);
  action.querySelector('b').textContent = '다시 도전';
}

function reset() {
  cancelAnimationFrame(frame);
  clearAudio();
  completed = false;
  planet.classList.remove('lit');
  body.dataset.state = 'idle';
  delete body.dataset.timing;
  $('.orbit').setCurrentTime(0);
  syncOrbit();
  drawMoon(0);
  timer.textContent = seconds(0);
  $('h2').replaceChildren();
  $('#message').replaceChildren();
  $('#score').replaceChildren();

  action.querySelector('b').textContent = '시작하기';
}

function activate() {
  const now = performance.now();
  switch (body.dataset.state) {
    case 'idle': start(now); break;
    case 'running': stop(now); break;
    default: reset();
  }
}

action.onclick = activate;
// The visible scene can be tapped to return before the replay button fades in.
document.addEventListener('click', e => {
  if (!['won','lost'].includes(body.dataset.state) || dialog.open) return;
  if (e.target.closest('header,dialog,button')) return;
  reset();
});
document.addEventListener('keydown', e => {
  if (dialog.open || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.code !== 'Space' && e.code !== 'Enter') return;
  if (e.target.closest('button') && e.target !== action && !(e.code === 'Space' && body.dataset.state === 'running')) {
    if (e.repeat) e.preventDefault();
    return;
  }
  e.preventDefault();
  if (!e.repeat) activate();
});
