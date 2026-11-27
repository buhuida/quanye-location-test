const viewport = document.querySelector('#art-viewport');
const image = document.querySelector('#art-map');
let zoom = 1;
let pan = { x: 0, y: 0 };
const pointers = new Map();
let gesture;

function fitScale() {
  return Math.min(viewport.clientWidth / 1200, viewport.clientHeight / 1200) * .96;
}

function render() {
  const scale = fitScale() * zoom;
  const maxX = Math.max(0, (1200 * scale - viewport.clientWidth) / 2) + viewport.clientWidth * .4;
  const maxY = Math.max(0, (1200 * scale - viewport.clientHeight) / 2) + viewport.clientHeight * .4;
  pan.x = Math.max(-maxX, Math.min(maxX, pan.x));
  pan.y = Math.max(-maxY, Math.min(maxY, pan.y));
  image.style.transform = `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${scale})`;
  document.querySelector('#zoom-label').textContent = zoom === 1 ? '全图' : `${Math.round(zoom * 100)}%`;
  document.querySelector('#art-zoom-in').disabled = zoom >= 5;
  document.querySelector('#art-zoom-out').disabled = zoom <= 1;
}

function setZoom(nextZoom) {
  zoom = Math.min(5, Math.max(1, nextZoom));
  if (zoom === 1) pan = { x: 0, y: 0 };
  render();
}

document.querySelector('#art-zoom-in').addEventListener('click', () => setZoom(zoom * 1.35));
document.querySelector('#art-zoom-out').addEventListener('click', () => setZoom(zoom / 1.35));
document.querySelector('#art-fit').addEventListener('click', () => { pan = { x: 0, y: 0 }; setZoom(1); });
viewport.addEventListener('wheel', event => { event.preventDefault(); setZoom(zoom * (event.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
viewport.addEventListener('dblclick', event => { if (!event.target.closest('button')) setZoom(zoom === 1 ? 2 : 1); });

function beginGesture() {
  const points = [...pointers.values()];
  if (points.length === 1) gesture = { x: points[0].x, y: points[0].y, pan: { ...pan } };
  if (points.length >= 2) gesture = { distance: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y), zoom };
}

viewport.addEventListener('pointerdown', event => {
  if (event.target.closest('button, a') || event.button !== 0) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  viewport.setPointerCapture(event.pointerId);
  viewport.classList.add('dragging');
  beginGesture();
});
viewport.addEventListener('pointermove', event => {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  const points = [...pointers.values()];
  if (points.length >= 2 && gesture.distance) {
    const gap = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    setZoom(gesture.zoom * gap / Math.max(gesture.distance, 1));
  } else if (points.length === 1 && gesture.pan) {
    pan.x = gesture.pan.x + points[0].x - gesture.x;
    pan.y = gesture.pan.y + points[0].y - gesture.y;
    render();
  }
});
function endGesture(event) {
  pointers.delete(event.pointerId);
  if (pointers.size) beginGesture();
  else { gesture = null; viewport.classList.remove('dragging'); }
}
viewport.addEventListener('pointerup', endGesture);
viewport.addEventListener('pointercancel', endGesture);
image.addEventListener('error', () => { document.querySelector('#loading-error').hidden = false; });
window.addEventListener('resize', render);
if (navigator.maxTouchPoints > 0) document.querySelector('#art-hint').textContent = '双指缩放 · 拖动查看';
render();
