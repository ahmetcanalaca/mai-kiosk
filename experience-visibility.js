const ExperienceVisibility = (() => {
  const key = 'mai-kiosk-hidden-experiences';
  const releaseHidden = new Set(['invention']);
  const ids = Object.freeze(['photo', 'lab', 'podcast', 'toy', 'invention', 'arena'].filter(id => !releaseHidden.has(id)));
  const listeners = new Set();
  let hidden = new Set(), readError = false;

  function refresh() {
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (!Array.isArray(saved) || !saved.every(id => typeof id === 'string')) throw new Error('Invalid experience preferences.');
      hidden = new Set(saved);
      readError = false;
    } catch {
      if (!readError) console.warn('Saved experience visibility preferences could not be read.');
      readError = true;
    }
  }
  const notify = () => listeners.forEach(listener => listener());
  refresh();
  window.addEventListener('storage', event => {
    if (event.key !== key && event.key !== null) return;
    refresh();
    notify();
  });

  return {
    ids,
    get readError() { return readError; },
    isVisible: id => !releaseHidden.has(id) && !hidden.has(id),
    setVisible(id, visible) {
      if (!ids.includes(id) || typeof visible !== 'boolean') throw new Error('Invalid experience visibility change.');
      refresh();
      const next = new Set(hidden);
      if (visible) next.delete(id);
      else next.add(id);
      localStorage.setItem(key, JSON.stringify([...next]));
      hidden = next;
      readError = false;
      notify();
    },
    subscribe(listener) { listeners.add(listener); },
  };
})();
