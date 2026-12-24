export interface FormStepDef {
  id: string;
  label: string;
}

export function clampStep(step: number, totalSteps: number): number {
  const total = Math.max(1, Math.floor(totalSteps) || 1);
  return Math.min(total - 1, Math.max(0, Math.floor(step) || 0));
}

export function nextStep(step: number, totalSteps: number, stepValid: boolean): number {
  const current = clampStep(step, totalSteps);
  if (!stepValid) return current;
  return clampStep(current + 1, totalSteps);
}

export function previousStep(step: number, totalSteps: number): number {
  return clampStep(clampStep(step, totalSteps) - 1, totalSteps);
}

export function isFinalStep(step: number, totalSteps: number): boolean {
  return clampStep(step, totalSteps) === Math.max(1, Math.floor(totalSteps) || 1) - 1;
}

export function firstInvalidStep(validity: readonly boolean[]): number {
  const index = validity.findIndex((valid) => !valid);
  return index === -1 ? Math.max(0, validity.length - 1) : index;
}
