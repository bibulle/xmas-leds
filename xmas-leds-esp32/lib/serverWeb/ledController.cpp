#include "ledController.h"
#include <WebServer.h>
#include "util.h"
#include "serverWeb.h"
#include "strip.h"
#include "responseUtils.h"

/**
 * Parse a list of leds separated by ',' and apply them to the strip.
 *  - has_index = false : "r g b, r g b, ..." (the position in the list is the led index)
 *  - has_index = true  : "idx r g b, idx r g b, ..."
 *
 * The string is scanned once (no re-scan from the start for each led), and
 * the led counter is 16 bits so more than 256 leds can be addressed (#49).
 */
void setPixelsFromString(String leds_string, boolean has_index = false)
{
  uint16_t led_count = 0;
  int start = 0;
  const int len = leds_string.length();

  while (start < len)
  {
    int end = leds_string.indexOf(',', start);
    if (end == -1)
      end = len;

    String led = leds_string.substring(start, end);
    start = end + 1;
    led.trim();
    if (led.length() == 0)
      continue;

    String idxS, rS, gS, bS;
    boolean result;
    if (has_index)
    {
      result = get_token(led, idxS, 0, ' ') && get_token(led, rS, 1, ' ') && get_token(led, gS, 2, ' ') && get_token(led, bS, 3, ' ');
    }
    else
    {
      idxS = String(led_count);
      result = get_token(led, rS, 0, ' ') && get_token(led, gS, 1, ' ') && get_token(led, bS, 2, ' ');
    }

    if (!result)
    {
      sendErrorResponse(&server, 400, "Bad Request (bad format for led %u)", led_count);
      return;
    }

    long idx = idxS.toInt();
    if (idx >= 0 && idx < getPixelCount())
    {
      setPixel((uint16_t)idx, RgbColor(rS.toInt(), gS.toInt(), bS.toInt()));
    }
    led_count++;
  }

  showStrip();
  sendSuccessResponse(&server, 200, "Ok (%u leds)", led_count);
}

void handleStripClear() {
    setAllPixel(RgbColor(0));
    showStrip();
    sendSuccessResponse(&server, 200, "Ok");
}

void handleStripSet() {
    if (server.method() != HTTP_POST) {
        sendErrorResponse(&server, 400, "Bad Request (should be POST)");
        return;
    }
    String leds_string = server.arg("leds");
    if (leds_string.length() == 0) {
        sendErrorResponse(&server, 400, "Bad Request (no leds body)");
        return;
    }
    setPixelsFromString(leds_string);
}

void handleStripChange() {
    String leds_string = server.arg("leds");
    if (leds_string.length() == 0) {
        sendErrorResponse(&server, 400, "Bad Request (no leds body)");
        return;
    }
    setPixelsFromString(leds_string, true);
}

void handleAnimStop() {
    toggleStopAnimation(true);
    setAllPixel(RgbColor(0));
    showStrip();
    sendSuccessResponse(&server, 200, "Stopped");
}

void handleAnimStart() {
    toggleStopAnimation(false);
    sendSuccessResponse(&server, 200, "Started");
}

