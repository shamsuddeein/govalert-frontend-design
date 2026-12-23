// Shared modal stack so layered overlays (e.g. a modal opening ConfirmDialog
// or StepUpModal) only dismiss the topmost open layer on Escape.
const openModalStack: string[] = [];

export function pushModalLayer(id: string): void {
  const idx = openModalStack.indexOf(id);
  if (idx !== -1) openModalStack.splice(idx, 1);
  openModalStack.push(id);
}

export function popModalLayer(id: string): void {
  const idx = openModalStack.indexOf(id);
  if (idx !== -1) openModalStack.splice(idx, 1);
}

export function isTopModalLayer(id: string): boolean {
  return openModalStack.length === 0 || openModalStack[openModalStack.length - 1] === id;
}
