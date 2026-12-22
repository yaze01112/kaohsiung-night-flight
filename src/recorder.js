// 用 canvas.captureStream + MediaRecorder 把整段錄成影片檔
const TYPES = [
  ['video/mp4;codecs=avc1.640033', 'mp4'], ['video/mp4;codecs=avc1.4d0033', 'mp4'], ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9', 'webm'], ['video/webm;codecs=vp8', 'webm'], ['video/webm', 'webm'],
];
const TAIL = 1.5; // 片尾多留一點，字幕才不會一出現就結束
const SIZE = [1920, 1080], FPS = 60;

export const canRecord = () => typeof MediaRecorder !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype;

export function createRecorder(player, canvas, onState) {
  let rec = null, chunks = [], keep = true, ext = 'webm';

  const finish = (error) => {
    player.recording = false; player.lock(null); rec = null;
    onState({ recording: false, error });
  };
  const stop = (save, reason) => {
    if (!rec) return;
    keep = save; player.recording = false; player.playing = false;
    rec.reason = reason;
    if (rec.state !== 'inactive') rec.stop();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && rec) stop(false, '錄影中切換分頁會讓畫面停住，這次已取消。請重錄並讓分頁留在最前面。');
  });

  return {
    async start() {
      if (rec) return;
      const type = TYPES.find(([t]) => MediaRecorder.isTypeSupported(t));
      if (!type) return onState({ recording: false, error: '這個瀏覽器不支援影片錄製，請改用新版 Chrome 或 Edge。' });
      ext = type[1]; chunks = []; keep = true;
      player.playing = false; player.t = 0; player.hold = 0; player.lock(SIZE);
      const stream = canvas.captureStream(FPS);
      try {
        rec = new MediaRecorder(stream, { mimeType: type[0], videoBitsPerSecond: 10e6 });
      } catch { return finish('無法啟動錄影，請關閉其他佔用顯示卡的程式後再試一次。'); }
      const mine = rec;
      mine.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      mine.onerror = () => stop(false, '錄影中途發生錯誤，請再試一次。');
      mine.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (keep && chunks.length) {
          const blob = new Blob(chunks, { type: type[0].split(';')[0] }), url = URL.createObjectURL(blob), a = document.createElement('a');
          a.href = url; a.download = `kaohsiung-night-flight.${ext}`; a.click();
          setTimeout(() => URL.revokeObjectURL(url), 60000);
          player.lastRecording = blob;
        }
        finish(mine.reason);
      };
      player.recording = true;
      onState({ recording: true });
      mine.start(1000);
      player.playing = true;
    },
    cancel: () => stop(false),
    update() { if (rec && player.recording && player.ended && player.hold >= TAIL) stop(true); },
  };
}
