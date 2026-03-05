import React, { useEffect, useState, useCallback } from "react";
import ReactFlow, {
  Controls,
  Background,
  MiniMap,
  useNodesState,
  useEdgesState,
  MarkerType,
} from "reactflow";
import "reactflow/dist/style.css";
import axios from "axios";

const backendBaseUrl = "http://localhost:4000/api";

const defaultNodePosition = { x: 100, y: 100 };

function GraphEditor() {
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [loading, setLoading] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState(null);
  const [assetForm, setAssetForm] = useState({
    name: "",
    type: "SERVER",
    criticality: 1,
    zone: "INTERNAL",
  });

  const loadGraph = useCallback(async () => {
    setLoading(true);
    try {
      const [assetsRes, connectionsRes] = await Promise.all([
        axios.get(`${backendBaseUrl}/assets`),
        axios.get(`${backendBaseUrl}/connections`),
      ]);

      const newNodes = assetsRes.data.map((a, index) => ({
        id: a.id,
        position: {
          x: defaultNodePosition.x + (index % 5) * 150,
          y: defaultNodePosition.y + Math.floor(index / 5) * 120,
        },
        data: { label: a.name },
        type: "default",
      }));

      const newEdges = connectionsRes.data.map((c) => ({
        id: c.id,
        source: c.fromAssetId,
        target: c.toAssetId,
        label: c.protocol || "",
        type: "default",
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 18,
          height: 18,
        },
      }));

      setNodes(newNodes);
      setEdges(newEdges);
      setSelectedNodeId(null);
      setSelectedEdgeId(null);
    } catch (err) {
      console.error("Failed to load graph", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGraph();
  }, [loadGraph]);

  const onConnect = async (connection) => {
    try {
      await axios.post(`${backendBaseUrl}/connections`, {
        fromAssetId: connection.source,
        toAssetId: connection.target,
        protocol: "TCP",
        port: 0,
        trust: 1,
      });
      loadGraph();
    } catch (err) {
      console.error("Failed to create connection", err);
    }
  };

  const handleAssetFormChange = (e) => {
    const { name, value } = e.target;
    setAssetForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleCreateAsset = async (e) => {
    e.preventDefault();
    if (!assetForm.name.trim()) return;
    try {
      await axios.post(`${backendBaseUrl}/assets`, {
        name: assetForm.name,
        type: assetForm.type,
        criticality: Number(assetForm.criticality) || 1,
        zone: assetForm.zone,
      });
      setAssetForm({
        name: "",
        type: "SERVER",
        criticality: 1,
        zone: "INTERNAL",
      });
      loadGraph();
    } catch (err) {
      console.error("Failed to create asset", err);
    }
  };

  const handleDeleteSelectedAsset = async () => {
    if (!selectedNodeId) return;
    try {
      await axios.delete(`${backendBaseUrl}/assets/${selectedNodeId}`);
      await loadGraph();
    } catch (err) {
      console.error("Failed to delete asset", err);
    }
  };

  const handleDeleteSelectedConnection = async () => {
    if (!selectedEdgeId) return;
    try {
      await axios.delete(`${backendBaseUrl}/connections/${selectedEdgeId}`);
      await loadGraph();
    } catch (err) {
      console.error("Failed to delete connection", err);
    }
  };

  return (
    <div className="graph-editor">
      <div className="graph-toolbar">
        <h2>Network Graph</h2>
        <button onClick={loadGraph} disabled={loading}>
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>
      <div className="graph-canvas">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_, node) => {
            setSelectedNodeId(node.id);
            setSelectedEdgeId(null);
          }}
          onEdgeClick={(_, edge) => {
            setSelectedEdgeId(edge.id);
            setSelectedNodeId(null);
          }}
          fitView
        >
          <MiniMap />
          <Controls />
          <Background />
        </ReactFlow>
      </div>
      <div className="graph-form">
        <h3>Add Asset</h3>
        <form onSubmit={handleCreateAsset} className="asset-form">
          <label>
            Name
            <input
              name="name"
              value={assetForm.name}
              onChange={handleAssetFormChange}
            />
          </label>
          <label>
            Type
            <select
              name="type"
              value={assetForm.type}
              onChange={handleAssetFormChange}
            >
              <option value="SERVER">SERVER</option>
              <option value="WORKSTATION">WORKSTATION</option>
              <option value="DB">DB</option>
              <option value="FIREWALL">FIREWALL</option>
              <option value="APP">APP</option>
            </select>
          </label>
          <label>
            Criticality (1-5)
            <input
              type="number"
              name="criticality"
              min="1"
              max="5"
              value={assetForm.criticality}
              onChange={handleAssetFormChange}
            />
          </label>
          <label>
            Zone
            <select
              name="zone"
              value={assetForm.zone}
              onChange={handleAssetFormChange}
            >
              <option value="INTERNET">INTERNET</option>
              <option value="DMZ">DMZ</option>
              <option value="INTERNAL">INTERNAL</option>
            </select>
          </label>
          <button type="submit">Create Asset</button>
        </form>
        <p className="hint">
          Tip: drag from one node edge handle to another to create a connection.
        </p>
        <div style={{ marginTop: "8px", fontSize: "0.8rem" }}>
          <div>
            Selected asset:{" "}
            {selectedNodeId ? selectedNodeId : "none (click a node)"
            }
          </div>
          <button
            type="button"
            onClick={handleDeleteSelectedAsset}
            disabled={!selectedNodeId}
            style={{ marginTop: "4px" }}
          >
            Delete Selected Asset
          </button>
          <div style={{ marginTop: "8px" }}>
            Selected connection:{" "}
            {selectedEdgeId ? selectedEdgeId : "none (click an edge)"}
          </div>
          <button
            type="button"
            onClick={handleDeleteSelectedConnection}
            disabled={!selectedEdgeId}
            style={{ marginTop: "4px" }}
          >
            Delete Selected Connection
          </button>
        </div>
      </div>
    </div>
  );
}

export default GraphEditor;

