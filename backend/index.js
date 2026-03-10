require("dotenv").config();
const express = require("express");
const cors = require("cors");
const cron = require("node-cron");

const assetRoutes = require("./routes/assets");
const connectionRoutes = require("./routes/connections");
const vulnRoutes = require("./routes/vulns");
const simulateRoutes = require("./routes/simulate");
const { runNvdSync } = require("./nvdSync");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({ message: "Attack Path Simulator API is running" });
});

app.use("/api/assets", assetRoutes);
app.use("/api/connections", connectionRoutes);
app.use("/api/vulns", vulnRoutes);
app.use("/api/simulate", simulateRoutes);

async function startNvdSync() {
  try {
    await runNvdSync();
  } catch (e) {
    console.error("Initial NVD sync failed", e);
  }

  cron.schedule("0 */2 * * *", async () => {
    console.log("[NVD Sync] Scheduled run starting...");
    try {
      await runNvdSync();
    } catch (e) {
      console.error("[NVD Sync] Scheduled run failed", e);
    }
  });
}

app.listen(PORT, () => {
  console.log(`Backend server listening on port ${PORT}`);
  startNvdSync();
});
