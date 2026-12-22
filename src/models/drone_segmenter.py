"""
Separate Drone RGB Segmentation Stage (Water, Ice, Rock).

- Starts from an ImageNet-pretrained encoder (U-Net + ResNet34, 3-channel RGB).
- Classes: 0=background/other, 1=water, 2=ice, 3=rock.
- Enforces whole-area holdout via `area_id` (never splits randomly by tile).
- Reports per-class IoU BEFORE training (epoch 0 baseline) and AFTER training,
  along with the exact number of labelled tiles per split.
"""

import os
import random
import numpy as np
import pandas as pd
from PIL import Image
import torch
import torch.nn as nn
import torch.nn.functional as F
from torch.utils.data import Dataset, DataLoader
import segmentation_models_pytorch as smp


CLASS_NAMES = {0: "background", 1: "water", 2: "ice", 3: "rock"}
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)[:, None, None]
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)[:, None, None]


class DroneRGBDataset(Dataset):
    """Loads labelled RGB drone tiles (uint8 RGB + uint8 class-ID mask {0,1,2,3})."""

    def __init__(self, manifest_df: pd.DataFrame, root_dir: str, tile_size: int = 256, augment: bool = False):
        self.df = manifest_df.reset_index(drop=True)
        self.root_dir = root_dir
        self.tile_size = tile_size
        self.augment = augment

    def __len__(self):
        return len(self.df)

    def __getitem__(self, idx):
        row = self.df.iloc[idx]
        img_path = os.path.join(self.root_dir, row["image_path"])
        msk_path = os.path.join(self.root_dir, row["mask_path"])

        img = Image.open(img_path).convert("RGB").resize((self.tile_size, self.tile_size), Image.BILINEAR)
        msk = Image.open(msk_path).resize((self.tile_size, self.tile_size), Image.NEAREST)

        x = np.asarray(img, dtype=np.float32).transpose(2, 0, 1) / 255.0
        y = np.asarray(msk, dtype=np.int64)

        if self.augment:
            k = random.randint(0, 3)
            if k > 0:
                x = np.rot90(x, k, axes=(1, 2)).copy()
                y = np.rot90(y, k).copy()
            if random.random() > 0.5:
                x = np.flip(x, axis=2).copy()
                y = np.flip(y, axis=1).copy()

        x = (x - IMAGENET_MEAN) / IMAGENET_STD
        return torch.from_numpy(x), torch.from_numpy(y)


def split_by_area(manifest_df: pd.DataFrame, test_areas: list, val_areas: list = None):
    """
    Strictly holds out whole areas for testing (and optional validation).
    Raises ValueError if any area overlaps between train, val, and test.
    """
    val_areas = val_areas or []
    test_set = set(test_areas)
    val_set = set(val_areas)
    if test_set & val_set:
        raise ValueError("test_areas and val_areas must be disjoint.")

    test_df = manifest_df[manifest_df["area_id"].isin(test_set)].reset_index(drop=True)
    val_df = manifest_df[manifest_df["area_id"].isin(val_set)].reset_index(drop=True)
    train_df = manifest_df[~manifest_df["area_id"].isin(test_set | val_set)].reset_index(drop=True)

    assert set(train_df["area_id"]).isdisjoint(test_set), "Area leakage into test set!"
    assert set(train_df["area_id"]).isdisjoint(val_set), "Area leakage into val set!"
    return train_df, val_df, test_df


def evaluate_per_class_iou(model, loader, device, num_classes: int = 4) -> dict:
    """Computes per-class IoU for water (1), ice (2), rock (3), and background (0)."""
    model.eval()
    tp = np.zeros(num_classes, dtype=np.int64)
    fp = np.zeros(num_classes, dtype=np.int64)
    fn = np.zeros(num_classes, dtype=np.int64)

    with torch.no_grad():
        for x, y in loader:
            x, y = x.to(device), y.to(device)
            preds = torch.argmax(model(x), dim=1)
            for c in range(num_classes):
                p_c = preds == c
                y_c = y == c
                tp[c] += int((p_c & y_c).sum().item())
                fp[c] += int((p_c & ~y_c).sum().item())
                fn[c] += int((~p_c & y_c).sum().item())

    ious = {}
    for c in range(num_classes):
        denom = tp[c] + fp[c] + fn[c]
        ious[CLASS_NAMES[c]] = float(tp[c] / denom) if denom > 0 else float("nan")
    return ious


def train_and_evaluate(
    data_root: str,
    manifest_csv: str,
    test_areas: list,
    val_areas: list = None,
    epochs: int = 25,
    batch_size: int = 16,
    lr: float = 3e-4,
    save_path: str = "models/drone_unet_rgb.pt",
):
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    df = pd.read_csv(manifest_csv)
    train_df, val_df, test_df = split_by_area(df, test_areas=test_areas, val_areas=val_areas)

    print(f"[+] Labelled RGB tiles — Total: {len(df)} | Train: {len(train_df)} | Val: {len(val_df)} | Held-out Test: {len(test_df)}")
    print(f"[+] Held-out test areas: {sorted(test_df['area_id'].unique())}")

    tr_loader = DataLoader(DroneRGBDataset(train_df, data_root, augment=True), batch_size=batch_size, shuffle=True)
    te_loader = DataLoader(DroneRGBDataset(test_df, data_root, augment=False), batch_size=batch_size, shuffle=False)

    model = smp.Unet(
        encoder_name="resnet34",
        encoder_weights="imagenet",
        in_channels=3,
        classes=4,
    ).to(device)

    # 1. Per-class IoU BEFORE training
    before_iou = evaluate_per_class_iou(model, te_loader, device)
    print("[BEFORE TRAINING] Held-out area per-class IoU:", before_iou)

    # 2. Train
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    ce_loss = nn.CrossEntropyLoss()
    dice_loss = smp.losses.DiceLoss(mode="multiclass")

    for ep in range(1, epochs + 1):
        model.train()
        for x, y in tr_loader:
            x, y = x.to(device), y.to(device)
            optimizer.zero_grad()
            logits = model(x)
            loss = 0.5 * ce_loss(logits, y) + 0.5 * dice_loss(logits, y)
            loss.backward()
            optimizer.step()

    # 3. Per-class IoU AFTER training
    after_iou = evaluate_per_class_iou(model, te_loader, device)
    print("[AFTER TRAINING]  Held-out area per-class IoU:", after_iou)

    os.makedirs(os.path.dirname(save_path), exist_ok=True)
    torch.save(model.state_dict(), save_path)
    return {"n_total": len(df), "n_train": len(train_df), "n_test": len(test_df), "before_iou": before_iou, "after_iou": after_iou}
