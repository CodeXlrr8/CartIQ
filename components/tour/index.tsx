"use client";

import { useEffect, useState, useRef } from "react";

export interface TourStep {
  id: number;
  title: string;
  caption: string;
  /** CSS selector for the element to highlight */
  selector: string;
  /** Page to navigate to after this step (optional) */
  navigate?: string;
  /** Variant/product ID to select after this step (optional) */
  variantId?: string;
}

/** Runs a skippable guided tour. Stores completion in localStorage. */
export function useGuidedTour(
  steps: TourStep[],
  onComplete: () => void
) {
  const [currentStep, setCurrentStep] = useState(0);
  const [finished, setFinished] = useState(false);
  const completedRef = useRef(false);

  // Check if tour was already completed (on mount only)
  useEffect(() => {
    completedRef.current = false;
    if (typeof window === "undefined") {
      onComplete();
      return;
    }
    const ls = localStorage.getItem("cartiq-tour-completed");
    if (ls === "1") {
      completedRef.current = true;
    }
    onComplete();
  }, []);

  // Mark tour as finished when user completes all steps
  useEffect(() => {
    if (finished) {
      try {
        localStorage.setItem("cartiq-tour-completed", "1");
      } catch {}
      onComplete();
    }
  }, [finished]);

  // When tour completes via ref, set finished state
  useEffect(() => {
    if (completedRef.current && !finished) {
      setFinished(true);
    }
  }, [completedRef, finished]);

  // Escape key skips tour
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setFinished(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [finished]);

  const goToStep = (step: number) => {
    if (step >= 0 && step < steps.length) {
      setCurrentStep(step);
    }
  };

  const next = () => {
    if (currentStep < steps.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      setFinished(true);
    }
  };

  const prev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  return {
    currentStep,
    finished,
    goToStep,
    next,
    prev,
    steps,
  };
}

/** Props for TourProvider */
export interface TourProviderProps {
  steps: TourStep[];
  onComplete: () => void;
  animationDuration?: number;
}

/** Renders the tour overlay */
export function TourProvider({ steps, onComplete, animationDuration = 300 }: TourProviderProps) {
  const { currentStep, finished, goToStep, next, prev, steps: allSteps } = useGuidedTour(
    steps,
    onComplete
  );

  // If tour was already completed in localStorage, hide and finish
  if (finished || (typeof window !== "undefined" && localStorage.getItem("cartiq-tour-completed") === "1")) {
    try {
      localStorage.setItem("cartiq-tour-completed", "1");
    } catch {}
    onComplete();
    return null;
  }

  const current = steps[currentStep];
  if (!current) return null;

  // Find the target element
  const targetElement = document.querySelector(current.selector);

  return targetElement ? (
    <div
      className="fixed z-[9999] inset-0 bg-black/40 select-none"
      onClick={() => next()}
    />
  ) : null;
}

/** Step content panel */
export function StepContent({ step, steps, goToStep, prev, next }: {
  step: number;
  steps: TourStep[];
  goToStep: (step: number) => void;
  prev: () => void;
  next: () => void;
}) {
  const current = steps[step];
  if (!current) return null;

  return (
    <div
      className="fixed z-[10000] inset-0 flex flex-col items-center justify-center pt-16 pointer-events-none"
    >
      {/* Navigation arrows */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex gap-2">
        <button
          onClick={() => prev()}
          className="rounded-full p-1 bg-cq-surface/80 hover:bg-cq-border text-cq-text size-4"
          aria-label="Previous"
        >
          ←
        </button>
        <button
          onClick={() => next()}
          className="rounded-full p-1 bg-cq-surface/80 hover:bg-cq-border text-cq-text size-4"
          aria-label="Next"
        >
          →
        </button>
      </div>

      {/* Step info */}
      <div className="mb-6 text-center">
        <div className="text-sm text-cq-muted mb-2">
          Step {step + 1} of {steps.length}
        </div>
        <h3 className="text-xl font-bold text-cq-text mb-2">{current.title}</h3>
        <p className="text-cq-muted line-clamp-3">{current.caption}</p>
      </div>

      {/* Navigation buttons */}
      <div className="flex gap-4 mt-8">
        <button
          onClick={() => prev()}
          disabled={step === 0}
          className="rounded-lg border border-cq-border px-4 py-2 text-sm text-cq-muted hover:bg-cq-surface/50 transition-colors"
        >
          Skip
        </button>
        <button
          onClick={() => next()}
          disabled={step >= steps.length - 1}
          className="rounded-lg border border-cq-red px-4 py-2 text-sm font-medium text-cq-white hover:bg-cq-red/90 transition-colors"
        >
          {step >= steps.length - 1 ? "Finish" : "Next"}
        </button>
      </div>
    </div>
  );
}