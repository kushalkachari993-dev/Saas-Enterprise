import React from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "./Button.jsx";
import { Alert } from "./Feedback.jsx";

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("TradeOS UI crashed", error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="app-fallback">
        <Alert
          tone="error"
          title="The workspace view could not render"
          action={<Button icon={RotateCcw} onClick={() => window.location.reload()}>Reload</Button>}
        >
          {this.state.error.message || "An unexpected UI error occurred."}
        </Alert>
      </main>
    );
  }
}
