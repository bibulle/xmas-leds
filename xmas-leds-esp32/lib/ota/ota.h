#pragma once

// Over-the-air firmware update (ArduinoOTA / espota, used by PlatformIO "upload_protocol = espota")
// Call ota_setup() once WiFi is connected, and ota_handle() in loop().
void ota_setup();
void ota_handle();
bool ota_inProgress();
