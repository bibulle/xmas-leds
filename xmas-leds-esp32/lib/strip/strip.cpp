#include "strip.h"

#include "util.h"

// Use the standard 800Kbps method which is broadly supported.
// If later we detect issues on S2/S3/C3, switch to an RMT-specific method.
NeoPixelBus<NeoGrbFeature, Neo800KbpsMethod> strip(PixelCount, PixelPin);

File currentProgramFile;

char *currentAnimName = NULL;
// plays left for the current program line (counting the current one), and plays asked by the line
int currentAnimeCount = -1;
static int currentAnimTotal = 0;
// index of the current line of the program (valid lines only, -1 before the first one)
static int programIndex = -1;

// pause (#96): the leds keep the current image, the animation goes on from there
static bool paused = false;
static unsigned long pausedAt = 0;

File currentAnimFil;
unsigned long newAnimLineTime = 0;
uint16_t currentAnimDuration;

boolean stopAnimations = false;
boolean alreadyStoped = false;

// Colors as asked (before brightness), so a brightness change can be applied
// to the pixels that are not updated by the running animation
static RgbColor rawPixels[PixelCount];
static uint8_t brightness = 255;

static String loopAnimName = "";
static String playingAnimName = "";

static RgbColor applyBrightness(RgbColor color)
{
  if (brightness == 255)
  {
    return color;
  }
  return RgbColor((uint16_t)color.R * brightness / 255,
                  (uint16_t)color.G * brightness / 255,
                  (uint16_t)color.B * brightness / 255);
}

void initStrip(void)
{
  // this resets all the neopixels to an off state
  delay(50);
  strip.Begin();
  // delay(50);
  strip.SetPixelColor(0, RgbColor(0));
  delay(50);
  strip.ClearTo(RgbColor(0));
  // delay(50);
  strip.Show();
  delay(200);
  strip.Show();
}
void showStrip(void)
{
  strip.Show();
}

void toggleStopAnimation(boolean val)
{
  stopAnimations = val;
  // switched off or on: not paused any more
  paused = false;
  if (stopAnimations == false)
  {
    alreadyStoped = false;
  }
  Serial.printf("toggleStopAnimation stopAnimations: %d\n", stopAnimations);
  Serial.printf("toggleStopAnimation alreadyStoped: %d\n", alreadyStoped);
}
boolean isStopAnimation()
{
  return stopAnimations;
}

uint16_t getPixelCount()
{
  return PixelCount;
}

RgbColor getPixel(uint16_t indexPixel)
{
  if (indexPixel >= PixelCount)
  {
    return RgbColor(0);
  }
  return rawPixels[indexPixel];
}
void setPixel(uint16_t indexPixel, RgbColor color)
{
  // Serial.printf("setPixel(%d/n",indexPixel);
  if (indexPixel >= PixelCount)
  {
    return;
  }
  rawPixels[indexPixel] = color;
  strip.SetPixelColor(indexPixel, applyBrightness(color));
}
void setAllPixel(RgbColor color)
{
  // Serial.println("setAllPixel");
  for (uint16_t i = 0; i < PixelCount; i++)
  {
    rawPixels[i] = color;
  }
  strip.ClearTo(applyBrightness(color));
}

void setBrightness(uint8_t value)
{
  if (value == brightness)
  {
    return;
  }
  brightness = value;
  for (uint16_t i = 0; i < PixelCount; i++)
  {
    strip.SetPixelColor(i, applyBrightness(rawPixels[i]));
  }
  strip.Show();
}
uint8_t getBrightness()
{
  return brightness;
}

void setLoopAnim(const char *name)
{
  loopAnimName = name ? name : "";
}
const char *getLoopAnim()
{
  return loopAnimName.c_str();
}
const char *getCurrentAnimName()
{
  return currentAnimFil ? playingAnimName.c_str() : "";
}

void closeCurrentProgramFile()
{
  if (currentProgramFile)
  {
    // Serial.println("close Program File");
    currentProgramFile.close();
  }
}

void closeCurrentAnimFile()
{
  if (currentAnimFil)
  {
    // Serial.println("close Anim File");
    currentAnimFil.close();
  }
}

void updateAnim()
{
  if (paused && !stopAnimations)
  {
    return;
  }
  if (millis() < newAnimLineTime)
  {
    return;
  }

  if (stopAnimations)
  {
    if (!alreadyStoped)
    {
      setAllPixel(RgbColor(0));
      showStrip();
      closeCurrentAnimFile();
    }
    alreadyStoped = true;

    return;
  }
  if (!currentAnimFil || !currentAnimFil.available() || currentAnimFil.isDirectory())
  {
    // Serial.println("close Anim File");
    closeCurrentAnimFile();

    if (loopAnimName.length() > 0)
    {
      // manual mode: the same animation again and again
      startAnim(loopAnimName);
    }
    else
    {
      startNextAnim();
    }

    return;
  }

  // Serial.printf("New anim Line (retard %d ms)\n", millis() - newAnimLineTime);
  showStrip();
  newAnimLineTime = millis() + currentAnimDuration;

  long timeTrace = millis();

  // Lire la durée de l'animation (2 octets)
  uint16_t duration;
  if (currentAnimFil.read((uint8_t *)&duration, sizeof(duration)) != sizeof(duration))
  {
    Serial.println("Erreur lors de la lecture de la durée dans le fichier binaire");
    return;
  }
  currentAnimDuration = duration;

  // Lire le nombre de LEDs dans cette animation (2 octets)
  uint16_t numLeds;
  if (currentAnimFil.read((uint8_t *)&numLeds, sizeof(numLeds)) != sizeof(numLeds))
  {
    Serial.println("Erreur lors de la lecture du nombre de LEDs dans le fichier binaire");
    return;
  }

  // Lire les données de chaque LED (2 octets pour l'ID, 3 octets pour les couleurs)
  for (uint16_t i = 0; i < numLeds; i++)
  {
    uint16_t id;
    uint8_t r, g, b;

    // Lire l'ID de la LED (2 octets)
    if (currentAnimFil.read((uint8_t *)&id, sizeof(id)) != sizeof(id))
    {
      Serial.println("Erreur lors de la lecture de l'ID de la LED");
      return;
    }

    // Lire les couleurs R, G, B (1 octet chacune)
    if (currentAnimFil.read(&r, sizeof(r)) != sizeof(r) ||
        currentAnimFil.read(&g, sizeof(g)) != sizeof(g) ||
        currentAnimFil.read(&b, sizeof(b)) != sizeof(b))
    {
      Serial.println("Erreur lors de la lecture des couleurs de la LED");
      return;
    }

    setPixel(id, RgbColor(r, g, b));
  }

  // Serial.printf("\t'%s'\n", l_line.c_str());
  // analyse line, set colors and cureentduration

  return;
}
void startAnim(String path)
{
  // Serial.printf("StartAnim '%s'\n", path.c_str());
  closeCurrentAnimFile();
  currentAnimFil = LittleFS.open("/animations/" + path + ".bin", "r");
  if (!currentAnimFil.available() || currentAnimFil.isDirectory())
  {
    closeCurrentAnimFile();
    Serial.println("File not found ='" + path + "'");
    if (path == loopAnimName)
    {
      // the looped animation has been deleted: go back to the program
      Serial.println("Looped animation not found, back to the program");
      loopAnimName = "";
    }
    return;
    // return "File not found ='" + path + "'";
  }
  playingAnimName = path;
  newAnimLineTime = 0;

  updateAnim();

  return;
}

void startRandomAnim()
{
  // get list of anims
  const char *anims[100] = {};
  int cpt = 0;

  File root = LittleFS.open("/animations");
  if (!root.isDirectory())
  {
    Serial.println("'animations' is not a directory");
    Serial.println(root.name());
    return;
  }
  File file = root.openNextFile();
  while (file && cpt < 100)
  {
    if (!file.isDirectory())
    {
      if (cpt == 0)
        Serial.printf("Found file: '%s'\n", file.name());
      anims[cpt] = file.path();
      cpt++;
      file.close();
    }
    file = root.openNextFile();
  }
  root.close();
  if (cpt == 0)
  {
    Serial.println("No animation found");
    return;
  }
  // Serial.printf("Animation found %d\n", cpt);

  int randomNumber = random(0, 100 * cpt);
  // Serial.printf("Anim %d : '%s'\n", randomNumber, anims[randomNumber % cpt]);

  startAnim(anims[randomNumber % cpt]);
}

// "name count" -> name and count (false for an empty or wrong line)
static bool parseProgramLine(const String &line, String &animName, int &count)
{
  String from = line; // get_token needs a modifiable string
  String countS;
  animName = "";
  get_token(from, animName, 0, ' ');
  get_token(from, countS, 1, ' ');
  count = countS.toInt();
  return animName != "" && count > 0;
}

// (re)open the program at its first line
static bool openProgram()
{
  currentProgramFile.close();
  currentProgramFile = LittleFS.open("/animations/program.csv", FILE_READ);
  programIndex = -1;
  return currentProgramFile && currentProgramFile.available();
}

// start the animation of a program line
static bool startProgramLine(const String &line)
{
  String animName;
  int count;
  if (!parseProgramLine(line, animName, count))
  {
    return false;
  }
  free(currentAnimName);
  currentAnimName = (char *)malloc(animName.length() + 1);
  strcpy(currentAnimName, animName.c_str());
  currentAnimeCount = count;
  currentAnimTotal = count;
  programIndex++;

  Serial.printf("Start animation %s (%d)\n", currentAnimName, currentAnimeCount);
  startAnim(currentAnimName);
  return true;
}

void startNextAnim()
{
  // Serial.println("startNextAnim");
  //  if needed replay the previous animation
  if (currentAnimName && currentAnimeCount > 1)
  {
    currentAnimeCount--;
    Serial.printf("Start animation %s (%d)\n", currentAnimName, currentAnimeCount);
    startAnim(currentAnimName);
    return;
  }

  // if program not loaded or ended, reload it
  if (!currentProgramFile || !currentProgramFile.available())
  {
    static bool noProgramLogged = false;
    if (!openProgram())
    {
      if (!noProgramLogged)
      {
        Serial.println("No program found");
        noProgramLogged = true;
      }
      return;
    }
    noProgramLogged = false; // Reset when program is found
    Serial.println("Program loaded");
  }

  // read next line of the program (a wrong line is skipped, the next one is read at the next loop)
  startProgramLine(currentProgramFile.readStringUntil('\n'));
}

void programStep(int direction)
{
  if (loopAnimName.length() > 0)
  {
    return; // only in the program
  }
  paused = false;
  // start from a black strip: an animation only sets the leds that change
  closeCurrentAnimFile();
  setAllPixel(RgbColor(0));
  showStrip();
  newAnimLineTime = 0;

  if (direction > 0)
  {
    // the next line (or the first one after the last)
    currentAnimeCount = 0;
    startNextAnim();
    return;
  }

  // the previous line (the first one stays the first one): read the program again up to it
  int target = programIndex > 0 ? programIndex - 1 : 0;
  if (!openProgram())
  {
    return;
  }
  while (currentProgramFile.available())
  {
    String line = currentProgramFile.readStringUntil('\n');
    String animName;
    int count;
    if (!parseProgramLine(line, animName, count))
    {
      continue;
    }
    if (programIndex + 1 == target)
    {
      startProgramLine(line);
      return;
    }
    programIndex++;
  }
}

unsigned long setAnimPaused(bool value)
{
  unsigned long pausedFor = 0;
  if (value && !paused)
  {
    pausedAt = millis();
  }
  else if (!value && paused)
  {
    // the current line keeps the time it had left
    pausedFor = millis() - pausedAt;
    newAnimLineTime += pausedFor;
  }
  paused = value;
  return pausedFor;
}
bool isAnimPaused()
{
  return paused;
}

int getProgramPass()
{
  return (loopAnimName.length() == 0 && currentAnimName && currentAnimTotal > 0) ? currentAnimTotal - currentAnimeCount + 1 : 0;
}
int getProgramPasses()
{
  return (loopAnimName.length() == 0 && currentAnimName) ? currentAnimTotal : 0;
}
int getAnimProgress()
{
  if (!currentAnimFil || currentAnimFil.size() == 0)
  {
    return 0;
  }
  return (int)((uint64_t)currentAnimFil.position() * 100 / currentAnimFil.size());
}
