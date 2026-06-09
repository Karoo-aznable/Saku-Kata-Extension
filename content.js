// content.js - Saku Kata

let isDragging = false;
let dragMoved = false;
let startX, startY, startLeft, startTop;
let panelVisible = false;

// ── INJECT BUBBLE ──────────────────────────────────────
function injectBubble() {
  if (document.getElementById('saku-kata-bubble')) return;

  const bubble = document.createElement('div');
  bubble.id = 'saku-kata-bubble';
  bubble.textContent = '📖';
  bubble.title = 'Saku Kata';

  // Ambil posisi tersimpan
  chrome.storage.local.get('bubblePosition', (result) => {
    if (result.bubblePosition) {
      const savedLeft = parseInt(result.bubblePosition.left);
      const savedTop = parseInt(result.bubblePosition.top);
      const maxLeft = window.innerWidth - 60;
      const maxTop = window.innerHeight - 60;

      if (savedLeft <= maxLeft && savedTop <= maxTop && savedLeft >= 0 && savedTop >= 0) {
        bubble.style.top = result.bubblePosition.top;
        bubble.style.right = 'auto';
        bubble.style.left = result.bubblePosition.left;
        bubble.style.transform = 'none';
      }
    }
  });

  // ── DRAG ──────────────────────────────────────────────
  bubble.addEventListener('mousedown', (e) => {
    isDragging = true;
    dragMoved = false;
    bubble.classList.add('dragging');

    const rect = bubble.getBoundingClientRect();
    startX = e.clientX;
    startY = e.clientY;
    startLeft = rect.left;
    startTop = rect.top;

    bubble.style.right = 'auto';
    bubble.style.transform = 'none';
    bubble.style.left = startLeft + 'px';
    bubble.style.top = startTop + 'px';

    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDragging) return;

    const dx = e.clientX - startX;
    const dy = e.clientY - startY;

    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragMoved = true;
      // Sembunyikan panel saat drag
      hidePanel();
    }

    const newLeft = Math.min(Math.max(0, startLeft + dx), window.innerWidth - bubble.offsetWidth);
    const newTop = Math.min(Math.max(0, startTop + dy), window.innerHeight - bubble.offsetHeight);

    bubble.style.left = newLeft + 'px';
    bubble.style.top = newTop + 'px';
  });

  document.addEventListener('mouseup', () => {
    if (!isDragging) return;
    isDragging = false;
    bubble.classList.remove('dragging');

    chrome.storage.local.set({
      bubblePosition: {
        left: bubble.style.left,
        top: bubble.style.top
      }
    });

    if (!dragMoved) {
      togglePanel();
    }
  });

  document.body.appendChild(bubble);
  injectPanel();
}

// ── INJECT PANEL ───────────────────────────────────────
function injectPanel() {
  if (document.getElementById('saku-kata-panel')) return;

  const panel = document.createElement('iframe');
  panel.id = 'saku-kata-panel';
  panel.src = chrome.runtime.getURL('popup/popup.html');
  panel.style.cssText = `
    position: fixed;
    width: 320px;
    height: 85vh;
    border: none;
    border-radius: 12px;
    box-shadow: 0 8px 32px rgba(0,0,0,0.2);
    z-index: 2147483646;
    display: none;
    background: white;
    transition: opacity 0.15s ease;
  `;

  document.body.appendChild(panel);
}

// ── TOGGLE PANEL ───────────────────────────────────────
function togglePanel() {
  const panel = document.getElementById('saku-kata-panel');
  const bubble = document.getElementById('saku-kata-bubble');
  if (!panel || !bubble) return;

  if (panelVisible) {
    hidePanel();
  } else {
    showPanel();
  }
}

function showPanel() {
  const panel = document.getElementById('saku-kata-panel');
  const bubble = document.getElementById('saku-kata-bubble');
  if (!panel || !bubble) return;

  const bubbleRect = bubble.getBoundingClientRect();
  const panelWidth = 320;
  const panelHeight = window.innerHeight * 0.85;
  const margin = 12;

  // Tentukan posisi horizontal: kiri atau kanan bubble
  let left;
  if (bubbleRect.left > panelWidth + margin) {
    // Cukup ruang di kiri
    left = bubbleRect.left - panelWidth - margin;
  } else {
    // Tidak cukup ruang di kiri, taruh di kanan
    left = bubbleRect.right + margin;
  }

  // Tentukan posisi vertikal: usahakan sejajar bubble
  let top = bubbleRect.top + bubbleRect.height / 2 - panelHeight / 2;
  top = Math.max(10, Math.min(top, window.innerHeight - panelHeight - 10));

  panel.style.left = left + 'px';
  panel.style.top = top + 'px';
  panel.style.display = 'block';
  panelVisible = true;
}

function hidePanel() {
  const panel = document.getElementById('saku-kata-panel');
  if (!panel) return;
  panel.style.display = 'none';
  panelVisible = false;
}

// Tutup panel saat klik di luar
document.addEventListener('mousedown', (e) => {
  const panel = document.getElementById('saku-kata-panel');
  const bubble = document.getElementById('saku-kata-bubble');
  if (!panel || !bubble) return;

  if (!panel.contains(e.target) && !bubble.contains(e.target) && panelVisible) {
    hidePanel();
  }
});

// ── INIT ───────────────────────────────────────────────
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', injectBubble);
} else {
  injectBubble();
}