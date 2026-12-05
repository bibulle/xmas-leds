#pragma once

#include <Arduino.h>

// Address of the server (web interface), sent by the server itself (#87):
// the page of the tree links to the full remote when the server answers.
// Kept in NVS (survives a restart).

// Load the saved address : call once in setup (initServerWeb does it)
void serverUrl_setup();
// "" if unknown
const String &serverUrl_get();
// http(s)://host[:port][/path], only [A-Za-z0-9.:/_-] (no escaping needed in JSON or HTML)
bool serverUrl_isValid(const String &url);

// POST /server?url=http://192.168.1.20:4200  (url empty: forget it)
void handleSetServerUrl();
// ,"server":"..." : appended to the status and to the live state
String serverUrl_statusField();
