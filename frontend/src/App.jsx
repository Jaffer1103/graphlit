import React, { useState } from "react";
import GraphEditor from "./components/GraphEditor.jsx";
import ScenarioPanel from "./components/ScenarioPanel.jsx";

function App() {
  const [selectedScenario, setSelectedScenario] = useState(null);

  return (
    <div className="app-root">
      <header className="app-header">
        <h1>Attack Path Simulator</h1>
        <p>Model your network and explore possible attack paths.</p>
      </header>
      <main className="app-main">
        <section className="app-left">
          <GraphEditor />
        </section>
        <section className="app-right">
          <ScenarioPanel
            selectedScenario={selectedScenario}
            onScenarioChange={setSelectedScenario}
          />
        </section>
      </main>
    </div>
  );
}

export default App;

