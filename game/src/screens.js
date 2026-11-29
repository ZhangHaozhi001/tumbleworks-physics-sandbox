// TumbleWorks — the DOM overlays: title screen, challenge win toast, and
// the hint line. The game canvas stays underneath; overlays are plain DOM
// so they stay crisp in screenshots and cost no canvas code.
export function createScreens(doc, callbacks) {
  const title = doc.getElementById('title-screen');
  const startBtn = doc.getElementById('start-btn');
  const toast = doc.getElementById('toast');
  const hint = doc.getElementById('hint-line');

  startBtn.addEventListener('click', () => {
    title.classList.add('hidden');
    callbacks.onStart();
  });

  return {
    showTitle() {
      title.classList.remove('hidden');
    },
    hideTitle() {
      title.classList.add('hidden');
    },
    showToast(text, ms) {
      toast.textContent = text;
      toast.classList.remove('hidden');
      window.clearTimeout(toast._t);
      toast._t = window.setTimeout(() => toast.classList.add('hidden'), ms || 3200);
    },
    setHint(text) {
      hint.textContent = text;
    },
  };
}
