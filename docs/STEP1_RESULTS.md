# Step 1 Results: Real-Data Lake Segmentation (Unseen Lakes)

**Result Classification:** `REAL`  
**Dataset:** `Glacial-Lake-Challenge.zip` (Zenodo `17917359`, 1,105 aligned 256×256 patches at 10 m, year `2020`, 52 MGRS tiles)  
**Split:** Strictly by unseen MGRS lake-region tiles — Train: `595` patches (`35` tiles), Val: `94` patches (`7` tiles), Test: `416` patches (`10` tiles).  
**Architecture:** U-Net (`resnet34` pretrained encoder), Dice + Focal loss, 15 epochs, flips/rotations, SAR dB + 3×3 median speckle filter + shadow mask.

| Model | Data Type | Val IoU (7 unseen tiles) | Test IoU (10 unseen tiles) | Test F1 | Test Precision | Test Recall |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `S1 only (VV, VH)` | **REAL** | 0.7019 | **0.3756** | 0.5461 | 0.4971 | 0.6059 |
| `S1 + DEM (Slope, Elev, VV, VH)` | **REAL** | 0.7599 | **0.4191** | 0.5906 | 0.4882 | 0.7475 |
| `S1 + S2 + DEM (All 11 bands)` | **REAL** | 0.7667 | **0.4463** | 0.6171 | 0.5507 | 0.7018 |

---

## Step 1 v4 Results (`S1 + S2 + DEM`, Up to 60 Epochs, Early Stopping, 3 Seeds)

**Result Classification:** `REAL`  
**Setup:** Same 10 held-out test MGRS tiles (`416` patches) and 7 validation tiles (`94` patches); `Glacial-Lake-Challenge.zip` (`595` train patches). `Glacial_Lake_Bench.zip` (`44.27 GB`, 19,115 patches) confirmed downloadable on Kaggle `/tmp` (`2,683.8 GB` free), not yet used due to Zenodo download time.

### 3-Seed Summary
| Seed | Best Epoch | Val IoU (7 tiles) | Test IoU (10 tiles) | Test F1 | Test Precision | Test Recall |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `42` | 34 | 0.8186 | **0.4388** | 0.6099 | 0.4962 | 0.7913 |
| `123` | 31 | 0.8199 | **0.4080** | 0.5795 | 0.4874 | 0.7145 |
| `2026` | 31 | 0.8240 | **0.4005** | 0.5719 | 0.4535 | 0.7739 |
| **Mean ± Std** | — | **0.8208 ± 0.0028** | **0.4157 ± 0.0203** | **0.5871 ± 0.0201** | **0.4790 ± 0.0225** | **0.7599 ± 0.0403** |

### Per-Tile IoU on 10 Held-Out Test Tiles (Best Val-Selected Model, `REAL`)
| MGRS Tile | Patches | TP | FP | FN | Tile IoU | Tile F1 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `46UCA` | 2 | 0 | 39 | 2,119 | **0.0000** | 0.0000 |
| `40XDJ` | 59 | 152,929 | 362,535 | 88,394 | **0.2533** | 0.4042 |
| `18FWJ` | 218 | 579,711 | 602,068 | 126,060 | **0.4433** | 0.6142 |
| `42SVD` | 6 | 933 | 805 | 161 | **0.4913** | 0.6589 |
| `45UXP` | 3 | 938 | 700 | 118 | **0.5342** | 0.6964 |
| `5VMG` | 8 | 1,858 | 464 | 1,015 | **0.5568** | 0.7153 |
| `42SWE` | 102 | 70,610 | 22,448 | 19,196 | **0.6290** | 0.7723 |
| `32TLQ` | 13 | 12,278 | 2,845 | 2,738 | **0.6874** | 0.8148 |
| `44SMD` | 2 | 532 | 107 | 85 | **0.7348** | 0.8471 |
| `45UYQ` | 3 | 4,009 | 554 | 748 | **0.7548** | 0.8603 |

### Example Failures (5 Lowest-IoU Test Patches)
- `S2A_18FWJ_20200706_0_L2A_162.tif` (`18FWJ`): `TP=0, FP=282, FN=238, IoU=0.0`
- `S2A_18FWJ_20200706_0_L2A_164.tif` (`18FWJ`): `TP=0, FP=2,187, FN=85, IoU=0.0`
- `S2A_42SWE_20200913_1_L2A_181.tif` (`42SWE`): `TP=0, FP=2, FN=0, IoU=0.0`
- `S2A_42SWE_20200913_1_L2A_188.tif` (`42SWE`): `TP=0, FP=278, FN=79, IoU=0.0`
- `S2A_42SWE_20200913_0_L2A_188.tif` (`42SWE`): `TP=0, FP=122, FN=79, IoU=0.0`

---

## Step 1 v5 Result (`resnet50 + TTA`, `REAL`)
- **Status:** **No IoU improvement** over `v3` (`0.4463`) or `v4` (`0.4157 ± 0.0203`, seed 42 `0.4388`).
- **Held-out 10 Test Tiles:** `IoU = 0.4142`, `F1 = 0.5858`, `Precision = 0.5136`, `Recall = 0.6816`.

