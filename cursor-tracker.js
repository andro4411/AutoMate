/* AutoTabClicker.com v1.8: stores last *real* pointer position in this tab.
   This file is injected via chrome.scripting.executeScript(world: 'MAIN').
   No global desktop cursor access, no polling messages, no network requests. */
(() => {
  'use strict';
  const KEY = '__autoTabClickerCursorV18';
  const MESSAGE = '__autoTabClickerCursorMessageV18';
  const existing = window[KEY];
  if (existing && typeof existing.cleanup === 'function') existing.cleanup();

  const last = {x:null, y:null};
  const isTop = window === window.top;
  const valid = value => typeof value === 'number' && Number.isFinite(value);

  // A nested frame's position is relative to its own viewport. Relay it to
  // the parent window, translating the point through the frame's border box.
  function publish(x, y) {
    if (!valid(x) || !valid(y) || x < 0 || y < 0) return;
    if (isTop) {
      last.x = x;
      last.y = y;
    } else {
      window.parent.postMessage({type:MESSAGE, x, y}, '*');
    }
  }
  function realMove(e) {
    if (!e.isTrusted || !valid(e.clientX) || !valid(e.clientY)) return;
    publish(e.clientX, e.clientY);
  }
  function fromChild(e) {
    const data = e.data;
    if (!data || data.type !== MESSAGE || !valid(data.x) || !valid(data.y)) return;
    if (data.x < 0 || data.y < 0) return;
    // Match the sender to its actual embedded frame. Never accept an arbitrary
    // coordinate from an unrelated window.
    const frames = document.querySelectorAll('iframe, frame');
    for (const frame of frames) {
      if (frame.contentWindow !== e.source) continue;
      const rect = frame.getBoundingClientRect();
      const scaleX = frame.offsetWidth ? rect.width / frame.offsetWidth : 1;
      const scaleY = frame.offsetHeight ? rect.height / frame.offsetHeight : 1;
      publish(rect.left + (frame.clientLeft + data.x) * scaleX,
              rect.top + (frame.clientTop + data.y) * scaleY);
      return;
    }
  }
  window.addEventListener('pointermove', realMove, {capture:true, passive:true});
  window.addEventListener('pointerrawupdate', realMove, {capture:true, passive:true});
  window.addEventListener('mousemove', realMove, {capture:true, passive:true});
  window.addEventListener('pointerdown', realMove, {capture:true, passive:true});
  window.addEventListener('pointerover', realMove, {capture:true, passive:true});
  window.addEventListener('mouseover', realMove, {capture:true, passive:true});
  window.addEventListener('message', fromChild);
  window[KEY] = {
    last,
    cleanup() {
      window.removeEventListener('pointermove', realMove, true);
      window.removeEventListener('pointerrawupdate', realMove, true);
      window.removeEventListener('mousemove', realMove, true);
      window.removeEventListener('pointerdown', realMove, true);
      window.removeEventListener('pointerover', realMove, true);
      window.removeEventListener('mouseover', realMove, true);
      window.removeEventListener('message', fromChild);
      delete window[KEY];
    }
  };
})();
