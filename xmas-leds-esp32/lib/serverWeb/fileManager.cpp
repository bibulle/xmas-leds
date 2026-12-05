#include "fileManager.h"
#include <LittleFS.h>
#include <WebServer.h>
#include "util.h"
#include "serverWeb.h"
#include "responseUtils.h"
#include <strip.h>
#include "live.h"
#include <fstream>
#include <sstream>
#include <vector>

// Function to convert CSV file to binary format with LittleFS
bool convertCSVToBinary(const String &csvPath)
{
    Serial.printf("Conversion du fichier CSV %s en format binaire\n", csvPath.c_str());
    // Vérification et remplacement de l'extension .csv par .bin
    String binaryPath;
    if (csvPath.endsWith(".csv"))
    {
        binaryPath = csvPath.substring(0, csvPath.length() - 4) + ".bin";
    }
    else
    {
        Serial.println("Erreur : Le fichier source doit avoir l'extension .csv");
        return false;
    }

    // Open CSV file in read mode
    File csvFile = LittleFS.open(csvPath, "r");
    if (!csvFile)
    {
        Serial.println("Erreur : Impossible d'ouvrir le fichier CSV " + csvPath);
        return false;
    }

    // Open binary file in write mode
    File binFile = LittleFS.open(binaryPath, "w");
    if (!binFile)
    {
        Serial.println("Erreur : Impossible d'ouvrir le fichier binaire " + binaryPath);
        csvFile.close();
        return false;
    }

    // Read the CSV file line by line
    while (csvFile.available())
    {
        // Read the entire line as a string
        String line = csvFile.readStringUntil('\n');

        // Ignorer les lignes de commentaires (commençant par #)
        if (line.startsWith("#"))
        {
            continue; // Passe à la ligne suivante
        }

        line.trim(); // Remove any trailing newline or whitespace

        // Parse the duration from the line
        int commaIndex = line.indexOf(',');
        if (commaIndex == -1)
        {
            Serial.println("Erreur : Format de ligne incorrect dans " + line);
            continue;
        }

        // Extract duration as a 16-bit integer
        uint16_t duration = line.substring(0, commaIndex).toInt();
        binFile.write((uint8_t *)&duration, sizeof(duration));

        // Parse each LED data section and count LEDs
        String ledData = line.substring(commaIndex + 1);
        uint16_t numLeds = 0;

        // Pré-traitement pour compter les LEDs
        String tempLedData = ledData;
        while (tempLedData.length() > 0)
        {
            commaIndex = tempLedData.indexOf(',');
            String segment = commaIndex == -1 ? tempLedData : tempLedData.substring(0, commaIndex);
            tempLedData = commaIndex == -1 ? "" : tempLedData.substring(commaIndex + 1);
            numLeds++;
        }

        // Write the number of LEDs (2 bytes)
        binFile.write((uint8_t *)&numLeds, sizeof(numLeds));

        // Reset ledData parsing
        while (ledData.length() > 0)
        {
            // Get the next LED data segment
            commaIndex = ledData.indexOf(',');
            String segment = commaIndex == -1 ? ledData : ledData.substring(0, commaIndex);
            ledData = commaIndex == -1 ? "" : ledData.substring(commaIndex + 1);

            // Trim any leading/trailing whitespace in segment
            segment.trim();

            // Parse individual components (ID, R, G, B)
            int space1 = segment.indexOf(' ');
            int space2 = segment.indexOf(' ', space1 + 1);
            int space3 = segment.indexOf(' ', space2 + 1);

            if (space1 == -1 || space2 == -1 || space3 == -1)
            {
                Serial.println("Erreur : Format incorrect pour les données LED dans : " + segment);
                continue;
            }

            uint16_t id = (uint16_t)segment.substring(0, space1).toInt();
            uint8_t r = (uint8_t)segment.substring(space1 + 1, space2).toInt();
            uint8_t g = (uint8_t)segment.substring(space2 + 1, space3).toInt();
            uint8_t b = (uint8_t)segment.substring(space3 + 1).toInt();

            //Serial.printf("ID: %d, R: %d, G: %d, B: %d\n", id, r, g, b);
            // Write binary data to file
            binFile.write((uint8_t *)&id, sizeof(id));
            binFile.write(r);
            binFile.write(g);
            binFile.write(b);
        }
    }

    // Close files
    csvFile.close();
    binFile.close();
    Serial.println("Conversion terminée avec succès !");

    return true;
}

// Construit le chemin d'une animation à partir de son nom
// ("Sparkle", "/Sparkle", "Sparkle.bin" ou "animations/Sparkle.bin" -> "/animations/Sparkle.bin")
static String animPath(String name, const char *ext = ".bin")
{
    name.trim();
    if (name.startsWith("/"))
        name = name.substring(1);
    if (name.startsWith("animations/"))
        name = name.substring(strlen("animations/"));
    if (name.endsWith(".bin") || name.endsWith(".csv"))
        name = name.substring(0, name.length() - 4);
    return "/animations/" + name + ext;
}

// Vérification de l'existence du fichier
bool exists(String path)
{
    File file = LittleFS.open(path, "r");
    bool fileExists = file && !file.isDirectory();
    file.close();
    return fileExists;
}

// Lecture d'un fichier
bool handleFileRead(String path)
{
    if (path.endsWith("/"))
        path += "index.html";
    String contentType = getContentType(path);
    String pathWithGz = path + ".gz";
    if (exists(pathWithGz) || exists(path))
    {
        if (exists(pathWithGz))
            path += ".gz";
        File file = LittleFS.open(path, "r");
        server.streamFile(file, contentType);
        file.close();
        return true;
    }
    return false;
}

// Liste des fichiers
void handleFileList()
{
    if (!server.hasArg("dir"))
    {
        sendErrorResponse(&server, 500, "BAD ARGS");
        return;
    }
    String path = server.arg("dir");
    File root = LittleFS.open(path);
    String output = "[";
    if (root.isDirectory())
    {
        File file = root.openNextFile();
        while (file)
        {
            if (output != "[")
                output += ',';
            output += "{\"type\":\"" + String(file.isDirectory() ? "dir" : "file") + "\",\"name\":\"" + String(file.path()).substring(1) + "\",\"size\":\"" + String(file.size()) + "\"}";
            file = root.openNextFile();
        }
    }
    output += "]";
    server.send(200, "text/json", output);
}

// Upload d'un fichier
// An error is kept and sent by handleFileUploadDone (#35): before, /upload always answered 200,
// even when the file could not be written (flash full) or converted.
static String uploadError;

static void failUpload(const String &path, const String &error)
{
    if (uploadError.length() == 0)
    {
        Serial.println("  -> " + error);
        uploadError = error;
    }
    if (fsUploadFile)
        fsUploadFile.close();
    // no truncated file left behind
    if (path.length() > 0 && LittleFS.exists(path))
        LittleFS.remove(path);
}

void handleFileUpload()
{
    HTTPUpload &upload = server.upload();
    String filename = "/animations" + (upload.filename.startsWith("/") ? upload.filename : "/" + upload.filename);
    if (upload.status == UPLOAD_FILE_START)
    {
        Serial.println("handleFileUpload: " + filename);
        uploadError = "";

        // the file may be the one being played: close it before overwriting it
        // (the player goes on with the next animation, or reloads the program)
        if (upload.filename.endsWith("program.csv"))
        {
            closeCurrentProgramFile();
        }
        else
        {
            String name = filename.substring(strlen("/animations/"));
            name = name.substring(0, name.lastIndexOf('.'));
            if (name == getCurrentAnimName())
                closeCurrentAnimFile();
        }

        fsUploadFile = LittleFS.open(filename, "w");
        if (!fsUploadFile)
            failUpload("", "open file failed");
    }
    else if (upload.status == UPLOAD_FILE_WRITE)
    {
        if (uploadError.length() > 0 || !fsUploadFile)
            return;
        size_t written = fsUploadFile.write(upload.buf, upload.currentSize);
        if (written != upload.currentSize)
            failUpload(filename, String("not enough space on the tree (") + (LittleFS.totalBytes() - LittleFS.usedBytes()) + " bytes free)");
    }
    else if (upload.status == UPLOAD_FILE_END)
    {
        if (uploadError.length() > 0)
            return;
        Serial.printf("  -> done: %d bytes\n", upload.totalSize);
        fsUploadFile.close();

        if (upload.filename.endsWith(".csv") && upload.filename != "program.csv")
        {
            if (convertCSVToBinary(filename.c_str()))
            {
                LittleFS.remove(filename);
            }
            else
            {
                failUpload(filename, "conversion to binary failed");
            };
        }
    }
    else if (upload.status == UPLOAD_FILE_ABORTED)
    {
        failUpload(filename, "upload aborted");
    }
}

// Answer of /upload, once the whole file has been received
void handleFileUploadDone()
{
    if (uploadError.length() > 0)
        sendErrorResponse(&server, 500, "%s", uploadError.c_str());
    else
        sendSuccessResponse(&server, 200, "File saved");
}

// Suppression d'une animation (.bin, et le .csv éventuel)
void handleFileDelete()
{
    String name = server.hasArg("name") ? server.arg("name") : (server.args() > 0 ? server.arg(0) : "");
    if (name.length() == 0)
    {
        sendErrorResponse(&server, 400, "BAD ARGS");
        return;
    }

    String binPath = animPath(name, ".bin");
    String csvPath = animPath(name, ".csv");
    bool found = false;
    bool ok = true;

    if (exists(binPath))
    {
        found = true;
        // Ne pas supprimer le fichier en cours de lecture
        closeCurrentAnimFile();
        ok = LittleFS.remove(binPath) && ok;
    }
    if (exists(csvPath))
    {
        found = true;
        ok = LittleFS.remove(csvPath) && ok;
    }

    if (!found)
        sendErrorResponse(&server, 404, "FileNotFound");
    else if (ok)
        sendSuccessResponse(&server, 200, "File Deleted");
    else
        sendErrorResponse(&server, 500, "Delete Failed");
}
// Suppression de tous les fichiers dans le répertoire /animations
void handleDeleteAllFiles()
{
    Serial.println("handleDeleteAllFiles");
    toggleStopAnimation(true);
    setAllPixel(RgbColor(0));
    showStrip();

    closeCurrentProgramFile();
    closeCurrentAnimFile();
    String path = "/animations";

    // Create directory if it doesn't exist
    if (!LittleFS.exists(path)) {
        Serial.println("  -> creating /animations");
        LittleFS.mkdir(path);
        sendSuccessResponse(&server, 200, "All files in /animations deleted");
        return;
    }

    File root = LittleFS.open(path);
    if (!root.isDirectory())
    {
        Serial.println("  -> ERROR: not a directory");
        sendErrorResponse(&server, 500, "Path is not a directory");
        return;
    }

    File file = root.openNextFile();
    while (file)
    {
        if (!file.isDirectory())
        {
            String filePath = file.path();
            file.close();
            if (!LittleFS.remove(filePath))
            {
                sendErrorResponse(&server, 500, "Failed to delete %s", filePath.c_str());
                return;
            }
        }
        file = root.openNextFile();
    }
    sendSuccessResponse(&server, 200, "All files in /animations deleted");
}
// Exécution d'une animation (à la volée)
void handleExecAnim()
{
    if (!server.hasArg("name"))
    {
        sendErrorResponse(&server, 400, "BAD ARGS");
        return;
    }
    String path = animPath(server.arg("name"), ".bin");
    if (!exists(path))
    {
        sendErrorResponse(&server, 404, "FileNotFound");
        return;
    }

    // startAnim attend le nom (sans /animations/ ni .bin)
    String name = path.substring(strlen("/animations/"), path.length() - 4);
    // play it now, then the program goes on (leaves the effect or the looped animation)
    if (live_getMode() != LIVE_PROGRAM)
    {
        live_setMode(LIVE_PROGRAM);
    }
    toggleStopAnimation(false);
    startAnim(name);
    sendSuccessResponse(&server, 200, "Started %s", name.c_str());
}

// Renommage d'une animation
// name1/name2 : avec ou sans extension (sans extension -> .bin)
void handleRenameAnim()
{
    if (!server.hasArg("name1") || !server.hasArg("name2"))
    {
        sendErrorResponse(&server, 400, "BAD ARGS");
        return;
    }
    String n1 = server.arg("name1");
    String n2 = server.arg("name2");
    const char *ext = n1.endsWith(".csv") ? ".csv" : ".bin";
    String path1 = animPath(n1, ext);
    String path2 = animPath(n2, ext);

    if (!exists(path1))
    {
        sendErrorResponse(&server, 404, "FileNotFound");
        return;
    }
    if (path1 == path2)
    {
        sendSuccessResponse(&server, 200, "Nothing to rename");
        return;
    }

    closeCurrentAnimFile();
    if (exists(path2))
        LittleFS.remove(path2);
    LittleFS.rename(path1, path2) ? sendSuccessResponse(&server, 200, "Renamed") : sendErrorResponse(&server, 500, "Rename Failed");
}
