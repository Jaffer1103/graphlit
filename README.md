# Attack Path Simulator (Graph-Based Cybersecurity Project)

This project is a **graph-based cyber attack path simulator** designed for learning and demonstration. It models an IT network in a **graph database (Neo4j)** and allows you to:

- Define **assets** (laptops, servers, databases, domain controllers, etc.)
- Connect assets to form a **network topology**
- Attach **vulnerabilities** to assets
- Choose **entry points** (compromised assets) and **targets** (crown jewels)
- Compute possible **attack paths** through the network
- Rank **critical assets and vulnerabilities** that appear most often on attack paths
- Run **what-if patch simulations** to see how patching vulnerabilities affects overall risk

The stack is:

- **Backend**: Node.js + Express + Neo4j driver
- **Database**: Neo4j (graph database)
- **Frontend**: React + Vite + React Flow (for interactive graph editing)

---

## 1. Prerequisites

- Node.js (LTS version)
- Neo4j Community Edition (running locally)

---

## 2. Getting Started

### 2.1 Configure Neo4j

1. Install and run Neo4j locally.
2. Create a database and note:
   - URI: e.g. `bolt://localhost:7687`
   - Username: e.g. `neo4j`
   - Password: your chosen password
3. In `backend/`, create a `.env` file:

```bash
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=your_password_here
PORT=4000
```

---

### 2.2 Install and seed the backend

```bash
cd backend
npm install

# Seed demo data into Neo4j (overwrites existing data in this DB)
node seed.js

# Start API server
npm start
```

The backend runs at `http://localhost:4000`.

---

### 2.3 Install and run the frontend

```bash
cd ../frontend
npm install
npm run dev
```

The frontend will be available at `http://localhost:5173`.

---

## 3. How to Use the App

### 3.1 Network graph editor

In the left panel:

- Use **“Add Asset”** form to create assets:
  - `name` (e.g. "Web Server", "Customer DB")
  - `type` (SERVER, WORKSTATION, DB, etc.)
  - `criticality` (1–5)
  - `zone` (INTERNET, DMZ, INTERNAL)
- A graph view will show assets as **nodes** and network links as **edges**.
- Create **connections** by dragging from one node to another in the graph:
  - This creates a `CONNECTED_TO` relationship in Neo4j.

You can also run `node seed.js` as above to load a **demo corporate network**:

- Internet → Web Server → App Server → Customer DB
- Employee Laptop and Domain Controller paths
- Sample vulnerabilities:
  - `Susceptible to phishing` on laptop
  - `Web server RCE` on web/app server
  - `Weak admin credentials` on domain controller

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

