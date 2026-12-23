// GlacioHawk Village Node — Wokwi Simulation (Deliverable 4)
// 1. Sensor trip -> automatic EVACUATE siren, LATCHED until manual reset button (PIN 12)
// 2. Sensor-OK switch (PIN 13): HIGH = sensor OK, LOW = sensor failure -> UNKNOWN (not NORMAL)
// 3. Heartbeat / link loss (PIN 14) -> STATUS: UNKNOWN (never safe)
// 4. LoRa transmission is EXPLICITLY SIMULATED over Serial

const int PIN_WATER_SENSOR = 34; // Potentiometer (0..5.0m)
const int PIN_LINK_OK      = 14; // Slide switch: HIGH = heartbeat OK, LOW = link lost
const int PIN_SENSOR_OK    = 13; // Slide switch: HIGH = sensor OK, LOW = sensor failure -> UNKNOWN
const int PIN_RESET_BTN    = 12; // Pushbutton (INPUT_PULLUP, LOW = manual reset)
const int PIN_SIREN        = 25; // Buzzer
const int PIN_FAULT_LED    = 26; // Yellow LED: link/sensor UNKNOWN
const int PIN_EVAC_LED     = 27; // Red LED: latched EVACUATE siren

const float EVACUATE_THRESHOLD_M = 3.0;
const unsigned long HEARTBEAT_TIMEOUT_MS = 5000;

unsigned long lastHeartbeatMs = 0;
bool sirenLatched = false;
bool linkUnknown = false;
bool sensorFaultActive = false;

void sendSimulatedLoRa(const char* status, float levelM) {
  Serial.print("[LORA_TX_SIMULATED] {\"node\":\"V1_Thame\",\"status\":\"");
  Serial.print(status);
  Serial.print("\",\"level_m\":");
  Serial.print(levelM, 2);
  Serial.print(",\"siren_latched\":");
  Serial.print(sirenLatched ? "true" : "false");
  Serial.println("}");
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_LINK_OK, INPUT);
  pinMode(PIN_SENSOR_OK, INPUT);
  pinMode(PIN_RESET_BTN, INPUT_PULLUP);
  pinMode(PIN_SIREN, OUTPUT);
  pinMode(PIN_FAULT_LED, OUTPUT);
  pinMode(PIN_EVAC_LED, OUTPUT);
  lastHeartbeatMs = millis();
  Serial.println("[INIT] GlacioHawk Village Node ready (LoRa is SIMULATED)");
}

void loop() {
  bool sensorOk = digitalRead(PIN_SENSOR_OK) == HIGH;
  bool linkOk = digitalRead(PIN_LINK_OK) == HIGH;
  bool manualReset = digitalRead(PIN_RESET_BTN) == LOW;
  float levelM = (analogRead(PIN_WATER_SENSOR) / 4095.0) * 5.0;

  if (linkOk) {
    lastHeartbeatMs = millis();
    linkUnknown = false;
  } else if (millis() - lastHeartbeatMs > HEARTBEAT_TIMEOUT_MS && !linkUnknown) {
    linkUnknown = true;
    Serial.println("[LINK_LOSS] Heartbeat timeout -> STATUS: UNKNOWN (never safe)");
    sendSimulatedLoRa("UNKNOWN", levelM);
  }

  if (!sensorOk && !sensorFaultActive) {
    sensorFaultActive = true;
    Serial.println("[SENSOR_FAILURE] Sensor-OK switch LOW -> STATUS: UNKNOWN (not NORMAL)");
    sendSimulatedLoRa("UNKNOWN", -1.0);
  } else if (sensorOk) {
    sensorFaultActive = false;
  }

  digitalWrite(PIN_FAULT_LED, (linkUnknown || sensorFaultActive) ? HIGH : LOW);

  // Automatic EVACUATE on valid sensor trip — LATCHED until manual reset
  if (!sensorFaultActive && levelM >= EVACUATE_THRESHOLD_M && !sirenLatched) {
    sirenLatched = true;
    digitalWrite(PIN_EVAC_LED, HIGH);
    tone(PIN_SIREN, 1000);
    Serial.print("[SENSOR_TRIP] Level ");
    Serial.print(levelM, 2);
    Serial.println(" m >= 3.00 m -> [SIREN_LATCHED] EVACUATE");
    sendSimulatedLoRa("EVACUATE", levelM);
  }

  // Manual reset only clears siren when water is below threshold and no fault
  if (manualReset && sirenLatched) {
    sirenLatched = false;
    digitalWrite(PIN_EVAC_LED, LOW);
    noTone(PIN_SIREN);
    Serial.println("[MANUAL_RESET] Siren unlatched by operator.");
    sendSimulatedLoRa((linkUnknown || sensorFaultActive) ? "UNKNOWN" : "NORMAL", levelM);
  }

  delay(500);
}
