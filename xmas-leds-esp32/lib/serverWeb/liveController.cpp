#include "liveController.h"

#include <WebServer.h>

#include "live.h"
#include "responseUtils.h"
#include "serverWeb.h"
#include "serverUrl.h"
#include "strip.h"
#include "schedule.h"

// Every route answers with the current state: {"mode":"effect","on":true,...}
static void sendState()
{
  server.send(200, "application/json", "{" + live_statusFields() + serverUrl_statusField() + "}");
}

static bool checkPost()
{
  if (server.method() != HTTP_POST)
  {
    sendErrorResponse(&server, 405, "Method Not Allowed (should be POST)");
    return false;
  }
  return true;
}

// GET /mode
void handleGetMode()
{
  sendState();
}

// POST /mode?m=program|file|effect[&name=<animation>]  (name is needed for m=file)
void handleSetMode()
{
  if (!checkPost())
    return;
  LiveMode mode;
  if (!live_parseMode(server.arg("m"), mode))
  {
    sendErrorResponse(&server, 400, "Bad Request (m should be program, file or effect)");
    return;
  }
  if (mode == LIVE_FILE && !server.hasArg("name"))
  {
    sendErrorResponse(&server, 400, "Bad Request (name needed for m=file)");
    return;
  }
  if (!live_setMode(mode, server.arg("name")))
  {
    sendErrorResponse(&server, 404, "FileNotFound");
    return;
  }
  sendState();
}

// POST /effect?name=solid|breathing|twinkle|rainbow|chase&color=RRGGBB&color2=RRGGBB&speed=1-100
// Every parameter is optional (the current value is kept). Switches to the effect mode.
void handleSetEffect()
{
  if (!checkPost())
    return;

  LiveEffect effect = live_getEffect();
  RgbColor color = live_getColor();
  RgbColor color2 = live_getColor2();
  long speed = live_getSpeed();

  if (server.hasArg("name") && !live_parseEffect(server.arg("name"), effect))
  {
    sendErrorResponse(&server, 400, "Bad Request (unknown effect)");
    return;
  }
  if (server.hasArg("color") && !live_parseColor(server.arg("color"), color))
  {
    sendErrorResponse(&server, 400, "Bad Request (color should be RRGGBB)");
    return;
  }
  if (server.hasArg("color2") && !live_parseColor(server.arg("color2"), color2))
  {
    sendErrorResponse(&server, 400, "Bad Request (color2 should be RRGGBB)");
    return;
  }
  if (server.hasArg("speed"))
  {
    speed = server.arg("speed").toInt();
    if (speed < 1 || speed > 100)
    {
      sendErrorResponse(&server, 400, "Bad Request (speed should be 1-100)");
      return;
    }
  }

  live_setEffect(effect, color, color2, (uint8_t)speed);
  sendState();
}

// POST /brightness?v=0-255
void handleSetBrightness()
{
  if (!checkPost())
    return;
  String v = server.arg("v");
  v.trim();
  long value = v.toInt();
  if (v.length() == 0 || (value == 0 && v != "0") || value < 0 || value > 255)
  {
    sendErrorResponse(&server, 400, "Bad Request (v should be 0-255)");
    return;
  }
  live_setBrightness((uint8_t)value);
  schedule_brightnessChanged((uint8_t)value);
  sendState();
}

// POST /anim/pause[?on=1|0]: freeze the current image (no parameter: toggle) (#96)
void handlePause()
{
  if (!checkPost())
    return;
  bool value = !isAnimPaused();
  if (server.hasArg("on"))
  {
    String on = server.arg("on");
    value = on == "1" || on.equalsIgnoreCase("true");
  }
  if (!live_setPaused(value))
  {
    sendErrorResponse(&server, 409, "Conflict (the tree is switched off)");
    return;
  }
  sendState();
}

// POST /anim/next and /anim/prev: next / previous animation of the program (#96)
static void step(int direction)
{
  if (!checkPost())
    return;
  if (!live_step(direction))
  {
    sendErrorResponse(&server, 409, "Conflict (only in the program mode)");
    return;
  }
  sendState();
}
void handleNext()
{
  step(1);
}
void handlePrev()
{
  step(-1);
}

// POST /schedule?on=1|0&slots=0700-0900-102;1700-2200-255 (#98)
void handleSetSchedule()
{
  if (!checkPost())
    return;
  bool on = server.arg("on") == "1" || server.arg("on").equalsIgnoreCase("true");
  if (!schedule_set(on, server.arg("slots")))
  {
    sendErrorResponse(&server, 400, "Bad Request (slots should be HHMM-HHMM-BBB;...)");
    return;
  }
  server.send(200, "application/json", "{" + live_statusFields() + schedule_statusFields() + "}");
}
