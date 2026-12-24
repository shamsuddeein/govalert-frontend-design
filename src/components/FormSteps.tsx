import type { FormStepDef } from "../lib/formSteps";
import { clampStep, isFinalStep } from "../lib/formSteps";

interface FormStepsProps {
  steps: FormStepDef[];
  currentStep: number;
  onStepChange?: (step: number) => void;
  className?: string;
}

export function FormSteps({ steps, currentStep, onStepChange, className = "" }: FormStepsProps) {
  const current = clampStep(currentStep, steps.length);
  return (
    <div className={className}>
      <p className="text-xs font-semibold text-muted-foreground" aria-live="polite">
        Step {current + 1} of {steps.length}: {steps[current]?.label}
      </p>
      <ol className="mt-2 flex flex-wrap gap-1.5" aria-label="Form progress">
        {steps.map((step, index) => {
          const state = index === current ? "current" : index < current ? "done" : "upcoming";
          const content = (
            <>
              <span
                aria-hidden="true"
                className={`inline-flex size-6 items-center justify-center rounded-full text-[11px] font-bold ${
                  state === "current"
                    ? "bg-primary text-primary-foreground"
                    : state === "done"
                      ? "bg-emerald-600 text-white"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {state === "done" ? "✓" : index + 1}
              </span>
              <span className="hidden sm:inline">{step.label}</span>
            </>
          );
          const classes = `inline-flex min-h-[44px] items-center gap-2 rounded-full border px-3 text-xs font-semibold ${
            state === "current"
              ? "border-primary bg-primary/10 text-foreground"
              : "border-border bg-card text-muted-foreground"
          }`;
          return (
            <li key={step.id} aria-current={state === "current" ? "step" : undefined}>
              {onStepChange && index < current ? (
                <button type="button" className={`${classes} cursor-pointer`} onClick={() => onStepChange(index)}>
                  {content}
                </button>
              ) : (
                <span className={classes}>{content}</span>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface FormStepFooterProps {
  currentStep: number;
  totalSteps: number;
  onBack: () => void;
  onNext: () => void;
  submitLabel: string;
  submitting?: boolean;
  nextDisabled?: boolean;
}

export function FormStepFooter({
  currentStep,
  totalSteps,
  onBack,
  onNext,
  submitLabel,
  submitting = false,
  nextDisabled = false,
}: FormStepFooterProps) {
  const current = clampStep(currentStep, totalSteps);
  const final = isFinalStep(current, totalSteps);
  return (
    <div className="sticky bottom-0 z-10 -mx-1 mt-6 flex items-center justify-between gap-3 border-t border-border bg-card/95 px-1 py-3 backdrop-blur">
      <button
        type="button"
        disabled={current === 0 || submitting}
        onClick={onBack}
        className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border bg-card px-5 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40 cursor-pointer"
      >
        Back
      </button>
      {final ? (
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-6 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
        >
          {submitting ? "Saving…" : submitLabel}
        </button>
      ) : (
        <button
          type="button"
          disabled={nextDisabled || submitting}
          onClick={onNext}
          className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-6 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 cursor-pointer"
        >
          Next
        </button>
      )}
    </div>
  );
}
