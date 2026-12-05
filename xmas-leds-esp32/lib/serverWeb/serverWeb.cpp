#include "serverWeb.h"
#include <LittleFS.h>
#include <WebServer.h>
#include "fileManager.h"
#include "ledController.h"
#include "util.h"
#include "strip.h"
#include "responseUtils.h"
#include "liveController.h"
#include "remotePage.h"
#include "live.h"
#include "serverUrl.h"
#include "deviceInfo.h"
#include "schedule.h"

WebServer server(80);
File fsUploadFile;

// Fonctions d'envoi de réponse
void sendResponse(WebServer *server, int code, const char *resultType, const char *format, ...);
void sendSuccessResponse(WebServer *server, int successCode, const char *format, ...);
void sendErrorResponse(WebServer *server, int errorCode, const char *format, ...);

// Routes du serveur web
void handleFileList();
void handleFileDelete();
void handleFileUpload();
void handleGetStatus();
void handleExecAnim();
void handleRenameAnim();

// Gestion des LEDs
void handleStripClear();
void handleStripSet();
void handleStripChange();
void handleAnimStop();
void handleAnimStart();

static void handleRemotePage() {
    server.send_P(200, "text/html; charset=utf-8", REMOTE_PAGE);
}

void initServerWeb() {
    LittleFS.mkdir("/animations");
    serverUrl_setup();

    server.on("/list", handleFileList);
    server.on("/strip/clear", handleStripClear);
    server.on("/strip/set", handleStripSet);
    server.on("/strip/change", handleStripChange);
    server.on("/getStatus", handleGetStatus);
    server.on("/anim/stop", handleAnimStop);
    server.on("/anim/start", handleAnimStart);
    server.on("/upload", HTTP_POST, handleFileUploadDone, handleFileUpload);
    server.on("/anim", HTTP_DELETE, handleFileDelete);
    server.on("/anim/all", HTTP_DELETE, handleDeleteAllFiles);
    server.on("/anim/exec", handleExecAnim);
    server.on("/anim/rename", handleRenameAnim);
    // live mode (#53)
    server.on("/mode", HTTP_GET, handleGetMode);
    server.on("/mode", HTTP_POST, handleSetMode);
    server.on("/effect", handleSetEffect);
    server.on("/brightness", handleSetBrightness);
    // pause, previous / next in the program (#96)
    server.on("/anim/pause", handlePause);
    server.on("/anim/next", handleNext);
    server.on("/anim/prev", handlePrev);
    // time slots of the tree (#98)
    server.on("/schedule", handleSetSchedule);
    // address of the server, for the link of the tree page to the full remote (#87)
    server.on("/server", handleSetServerUrl);
    // restart of the board from the settings page (#97)
    server.on("/restart", HTTP_POST, handleRestart);
    // minimal remote control (#52), also usable when the server is off
    server.on("/", HTTP_GET, handleRemotePage);
    server.on("/remote", HTTP_GET, handleRemotePage);

    server.onNotFound([]() {
        if (!handleFileRead(server.uri())) {
            server.send(404, "text/plain", "FileNotFound");
        }
    });

    server.begin();
}

void handleServerWebClient() {
    server.handleClient();
}

/**
 * handleGetStatus
 */
void handleGetStatus()
{
  String payload = "";
  payload += "{\"up\":";
  payload += String(millis());
  payload += ",\"heapSize\":";
  payload += String(ESP.getHeapSize());
  payload += ",\"heapFree\":";
  payload += String(ESP.getFreeHeap());
  payload += ",\"heapMin\":";
  payload += String(ESP.getMinFreeHeap());
  payload += ",\"heapMax\":";
  payload += String(ESP.getMaxAllocHeap());
  payload += ",\"totalBytes\":";
  payload += String(LittleFS.totalBytes());
  payload += ",\"usedBytes\":";
  payload += String(LittleFS.usedBytes());
  payload += ",\"animOn\":";
  payload += !isStopAnimation();
  payload += ",";
  payload += live_statusFields();
  payload += serverUrl_statusField();
  payload += deviceInfo_statusFields();
  payload += schedule_statusFields();
  payload += "}";
  server.send(200, "text/json", payload);
}