"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "./Button";

export interface ErrorBoundaryProps {
  children: ReactNode;
  section?: string;
  compact?: boolean;
  onReset?: () => void;
  className?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(
      `CartIQ section error${this.props.section ? ` (${this.props.section})` : ""}:`,
      error,
      info.componentStack
    );
  }

  handleReload = () => {
    this.props.onReset?.();
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { compact, section, className } = this.props;
    return (
      <div
        role="alert"
        className={cn(
          "min-w-0 rounded-2xl border border-cq-border bg-cq-surface text-cq-text",
          compact ? "p-3" : "p-4 sm:p-5",
          className
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <AlertTriangle
              className="h-4 w-4 shrink-0 text-cq-amber"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-cq-text">
                Something went wrong, reload
              </p>
              {section && !compact && (
                <p className="mt-0.5 text-xs text-cq-muted">
                  {section} could not be displayed right now.
                </p>
              )}
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            leftIcon={<RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={this.handleReload}
          >
            Reload
          </Button>
        </div>
      </div>
    );
  }
}
