import React, { useEffect, useState } from "react";
import axios from "axios";

const backendBaseUrl = "http://localhost:4000/api";

function ScenarioPanel() {
  const [assets, setAssets] = useState([]);
  const [entryIds, setEntryIds] = useState([]);
  const [targetIds, setTargetIds] = useState([]);
  const [maxHops, setMaxHops] = useState(5);
  const [paths, setPaths] = useState([]);
  const [criticalAssets, setCriticalAssets] = useState([]);
  const [criticalVulns, setCriticalVulns] = useState([]);
  const [vulns, setVulns] = useState([]);
  const [pathVulns, setPathVulns] = useState([]);
  const [patchVulnIds, setPatchVulnIds] = useState([]);
  const [whatIfResult, setWhatIfResult] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    axios
      .get(`${backendBaseUrl}/assets`)
      .then((res) => setAssets(res.data))
      .catch((err) => console.error("Failed to load assets", err));

    axios
      .get(`${backendBaseUrl}/vulns`)
      .then((res) => setVulns(res.data))
      .catch((err) => console.error("Failed to load vulnerabilities", err));
  }, []);

  const toggleSelection = (id, list, setList) => {
    if (list.includes(id)) {
      setList(list.filter((x) => x !== id));
    } else {
      setList([...list, id]);
    }
  };

  const runSimulation = async () => {
    console.log("runSimulation clicked", { entryIds, targetIds });
    if (!entryIds.length || !targetIds.length) return;
    setLoading(true);
    try {
      const [pathsRes, criticalRes] = await Promise.all([
        axios.post(`${backendBaseUrl}/simulate/paths`, {
          entryIds,
          targetIds,
          maxHops: Number(maxHops) || 5,
        }),
        axios.post(`${backendBaseUrl}/simulate/critical-nodes`, {
          entryIds,
          targetIds,
          maxHops: Number(maxHops) || 5,
        }),
      ]);
      
      console.log("pathsRes", pathsRes.data);
      console.log("criticalRes", criticalRes.data);

      const newPaths = pathsRes.data.paths || [];
      const newCriticalVulns = criticalRes.data.vulns || [];

      setPaths(newPaths);
      setCriticalAssets(criticalRes.data.assets || []);
      setCriticalVulns(newCriticalVulns);

      const pathVulnIds = newCriticalVulns.map((v) => v.vulnId);
      const filtered = vulns.filter((v) => pathVulnIds.includes(v.id));
      setPathVulns(filtered);
      setWhatIfResult(null);
    } catch (err) {
      console.error("Simulation failed", err);
    } finally {
      setLoading(false);
    }
  };

  const togglePatchVuln = (id) => {
    if (patchVulnIds.includes(id)) {
      setPatchVulnIds(patchVulnIds.filter((x) => x !== id));
    } else {
      setPatchVulnIds([...patchVulnIds, id]);
    }
  };

  const runWhatIf = async () => {
    if (!entryIds.length || !targetIds.length || !patchVulnIds.length) return;
    setLoading(true);
    try {
      const res = await axios.post(`${backendBaseUrl}/simulate/what-if`, {
        entryIds,
        targetIds,
        maxHops: Number(maxHops) || 5,
        patchVulnIds,
      });
      setWhatIfResult(res.data);
    } catch (err) {
      console.error("What-if analysis failed", err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="scenario-panel">
      <h2>Scenario</h2>
      <div className="scenario-section">
        <h3>Entry Assets (compromised)</h3>
        <div className="list">
          {assets.map((a) => (
            <label key={a.id} className="list-item">
              <input
                type="checkbox"
                checked={entryIds.includes(a.id)}
                onChange={() => toggleSelection(a.id, entryIds, setEntryIds)}
              />
              {a.name} ({a.type})
            </label>
          ))}
        </div>
      </div>

      <div className="scenario-section">
        <h3>Target Assets (crown jewels)</h3>
        <div className="list">
          {assets.map((a) => (
            <label key={a.id} className="list-item">
              <input
                type="checkbox"
                checked={targetIds.includes(a.id)}
                onChange={() => toggleSelection(a.id, targetIds, setTargetIds)}
              />
              {a.name} ({a.type})
            </label>
          ))}
        </div>
      </div>

      <div className="scenario-section">
        <label>
          Max hops
          <input
            type="number"
            value={maxHops}
            min="1"
            max="10"
            onChange={(e) => setMaxHops(e.target.value)}
          />
        </label>
        <button onClick={runSimulation} disabled={loading}>
          {loading ? "Running..." : "Run Simulation"}
        </button>
      </div>

      <div className="scenario-section">
        <h3>Paths</h3>
        {paths.length === 0 && <p>No paths yet. Run a simulation.</p>}
        <ol className="paths-list">
          {paths.map((p, idx) => (
            <li key={idx}>
              {p.nodes.join(" → ")} (from {p.entryId} to {p.targetId}) –{" "}
              <span>risk score: {Number(p.risk)}</span>
            </li>
          ))}
        </ol>
      </div>

      <div className="scenario-section">
        <h3>Critical Assets (by frequency)</h3>
        {criticalAssets.length === 0 && <p>No data yet.</p>}
        <ul className="paths-list">
          {criticalAssets.map((a) => (
            <li key={a.assetId}>
              {a.name || a.assetId} – used in {Number(a.frequency)} path(s)
            </li>
          ))}
        </ul>
      </div>

      <div className="scenario-section">
        <h3>Critical Vulnerabilities (on paths)</h3>
        {criticalVulns.length === 0 && <p>No data yet.</p>}
        <ul className="paths-list">
          {criticalVulns.map((v) => (
            <li key={v.vulnId}>
              {v.name || v.vulnId} – appears in {Number(v.frequency)} path(s)
            </li>
          ))}
        </ul>
      </div>

      <div className="scenario-section">
        <h3>What-if: Patch Vulnerabilities</h3>
        <p style={{ fontSize: "0.8rem", color: "#9ca3af" }}>
          Select vulnerabilities to patch and compare total risk.
        </p>
        <div className="list">
          {(pathVulns.length ? pathVulns : vulns).map((v) => (
            <label key={v.id} className="list-item">
              <input
                type="checkbox"
                checked={patchVulnIds.includes(v.id)}
                onChange={() => togglePatchVuln(v.id)}
              />
              {v.name} (sev {Number(v.severity)}, expl {Number(v.exploitability)})
            </label>
          ))}
        </div>
        <button onClick={runWhatIf} disabled={loading || !patchVulnIds.length}>
          {loading ? "Running..." : "Run What-if"}
        </button>
        {whatIfResult && (
          <div className="paths-list" style={{ marginTop: "8px" }}>
            <div>
              Before – paths: {Number(whatIfResult.before.pathCount)}, total risk:{" "}
              {Number(whatIfResult.before.totalRisk)}
            </div>
            <div>
              After – paths: {Number(whatIfResult.after.pathCount)}, total risk:{" "}
              {Number(whatIfResult.after.totalRisk)}
            </div>
            <div>
              Δ paths: {Number(whatIfResult.diff.pathCountDelta)}, Δ risk:{" "}
              {Number(whatIfResult.diff.totalRiskDelta)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ScenarioPanel;