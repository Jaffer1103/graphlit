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

// GET /api/connections - list all connections between assets
router.get("/", async (req, res) => {
  try {
    const result = await runQuery(
      `
      MATCH (a:Asset)-[r:CONNECTED_TO]->(b:Asset)
      RETURN a.id as fromId, b.id as toId, r, id(r) as relId
      `
    );

    const connections = result.records.map((record) => {
      const rel = record.get("r");
      const relId = record.get("relId").toNumber
        ? record.get("relId").toNumber()
        : record.get("relId");

      return {
        id: String(relId),
        fromAssetId: record.get("fromId"),
        toAssetId: record.get("toId"),
        ...rel.properties,
      };
    });

    res.json(connections);
  } catch (err) {
    console.error("Error fetching connections", err);
    res.status(500).json({ error: "Failed to fetch connections" });
  }
});

// POST /api/connections - create a connection
router.post("/", async (req, res) => {
  const { fromAssetId, toAssetId, protocol = "TCP", port = 0, trust = 1 } =
    req.body;

  if (!fromAssetId || !toAssetId) {
    return res
      .status(400)
      .json({ error: "fromAssetId and toAssetId are required" });
  }

  try {
    const result = await runQuery(
      `
      MATCH (a:Asset {id: $fromAssetId}), (b:Asset {id: $toAssetId})
      CREATE (a)-[r:CONNECTED_TO {
        protocol: $protocol,
        port: toInteger($port),
        trust: toInteger($trust)
      }]->(b)
      RETURN a.id as fromId, b.id as toId, r, id(r) as relId
      `,
      { fromAssetId, toAssetId, protocol, port, trust }
    );

    if (result.records.length === 0) {
      return res.status(404).json({ error: "Assets not found" });
    }

    const record = result.records[0];
    const rel = record.get("r");
    const relId = record.get("relId").toNumber
      ? record.get("relId").toNumber()
      : record.get("relId");

    res.status(201).json({
      id: String(relId),
      fromAssetId: record.get("fromId"),
      toAssetId: record.get("toId"),
      ...rel.properties,
    });
  } catch (err) {
    console.error("Error creating connection", err);
    res.status(500).json({ error: "Failed to create connection" });
  }
});

// DELETE /api/connections/:id - delete a connection by internal relationship id
router.delete("/:id", async (req, res) => {
  const relId = parseInt(req.params.id, 10);

  if (Number.isNaN(relId)) {
    return res.status(400).json({ error: "Invalid connection id" });
  }

  try {
    const result = await runQuery(
      `
      MATCH ()-[r:CONNECTED_TO]->()
      WHERE id(r) = $relId
      DELETE r
      RETURN count(*) as deleted
      `,
      { relId }
    );

    const deleted = result.records[0].get("deleted").toNumber
      ? result.records[0].get("deleted").toNumber()
      : result.records[0].get("deleted");

    if (!deleted) {
      return res.status(404).json({ error: "Connection not found" });
    }

    res.json({ success: true });
  } catch (err) {
    console.error("Error deleting connection", err);
    res.status(500).json({ error: "Failed to delete connection" });
  }
});

module.exports = router;

