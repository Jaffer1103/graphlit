
This is a full-stack web application called GraphLit, designed for modeling network assets, connections, and vulnerabilities to simulate cyber attack paths using graph algorithms. The frontend uses React with React Flow for interactive graph editing, while the backend is a Node.js/Express API integrated with Neo4j graph database. It supports loading real-world vulnerabilities from NVD, path simulation between entry/target assets, critical node analysis, and "what-if" patching scenarios.


Features
1)Interactive network graph editor: Add/delete assets (servers, workstations, DBs, etc.) and connections with protocols/trust levels.
​
2)Scenario simulation: Select entry/target assets, compute shortest attack paths, identify critical assets/vulns by frequency, up to configurable max hops.
​
3)Vulnerability management: Sync CVEs from NVD, associate with assets, analyze exploitability/severity in paths.

4)What-if analysis: Simulate patching vulns to compare path count and total risk reduction.
​
5)Scheduled NVD sync via cron job (daily at 2 AM).


Tech Stack

Frontend    	React, React Flow, Axios, CSS 
Backend	      Node.js, Express, Neo4j driver, Axios (for NVD), node-cron 
Database	    Neo4j graph DB


Prerequisites
Node.js (v18+ recommended).

Neo4j database (default: bolt://localhost:7687, user: neo4j, pass: password).
​
Create .env file in backend root

Internet access for initial NVD sync (axios fetches public NVD API).


Backend Setup
Navigate to backend directory (contains package.json, index.js).

Run npm install to install dependencies: express, neo4j-driver, axios, cors, dotenv, node-cron.
​
Run npm start or npm run dev (starts on port 4000, auto-syncs NVD).
​
Seed initial data if needed: node seed.js (populates assets/connections).
​


API Endpoints (base: http://localhost:4000/api):

GET /assets, /connections, /vulns

POST /assets, /connections, /vulns

POST /simulate/paths, /critical-nodes, /what-if

DELETE /assets/:id, /connections/:id
​

Frontend Setup
Navigate to frontend directory (contains App.jsx, index.html).

Ensure main.jsx renders App (uses Vite/React setup).

Serve via npx vite or open index.html (assumes backend at localhost:4000).
​
UI: Left panel for graph editing, right for scenarios/simulations.


Usage
Start backend → Neo4j populates with assets/connections/vulns.

Open frontend → Graph loads automatically.

Add assets/connections via form or drag.

In Scenario panel: Pick entry/target assets, run simulation for paths/criticals.

Patch vulns → Run "what-if" to see risk delta.
