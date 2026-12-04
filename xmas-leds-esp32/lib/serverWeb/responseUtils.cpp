#include "responseUtils.h"
#include <LittleFS.h>
#include "serverWeb.h"


/**
 * Fonction générique pour envoyer une réponse (version va_list)
 * resultType: "success" ou "error"
 */
static void vSendResponse(WebServer *server, int code, const char *resultType, const char *format, va_list arglist)
{
  char msg[200];
  vsnprintf(msg, sizeof(msg), format, arglist); // vsnprintf pour éviter les débordements

  // Construction du message JSON (succès ou erreur)
  String jsonResponse = "{\"" + String(resultType) + "\":{";
  jsonResponse += "\"code\":" + String(code) + ",";
  jsonResponse += "\"message\":\"" + String(msg) + "\"";
  jsonResponse += "}}";

  // Envoi de la réponse avec code HTTP et type de contenu JSON
  server->send(code, "application/json", jsonResponse);
}

/**
 * Fonction générique pour envoyer une réponse
 */
void sendResponse(WebServer *server, int code, const char *resultType, const char *format, ...)
{
  va_list arglist;
  va_start(arglist, format);
  vSendResponse(server, code, resultType, format, arglist);
  va_end(arglist);
}

/**
 * Envoie une réponse de succès avec un message JSON
 * (avant : le va_list était repassé à une fonction variadique, les %d/%s
 *  affichaient n'importe quoi)
 */
void sendSuccessResponse(WebServer *server, int successCode, const char *format, ...)
{
  va_list arglist;
  va_start(arglist, format);
  vSendResponse(server, successCode, "success", format, arglist);
  va_end(arglist);
}

/**
 * Envoie une réponse d'erreur avec un message JSON
 */
void sendErrorResponse(WebServer *server, int errorCode, const char *format, ...)
{
  va_list arglist;
  va_start(arglist, format);
  vSendResponse(server, errorCode, "error", format, arglist);
  va_end(arglist);
}

/**
 * Gestion des types de fichiers
 */
String getContentType(String filename)
{
  if (server.hasArg("download"))
  {
    return "application/octet-stream";
  }

  // Table des types MIME
  static const struct
  {
    const char *extension;
    const char *mimeType;
  } mimeTypes[] = {
      {".htm", "text/html"},
      {".html", "text/html"},
      {".css", "text/css"},
      {".js", "application/javascript"},
      {".png", "image/png"},
      {".gif", "image/gif"},
      {".jpg", "image/jpeg"},
      {".ico", "image/x-icon"},
      {".xml", "text/xml"},
      {".pdf", "application/pdf"},
      {".zip", "application/zip"},
      {".json", "application/json"}};

  // Vérification pour les fichiers compressés en .gz
  if (filename.endsWith(".gz"))
  {
    filename = filename.substring(0, filename.length() - 3); // Supprime le suffixe .gz
  }

  // Recherche du type MIME correspondant à l'extension
  for (auto &type : mimeTypes)
  {
    if (filename.endsWith(type.extension))
    {
      return type.mimeType;
    }
  }

  // Type par défaut
  return "text/plain";
}
