const express = require("express");
const router = express.Router();
const { driver } = require("../neo4j");

// Helper: run a Cypher query
async function runQuery(cypher, params = {}) {
  const session = driver.session();
  try {
    const result = await session.run(cypher, params);
    return result;
  } finally {
    await session.close();
  }
}

// GET /api/assets - list all assets
router.get("/", async (req, res) => {
  try {
    const result = await runQuery(
      `
      MATCH (a:Asset)
      RETURN a ORDER BY a.name
      `
    );

    const assets = result.records.map((record) => {
      const node = record.get("a");
      return { id: node.properties.id, ...node.properties };
    });

    res.json(assets);
  } catch (err) {
    console.error("Error fetching assets", err);
    res.status(500).json({ error: "Failed to fetch assets" });
  }
});

// POST /api/assets - create an asset
router.post("/", async (req, res) => {
  const { name, type, criticality = 1, zone = "INTERNAL" } = req.body;

  if (!name || !type) {
    return res.status(400).json({ error: "name and type are required" });
  }

  const id = `asset_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  try {
    const result = await runQuery(
      `
      CREATE (a:Asset {
        id: $id,
        name: $name,
        type: $type,
        criticality: toInteger($criticality),
        zone: $zone
      })
      RETURN a
      `,
      { id, name, type, criticality, zone }
    );

    const node = result.records[0].get("a");
    res.status(201).json({ id: node.properties.id, ...node.properties });
  } catch (err) {
    console.error("Error creating asset", err);
    res.status(500).json({ error: "Failed to create asset" });
  }
});

// PUT /api/assets/:id - update an asset
router.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { name, type, criticality, zone } = req.body;

  try {
    const result = await runQuery(
      `
      MATCH (a:Asset {id: $id})
      SET a.name = coalesce($name, a.name),
          a.type = coalesce($type, a.type),
          a.criticality = coalesce(toInteger($criticality), a.criticality),
          a.zone = coalesce($zone, a.zone)
      RETURN a
      `,
      { id, name, type, criticality, zone }
    );

    if (result.records.length === 0) {
      return res.status(404).json({ error: "Asset not found" });
    }

    const node = result.records[0].get("a");
    res.json({ id: node.properties.id, ...node.properties });
  } catch (err) {
    console.error("Error updating asset", err);
    res.status(500).json({ error: "Failed to update asset" });
  }
});

// DELETE /api/assets/:id - delete an asset and its relationships
router.delete("/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const result = await runQuery(
      `
      MATCH (a:Asset {id: $id})
      DETACH DELETE a
      RETURN count(*) as deleted
      `,
      { id }
    );

    const deleted = result.records[0].get("deleted").toNumber
      ? result.records[0].get("deleted").toNumber()
      : result.records[0].get("deleted");

    if (!deleted) {
      return res.status(404).json({ error: "Asset not found" });
    }

    res.json({ success: true });
  } catch (err) {
    console.error("Error deleting asset", err);
    res.status(500).json({ error: "Failed to delete asset" });
  }
});

module.exports = router;

