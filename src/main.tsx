import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { AppProvider } from './lib/store';
import './index.css';

class Boundary extends React.Component<{ children: React.ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null };
  static getDerivedStateFromError(err: Error) { return { err }; }
  render() { return this.state.err ? <div className="p-10"><h1 className="text-xl font-bold">Something went wrong</h1><p className="muted mt-2 text-sm">{this.state.err.message}</p><button className="btn-primary mt-4" onClick={() => location.reload()}>Reload</button></div> : this.props.children; }
}
ReactDOM.createRoot(document.getElementById('root')!).render(<Boundary><HashRouter><AppProvider><App /></AppProvider></HashRouter></Boundary>);
