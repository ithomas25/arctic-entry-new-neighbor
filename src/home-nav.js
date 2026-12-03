// Going back to the home page reloads the page, so only one version's code is ever running.
export function goHome() {
  try { sessionStorage.removeItem('ae-version'); } catch { /* fine without it */ }
  window.aeLeaving = true;
  location.reload();
}
