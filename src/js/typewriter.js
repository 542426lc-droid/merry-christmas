
(() => {
  'use strict';
  const pattern = /\/\/.*|\/\*.*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|function|new|return|if|else|for|while|of|in|class|async|await|import|from|void|break|continue|throw|try|catch|true|false|null|uniform|varying|float|vec[234]|int)\b|\b(?:0x[0-9a-fA-F]+|\d+(?:\.\d+)?)(?:e[+-]?\d+)?\b/g;

  window.createSceneTypewriter = function createSceneTypewriter(texture, sourceNode) {
    const rawText = sourceNode.type === 'text/plain'
      ? new TextDecoder().decode(Uint8Array.from(atob(sourceNode.textContent.trim()), character => character.charCodeAt(0)))
      : sourceNode.textContent.replace(/^\r?\n/, '');
    const source = rawText.replace(/\r\n$|[\r\n]$/, '').split(/\r\n|\n|\r/);
    const scroll = texture.querySelector('.code-scroll');
    const caret = document.createElement('i');
    caret.className = 'code-caret';
    const linePause = .051, scrollTime = .114;
    let index = -1, column = 0, wait = 0, slide = 0, rows = 26, lineHeight = 20, rowWidth = 400, lastMeasureCol = 0;
    let row, active = false;

    function paint(node, text) {
      const fragment = document.createDocumentFragment();
      let end = 0;
      for (const token of text.matchAll(pattern)) {
        if (token.index > end) fragment.append(text.slice(end, token.index));
        const item = document.createElement('span');
        const first = token[0][0];
        const kind = first === '/' ? 'comment' : /['"`]/.test(first) ? 'string' : /\d/.test(first) ? 'number' : 'keyword';
        item.className = `code-${kind}`;
        item.textContent = token[0];
        fragment.append(item);
        end = token.index + token[0].length;
      }
      if (end < text.length) fragment.append(text.slice(end));
      node.replaceChildren(fragment);
    }

    function size() {
      const css = getComputedStyle(texture);
      rows = Number.parseInt(css.getPropertyValue('--rows'), 10) || 26;
      lineHeight = Number.parseFloat(css.lineHeight) || 20;
      rowWidth = texture.clientWidth || 400;
    }

    function newRow() {
      if (row) { row.classList.remove('current'); row.scrollLeft = 0; }
      row = document.createElement('div');
      row.className = 'code-row current';
      scroll.append(row);
      while (scroll.childElementCount > rows + 1) scroll.firstElementChild.remove();
      row.append(caret);
    }

    function reset(instant) {
      index = -1;
      row = null;
      active = false;
      column = wait = slide = 0;
      scroll.replaceChildren();
      scroll.style.transform = '';
      if (!instant) return;
      for (index = Math.max(0, source.length - rows); index < source.length; index++) {
        newRow();
        paint(row, source[index]);
      }
      index = source.length;
    }

    function start() {
      if (index !== -1) return;
      index = 0;
      active = true;
      newRow();
    }

    function step(dt) {
      if (!active) return;
      let time = Math.min(dt, .104);
      if (slide > 0) {
        const consumed = Math.min(time, slide);
        slide = Math.max(0, slide - time);
        const remaining = slide / scrollTime;
        scroll.style.transform = slide ? `translateY(${lineHeight * remaining ** 1.8}px)` : '';
        time -= consumed;
      }
      wait += time;
      const text = source[index];
      let dirty = false;
      while (column < text.length) {
        const delay = /[;{},]/.test(text[column - 1] ?? '') ? .023 : .014;
        if (wait < delay) break;
        wait -= delay;
        column++;
        dirty = true;
      }
      if (dirty) {
        paint(row, text.slice(0, column));
        row.append(caret);
        if (column - lastMeasureCol >= 4 || column >= text.length) {
          lastMeasureCol = column;
          const targetScroll = Math.max(0, caret.offsetLeft - rowWidth * .61);
          if (Math.abs(row.scrollLeft - targetScroll) > 1) row.scrollLeft = targetScroll;
        }
      }
      if (column < text.length || wait < linePause) return;
      index = (index + 1) % source.length;
      column = 0;
      lastMeasureCol = 0;
      wait -= linePause;
      slide = scrollTime;
      newRow();
      scroll.style.transform = `translateY(${lineHeight}px)`;
    }

    size();
    return { size, reset, start, step };
  };
})();
