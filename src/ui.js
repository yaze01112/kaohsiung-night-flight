import { canRecord, createRecorder } from './recorder.js';

const $ = (s) => document.querySelector(s);
const fmt = (t) => `0:${String(Math.floor(t)).padStart(2, '0')}`;

export function createUI(player, canvas) {
  const play = $('#play'), seek = $('#seek'), time = $('#time');
  let resumeAfterDrag = false;

  const toggle = () => {
    if (player.recording) return;
    if (player.t >= player.duration) player.t = 0;
    player.playing = !player.playing;
  };
  const restart = () => { if (!player.recording) { player.t = 0; player.playing = true; } };
  play.onclick = toggle;
  canvas.onclick = toggle;
  $('#restart').onclick = restart;
  seek.addEventListener('pointerdown', () => { resumeAfterDrag = player.playing; player.playing = false; });
  seek.addEventListener('input', () => { player.t = +seek.value; });
  seek.addEventListener('change', () => { if (resumeAfterDrag && player.t < player.duration) player.playing = true; resumeAfterDrag = false; });
  addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !['BUTTON', 'SELECT'].includes(e.target.tagName)) { e.preventDefault(); toggle(); }
    if (e.key === 'r' && !e.ctrlKey && !e.metaKey) restart();
  });

  // 畫質：自動時顯示目前實際用的等級
  const q = $('#quality select'), autoOpt = q.options[0];
  q.value = player.quality.mode;
  q.onchange = () => { player.quality.set(q.value); q.blur(); };

  // 錄影
  const recBtn = $('#record'), label = $('#record .label'), note = $('#note');
  let noteTimer;
  const say = (text) => { note.textContent = text || ''; clearTimeout(noteTimer); if (text) noteTimer = setTimeout(() => { note.textContent = ''; }, 8000); };
  const recorder = createRecorder(player, canvas, ({ recording, error }) => {
    recBtn.classList.toggle('on', recording);
    label.textContent = recording ? '取消錄影' : '錄成影片';
    recBtn.setAttribute('aria-label', label.textContent);
    play.disabled = $('#restart').disabled = seek.disabled = q.disabled = recording;
    say(error || (recording ? '錄影中，約 42 秒後自動下載，請讓分頁留在最前面。' : ''));
  });
  if (!canRecord()) recBtn.hidden = true;
  recBtn.onclick = () => { if (player.recording) recorder.cancel(); else recorder.start(); };

  // 播放時閒置三秒就收起控制列
  let idle;
  const wake = () => { document.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { if (player.playing && !document.querySelector('.bar:focus-within :focus-visible')) document.body.classList.add('idle'); }, 3000); };
  for (const ev of ['pointermove', 'pointerdown', 'keydown']) addEventListener(ev, wake);
  wake();

  let was;
  return {
    update() {
      recorder.update();
      const name = player.recording ? autoOpt.textContent : `自動（${player.quality.now}）`;
      if (player.quality.mode === 'auto' && autoOpt.textContent !== name) autoOpt.textContent = name;
      seek.value = player.t;
      seek.style.setProperty('--p', `${(player.t / player.duration) * 100}%`);
      seek.setAttribute('aria-valuetext', `${Math.floor(player.t)} 秒`);
      const s = `${fmt(player.t)} / ${fmt(player.duration)}`;
      if (time.textContent !== s) time.textContent = s;
      if (was !== player.playing) {
        was = player.playing;
        play.dataset.state = was ? 'playing' : 'paused';
        play.setAttribute('aria-label', was ? '暫停' : '播放');
        if (!was) document.body.classList.remove('idle'); else wake();
      }
    },
  };
}
