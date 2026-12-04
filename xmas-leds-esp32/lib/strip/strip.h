
#include <LittleFS.h>
#include <NeoPixelBus.h>

const uint16_t PixelCount = 400;
const uint8_t PixelPin = GPIO_NUM_15;

#define colorSaturation 32

void initStrip(void);
uint16_t getPixelCount();
void showStrip(void);
RgbColor getPixel(uint16_t indexPixel);
void setPixel(uint16_t indexPixel, RgbColor color);
void setAllPixel(RgbColor color);

// Global brightness (0-255, 255 = colors unchanged), applied on top of every
// color sent to the strip (animations, live effects, /strip/set...)
void setBrightness(uint8_t brightness);
uint8_t getBrightness();

void closeCurrentProgramFile();
void closeCurrentAnimFile();
void updateAnim();
void startAnim(String path);
void startRandomAnim();
void startNextAnim();

// Animation played in loop instead of the program (NULL or "" = follow the program)
void setLoopAnim(const char *name);
const char *getLoopAnim();
// Name of the animation being played ("" if none)
const char *getCurrentAnimName();

void toggleStopAnimation(boolean val);
boolean isStopAnimation();