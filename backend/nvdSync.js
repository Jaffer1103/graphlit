
require("dotenv").config();
const axios = require("axios");
const { driver } = require("./neo4j");

async function run(cypher, params = {}) {
  const session = driver.session();
  try {
    return await session.run(cypher, params);
  } finally {
    await session.close();
  }
}

function getIsoDate(date) {
  return date.toISOString().split(".")[0] + "Z";
}

async function getLastSyncWindow() {
  const now = new Date();
  const defaultStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  try {
    const result = await run(
      `
      MATCH (m:Metadata {id: "nvd_sync"})
      RETURN m.lastSync AS lastSync
      `
    );

    if (!result.records.length) {
      return { start: defaultStart, end: now };
    }

    const value = result.records[0].get("lastSync");
    if (!value) {
      return { start: defaultStart, end: now };
    }

    const lastSyncDate =
      typeof value === "string" ? new Date(value) : new Date(value);

    if (Number.isNaN(lastSyncDate.getTime())) {
      return { start: defaultStart, end: now };
    }

    return { start: lastSyncDate, end: now };
  } catch (e) {
    console.error("Error reading last NVD sync timestamp", e);
    return { start: defaultStart, end: now };
  }
}

async function saveLastSync(endDate) {
  try {
    await run(
      `
      MERGE (m:Metadata {id: "nvd_sync"})
      SET m.lastSync = datetime($iso)
      `,
      { iso: getIsoDate(endDate) }
    );
  } catch (e) {
    console.error("Error saving last NVD sync timestamp", e);
  }
}

function extractMetrics(cve) {
  const metrics =
    (cve.metrics && cve.metrics.cvssMetricV31 && cve.metrics.cvssMetricV31[0]) ||
    (cve.metrics && cve.metrics.cvssMetricV30 && cve.metrics.cvssMetricV30[0]) ||
    (cve.metrics && cve.metrics.cvssMetricV2 && cve.metrics.cvssMetricV2[0]);

  if (!metrics) {
    return { cvssScore: 0, exploitScore: 0, severityLabel: null };
  }

  const data = metrics.cvssData || metrics;
  const cvssScore = data.baseScore || 0;
  const exploitScore = metrics.exploitabilityScore || cvssScore || 0;
  const severityLabel =
    data.baseSeverity ||
    (typeof metrics.baseSeverity === "string" ? metrics.baseSeverity : null);

  return { cvssScore, exploitScore, severityLabel };
}

async function upsertVulnerabilityFromCve(cve) {
  const cveId = cve.id;
  const descriptionObj =
    (cve.descriptions || []).find((d) => d.lang === "en") ||
    cve.descriptions?.[0];

  const description = descriptionObj ? descriptionObj.value : "";
  const { cvssScore, exploitScore, severityLabel } = extractMetrics(cve);

  const severity = Math.round(cvssScore || 0);
  const exploitability = Math.round(exploitScore || 0);

  const id = `cve_${cveId}`;
  const lastModified = cve.lastModified ?? cve.lastModifiedDate ?? null;

  let shortSummary = (description || "").split(/[.]/)[0].trim();
  if (!shortSummary) {
    shortSummary = cveId;
  }
  if (shortSummary.length > 140) {
    shortSummary = `${shortSummary.slice(0, 137)}...`;
  }

  let displayName = shortSummary;
  const upperSummary = shortSummary.toUpperCase();
  if (!upperSummary.startsWith(cveId.toUpperCase())) {
    displayName = `${cveId}: ${shortSummary}`;
  }

  await run(
    `
    MERGE (v:Vulnerability { cveId: $cveId })
    SET v.id = $id,
        v.name = $name,
        v.description = $description,
        v.severity = toInteger($severity),
        v.exploitability = toInteger($exploitability),
        v.cvssScore = $cvssScore,
        v.cveId = $cveId,
        v.source = "NVD",
        v.severityLabel = $severityLabel,
        v.lastModified = $lastModified,
        v.lastSynced = datetime()
    `,
    {
      id,
      name: displayName,
      description,
      severity,
      exploitability,
      cvssScore,
      cveId,
      severityLabel,
      lastModified,
    }
  );
}

async function fetchCves(startDate, endDate) {
  const apiKey = process.env.NVD_API_KEY;
  const baseUrl = "https://services.nvd.nist.gov/rest/json/cves/2.0";

  const paramsBase = {
    lastModStartDate: getIsoDate(startDate),
    lastModEndDate: getIsoDate(endDate),
    resultsPerPage: 2000,
  };

  const headers = {};
  if (apiKey) {
    headers["apiKey"] = apiKey;
  }

  let startIndex = 0;
  let totalResults = null;
  const allCves = [];

  while (true) {
    const params = { ...paramsBase, startIndex };
    const response = await axios.get(baseUrl, { params, headers });
    const data = response.data;

    const cves = data.vulnerabilities || [];
    for (const item of cves) {
      if (item.cve) {
        allCves.push(item.cve);
      }
    }

    const pageResults = cves.length;
    if (totalResults == null) {
      totalResults = data.totalResults || pageResults;
    }

    startIndex += pageResults;
    if (pageResults === 0 || startIndex >= totalResults) {
      break;
    }
  }

  return allCves;
}

async function attachAssetSpecificVulns(limitPerAsset = 3) {
  const safeLimit = Math.max(1, Math.min(50, parseInt(limitPerAsset, 10) || 3));

  // Keywords are intentionally specific to reduce false matches.
  const ASSET_KEYWORDS_BY_NAME = {
    "Employee Laptop 1": [
      "windows 10",
      "windows 11",
      "remote desktop protocol",
      "remote desktop",
      "rdp",
      "workstation",
      "smb signing",
      "microsoft office",
      "outlook"
    ],
    "Web Server": [
      "apache http server",
      "apache httpd",
      "nginx",
      "iis",
      "web server",
      "wordpress",
      "drupal",
      "php application",
      "cross-site scripting",
      "directory traversal"
    ],
    "App Server": [
      "application server",
      "spring framework",
      "spring boot",
      "java application",
      "python application",
      "deserialization",
      "remote code execution",
      "template injection"
    ],
    "Customer DB": [
      "database server",
      "postgresql",
      "mysql",
      "mariadb",
      "oracle database",
      "sql injection",
      "privilege escalation in database"
    ],
    "Domain Controller": [
      "active directory",
      "windows server",
      "domain controller",
      "kerberos",
      "ldap",
      "ntlm",
      "smb server"
    ],
  };

  // Load all vulnerabilities we have
  const vulnResult = await run(
    `
    MATCH (v:Vulnerability)
    RETURN v
    `
  );

  const allVulns = vulnResult.records.map((record) => {
    const node = record.get("v");
    const props = node.properties;
    const severity =
      props.severity && typeof props.severity.toNumber === "function"
        ? props.severity.toNumber()
        : props.severity || 0;
    const cvssScore =
      props.cvssScore && typeof props.cvssScore.toNumber === "function"
        ? props.cvssScore.toNumber()
        : props.cvssScore || 0;

    return {
      cveId: props.cveId,
      name: props.name || "",
      description: props.description || "",
      severity,
      cvssScore,
    };
  });

  const textFor = (v) =>
    `${v.cveId || ""} ${v.name || ""} ${v.description || ""}`.toLowerCase();

  // Load assets with their names so we can apply name-based mapping
  const assetResult = await run(
    `
    MATCH (a:Asset)
    RETURN a.id AS id, a.name AS name
    `
  );

  for (const record of assetResult.records) {
    const assetId = record.get("id");
    const assetName = record.get("name");
    const keywords = ASSET_KEYWORDS_BY_NAME[assetName];
    if (!keywords || !keywords.length) {
      continue;
    }

    const keywordList = keywords.map((k) => k.toLowerCase());

    const matches = allVulns
      .filter((v) => {
        const text = textFor(v);
        return keywordList.some((kw) => text.includes(kw));
      })
      .sort((a, b) => {
        const scoreA = (a.severity || 0) * 10 + (a.cvssScore || 0);
        const scoreB = (b.severity || 0) * 10 + (b.cvssScore || 0);
        return scoreB - scoreA;
      })
      .slice(0, safeLimit);

    for (const v of matches) {
      if (!v.cveId) continue;
      await run(
        `
        MATCH (a:Asset {id: $assetId})
        MATCH (v:Vulnerability {cveId: $cveId})
        MERGE (a)-[:HAS_VULNERABILITY]->(v)
        `,
        { assetId, cveId: v.cveId }
      );
    }
  }
}

async function runNvdSync() {
  console.log("[NVD Sync] Starting sync...");
  const { start, end } = await getLastSyncWindow();

  console.log(
    `[NVD Sync] Fetching CVEs modified from ${getIsoDate(
      start
    )} to ${getIsoDate(end)}`
  );

  try {
    const cves = await fetchCves(start, end);
    console.log(`[NVD Sync] Fetched ${cves.length} CVEs`);

    for (const cve of cves) {
      try {
        await upsertVulnerabilityFromCve(cve);
      } catch (e) {
        console.error(
          `[NVD Sync] Error upserting CVE ${cve.id || "unknown"}`,
          e
        );
      }
    }

    try {
      await attachAssetSpecificVulns(3);
      console.log("[NVD Sync] Attached asset-specific vulnerabilities");
    } catch (e) {
      console.error(
        "[NVD Sync] Failed to attach asset-specific vulnerabilities",
        e
      );
    }

    await saveLastSync(end);
    console.log("[NVD Sync] Sync complete");
  } catch (e) {
    console.error("[NVD Sync] Sync failed", e);
    throw e;
  }
}

module.exports = { runNvdSync };