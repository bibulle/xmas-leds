#pragma once

#include <Arduino.h>
#include <NeoPixelBus.h>

// What the tree is playing
enum LiveMode : uint8_t
{
  LIVE_PROGRAM = 0, // the program (program.csv), as before
  LIVE_FILE = 1,    // one animation (.bin) in loop
  LIVE_EFFECT = 2,  // an effect computed on the ESP32 (no file needed)
};

enum LiveEffect : uint8_t
{
  EFFECT_SOLID = 0,
  EFFECT_BREATHING,
  EFFECT_TWINKLE,
  EFFECT_RAINBOW,
  EFFECT_CHASE,
  EFFECT_COUNT
};

// Restore the last state (saved in NVS) : call once in setup(), after initStrip()
void live_setup();
// Play the animation or the effect : call in loop() (replaces updateAnim())
void live_update();

LiveMode live_getMode();
const char *live_modeName(LiveMode mode);
bool live_parseMode(const String &name, LiveMode &mode);

// Change the mode (and turn the animations on). For LIVE_FILE, file is the animation name.
// Returns false if the animation does not exist.
bool live_setMode(LiveMode mode, const String &file = "");

const char *live_effectName(LiveEffect effect);
bool live_parseEffect(const String &name, LiveEffect &effect);
// "RRGGBB" or "#RRGGBB"
bool live_parseColor(const String &value, RgbColor &color);

// Change the effect parameters (and switch to the effect mode)
void live_setEffect(LiveEffect effect, RgbColor color, RgbColor color2, uint8_t speed);
LiveEffect live_getEffect();
RgbColor live_getColor();
RgbColor live_getColor2();
uint8_t live_getSpeed();

void live_setBrightness(uint8_t brightness);

// Pause (#96): the leds keep the current image (animation or effect). False when switched off.
bool live_setPaused(bool paused);
// Previous (-1) or next (1) animation of the program. False when not in the program mode.
bool live_step(int direction);

// Current state as JSON fields, without the braces: "mode":"effect","on":true,...
String live_statusFields();
