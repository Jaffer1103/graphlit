const express = require("express");
const router = express.Router();
const { driver } = require("../neo4j");

async function runQuery(cypher, params = {}) {
  const session = driver.session();
  try {
    const result = await session.run(cypher, params);
    return result;
  } finally {
    await session.close();
  }
}

// POST /api/simulate/paths
// Body: { entryIds: [..], targetIds: [..], maxHops: 5 }
// Returns connectivity paths plus a simple "risk" score per path
router.post("/paths", async (req, res) => {
  const { entryIds = [], targetIds = [], maxHops = 5 } = req.body;

  if (!entryIds.length || !targetIds.length) {
    return res
      .status(400)
      .json({ error: "entryIds and targetIds must be non-empty arrays" });
  }

  try {
    const max = parseInt(maxHops, 10) || 5;
    const result = await runQuery(
      `
      MATCH (entry:Asset) WHERE entry.id IN $entryIds
      MATCH (target:Asset) WHERE target.id IN $targetIds
      MATCH p = (entry)-[:CONNECTED_TO*..${max}]->(target)
      WITH entry, target, p, nodes(p) AS ns
      UNWIND ns AS n
      OPTIONAL MATCH (n)-[:HAS_VULNERABILITY]->(v:Vulnerability)
      WITH entry, target, p, collect(DISTINCT v) AS vulns
      WITH entry, target, p,
           reduce(risk = 0,
                  v IN vulns |
                  risk + coalesce(v.severity, 0) * coalesce(v.exploitability, 0)
           ) AS risk
      RETURN entry.id as entryId, target.id as targetId, p, risk
      LIMIT 100
      `,
      { entryIds, targetIds }
    );

    const paths = result.records.map((record) => {
      const path = record.get("p");
      const risk = record.get("risk").toNumber
        ? record.get("risk").toNumber()
        : record.get("risk");
      const nodes = path.segments
        ? [path.start, ...path.segments.map((s) => s.end)]
        : [path.start, path.end];

      return {
        entryId: record.get("entryId"),
        targetId: record.get("targetId"),
        nodes: nodes.map((n) => n.properties.id),
        risk,
      };
    });

    res.json({ paths });
  } catch (err) {
    console.error("Error computing paths", err);
    res.status(500).json({ error: "Failed to compute paths" });
  }
});

// POST /api/simulate/critical-nodes
// Simple version: count frequency of assets in all paths
// Also counts how often each vulnerability appears on those paths
router.post("/critical-nodes", async (req, res) => {
  const { entryIds = [], targetIds = [], maxHops = 5 } = req.body;

  if (!entryIds.length || !targetIds.length) {
    return res
      .status(400)
      .json({ error: "entryIds and targetIds must be non-empty arrays" });
  }

  try {
    const max = parseInt(maxHops, 10) || 5;
    const assetResult = await runQuery(
      `
      MATCH (entry:Asset) WHERE entry.id IN $entryIds
      MATCH (target:Asset) WHERE target.id IN $targetIds
      MATCH p = (entry)-[:CONNECTED_TO*..${max}]->(target)
      WITH collect(p) as paths
      UNWIND paths as p
      UNWIND nodes(p) as n
      WITH n, count(*) as freq
      RETURN n.id as assetId, n.name as name, freq
      ORDER BY freq DESC
      LIMIT 20
      `,
      { entryIds, targetIds }
    );

    const assets = assetResult.records.map((record) => ({
      assetId: record.get("assetId"),
      name: record.get("name"),
      frequency: record.get("freq").toNumber
        ? record.get("freq").toNumber()
        : record.get("freq"),
    }));

    const vulnResult = await runQuery(
      `
      MATCH (entry:Asset) WHERE entry.id IN $entryIds
      MATCH (target:Asset) WHERE target.id IN $targetIds
      MATCH p = (entry)-[:CONNECTED_TO*..${max}]->(target)
      WITH collect(p) as paths
      UNWIND paths as p
      UNWIND nodes(p) as n
      MATCH (n)-[:HAS_VULNERABILITY]->(v:Vulnerability)
      WITH v, count(*) as freq
      RETURN v.id as vulnId, v.name as name, freq
      ORDER BY freq DESC
      LIMIT 20
      `,
      { entryIds, targetIds }
    );

    const vulns = vulnResult.records.map((record) => ({
      vulnId: record.get("vulnId"),
      name: record.get("name"),
      frequency: record.get("freq").toNumber
        ? record.get("freq").toNumber()
        : record.get("freq"),
    }));

    res.json({ assets, vulns });
  } catch (err) {
    console.error("Error computing critical nodes", err);
    res.status(500).json({ error: "Failed to compute critical nodes" });
  }
});

// POST /api/simulate/what-if
// Body: { entryIds, targetIds, maxHops, patchVulnIds: [] }
// Compares total path count and aggregated risk before vs after "patching" vulnerabilities
router.post("/what-if", async (req, res) => {
  const {
    entryIds = [],
    targetIds = [],
    maxHops = 5,
    patchVulnIds = [],
  } = req.body;

  if (!entryIds.length || !targetIds.length) {
    return res
      .status(400)
      .json({ error: "entryIds and targetIds must be non-empty arrays" });
  }

  try {
    const max = parseInt(maxHops, 10) || 5;
    const params = {
      entryIds,
      targetIds,
      patchVulnIds,
    };

    const beforeResult = await runQuery(
      `
      MATCH (entry:Asset) WHERE entry.id IN $entryIds
      MATCH (target:Asset) WHERE target.id IN $targetIds
      MATCH p = (entry)-[:CONNECTED_TO*..${max}]->(target)
      WITH p, nodes(p) AS ns
      UNWIND ns AS n
      OPTIONAL MATCH (n)-[:HAS_VULNERABILITY]->(v:Vulnerability)
      WITH p, collect(DISTINCT v) AS vulns
      WITH p,
           reduce(risk = 0,
                  v IN vulns |
                  risk + coalesce(v.severity, 0) * coalesce(v.exploitability, 0)
           ) AS risk
      RETURN count(p) AS pathCount, sum(risk) AS totalRisk
      `,
      params
    );

    const afterResult = await runQuery(
      `
      MATCH (entry:Asset) WHERE entry.id IN $entryIds
      MATCH (target:Asset) WHERE target.id IN $targetIds
      MATCH p = (entry)-[:CONNECTED_TO*..${max}]->(target)
      WITH p, nodes(p) AS ns
      UNWIND ns AS n
      OPTIONAL MATCH (n)-[:HAS_VULNERABILITY]->(v:Vulnerability)
      WHERE v IS NULL OR NOT v.id IN $patchVulnIds
      WITH p, collect(DISTINCT v) AS vulns
      WITH p,
           reduce(risk = 0,
                  v IN vulns |
                  risk + coalesce(v.severity, 0) * coalesce(v.exploitability, 0)
           ) AS risk
      RETURN count(p) AS pathCount, sum(risk) AS totalRisk
      `,
      params
    );

    const beforeRecord = beforeResult.records[0];
    const afterRecord = afterResult.records[0];

    const beforePathCountRaw = beforeRecord.get("pathCount");
    const beforeRiskRaw = beforeRecord.get("totalRisk");
    const afterPathCountRaw = afterRecord.get("pathCount");
    const afterRiskRaw = afterRecord.get("totalRisk");

    const before = {
      pathCount: beforePathCountRaw.toNumber
        ? beforePathCountRaw.toNumber()
        : beforePathCountRaw || 0,
      totalRisk: beforeRiskRaw && beforeRiskRaw.toNumber
        ? beforeRiskRaw.toNumber()
        : beforeRiskRaw || 0,
    };

    const after = {
      pathCount: afterPathCountRaw.toNumber
        ? afterPathCountRaw.toNumber()
        : afterPathCountRaw || 0,
      totalRisk: afterRiskRaw && afterRiskRaw.toNumber
        ? afterRiskRaw.toNumber()
        : afterRiskRaw || 0,
    };

    const diff = {
      pathCountDelta: before.pathCount - after.pathCount,
      totalRiskDelta: before.totalRisk - after.totalRisk,
    };

    res.json({ before, after, diff });
  } catch (err) {
    console.error("Error computing what-if analysis", err);
    res.status(500).json({ error: "Failed to compute what-if analysis" });
  }
});

module.exports = router;

