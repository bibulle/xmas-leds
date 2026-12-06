#ifndef DEVICE_INFO_H
#define DEVICE_INFO_H

#include <Arduino.h>

// version of the firmware, shown on the settings page (#97): same as the app version (package.json),
// bumped by release-please (marker at the end of the line)
#define FIRMWARE_VERSION "1.0.0" // x-release-please-version

// status fields about the board: ,"rssi":-61,"ip":"192.168.1.37","fw":"1.0.0","fwBuild":"Dec  5 2026 18:30:00"
String deviceInfo_statusFields();

// POST /restart: answer, then restart the board
void handleRestart();

#endif
