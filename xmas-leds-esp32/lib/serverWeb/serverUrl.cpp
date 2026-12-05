#include "serverUrl.h"

#include <Preferences.h>
#include <WebServer.h>

#include "responseUtils.h"
#include "serverWeb.h"

static String serverUrl = "";

void serverUrl_setup()
{
  Preferences prefs;
  if (prefs.begin("server", true))
  {
    String url = prefs.getString("url", "");
    prefs.end();
    if (serverUrl_isValid(url))
      serverUrl = url;
  }
}

const String &serverUrl_get()
{
  return serverUrl;
}

bool serverUrl_isValid(const String &url)
{
  if (url.length() == 0)
    return true;
  if (url.length() > 120)
    return false;
  if (!url.startsWith("http://") && !url.startsWith("https://"))
    return false;
  for (size_t i = 0; i < url.length(); i++)
  {
    char c = url[i];
    if (!isAlphaNumeric(c) && c != '.' && c != ':' && c != '/' && c != '_' && c != '-')
      return false;
  }
  return true;
}

void handleSetServerUrl()
{
  if (server.method() != HTTP_POST)
  {
    sendErrorResponse(&server, 405, "Method Not Allowed (should be POST)");
    return;
  }
  String url = server.arg("url");
  if (!serverUrl_isValid(url))
  {
    sendErrorResponse(&server, 400, "Bad Request (url should be http(s)://host[:port])");
    return;
  }
  if (url != serverUrl)
  {
    serverUrl = url;
    Preferences prefs;
    if (prefs.begin("server", false))
    {
      prefs.putString("url", serverUrl);
      prefs.end();
    }
    Serial.printf("server: address %s\n", serverUrl.c_str());
  }
  server.send(200, "application/json", "{\"server\":\"" + serverUrl + "\"}");
}

String serverUrl_statusField()
{
  return ",\"server\":\"" + serverUrl + "\"";
}
