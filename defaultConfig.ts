import { CharacterSheetRoot } from "./types";

export const defaultConfig: CharacterSheetRoot = {
  "compiler_id": "character_sheet_styleguide_v1",
  "canvas": {
    "aspect_ratio": "4:5",
    "resolution": "2048x2560",
    "background": {
      "style": "warm_off_white_paper",
      "texture": "subtle_fine_grain",
      "vignette": "very_soft"
    },
    "layout_grid": {
      "center_zone": "full_body_character",
      "left_column": ["outfit_layers"],
      "right_column": ["expression_variations"],
      "bottom_left": ["materials_closeups"],
      "bottom_right": ["accessories_and_bag"]
    }
  },
  "style": {
    "rendering": "clean_anime_character_sheet",
    "line_art": "crisp_ink_outline",
    "shading": "soft_cell_shading",
    "color_palette": {
      "primary": ["teal", "black", "white"],
      "accent": ["pink", "gold"],
      "notes": "high clarity, minimal gradients"
    },
    "sheet_graphics": {
      "callout_lines": "thin_black_leader_lines",
      "labels": "simple_sans",
      "section_headers": "bold_sans",
      "bilingual_labels": true,
      "annotation_density": "medium"
    }
  },
  "character": {
    "nameplate": {
      "display_name": "CHARACTER_NAME",
      "subtitle": "Design Sheet / Style Guide",
      "corner_signature": "@handle_optional"
    },
    "full_body": {
      "pose": "confident_stand_slight_hip_shift",
      "camera": "front_3_4_view",
      "expression": "neutral_confident",
      "hair": {
        "style": "twin_tails_long",
        "color": "aqua",
        "notes": "very long trailing hair"
      },
      "face": {
        "eye_color": "teal",
        "features": "cute_clean_anime"
      },
      "outfit_core": {
        "top": "sleeveless_collared_top",
        "tie": "long_teal_tie",
        "armwear": "detached_sleeves_or_armguards",
        "skirt": "pleated_skirt",
        "legwear": "thigh_highs",
        "shoes": "sleek_heels_or_platforms",
        "logos_markings": ["arm_number_01_optional"]
      }
    },
    "outfit_layers": [
      {
        "id": "headphone",
        "label_en": "Headphone",
        "label_jp": "ヘッドホン",
        "render": "separate_object",
        "detail_level": "high",
        "notes": "include a second tiny 'detailed' callout"
      },
      {
        "id": "outerwear",
        "label_en": "Outerwear",
        "label_jp": "アウター",
        "render": "separate_garment",
        "notes": "show as floating jacket/vest piece"
      },
      {
        "id": "tie_pin",
        "label_en": "Tie Pin",
        "label_jp": "ネクタイピン",
        "render": "small_component"
      },
      {
        "id": "skirt",
        "label_en": "Skirt",
        "label_jp": "スカート",
        "render": "separate_garment"
      },
      {
        "id": "var_jacket",
        "label_en": "Jacket Variation",
        "label_jp": "ジャケット(差分)",
        "render": "separate_garment",
        "notes": "Alternative street style jacket"
      },
      {
        "id": "var_hoodie",
        "label_en": "Hoodie Variation",
        "label_jp": "パーカー(差分)",
        "render": "separate_garment",
        "notes": "Oversized casual hoodie"
      },
      {
        "id": "var_tshirt",
        "label_en": "Simple T-shirt",
        "label_jp": "Tシャツ(差分)",
        "render": "separate_garment",
        "notes": "Basic logo tee"
      }
    ],
    "expression_variations": [
      { "id": "original_angry", "label_en": "Original angry", "label_jp": "表情差分", "notes": "slight pout + narrowed brows" },
      { "id": "pouting", "label_en": "pouting", "label_jp": "ぷくー", "notes": "puffed cheeks" },
      { "id": "smiling", "label_en": "smiling", "label_jp": "にこ", "notes": "closed-eye smile" }
    ],
    "materials_closeups": [
      {
        "id": "arm_number_closeup",
        "label_en": "Arm Number (01) Close-up",
        "label_jp": "腕の数字(01)クローズアップ",
        "render": "small_panel"
      },
      {
        "id": "fabric_textures",
        "label_en": "Fabric Textures (Matte Satin, Pleats)",
        "label_jp": "布地テクスチャ(マットサテン、プリーツ)",
        "render": "swatches_2_to_4"
      },
      {
        "id": "stitching_details",
        "label_en": "Stitching Details",
        "label_jp": "縫い目",
        "render": "macro_panel"
      }
    ],
    "accessories_and_bag": {
      "section_label_en": "Accessories & Bag Contents",
      "section_label_jp": "小物と鞄の中身",
      "items": [
        { "id": "phone", "label_en": "Phone", "label_jp": "スマホ", "notes": "optional charm" },
        { "id": "keys", "label_en": "Keys", "label_jp": "鍵" },
        { "id": "cosmetics", "label_en": "Cosmetics (Lipstick, Powder)", "label_jp": "コスメ(リップ、パウダー)" }
      ],
      "bag": {
        "label_en": "Bag Breakdown",
        "label_jp": "バッグ分解図",
        "style": "simple_crossbody_bag",
        "render": "separate_object"
      }
    }
  },
  "constraints": {
    "must_include": [
      "central_full_body",
      "section_headers",
      "leader_lines",
      "3_to_6_expression_heads",
      "at_least_3_outfit_layer_items",
      "at_least_3_accessory_items",
      "paper_background"
    ],
    "avoid": [
      "photorealism",
      "messy_background",
      "overly_complex_ui",
      "low_res_text",
      "illegible_labels"
    ]
  }
};