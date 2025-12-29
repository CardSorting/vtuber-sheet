export interface BackgroundConfig {
  style: string;
  texture: string;
  vignette: string;
}

export interface LayoutGrid {
  center_zone: string;
  left_column: string[];
  right_column: string[];
  bottom_left: string[];
  bottom_right: string[];
}

export interface CanvasConfig {
  aspect_ratio: string;
  resolution: string;
  background: BackgroundConfig;
  layout_grid: LayoutGrid;
}

export interface ColorPalette {
  primary: string[];
  accent: string[];
  notes: string;
}

export interface SheetGraphics {
  callout_lines: string;
  labels: string;
  section_headers: string;
  bilingual_labels: boolean;
  annotation_density: string;
}

export interface StyleConfig {
  rendering: string;
  line_art: string;
  shading: string;
  color_palette: ColorPalette;
  sheet_graphics: SheetGraphics;
}

export interface HairConfig {
  style: string;
  color: string;
  notes: string;
}

export interface FaceConfig {
  eye_color: string;
  features: string;
}

export interface OutfitCore {
  top: string;
  tie?: string;
  armwear?: string;
  skirt?: string;
  legwear?: string;
  shoes?: string;
  logos_markings?: string[];
}

export interface FullBodyConfig {
  pose: string;
  camera: string;
  expression: string;
  hair: HairConfig;
  face: FaceConfig;
  outfit_core: OutfitCore;
}

export interface NameplateConfig {
  display_name: string;
  subtitle: string;
  corner_signature: string;
}

export interface OutfitLayerItem {
  id: string;
  label_en: string;
  label_jp: string;
  render: string;
  detail_level?: string;
  notes?: string;
}

export interface ExpressionItem {
  id: string;
  label_en: string;
  label_jp: string;
  notes: string;
}

export interface MaterialItem {
  id: string;
  label_en: string;
  label_jp: string;
  render: string;
}

export interface AccessoryItem {
  id: string;
  label_en: string;
  label_jp: string;
  notes?: string;
}

export interface BagConfig {
  label_en: string;
  label_jp: string;
  style: string;
  render: string;
}

export interface AccessoriesConfig {
  section_label_en: string;
  section_label_jp: string;
  items: AccessoryItem[];
  bag: BagConfig;
}

export interface CharacterConfig {
  nameplate: NameplateConfig;
  full_body: FullBodyConfig;
  outfit_layers: OutfitLayerItem[];
  expression_variations: ExpressionItem[];
  materials_closeups: MaterialItem[];
  accessories_and_bag: AccessoriesConfig;
}

export interface ConstraintsConfig {
  must_include: string[];
  avoid: string[];
}

export interface CharacterSheetRoot {
  compiler_id: string;
  canvas: CanvasConfig;
  style: StyleConfig;
  character: CharacterConfig;
  constraints: ConstraintsConfig;
}