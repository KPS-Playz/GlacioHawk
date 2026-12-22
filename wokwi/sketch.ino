// GlacioHawk Village Node — Wokwi Simulation (Deliverable 4)
// Tests:
// 1. Sensor trip (water level >= EVACUATE threshold)
// 2. LoRa message transmission (EXPLICITLY SIMULATED over Serial)
// 3. Local acoustic siren + red EVACUATE LED (fires automatically, no human approval)
// 4. Heartbeat / link loss -> STATUS: UNKNOWN (never shown as safe)

const int PIN_WATER_SENSOR = 34; // Analog potentiometer simulating river/lake level (0..5.0m)
const int PIN_LINK_OK      = 14; // Slide switch: HIGH = heartbeat OK, LOW = link lost
const int PIN_SIREN        = 25; // Buzzer
const int PIN_FAULT_LED    = 26; // Yellow LED: link/heartbeat fault (UNKNOWN)
const int PIN_EVAC_LED     = 27; // Red LED: EVACUATE siren active

const float EVACUATE_THRESHOLD_M = 3.0;
const unsigned long HEARTBEAT_TIMEOUT_MS = 5000;

unsigned long lastHeartbeatMs = 0;
bool sirenActive = false;
bool linkUnknown = false;

void sendSimulatedLoRa(const char* status, float levelM) {
  // LoRa RF transmission is SIMULATED via Serial log in Wokwi
  Serial.print("[LORA_TX_SIMULATED] {\"node\":\"V1_Thame\",\"status\":\"");
  Serial.print(status);
  Serial.print("\",\"level_m\":");
  Serial.print(levelM, 2);
  Serial.print(",\"siren\":");
  Serial.print(sirenActive ? "true" : "false");
  Serial.println("}");
}

void setup() {
  Serial.begin(115200);
  pinMode(PIN_LINK_OK, INPUT);
  pinMode(PIN_SIREN, OUTPUT);
  pinMode(PIN_FAULT_LED, OUTPUT);
  pinMode(PIN_EVAC_LED, OUTPUT);
  lastHeartbeatMs = millis();
  Serial.println("[INIT] GlacioHawk Village Node ready (Prototype, not certified; LoRa is SIMULATED)");
}

void loop() {
  int raw = analogRead(PIN_WATER_SENSOR);
  float levelM = (raw / 4095.0) * 5.0; // 0.0m to 5.0m
  bool linkOk = digitalRead(PIN_LINK_OK) == HIGH;

  if (linkOk) {
    lastHeartbeatMs = millis();
    if (linkUnknown) {
      linkUnknown = false;
      digitalWrite(PIN_FAULT_LED, LOW);
      Serial.println("[LINK] Heartbeat restored -> STATUS: ONLINE");
      sendSimulatedLoRa("ONLINE", levelM);
    }
  } else if (millis() - lastHeartbeatMs > HEARTBEAT_TIMEOUT_MS) {
    if (!linkUnknown) {
      linkUnknown = true;
      digitalWrite(PIN_FAULT_LED, HIGH);
      Serial.println("[LINK_LOSS] Heartbeat timeout -> STATUS: UNKNOWN (never safe)");
      sendSimulatedLoRa("UNKNOWN", levelM);
    }
  }

  // Automatic EVACUATE on sensor trip (fires locally even if upstream link is UNKNOWN)
  if (levelM >= EVACUATE_THRESHOLD_M) {
    if (!sirenActive) {
      sirenActive = true;
      digitalWrite(PIN_EVAC_LED, HIGH);
      tone(PIN_SIREN, 1000);
      Serial.print("[SENSOR_TRIP] Water level ");
      Serial.print(levelM, 2);
      Serial.println(" m >= 3.00 m -> [SIREN_ON] Automatic EVACUATE siren active");
      sendSimulatedLoRa("EVACUATE", levelM);
    }
  } else {
    if (sirenActive) {
      sirenActive = false;
      digitalWrite(PIN_EVAC_LED, LOW);
      noTone(PIN_SIREN);
      Serial.println("[INFO] Water level below threshold -> [SIREN_OFF]");
      sendSimulatedLoRa(linkUnknown ? "UNKNOWN" : "NORMAL", levelM);
    }
  }

  delay(500);
}
