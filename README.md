# Attack Path Simulator

Hey, I built this graph-based cyber attack path simulator to help with learning and demoing cybersecurity concepts. It's basically a way to model an IT network using a graph database (Neo4j) and figure out how attackers might move through your systems.

What it does:
- Let you define assets like laptops, servers, databases, domain controllers, etc.
- Connect them up to show how your network is laid out
- Add vulnerabilities to those assets
- Pick starting points (like compromised machines) and targets (the important stuff)
- Calculate possible attack paths through the network
- Figure out which assets and vulns show up most in attack paths
- Run simulations to see what happens if you patch stuff

Tech stack I used:
- Backend: Node.js with Express and the Neo4j driver
- Database: Neo4j graph database
- Frontend: React with Vite and React Flow for the interactive graph stuff

---

## Prerequisites

You'll need:
- Node.js (LTS version should be fine)
- Neo4j Community Edition running locally

---

## Getting Started

### Set up Neo4j

1. Get Neo4j installed and running locally.
2. Set up a database and remember:
   - The URI, like `bolt://localhost:7687`
   - Username, probably `neo4j`
   - Password you set
3. In the `backend/` folder, make a `.env` file:

```
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=your_password_here
PORT=4000
```

### Install and seed the backend

```
cd backend
npm install

# This loads some demo data into Neo4j (will overwrite anything already there)
node seed.js

# Start the API server
npm start
```

Backend should be running at `http://localhost:4000`.

### Install and run the frontend

```
cd ../frontend
npm install
npm run dev
```

Frontend will be at `http://localhost:5173`.

---

## How to Use

### The network graph editor

On the left side:
- Use the "Add Asset" form to create stuff:
  - `name` like "Web Server" or "Customer DB"
  - `type` like SERVER, WORKSTATION, DB, etc.
  - `criticality` from 1 to 5
  - `zone` like INTERNET, DMZ, INTERNAL
- The graph shows assets as nodes and connections as edges.
- To connect things, just drag from one node to another in the graph. This makes a `CONNECTED_TO` relationship in Neo4j.

Or, you can run `node seed.js` to load a demo corporate network:
- Internet → Web Server → App Server → Customer DB
- Paths through Employee Laptop and Domain Controller
- Some sample vulnerabilities like phishing on the laptop, RCE on servers, weak creds on the DC

---

### 3.2 Scenario and simulation

In the right panel:

- **Entry assets**: select one or more assets that are assumed **compromised**.
- **Target assets**: select one or more **crown-jewel** assets (e.g. DB server).
- **Max hops**: limit the maximum path length (graph traversal depth).
- Click **“Run Simulation”**:
  - The backend finds all paths via `CONNECTED_TO` up to the given hop limit.
  - Each path is scored with a simple **risk score** based on vulnerabilities on the involved assets:
    - For each vulnerability, `risk += severity * exploitability`.

The UI then shows:

- **Paths**: sequences of asset IDs plus a **risk score** per path.
- **Critical assets**: assets sorted by how often they appear on attack paths.
- **Critical vulnerabilities**: vulnerabilities sorted by how often they appear on paths.

---

### 3.3 What-if patch analysis

In the **“What-if: Patch Vulnerabilities”** section:

- You can see all known vulnerabilities (from the current Neo4j graph).
- Select one or more vulnerabilities to **patch**.
- Click **“Run What-if”**:
  - The backend compares:
    - **Before**: total number of paths and aggregated risk.
    - **After**: same metrics, but ignoring the selected (patched) vulnerabilities.
  - The UI shows:
    - Change in **path count**
    - Change in **total risk score**

This gives an intuitive view of:

- Which vulnerabilities contribute most to attack paths.
- How much total risk can be reduced by patching specific vulnerabilities.

---

## 4. High-Level Design

- **Graph model**:
  - `(:Asset {id, name, type, criticality, zone})`
  - `(:Vulnerability {id, name, severity, exploitability})`
  - `(:Asset)-[:CONNECTED_TO {protocol, port, trust}]->(:Asset)`
  - `(:Asset)-[:HAS_VULNERABILITY]->(:Vulnerability)`

- **Key endpoints** (backend):
  - `GET /api/assets` – list assets
  - `POST /api/assets` – create asset
  - `GET /api/connections` / `POST /api/connections` – manage network links
  - `GET /api/vulns` / `POST /api/vulns` / `POST /api/vulns/attach/:assetId`
  - `POST /api/simulate/paths` – list paths and risk per path
  - `POST /api/simulate/critical-nodes` – critical assets and vulnerabilities
  - `POST /api/simulate/what-if` – before/after patch analysis

---

## 5. How to Present This as a Project

You can describe this project as:

- A **graph-based cyber attack path simulator** using Neo4j, Express, and React.
- Supports:
  - Interactive **network modeling** via a graph editor UI (React Flow).
  - **Attack path computation** between compromised entry assets and crown-jewel targets.
  - Ranking of **critical assets and vulnerabilities** using graph traversal results.
  - Simple but effective **what-if patch analysis** to estimate risk reduction.

You can extend it further with:

- Role-based access control, authentication, or multi-user scenarios.
- More detailed risk models (e.g. weights from zones, trust levels, etc.).
- Export/import scenarios as JSON or CSV.

