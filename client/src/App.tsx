/**
 * @module App
 *
 */

import Nav from './components/Header';

export default function App() {
  return (
    <div className="ocean-bg">
      <div className="ocean-glow" aria-hidden="true" />
      <Nav />
    </div>
  );
}
