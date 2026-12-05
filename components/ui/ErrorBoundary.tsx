"use client";

import { Component, type ReactNode } from "react";
import { errorCode, errorMessage } from "@/lib/errors";
import { Button } from "./Button";
import { ErrorState } from "./ErrorState";

type Props = { children: ReactNode; resetKey?: string };
type State = { error: unknown; resetKey?: string };

/** Catches query errors thrown by Convex hooks and renders a friendly state. Resets on resetKey change. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, resetKey: this.props.resetKey };

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error: error ?? new Error("Unknown error") };
  }

  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    if (props.resetKey !== state.resetKey) return { error: null, resetKey: props.resetKey };
    return null;
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const code = errorCode(error);
    if (code === "FORBIDDEN") {
      return (
        <ErrorState title="Not authorized" message="You don't have access to this page." />
      );
    }
    return (
      <ErrorState
        message={errorMessage(error, "We couldn't load this. Check your connection and try again.")}
        action={
          <Button variant="secondary" size="sm" onClick={() => this.setState({ error: null })}>
            Try again
          </Button>
        }
      />
    );
  }
}
