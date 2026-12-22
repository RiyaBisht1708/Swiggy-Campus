import { Component, type ReactNode } from 'react'
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="card m-4"><p>This screen could not load. Resetting clears saved demo data.</p><button className="btn" onClick={() => { localStorage.clear(); location.assign('/') }}>Reset demo</button></div>
  }
}
