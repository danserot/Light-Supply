const LEADS_SHEET_ID = 0;
const LEAD_HEADERS = ["Дата и время (Атырау)", "Имя", "Описание объекта", "ID заявки", "Компания", "E-mail"];
const SPREADSHEET_ID = "LEADS_SPREADSHEET_ID";

function setupLeadsSheet() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet?.getSheetById(LEADS_SHEET_ID);
  if (!sheet) throw new Error("Откройте Apps Script из таблицы заявок с вкладкой gid=0.");
  const header = sheet.getRange(1, 1, 1, LEAD_HEADERS.length);
  const lastRow = sheet.getLastRow();
  if (lastRow > 0) {
    const currentHeaders = header.getDisplayValues()[0];
    const hasCurrentHeaders = LEAD_HEADERS.every((label, index) => currentHeaders[index] === label);
    const canAddColumns = LEAD_HEADERS.slice(0, 4).every((label, index) => currentHeaders[index] === label) &&
      sheet.getRange(1, 5, lastRow, 2).isBlank();
    if (!hasCurrentHeaders && !canAddColumns) {
      throw new Error("На вкладке для заявок уже есть другие столбцы.");
    }
  }

  spreadsheet.setSpreadsheetTimeZone("Asia/Atyrau");
  header.setValues([LEAD_HEADERS]).setFontWeight("bold");
  sheet.setFrozenRows(1);
  sheet.getRange("A2:A").setNumberFormat("dd.mm.yyyy hh:mm:ss");
  sheet.getRange("C2:C").setWrap(true);
  sheet.setColumnWidth(1, 182);
  sheet.setColumnWidth(2, 180);
  sheet.setColumnWidth(3, 420);
  sheet.setColumnWidth(5, 220);
  sheet.setColumnWidth(6, 260);
  sheet.hideColumns(4);
  PropertiesService.getScriptProperties().setProperty(SPREADSHEET_ID, spreadsheet.getId());
}

function doPost(event) {
  const params = event?.parameter || {};
  const name = (params.name || "").trim();
  const company = (params.company || "").trim();
  const email = (params.email || "").trim();
  const object = (params.object || "").trim();
  const id = params.submissionId || "";
  if (!name || name.length > 80 || !object || object.length > 500 ||
      !company || company.length > 120 || email.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(email) ||
      !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(id)) {
    return leadResponse(false);
  }

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(3000)) return leadResponse(false);
  try {
    const spreadsheetId = PropertiesService.getScriptProperties().getProperty(SPREADSHEET_ID);
    if (!spreadsheetId) return leadResponse(false);

    const sheet = SpreadsheetApp.openById(spreadsheetId).getSheetById(LEADS_SHEET_ID);
    if (!sheet) return leadResponse(false);
    const rowCount = sheet.getLastRow() - 1;
    if (rowCount > 0 && sheet.getRange(2, 4, rowCount, 1).createTextFinder(id).matchEntireCell(true).findNext()) {
      return leadResponse(true);
    }

    sheet.appendRow([new Date(), literalText(name), literalText(object), id, literalText(company), literalText(email)]);
    SpreadsheetApp.flush();
    return leadResponse(true);
  } catch (error) {
    console.error("Не удалось записать заявку в Google Sheets.");
    return leadResponse(false);
  } finally {
    lock.releaseLock();
  }
}

function literalText(text) {
  return /^[=+@'-]/.test(text) ? "'" + text : text;
}

function leadResponse(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok })).setMimeType(ContentService.MimeType.JSON);
}
