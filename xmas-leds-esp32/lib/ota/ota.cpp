#include <Arduino.h>
#include <ArduinoOTA.h>
#include <WiFi.h>

#include "ota.h"
#include "strip.h"

#ifndef OTA_HOSTNAME
#define OTA_HOSTNAME "xmas-leds"
#endif
// Set at build time from the XMAS_LEDS_OTA_PASSWORD environment variable (see platformio.ini)
#ifndef OTA_PASSWORD
#define OTA_PASSWORD ""
#endif

static bool otaStarted = false;
static bool otaRunning = false;
static boolean animStoppedBefore = false;

// Show the progress on the strip: blue pixels proportional to the progress
static void showProgress(unsigned int progress, unsigned int total)
{
  static uint16_t lastLit = 0xFFFF;
  uint16_t lit = total ? (uint32_t)getPixelCount() * progress / total : 0;
  if (lit == lastLit)
  {
    return;
  }
  lastLit = lit;
  for (uint16_t i = 0; i < getPixelCount(); i++)
  {
    setPixel(i, i < lit ? RgbColor(0, 0, colorSaturation) : RgbColor(0));
  }
  showStrip();
}

void ota_setup()
{
  if (otaStarted || WiFi.status() != WL_CONNECTED)
  {
    return;
  }

  ArduinoOTA.setHostname(OTA_HOSTNAME);
  if (strlen(OTA_PASSWORD) > 0)
  {
    ArduinoOTA.setPassword(OTA_PASSWORD);
  }
  else
  {
    Serial.println(F("OTA: WARNING no password (set XMAS_LEDS_OTA_PASSWORD at build time)"));
  }

  ArduinoOTA
      .onStart([]()
               {
                 otaRunning = true;
                 // U_SPIFFS = "pio run -t uploadfs": replaces the whole LittleFS partition
                 // (animations, program and WiFi configuration are lost)
                 Serial.println(ArduinoOTA.getCommand() == U_FLASH ? F("OTA: firmware update start") : F("OTA: WARNING filesystem update start"));
                 // stop the animation and clear the strip
                 animStoppedBefore = isStopAnimation();
                 closeCurrentAnimFile();
                 closeCurrentProgramFile();
                 toggleStopAnimation(true);
                 setAllPixel(RgbColor(0));
                 showStrip(); })
      .onProgress([](unsigned int progress, unsigned int total)
                  { showProgress(progress, total); })
      .onEnd([]()
             {
               Serial.println(F("\nOTA: done, rebooting"));
               setAllPixel(RgbColor(0, colorSaturation, 0));
               showStrip(); })
      .onError([](ota_error_t error)
               {
                 Serial.printf("OTA: error[%u]\n", error);
                 otaRunning = false;
                 setAllPixel(RgbColor(colorSaturation, 0, 0));
                 showStrip();
                 delay(1000);
                 setAllPixel(RgbColor(0));
                 showStrip();
                 // restart the animations if they were running
                 toggleStopAnimation(animStoppedBefore); });

  ArduinoOTA.begin();
  otaStarted = true;
  Serial.printf("OTA: ready on %s.local (%s)\n", OTA_HOSTNAME, WiFi.localIP().toString().c_str());
}

void ota_handle()
{
  // WiFi may connect after setup (configuration portal, reconnection)
  if (!otaStarted)
  {
    ota_setup();
    return;
  }
  ArduinoOTA.handle();
}

bool ota_inProgress()
{
  return otaRunning;
}
