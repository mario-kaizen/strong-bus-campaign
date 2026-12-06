'use strict';
// Bus preview navigation and presentation only. No funnel analytics or field capture.
const stage = document.body.dataset.stage;
document.getElementById('preview-studio')?.addEventListener('change', event => {
  location.href = `../../${event.target.value}/${stage}/`;
});
const shell = document.querySelector('.native-shell, .schedule-shell');
if (shell) {
  const widget = shell.querySelector('hapana-widget');
  const status = shell.querySelector('.native-status');
  // Hapana owns its internal DOM. Observe only its rendered box, never fields.
  const checkRendered = () => {
    if (widget.getBoundingClientRect().height > 250) {
      status.hidden = true;
      return true;
    }
    return false;
  };
  const observer = new ResizeObserver(() => { if (checkRendered()) observer.disconnect(); });
  observer.observe(widget);
  checkRendered();
  setTimeout(() => {
    if (!checkRendered()) status.textContent = stage === 'purchase' ? 'Checkout is taking longer to load. Refresh the page or contact your studio below.' : 'Timetable is taking longer to load. Use the studio timetable or app links below.';
  }, 16000);
}
