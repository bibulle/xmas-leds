#include "schedule.h"

#include <Preferences.h>
#include <time.h>

#include "live.h"
#include "strip.h"

// France: CET / CEST
static const char *TIME_ZONE = "CET-1CEST,M3.5.0,M10.5.0/3";
// the planning is checked this often
static const unsigned long CHECK_MS = 15000;

struct Slot
{
  uint16_t start; // minutes since midnight
  uint16_t end;
  uint8_t brightness;
};

static bool enabled = false;
static String slotsText = "";
static Slot slots[SCHEDULE_MAX_SLOTS];
static uint8_t slotCount = 0;

// what the planning asked last time: -2 = nothing yet, -1 = off, otherwise the slot index
static int lastPlanned = -2;
static unsigned long lastCheck = 0;

// "HHMM" -> minutes, -1 if not valid
static int parseTime(const String &s)
{
  if (s.length() != 4)
    return -1;
  for (uint8_t i = 0; i < 4; i++)
    if (!isdigit(s.charAt(i)))
      return -1;
  int h = s.substring(0, 2).toInt();
  int m = s.substring(2, 4).toInt();
  if (h > 24 || m > 59 || (h == 24 && m != 0))
    return -1;
  return h * 60 + m;
}

// "0700-0900-102;1700-2200-255" -> slots, false if not valid
static bool parseSlots(const String &text, Slot *out, uint8_t &count)
{
  count = 0;
  if (text.length() == 0)
    return true;
  int from = 0;
  while (from <= (int)text.length())
  {
    int sep = text.indexOf(';', from);
    if (sep < 0)
      sep = text.length();
    String item = text.substring(from, sep);
    from = sep + 1;
    if (item.length() == 0)
      continue;
    if (count >= SCHEDULE_MAX_SLOTS || item.length() < 11 || item.charAt(4) != '-' || item.charAt(9) != '-')
      return false;
    int start = parseTime(item.substring(0, 4));
    int end = parseTime(item.substring(5, 9));
    String b = item.substring(10);
    for (uint8_t i = 0; i < b.length(); i++)
      if (!isdigit(b.charAt(i)))
        return false;
    long brightness = b.toInt();
    if (start < 0 || end < 0 || start == end || b.length() == 0 || b.length() > 3 || brightness > 255)
      return false;
    out[count++] = {(uint16_t)start, (uint16_t)end, (uint8_t)brightness};
  }
  return true;
}

static bool inSlot(const Slot &slot, int minutes)
{
  if (slot.start < slot.end)
    return minutes >= slot.start && minutes < slot.end;
  // past midnight
  return minutes >= slot.start || minutes < slot.end;
}

// local time, false while the clock is not set
static bool localNow(struct tm &now)
{
  return getLocalTime(&now, 0) && now.tm_year >= (2024 - 1900);
}

void schedule_setup()
{
  Preferences prefs;
  if (prefs.begin("schedule", true))
  {
    enabled = prefs.getBool("on", false);
    slotsText = prefs.getString("slots", "");
    prefs.end();
  }
  if (!parseSlots(slotsText, slots, slotCount))
  {
    slotsText = "";
    slotCount = 0;
  }
  configTzTime(TIME_ZONE, "pool.ntp.org", "time.google.com");
  Serial.printf("schedule: %s, %u slots\n", enabled ? "on" : "off", slotCount);
}

bool schedule_set(bool on, const String &text)
{
  Slot parsed[SCHEDULE_MAX_SLOTS];
  uint8_t count;
  if (!parseSlots(text, parsed, count))
    return false;
  memcpy(slots, parsed, sizeof(parsed));
  slotCount = count;
  slotsText = text;
  enabled = on;
  // applied at once (even if the planned state is the same as before)
  lastPlanned = -2;
  lastCheck = 0;

  Preferences prefs;
  if (prefs.begin("schedule", false))
  {
    prefs.putBool("on", enabled);
    prefs.putString("slots", slotsText);
    prefs.end();
  }
  return true;
}

// brightness of a slot as the web interface shows it (a %, at least 5 %), so a slot
// changed here comes back the same from the interface (255 -> 100 % -> 255)
static uint8_t slotBrightness(uint8_t value)
{
  long percent = (value * 100L + 127) / 255;
  if (percent < 5)
    percent = 5;
  return (uint8_t)((percent * 255 + 50) / 100);
}

static String slotsToText()
{
  String text = "";
  char buf[16];
  for (uint8_t i = 0; i < slotCount; i++)
  {
    snprintf(buf, sizeof(buf), "%s%02u%02u-%02u%02u-%u", i ? ";" : "", (unsigned)(slots[i].start / 60),
             (unsigned)(slots[i].start % 60), (unsigned)(slots[i].end / 60), (unsigned)(slots[i].end % 60),
             (unsigned)slots[i].brightness);
    text += buf;
  }
  return text;
}

void schedule_brightnessChanged(uint8_t value)
{
  if (!enabled || lastPlanned < 0 || lastPlanned >= slotCount)
    return; // not in a slot: nothing to keep
  uint8_t b = slotBrightness(value);
  if (slots[lastPlanned].brightness == b)
    return;
  slots[lastPlanned].brightness = b;
  slotsText = slotsToText();
  Serial.printf("schedule: slot %d brightness %u\n", lastPlanned, b);

  Preferences prefs;
  if (prefs.begin("schedule", false))
  {
    prefs.putString("slots", slotsText);
    prefs.end();
  }
}

void schedule_update()
{
  if (!enabled || millis() - lastCheck < CHECK_MS)
    return;
  lastCheck = millis();
  struct tm now;
  if (!localNow(now))
    return;

  int minutes = now.tm_hour * 60 + now.tm_min;
  int planned = -1;
  for (uint8_t i = 0; i < slotCount; i++)
  {
    if (inSlot(slots[i], minutes))
    {
      planned = i;
      break;
    }
  }
  if (planned == lastPlanned)
    return; // nothing new: a change by hand is kept
  lastPlanned = planned;

  if (planned < 0)
  {
    Serial.println("schedule: off");
    toggleStopAnimation(true);
    setAllPixel(RgbColor(0));
    showStrip();
  }
  else
  {
    Serial.printf("schedule: on (slot %d, brightness %u)\n", planned, slots[planned].brightness);
    live_setBrightness(slots[planned].brightness);
    toggleStopAnimation(false);
  }
}

String schedule_statusFields()
{
  String s = ",\"schedule\":\"" + slotsText + "\"";
  s += ",\"scheduleOn\":";
  s += enabled ? "true" : "false";
  struct tm now;
  bool ok = localNow(now);
  s += ",\"timeOk\":";
  s += ok ? "true" : "false";
  if (ok)
  {
    char buf[6];
    snprintf(buf, sizeof(buf), "%02d:%02d", now.tm_hour, now.tm_min);
    s += ",\"time\":\"" + String(buf) + "\"";
  }
  return s;
}
