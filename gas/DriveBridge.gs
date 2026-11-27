/**
 * @file Google Apps Script Drive Bridge (~35 lines).
 * Deploy as Web App (Execute as: Me, Who has access: Anyone) after setting FOLDER_ID and BRIDGE_TOKEN
 * in Script Properties (`FOLDER_ID`, optional `BRIDGE_TOKEN`).
 */

function jsonResponse(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}

function assertToken(token) {
  var expected = PropertiesService.getScriptProperties().getProperty("BRIDGE_TOKEN") || "";
  if (expected && token !== expected) throw new Error("Unauthorized Drive Bridge token");
}

var MAX_SCAN_DEPTH = 5;

function collectFolderFiles(folder, prefix, out, depth) {
  var it = folder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    out.push({
      id: f.getId(),
      name: prefix ? prefix + " / " + f.getName() : f.getName(),
      mimeType: f.getMimeType(),
      url: f.getUrl(),
      updatedAt: f.getLastUpdated().toISOString()
    });
  }
  if (depth >= MAX_SCAN_DEPTH) return;
  var subIt = folder.getFolders();
  while (subIt.hasNext()) {
    var sub = subIt.next();
    var nextPrefix = prefix ? prefix + " / " + sub.getName() : sub.getName();
    collectFolderFiles(sub, nextPrefix, out, depth + 1);
  }
}

function doGet(e) {
  try {
    assertToken((e && e.parameter && e.parameter.token) || "");
    var folderId = PropertiesService.getScriptProperties().getProperty("FOLDER_ID");
    var folder = DriveApp.getFolderById(folderId);
    var files = [];
    collectFolderFiles(folder, "", files, 0);
    return jsonResponse({ files: files });
  } catch (err) {
    return jsonResponse({ error: String(err) });
  }
}

var MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

function sanitizeFileName(rawName) {
  var cleaned = String(rawName || "untitled").replace(/[\\/:*?"<>|]+/g, "_").trim();
  return cleaned.slice(0, 120) || "untitled";
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    assertToken(data.token || "");
    var folderId = PropertiesService.getScriptProperties().getProperty("FOLDER_ID");
    var folder = DriveApp.getFolderById(folderId);
    var bytes = Utilities.base64Decode(data.base64 || "");
    if (bytes.length > MAX_UPLOAD_BYTES) throw new Error("File exceeds 15 MB upload limit");
    var safeName = sanitizeFileName(data.name);
    var blob = Utilities.newBlob(bytes, data.mimeType || "application/octet-stream", safeName);
    var file = folder.createFile(blob);
    return jsonResponse({
      file: {
        id: file.getId(),
        name: file.getName(),
        mimeType: file.getMimeType(),
        url: file.getUrl(),
        updatedAt: file.getLastUpdated().toISOString()
      }
    });
  } catch (err) {
    return jsonResponse({ error: String(err) });
  }
}
