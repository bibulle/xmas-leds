#pragma once

#include <Arduino.h>

// Time slots when the tree is on, with a brightness per slot (#98).
// Followed by the tree itself (the time comes from NTP), so it works when the server is off.
//
// A slot is "HHMM-HHMM-BBB" (start, end, brightness 0-255), slots are separated by ';':
//   0700-0900-102;1700-2200-255;2200-2330-64
// A slot can go past midnight (2200-0100). Outside every slot the tree is switched off.
// The tree only acts when the planned state changes: switching it on or off by hand
// (remote) is kept until the next start or end of a slot.

static const uint8_t SCHEDULE_MAX_SLOTS = 8;

// Restore the planning (NVS) and start the clock: call once in setup(), after the WiFi
void schedule_setup();
// Apply the planning: call in loop()
void schedule_update();

// Check and save a new planning; false if slots is not valid
bool schedule_set(bool enabled, const String &slots);

// The brightness was changed by hand (remote): saved as the brightness of the current slot,
// so the next start of the slot (or a restart) keeps it. Nothing when outside every slot.
void schedule_brightnessChanged(uint8_t brightness);

// Status fields: ,"schedule":"0700-0900-102;...","scheduleOn":true,"timeOk":true,"time":"18:42"
String schedule_statusFields();
