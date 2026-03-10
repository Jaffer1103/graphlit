const express = require("express");
const router = express.Router();
const { driver } = require("../neo4j");
const { runNvdSync } = require("../nvdSync");

async function runQuery(cypher, params = {}) {
  const session = driver.session();
  try {
    const result = await session.run(cypher, params);
    return result;
  } finally {
    await session.close();
  }
}

function toNumberMaybe(value) {
  if (value && typeof value.toNumber === "function") {
    return value.toNumber();
  }
  return typeof value === "number" ? value : value ?? 0;
}

// GET /api/vulns - list vulnerabilities
router.get("/", async (req, res) => {
  try {
    const result = await runQuery(
      `
      MATCH (v:Vulnerability)
      RETURN v ORDER BY v.severity DESC, v.name
      `
    );

    const vulns = result.records.map((record) => {
      const node = record.get("v");
      const props = node.properties;
      return {
        id: props.id,
        name: props.name,
        description: props.description,
        cveId: props.cveId,
        source: props.source,
        severity: toNumberMaybe(props.severity),
        exploitability: toNumberMaybe(props.exploitability),
        cvssScore: toNumberMaybe(props.cvssScore),
      };
    });

    res.json(vulns);
  } catch (err) {
    console.error("Error fetching vulnerabilities", err);
    res.status(500).json({ error: "Failed to fetch vulnerabilities" });
  }
});

// POST /api/vulns - create a vulnerability
router.post("/", async (req, res) => {
  const { name, severity = 5, exploitability = 5 } = req.body;

  if (!name) {
    return res.status(400).json({ error: "name is required" });
  }

  const id = `vuln_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  try {
    const result = await runQuery(
      `
      CREATE (v:Vulnerability {
        id: $id,
        name: $name,
        severity: toInteger($severity),
        exploitability: toInteger($exploitability)
      })
      RETURN v
      `,
      { id, name, severity, exploitability }
    );

    const node = result.records[0].get("v");
    res.status(201).json({ id: node.properties.id, ...node.properties });
  } catch (err) {
    console.error("Error creating vulnerability", err);
    res.status(500).json({ error: "Failed to create vulnerability" });
  }
});

// POST /api/vulns/sync-nvd - trigger an on-demand NVD sync
router.post("/sync-nvd", async (req, res) => {
  try {
    await runNvdSync();
    res.status(202).json({ status: "NVD sync started and completed" });
  } catch (err) {
    console.error("Error running NVD sync on-demand", err);
    res.status(500).json({ error: "Failed to run NVD sync" });
  }
});

// POST /api/assets/:assetId/vulns - attach a vulnerability to an asset
router.post("/attach/:assetId", async (req, res) => {
  const { assetId } = req.params;
  const { vulnId } = req.body;

  if (!vulnId) {
    return res.status(400).json({ error: "vulnId is required" });
  }

  try {
    const result = await runQuery(
      `
      MATCH (a:Asset {id: $assetId}), (v:Vulnerability {id: $vulnId})
      MERGE (a)-[r:HAS_VULNERABILITY]->(v)
      RETURN a.id as assetId, v.id as vulnId
      `,
      { assetId, vulnId }
    );

    if (result.records.length === 0) {
      return res.status(404).json({ error: "Asset or vulnerability not found" });
    }

    const record = result.records[0];
    res.status(201).json({
      assetId: record.get("assetId"),
      vulnId: record.get("vulnId"),
    });
  } catch (err) {
    console.error("Error attaching vulnerability", err);
    res.status(500).json({ error: "Failed to attach vulnerability" });
  }
});

module.exports = router;