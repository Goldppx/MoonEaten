// Only authored controls opt into symbols. User data stays text, including +, × and ↗.
export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[char],
  );

export function icon(name) {
  return `<svg class="material-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <use href="#mi-${esc(name)}"></use></svg>`;
}

export function closeButton() {
  return `<button type="button" class="btn btn--icon close" aria-label="关闭">${icon('close')}</button>`;
}

// Meter is the only source of truth for the fill. The printed fraction is decorative.
export function score(value, label, compact = false) {
  if (!Number.isFinite(value)) return '<span class="meta">未评分</span>';
  const display = Math.min(10, Math.max(0, value)).toFixed(1);
  return `<span class="score${compact ? ' score--compact' : ''}">
    <span aria-hidden="true">${display}<small> / 10</small></span>
    <meter aria-label="${esc(label)}" min="0" max="10" value="${display}">${display} / 10</meter>
  </span>`;
}

export function loading(label) {
  return `<label class="loading">${esc(label)}<progress></progress></label>`;
}
