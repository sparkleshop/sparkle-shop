/* Paste this whole file into Extensions > Apps Script on the "Sparkle Shop Sync" sheet.
 * Setup: Project Settings > Script Properties > add OWNER_EMAIL / OWNER_PASSWORD
 * (same login used for "Owner login" on the site), then run setupTriggers() once. */

const FIREBASE_URL = 'https://sparkle-shop-15522-default-rtdb.firebaseio.com';
const FIREBASE_API_KEY = 'AIzaSyCLiauYNwekAEll7LPNXmfxYt3MnGehRxg';
const INVENTORY_SHEET = 'Inventory';
const CODE_COL = 1, SOLD_COL = 6, STATUS_COL = 8; // A, F, H (1-indexed)
const HEADER_ROW = 3; // data starts row 4

function onOpen() {
  SpreadsheetApp.getUi().createMenu('🧷 Sparkle Sync')
    .addItem('Sync orders → stock now', 'syncOrdersToStock')
    .addItem('Push inventory → site now', 'pushAllInventoryToSite')
    .addSeparator()
    .addItem('Setup auto-sync triggers (run once)', 'setupTriggers')
    .addToUi();
}

function setupTriggers() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncOrdersToStock').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('onInventoryEdit').forSpreadsheet(SpreadsheetApp.getActiveSpreadsheet()).onEdit().create();
  SpreadsheetApp.getUi().alert('Auto-sync is on: orders sync to stock every 10 min, inventory edits push to the site instantly.');
}

function getIdToken_() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('fb_token');
  if (cached) return cached;
  const props = PropertiesService.getScriptProperties();
  const email = props.getProperty('OWNER_EMAIL');
  const password = props.getProperty('OWNER_PASSWORD');
  if (!email || !password) throw new Error('Set OWNER_EMAIL and OWNER_PASSWORD in Script Properties first.');
  const resp = UrlFetchApp.fetch(
    'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=' + FIREBASE_API_KEY,
    { method: 'post', contentType: 'application/json', payload: JSON.stringify({ email, password, returnSecureToken: true }), muteHttpExceptions: true }
  );
  const json = JSON.parse(resp.getContentText());
  if (!json.idToken) throw new Error('Firebase sign-in failed: ' + resp.getContentText());
  cache.put('fb_token', json.idToken, 50 * 60);
  return json.idToken;
}

function fbGet_(path) {
  const resp = UrlFetchApp.fetch(FIREBASE_URL + '/' + path + '.json?auth=' + getIdToken_(), { muteHttpExceptions: true });
  return JSON.parse(resp.getContentText());
}

function fbPatch_(path, body) {
  UrlFetchApp.fetch(FIREBASE_URL + '/' + path + '.json?auth=' + getIdToken_(), {
    method: 'patch', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true
  });
}

function codeRowMap_(sheet) {
  const last = sheet.getLastRow();
  if (last < HEADER_ROW + 1) return {};
  const codes = sheet.getRange(HEADER_ROW + 1, CODE_COL, last - HEADER_ROW, 1).getValues();
  const map = {};
  codes.forEach((row, i) => { const c = String(row[0]).trim(); if (c) map[c] = HEADER_ROW + 1 + i; });
  return map;
}

/* Direction 1: order placed on the site -> decrement stock in Inventory.
 * Only writes to Sold (F) - Remaining/Status are formulas and recompute themselves. */
function syncOrdersToStock() {
  const orders = fbGet_('orders') || {};
  const keys = Object.keys(orders);
  if (!keys.length) return;
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(INVENTORY_SHEET);
  const map = codeRowMap_(sheet);
  keys.forEach(key => {
    const order = orders[key];
    if (order.stockSynced) return;
    (order.lines || []).forEach(line => {
      const row = line.code && map[line.code];
      if (!row) return;
      const cell = sheet.getRange(row, SOLD_COL);
      const current = Number(cell.getValue()) || 0;
      cell.setValue(current + (Number(line.q) || 0));
    });
    fbPatch_('orders/' + key, { stockSynced: true });
  });
}

/* Direction 2: Inventory edited on the sheet -> push availability to the site. */
function pushRowToSite_(sheet, row) {
  const code = String(sheet.getRange(row, CODE_COL).getValue()).trim();
  if (!code) return;
  const outOfStock = sheet.getRange(row, STATUS_COL).getValue() === 'Out of stock';
  const products = fbGet_('products') || {};
  Object.keys(products).forEach(id => {
    if (products[id].code === code) fbPatch_('products/' + id, { outOfStock });
  });
}

function onInventoryEdit(e) {
  const sheet = e.range.getSheet();
  if (sheet.getName() !== INVENTORY_SHEET || e.range.getRow() <= HEADER_ROW) return;
  for (let r = e.range.getRow(); r <= e.range.getLastRow(); r++) pushRowToSite_(sheet, r);
}

/* Manual full resync (menu item): fetches products once instead of once per row. */
function pushAllInventoryToSite() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(INVENTORY_SHEET);
  const last = sheet.getLastRow();
  if (last <= HEADER_ROW) return;
  const rows = sheet.getRange(HEADER_ROW + 1, CODE_COL, last - HEADER_ROW, STATUS_COL - CODE_COL + 1).getValues();
  const products = fbGet_('products') || {};
  const byCode = {};
  Object.keys(products).forEach(id => { const c = products[id].code; if (c) (byCode[c] = byCode[c] || []).push(id); });
  rows.forEach(row => {
    const code = String(row[0]).trim();
    if (!code || !byCode[code]) return;
    const outOfStock = row[STATUS_COL - CODE_COL] === 'Out of stock';
    byCode[code].forEach(id => fbPatch_('products/' + id, { outOfStock }));
  });
}
