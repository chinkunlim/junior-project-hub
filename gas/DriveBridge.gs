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

function doGet(e) {
  try {
    assertToken((e && e.parameter && e.parameter.token) || "");
    var folderId = PropertiesService.getScriptProperties().getProperty("FOLDER_ID");
    var folder = DriveApp.getFolderById(folderId);
    var files = [];
    var it = folder.getFiles();
    while (it.hasNext()) {
      var f = it.next();
      files.push({
        id: f.getId(),
        name: f.getName(),
        mimeType: f.getMimeType(),
        url: f.getUrl(),
        updatedAt: f.getLastUpdated().toISOString()
      });
    }
    return jsonResponse({ files: files });
  } catch (err) {
    return jsonResponse({ error: String(err) });
  }
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    assertToken(data.token || "");
    var folderId = PropertiesService.getScriptProperties().getProperty("FOLDER_ID");
    var folder = DriveApp.getFolderById(folderId);
    var bytes = Utilities.base64Decode(data.base64);
    var blob = Utilities.newBlob(bytes, data.mimeType || "application/octet-stream", data.name);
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
