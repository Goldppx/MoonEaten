const layers = [...document.querySelectorAll('.scene-layer')],
  motion = matchMedia('(prefers-reduced-motion: reduce)');
let queued = false;
function paintLayers() {
  queued = false;
  if (motion.matches || document.hidden) return;
  const y = window.scrollY,
    h = Math.max(1, innerHeight),
    p = y / (y + h);
  layers.forEach((layer, i) => {
    const depth = i + 1;
    layer.style.transform = `translate3d(${p * depth * -32}px,${p * depth * -160}px,0) rotate(${[-12, 24, -25][i] + p * depth * 12}deg)`;
  });
}
function scheduleLayers() {
  if (!queued && !motion.matches) {
    queued = true;
    requestAnimationFrame(paintLayers);
  }
}
addEventListener('scroll', scheduleLayers, { passive: true });
addEventListener('resize', scheduleLayers, { passive: true });
document.addEventListener('visibilitychange', scheduleLayers);
motion.addEventListener('change', scheduleLayers);
scheduleLayers();
