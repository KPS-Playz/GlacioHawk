// GlacioHawk siren test (simulation only: sensor and link are mimicked)
const int LEVEL=34, SENSOR_SW=32, LINK_SW=33, RESET_BTN=27, RED=25, YELLOW=26, BUZZ=14;
const float DANGER_M=3.0;
bool siren=false;
String last="";

void setup() {
  Serial.begin(115200);
  pinMode(SENSOR_SW, INPUT_PULLUP);
  pinMode(LINK_SW, INPUT_PULLUP);
  pinMode(RESET_BTN, INPUT_PULLUP);
  pinMode(RED, OUTPUT);
  pinMode(YELLOW, OUTPUT);
  Serial.println("GlacioHawk test started (SIMULATED sensor and LoRa link)");
}

void loop() {
  float level = analogRead(LEVEL) * 5.0 / 4095.0;
  bool sensorOk = digitalRead(SENSOR_SW) == LOW;
  bool linkOk   = digitalRead(LINK_SW) == LOW;
  bool healthy  = sensorOk && linkOk;

  if (healthy && level >= DANGER_M) siren = true;          // latch
  if (digitalRead(RESET_BTN) == LOW && healthy && level < DANGER_M) siren = false;

  String state = siren ? (healthy ? "EVACUATE" : "EVACUATE + FAULT")
                       : (healthy ? "NORMAL" : "UNKNOWN");
  digitalWrite(RED, siren);
  digitalWrite(YELLOW, !healthy);
  if (siren) tone(BUZZ, 1000); else noTone(BUZZ);

  if (state != last) {
    Serial.printf("t=%lus state=%s level=%.2fm sensor=%s link=%s\n",
      millis()/1000, state.c_str(), level,
      sensorOk ? "OK" : "FAULT", linkOk ? "OK" : "LOST");
    last = state;
  }
  delay(100);
}
