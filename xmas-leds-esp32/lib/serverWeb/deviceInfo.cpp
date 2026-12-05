#include "deviceInfo.h"
#include <WiFi.h>
#include "serverWeb.h"

String deviceInfo_statusFields() {
    String fields = ",\"rssi\":";
    fields += String(WiFi.RSSI());
    fields += ",\"ip\":\"";
    fields += WiFi.localIP().toString();
    fields += "\",\"fw\":\"" FIRMWARE_VERSION "\"";
    // date of the build, given by the compiler
    fields += ",\"fwBuild\":\"" __DATE__ " " __TIME__ "\"";
    return fields;
}

void handleRestart() {
    server.send(200, "text/json", "{\"restart\":true}");
    // let the answer leave before the board restarts
    delay(300);
    ESP.restart();
}
