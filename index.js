const { google } = require("googleapis");
const { Client } = require("@notionhq/client");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const notion = new Client({ auth: process.env.NOTION_TOKEN });
const DATABASE_ID = process.env.NOTION_DATABASE_ID;
const SPREADSHEET_ID = process.env.GOOGLE_SPREADSHEET_ID;
const SHEET_RANGE = process.env.SHEET_RANGE || "A1:Z1000";
const SYNC_DIRECTION = process.env.SYNC_DIRECTION || "sheets-to-notion";
const STATE_FILE = path.join(__dirname, "state.json");

function loadState() {
  if (!fs.existsSync(STATE_FILE)) return { lastSync: null, rowCount: 0 };
  return JSON.parse(fs.readFileSync(STATE_FILE, "utf-8"));
}

function saveState(state) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

async function getGoogleAuth() {
  const credPath = path.join(__dirname, "credentials.json");
  if (!fs.existsSync(credPath)) {
    throw new Error("credentials.json não encontrado. Baixe do Google Cloud Console.");
  }
  const creds = JSON.parse(fs.readFileSync(credPath, "utf-8"));
  const { client_email, private_key } = creds;
  const auth = new google.auth.JWT(client_email, null, private_key, [
    "https://www.googleapis.com/auth/spreadsheets",
  ]);
  await auth.authorize();
  return auth;
}

async function readSheet(auth) {
  const sheets = google.sheets({ version: "v4", auth });
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: SPREADSHEET_ID,
    range: SHEET_RANGE,
  });
  const rows = res.data.values;
  if (!rows || rows.length < 2) return { headers: [], data: [] };
  const headers = rows[0];
  const data = rows.slice(1).map((row) => {
    const obj = {};
    headers.forEach((h, i) => (obj[h] = row[i] || ""));
    return obj;
  });
  return { headers, data };
}

async function getNotionPages() {
  const pages = [];
  let cursor = undefined;
  do {
    const res = await notion.databases.query({
      database_id: DATABASE_ID,
      start_cursor: cursor,
    });
    pages.push(...res.results);
    cursor = res.has_more ? res.next_cursor : undefined;
  } while (cursor);
  return pages;
}

function rowToNotionProperties(row, headers) {
  const props = {};
  for (const key of headers) {
    const val = row[key] || "";
    const num = Number(val);
    if (val && !isNaN(num) && key !== headers[0]) {
      props[key] = { number: num };
    } else {
      if (key === headers[0]) {
        props[key] = { title: [{ text: { content: val } }] };
      } else {
        props[key] = { rich_text: [{ text: { content: val } }] };
      }
    }
  }
  return props;
}

function notionPageToRow(page, headers) {
  const row = {};
  for (const key of headers) {
    const prop = page.properties[key];
    if (!prop) { row[key] = ""; continue; }
    switch (prop.type) {
      case "title":
        row[key] = prop.title.map((t) => t.plain_text).join("") || "";
        break;
      case "rich_text":
        row[key] = prop.rich_text.map((t) => t.plain_text).join("") || "";
        break;
      case "number":
        row[key] = prop.number != null ? String(prop.number) : "";
        break;
      case "select":
        row[key] = prop.select?.name || "";
        break;
      case "date":
        row[key] = prop.date?.start || "";
        break;
      default:
        row[key] = "";
    }
  }
  return row;
}

async function sheetsToNotion() {
  console.log("📥 Lendo Google Sheets...");
  const auth = await getGoogleAuth();
  const { headers, data } = await readSheet(auth);

  if (!data.length) {
    console.log("Planilha vazia ou sem dados.");
    return;
  }

  console.log(`Encontradas ${data.length} linhas. Sincronizando com Notion...`);

  const existingPages = await getNotionPages();
  const existingTitles = new Set();
  for (const page of existingPages) {
    const titleProp = Object.values(page.properties).find((p) => p.type === "title");
    if (titleProp) {
      const title = titleProp.title.map((t) => t.plain_text).join("");
      existingTitles.add(title);
    }
  }

  let created = 0;
  let skipped = 0;

  for (const row of data) {
    const titleVal = row[headers[0]];
    if (!titleVal) continue;

    if (existingTitles.has(titleVal)) {
      skipped++;
      continue;
    }

    await notion.pages.create({
      parent: { database_id: DATABASE_ID },
      properties: rowToNotionProperties(row, headers),
    });
    created++;
  }

  console.log(`✅ Sincronização concluída! ${created} criados, ${skipped} já existiam.`);
  saveState({ lastSync: new Date().toISOString(), rowCount: data.length, direction: "sheets-to-notion" });
}

async function notionToSheets() {
  console.log("📥 Lendo Notion...");
  const pages = await getNotionPages();

  if (!pages.length) {
    console.log("Banco do Notion vazio.");
    return;
  }

  const headers = Object.keys(pages[0].properties);
  const rows = pages.map((p) => notionPageToRow(p, headers));

  console.log(`Encontradas ${rows.length} páginas. Sincronizando com Sheets...`);

  const auth = await getGoogleAuth();
  const sheets = google.sheets({ version: "v4", auth });

  const values = [headers, ...rows.map((r) => headers.map((h) => r[h]))];

  await sheets.spreadsheets.values.update({
    spreadsheetId: SPREADSHEET_ID,
    range: SHEET_RANGE,
    valueInputOption: "RAW",
    requestBody: { values },
  });

  console.log(`✅ Sincronização concluída! ${rows.length} linhas escritas no Sheets.`);
  saveState({ lastSync: new Date().toISOString(), rowCount: rows.length, direction: "notion-to-sheets" });
}

async function main() {
  try {
    if (SYNC_DIRECTION === "notion-to-sheets") {
      await notionToSheets();
    } else {
      await sheetsToNotion();
    }
  } catch (err) {
    console.error("❌ Erro:", err.message);
    process.exit(1);
  }
}

main();
