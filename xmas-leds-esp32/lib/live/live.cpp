#include "live.h"

#include <LittleFS.h>
#include <Preferences.h>

#include "strip.h"

// The effects colors are chosen on the full scale (00-FF) and divided by this
// value before being sent to the strip, like the animations generated with the
// "divisor" of the frontend (#5/#6): the power supply cannot light 400 leds at full power.
#ifndef LIVE_DIVISOR
#define LIVE_DIVISOR 7
#endif

// One effect frame every FRAME_MS (a 400 leds strip refresh takes ~12ms)
static const unsigned long FRAME_MS = 30;
// Settings are saved in NVS this long after the last change (a brightness slider sends a lot of changes)
static const unsigned long SAVE_DELAY_MS = 2000;

static const char *MODE_NAMES[] = {"program", "file", "effect"};
static const char *EFFECT_NAMES[EFFECT_COUNT] = {"solid", "breathing", "twinkle", "rainbow", "chase"};

static LiveMode mode = LIVE_PROGRAM;
static String modeFile = "";
static LiveEffect effect = EFFECT_RAINBOW;
static RgbColor color1(255, 0, 0);
static RgbColor color2(0, 0, 0);
static uint8_t speed = 50;

static bool effectDirty = true;   // the effect must be (re)drawn from scratch
static bool effectCleared = false; // the strip has been cleared after a stop
static unsigned long effectStart = 0;
static unsigned long lastFrame = 0;
static unsigned long lastStep = 0;
static uint16_t chaseOffset = 0;
static uint8_t twinkleLevel[PixelCount];

static bool saveNeeded = false;
static unsigned long lastChange = 0;

// ------------------------------------------------------------------
// Persistence
// ------------------------------------------------------------------
static uint32_t colorToU32(RgbColor c)
{
  return ((uint32_t)c.R << 16) | ((uint32_t)c.G << 8) | c.B;
}
static RgbColor u32ToColor(uint32_t v)
{
  return RgbColor((v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF);
}

static void markChanged()
{
  saveNeeded = true;
  lastChange = millis();
}

static void saveState()
{
  Preferences prefs;
  if (!prefs.begin("live", false))
  {
    Serial.println("live: cannot open NVS");
    return;
  }
  prefs.putUChar("mode", mode);
  prefs.putString("file", modeFile);
  prefs.putUChar("effect", effect);
  prefs.putULong("color", colorToU32(color1));
  prefs.putULong("color2", colorToU32(color2));
  prefs.putUChar("speed", speed);
  prefs.putUChar("bright", getBrightness());
  prefs.end();
  Serial.println("live: state saved");
}

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------

// "Sparkle", "/animations/Sparkle.bin"... -> "Sparkle"
static String animName(String name)
{
  name.trim();
  if (name.startsWith("/"))
    name = name.substring(1);
  if (name.startsWith("animations/"))
    name = name.substring(strlen("animations/"));
  if (name.endsWith(".bin") || name.endsWith(".csv"))
    name = name.substring(0, name.length() - 4);
  return name;
}

static bool animExists(const String &name)
{
  return name.length() > 0 && LittleFS.exists("/animations/" + name + ".bin");
}

// full scale color -> color sent to the strip (power limit), with a level 0-255
static RgbColor outColor(RgbColor c, uint8_t level = 255)
{
  return RgbColor((uint32_t)c.R * level / 255 / LIVE_DIVISOR,
                  (uint32_t)c.G * level / 255 / LIVE_DIVISOR,
                  (uint32_t)c.B * level / 255 / LIVE_DIVISOR);
}

static RgbColor blend(RgbColor from, RgbColor to, uint8_t level)
{
  return RgbColor(from.R + ((int)to.R - from.R) * level / 255,
                  from.G + ((int)to.G - from.G) * level / 255,
                  from.B + ((int)to.B - from.B) * level / 255);
}

// speed 1-100 -> a duration between slow (speed 1) and fast (speed 100)
static unsigned long speedToMs(unsigned long slowMs, unsigned long fastMs)
{
  return slowMs - (slowMs - fastMs) * (speed - 1) / 99;
}

static String hexColor(RgbColor c)
{
  char buf[7];
  snprintf(buf, sizeof(buf), "%02X%02X%02X", c.R, c.G, c.B);
  return String(buf);
}

static String jsonString(const char *s)
{
  String out = "\"";
  for (const char *p = s; *p; p++)
  {
    if (*p == '"' || *p == '\\')
      out += '\\';
    if ((uint8_t)*p >= 0x20)
      out += *p;
  }
  out += "\"";
  return out;
}

// ------------------------------------------------------------------
// Effects
// ------------------------------------------------------------------
static void renderEffect()
{
  unsigned long now = millis();
  if (!effectDirty && now - lastFrame < FRAME_MS)
  {
    return;
  }
  lastFrame = now;
  const uint16_t count = getPixelCount();

  if (effectDirty)
  {
    effectStart = now;
    lastStep = now;
    chaseOffset = 0;
    memset(twinkleLevel, 0, sizeof(twinkleLevel));
  }
  unsigned long t = now - effectStart;

  switch (effect)
  {
  case EFFECT_SOLID:
    // nothing moves: drawn only once
    if (!effectDirty)
      return;
    setAllPixel(outColor(color1));
    break;

  case EFFECT_BREATHING:
  {
    unsigned long period = speedToMs(10000, 1000);
    float phase = (float)(t % period) / period;
    // from 5% to 100%
    uint8_t level = 13 + (uint8_t)(242 * (1 - cosf(2 * PI * phase)) / 2);
    setAllPixel(outColor(color1, level));
    break;
  }

  case EFFECT_TWINKLE:
  {
    // sparks of color appearing at random and fading out, on the color2 background
    uint8_t fade = 4 + speed / 8;
    for (uint16_t i = 0; i < count; i++)
    {
      if (twinkleLevel[i] > fade)
        twinkleLevel[i] -= fade;
      else
        twinkleLevel[i] = 0;
      if (twinkleLevel[i] == 0 && random(4000) < speed)
        twinkleLevel[i] = 255;
      setPixel(i, outColor(blend(color2, color1, twinkleLevel[i])));
    }
    break;
  }

  case EFFECT_RAINBOW:
  {
    // the whole hue circle along the strip, scrolling
    unsigned long period = speedToMs(20000, 1500);
    float shift = (float)(t % period) / period;
    for (uint16_t i = 0; i < count; i++)
    {
      float hue = (float)i / count + shift;
      hue -= (int)hue;
      setPixel(i, outColor(RgbColor(HsbColor(hue, 1.0f, 1.0f))));
    }
    break;
  }

  case EFFECT_CHASE:
  {
    // blocks of color1 and color2 moving along the strip
    const uint16_t block = 10;
    unsigned long step = speedToMs(400, 30);
    if (!effectDirty && now - lastStep < step)
      return;
    lastStep = now;
    chaseOffset = (chaseOffset + 1) % (2 * block);
    for (uint16_t i = 0; i < count; i++)
    {
      bool first = ((i + chaseOffset) / block) % 2 == 0;
      setPixel(i, outColor(first ? color1 : color2));
    }
    break;
  }

  default:
    break;
  }

  effectDirty = false;
  showStrip();
}

// ------------------------------------------------------------------
// API
// ------------------------------------------------------------------
void live_setup()
{
  Preferences prefs;
  if (prefs.begin("live", true))
  {
    uint8_t m = prefs.getUChar("mode", LIVE_PROGRAM);
    mode = m <= LIVE_EFFECT ? (LiveMode)m : LIVE_PROGRAM;
    modeFile = prefs.getString("file", "");
    uint8_t e = prefs.getUChar("effect", EFFECT_RAINBOW);
    effect = e < EFFECT_COUNT ? (LiveEffect)e : EFFECT_RAINBOW;
    color1 = u32ToColor(prefs.getULong("color", 0xFF0000));
    color2 = u32ToColor(prefs.getULong("color2", 0x000000));
    speed = constrain(prefs.getUChar("speed", 50), 1, 100);
    setBrightness(prefs.getUChar("bright", 255));
    prefs.end();
  }

  if (mode == LIVE_FILE && !animExists(modeFile))
  {
    Serial.printf("live: animation '%s' not found, back to the program\n", modeFile.c_str());
    mode = LIVE_PROGRAM;
  }
  setLoopAnim(mode == LIVE_FILE ? modeFile.c_str() : "");
  effectDirty = true;
  Serial.printf("live: mode %s, effect %s, brightness %u\n", MODE_NAMES[mode], EFFECT_NAMES[effect], getBrightness());
}

void live_update()
{
  // the looped animation has been deleted (see updateAnim): back to the program
  if (mode == LIVE_FILE && strlen(getLoopAnim()) == 0)
  {
    mode = LIVE_PROGRAM;
    markChanged();
  }

  if (mode != LIVE_EFFECT)
  {
    updateAnim();
  }
  else if (isStopAnimation())
  {
    if (!effectCleared)
    {
      setAllPixel(RgbColor(0));
      showStrip();
      effectCleared = true;
    }
  }
  else if (!isAnimPaused())
  {
    if (effectCleared)
    {
      effectCleared = false;
      effectDirty = true;
    }
    renderEffect();
  }

  if (saveNeeded && millis() - lastChange >= SAVE_DELAY_MS)
  {
    saveNeeded = false;
    saveState();
  }
}

LiveMode live_getMode()
{
  return mode;
}

const char *live_modeName(LiveMode m)
{
  return m <= LIVE_EFFECT ? MODE_NAMES[m] : "?";
}

bool live_parseMode(const String &name, LiveMode &m)
{
  for (uint8_t i = 0; i <= LIVE_EFFECT; i++)
  {
    if (name.equalsIgnoreCase(MODE_NAMES[i]))
    {
      m = (LiveMode)i;
      return true;
    }
  }
  return false;
}

bool live_setMode(LiveMode m, const String &file)
{
  String name = "";
  if (m == LIVE_FILE)
  {
    name = animName(file);
    if (!animExists(name))
    {
      return false;
    }
  }

  setAnimPaused(false);
  mode = m;
  if (m == LIVE_FILE)
  {
    modeFile = name;
  }
  setLoopAnim(name.c_str());

  // start from a black strip: an animation only sets the leds that change
  closeCurrentAnimFile();
  setAllPixel(RgbColor(0));
  showStrip();
  effectDirty = true;
  toggleStopAnimation(false);

  markChanged();
  Serial.printf("live: mode %s %s\n", MODE_NAMES[mode], name.c_str());
  return true;
}

const char *live_effectName(LiveEffect e)
{
  return e < EFFECT_COUNT ? EFFECT_NAMES[e] : "?";
}

bool live_parseEffect(const String &name, LiveEffect &e)
{
  for (uint8_t i = 0; i < EFFECT_COUNT; i++)
  {
    if (name.equalsIgnoreCase(EFFECT_NAMES[i]))
    {
      e = (LiveEffect)i;
      return true;
    }
  }
  return false;
}

bool live_parseColor(const String &value, RgbColor &color)
{
  String v = value;
  v.trim();
  if (v.startsWith("#"))
    v = v.substring(1);
  if (v.length() != 6)
    return false;
  for (uint8_t i = 0; i < 6; i++)
  {
    if (!isxdigit(v.charAt(i)))
      return false;
  }
  uint32_t n = strtoul(v.c_str(), NULL, 16);
  color = u32ToColor(n);
  return true;
}

void live_setEffect(LiveEffect e, RgbColor c1, RgbColor c2, uint8_t s)
{
  effect = e;
  color1 = c1;
  color2 = c2;
  speed = constrain(s, 1, 100);
  if (mode != LIVE_EFFECT)
  {
    live_setMode(LIVE_EFFECT);
  }
  else
  {
    setAnimPaused(false);
    effectDirty = true;
    toggleStopAnimation(false);
    markChanged();
  }
}

bool live_setPaused(bool value)
{
  if (isStopAnimation())
  {
    return false; // switched off: nothing to pause
  }
  unsigned long pausedFor = setAnimPaused(value);
  // the effects go on from the frozen image
  effectStart += pausedFor;
  lastStep += pausedFor;
  return true;
}

bool live_step(int direction)
{
  if (mode != LIVE_PROGRAM)
  {
    return false;
  }
  toggleStopAnimation(false);
  programStep(direction);
  return true;
}

LiveEffect live_getEffect()
{
  return effect;
}
RgbColor live_getColor()
{
  return color1;
}
RgbColor live_getColor2()
{
  return color2;
}
uint8_t live_getSpeed()
{
  return speed;
}

void live_setBrightness(uint8_t brightness)
{
  setBrightness(brightness);
  markChanged();
}

String live_statusFields()
{
  String s = "";
  s += "\"mode\":" + jsonString(MODE_NAMES[mode]);
  s += ",\"on\":";
  s += isStopAnimation() ? "false" : "true";
  s += ",\"anim\":" + jsonString(mode == LIVE_EFFECT ? "" : getCurrentAnimName());
  s += ",\"file\":" + jsonString(mode == LIVE_FILE ? modeFile.c_str() : "");
  s += ",\"effect\":" + jsonString(EFFECT_NAMES[effect]);
  s += ",\"color\":\"" + hexColor(color1) + "\"";
  s += ",\"color2\":\"" + hexColor(color2) + "\"";
  s += ",\"speed\":" + String(speed);
  s += ",\"brightness\":" + String(getBrightness());
  // pause and progress (#96)
  s += ",\"paused\":";
  s += isAnimPaused() ? "true" : "false";
  if (mode != LIVE_EFFECT)
  {
    s += ",\"progress\":" + String(getAnimProgress());
  }
  if (mode == LIVE_PROGRAM)
  {
    s += ",\"pass\":" + String(getProgramPass());
    s += ",\"passes\":" + String(getProgramPasses());
  }
  return s;
}
