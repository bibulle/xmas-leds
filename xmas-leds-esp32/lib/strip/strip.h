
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

// previous (-1) or next (1) line of the program, from a black strip (nothing when an animation is looped)
void programStep(int direction);

// pause (#96): the leds keep the current image. Returns how long it was paused (when resumed).
unsigned long setAnimPaused(bool value);
bool isAnimPaused();

// progress of the program: play of the current line (1..passes), 0 outside the program
int getProgramPass();
int getProgramPasses();
// progress in the current animation, 0-100
int getAnimProgress();

void toggleStopAnimation(boolean val);
boolean isStopAnimation();