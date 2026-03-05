require("dotenv").config();
const { driver } = require("./neo4j");

async function run(cypher, params = {}) {
  const session = driver.session();
  try {
    return await session.run(cypher, params);
  } finally {
    await session.close();
  }
}

async function seed() {
  console.log("Seeding Neo4j with demo network...");

  await run("MATCH (n) DETACH DELETE n");

  await run(
    `
    // Assets
    CREATE (internet:Asset {
      id: "asset_internet",
      name: "Internet",
      type: "INTERNET",
      criticality: 1,
      zone: "INTERNET"
    })
    CREATE (laptop:Asset {
      id: "asset_laptop_1",
      name: "Employee Laptop 1",
      type: "WORKSTATION",
      criticality: 2,
      zone: "INTERNAL"
    })
    CREATE (web:Asset {
      id: "asset_web_server",
      name: "Web Server",
      type: "SERVER",
      criticality: 3,
      zone: "DMZ"
    })
    CREATE (app:Asset {
      id: "asset_app_server",
      name: "App Server",
      type: "SERVER",
      criticality: 4,
      zone: "INTERNAL"
    })
    CREATE (db:Asset {
      id: "asset_db_server",
      name: "Customer DB",
      type: "DB",
      criticality: 5,
      zone: "INTERNAL"
    })
    CREATE (dc:Asset {
      id: "asset_dc",
      name: "Domain Controller",
      type: "SERVER",
      criticality: 5,
      zone: "INTERNAL"
    });
    `
  );

  await run(
    `
    // Vulnerabilities
    CREATE (phish:Vulnerability {
      id: "vuln_phishing",
      name: "Susceptible to phishing",
      severity: 6,
      exploitability: 8
    })
    CREATE (webRce:Vulnerability {
      id: "vuln_web_rce",
      name: "Web server RCE",
      severity: 8,
      exploitability: 7
    })
    CREATE (weakCreds:Vulnerability {
      id: "vuln_weak_creds",
      name: "Weak admin credentials",
      severity: 9,
      exploitability: 6
    });
    `
  );

  await run(
    `
    // Connections
    MATCH (internet:Asset {id: "asset_internet"}),
          (web:Asset {id: "asset_web_server"}),
          (app:Asset {id: "asset_app_server"}),
          (db:Asset {id: "asset_db_server"}),
          (laptop:Asset {id: "asset_laptop_1"}),
          (dc:Asset {id: "asset_dc"})
    CREATE (internet)-[:CONNECTED_TO {protocol: "HTTP", port: 80, trust: 1}]->(web)
    CREATE (web)-[:CONNECTED_TO {protocol: "HTTP", port: 8080, trust: 2}]->(app)
    CREATE (app)-[:CONNECTED_TO {protocol: "TCP", port: 5432, trust: 3}]->(db)
    CREATE (laptop)-[:CONNECTED_TO {protocol: "RDP", port: 3389, trust: 2}]->(app)
    CREATE (laptop)-[:CONNECTED_TO {protocol: "SMB", port: 445, trust: 2}]->(dc)
    CREATE (dc)-[:CONNECTED_TO {protocol: "TCP", port: 1433, trust: 3}]->(db);
    `
  );

  await run(
    `
    // Attach vulnerabilities
    MATCH (laptop:Asset {id: "asset_laptop_1"}),
          (web:Asset {id: "asset_web_server"}),
          (app:Asset {id: "asset_app_server"}),
          (dc:Asset {id: "asset_dc"}),
          (phish:Vulnerability {id: "vuln_phishing"}),
          (webRce:Vulnerability {id: "vuln_web_rce"}),
          (weakCreds:Vulnerability {id: "vuln_weak_creds"})
    CREATE (laptop)-[:HAS_VULNERABILITY]->(phish)
    CREATE (web)-[:HAS_VULNERABILITY]->(webRce)
    CREATE (dc)-[:HAS_VULNERABILITY]->(weakCreds)
    CREATE (app)-[:HAS_VULNERABILITY]->(webRce);
    `
  );

  console.log("Seeding complete.");
}

seed()
  .catch((err) => {
    console.error("Seed error", err);
  })
  .finally(async () => {
    await driver.close();
    process.exit(0);
  });

