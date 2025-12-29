import React, { useState, useEffect } from 'react';
import { GoogleGenAI } from "@google/genai";
import { defaultConfig } from './defaultConfig';
import { CharacterSheetRoot } from './types';

// Define Queue Types
type TaskType = 'ANALYZE' | 'COMPILE' | 'PLAN_VISUALS' | 'KEY_VISUAL';

interface QueueTask {
  id: string;
  type: TaskType;
  payload: any;
  desc: string;
}

interface VariationOption {
    title: string;
    description: string;
    config: CharacterSheetRoot;
}

export default function App() {
  const [jsonContent, setJsonContent] = useState<string>(JSON.stringify(defaultConfig, null, 2));
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [keyVisuals, setKeyVisuals] = useState<string[]>([]);
  const [referenceImage, setReferenceImage] = useState<string | null>(null);
  const [autoGenBatch, setAutoGenBatch] = useState<boolean>(true);
  
  // Status States
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [currentTaskDesc, setCurrentTaskDesc] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  
  // Variations State
  const [isGeneratingVariations, setIsGeneratingVariations] = useState<boolean>(false);
  const [showVariationsModal, setShowVariationsModal] = useState<boolean>(false);
  const [variationOptions, setVariationOptions] = useState<VariationOption[]>([]);

  // Queue State
  const [queue, setQueue] = useState<QueueTask[]>([]);
  
  const [apiKey, setApiKey] = useState<string>('');

  // Effect to parse JSON when text changes (Validation only)
  useEffect(() => {
    try {
      JSON.parse(jsonContent);
      setError(null);
    } catch (e) {
      // Passive validation
    }
  }, [jsonContent]);

  // Check for API key in env or ask user
  useEffect(() => {
    if (process.env.API_KEY) {
      setApiKey(process.env.API_KEY);
    } else if (window.aistudio && window.aistudio.hasSelectedApiKey) {
        checkKey();
    }
  }, []);

  const checkKey = async () => {
      if (window.aistudio && await window.aistudio.hasSelectedApiKey()) {
          if(process.env.API_KEY) setApiKey(process.env.API_KEY);
      }
  }

  const handleSelectKey = async () => {
    if (window.aistudio) {
        try {
            await window.aistudio.openSelectKey();
            if (process.env.API_KEY) setApiKey(process.env.API_KEY);
        } catch(e) {
            console.error("Key selection failed", e);
        }
    }
  };

  // --- Queue Processing Logic ---

  useEffect(() => {
    if (queue.length === 0 || isProcessing) return;

    const processNextTask = async () => {
      setIsProcessing(true);
      const task = queue[0];
      setCurrentTaskDesc(task.desc);
      setError(null);

      try {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || apiKey });

        if (task.type === 'ANALYZE') {
           // --- ANALYZE (Gemini 3 Flash) ---
           const { base64, mimeType } = task.payload;
           
           const analysisPrompt = `
           You are an expert anime character designer. 
           Analyze the provided character image and generate a valid JSON configuration for a character sheet.
           
           Strictly follow this JSON structure template and fill in the "character" section based on the visual evidence in the image (hair, eyes, outfit, accessories, pose).
           Keep the "canvas", "style", and "constraints" sections mostly as they are in the template, unless the image strongly suggests a different color palette.

           TEMPLATE:
           ${JSON.stringify(defaultConfig)}

           Return ONLY the raw JSON string. Do not use markdown code blocks.
           `;

           const response = await ai.models.generateContent({
             model: 'gemini-3-flash-preview',
             contents: {
               parts: [
                 { inlineData: { mimeType, data: base64 } },
                 { text: analysisPrompt }
               ]
             },
             config: { responseMimeType: 'application/json' }
           });

           const generatedJson = response.text;
           if (!generatedJson) throw new Error("Analysis returned empty response");

           const parsed = JSON.parse(generatedJson);
           const prettyJson = JSON.stringify(parsed, null, 2);
           
           setJsonContent(prettyJson);
           
           // Enqueue Compilation
           const compileTask: QueueTask = {
             id: Date.now().toString() + '_compile',
             type: 'COMPILE',
             desc: 'Generating Sheet (Nano Banana)...',
             payload: {
               config: parsed,
               refImage: { base64, mimeType }
             }
           };

           setQueue(prev => [compileTask, ...prev.slice(1)]);

        } else if (task.type === 'COMPILE') {
           // --- COMPILE SHEET (Gemini 2.5 Flash Image) ---
           const { config, refImage } = task.payload;
           
           const prompt = compileToPrompt(config, !!refImage);
           
           const parts: any[] = [];
           if (refImage) {
              parts.push({
                  inlineData: { mimeType: refImage.mimeType, data: refImage.base64 }
              });
           }
           parts.push({ text: prompt });

           const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash-image', 
            contents: { parts },
            config: {
              imageConfig: { aspectRatio: "3:4" }
            }
          });

          let foundImage = false;
          if (response.candidates && response.candidates[0].content.parts) {
            for (const part of response.candidates[0].content.parts) {
              if (part.inlineData) {
                 const base64EncodeString = part.inlineData.data;
                 setImageUrl(`data:image/png;base64,${base64EncodeString}`);
                 foundImage = true;
                 break;
              }
            }
          }
          if (!foundImage) throw new Error("No image generated.");

          // If Auto-Gen Key Visuals is ON, enqueue the PLANNER first
          if (autoGenBatch) {
             const planTask: QueueTask = {
               id: Date.now() + '_plan',
               type: 'PLAN_VISUALS',
               desc: 'Creative Direction (Gemini 3 Flash)...',
               payload: { config, refImage }
             };
             setQueue(prev => [planTask, ...prev.slice(1)]);
          } else {
             setQueue(prev => prev.slice(1));
          }

        } else if (task.type === 'PLAN_VISUALS') {
           // --- PLAN VISUALS (Gemini 3 Flash) ---
           const { config, refImage } = task.payload;

           const planPrompt = `
           You are an expert anime art director. 
           Based on this character configuration, generate 3 distinct, highly descriptive art prompts for "Key Visual" illustrations.
           
           CHARACTER CONTEXT:
           Name: ${config.character.nameplate.display_name}
           Appearance: ${config.character.full_body.hair.color} hair, ${config.character.full_body.face.eye_color} eyes, wearing ${config.character.full_body.outfit_core.top}.
           Vibe/Expression: ${config.character.full_body.expression}.

           TASK:
           Create 3 scenarios:
           1. "Portrait": A close-up focusing on emotion and lighting.
           2. "Action": A dynamic pose showing the character in motion or combat (if applicable), or a high-energy pose.
           3. "Atmospheric": A scene placing the character in a detailed environment that fits their design (e.g., cyber city, fantasy forest, classroom).

           OUTPUT:
           Return ONLY a JSON array of 3 strings. Example:
           ["Close up portrait of [Name] with soft sunset lighting...", "[Name] jumping through the air with...", "[Name] sitting in a quiet library..."]
           `;

           let scenarios: string[] = [
               "Cinematic close-up portrait with dramatic lighting",
               "Full body dynamic action pose in an appropriate environment",
               "Atmospheric slice-of-life scene showing personality"
           ];

           try {
               const response = await ai.models.generateContent({
                  model: 'gemini-3-flash-preview',
                  contents: { text: planPrompt },
                  config: { responseMimeType: 'application/json' }
               });
               if (response.text) {
                   const parsed = JSON.parse(response.text);
                   if (Array.isArray(parsed) && parsed.length > 0) {
                       scenarios = parsed.slice(0, 3);
                   }
               }
           } catch (e) {
               console.warn("Visual planning failed, falling back to defaults", e);
           }

           const visualTasks: QueueTask[] = scenarios.map((scenario, i) => ({
              id: Date.now() + '_kv_' + i,
              type: 'KEY_VISUAL',
              desc: `Rendering Visual ${i+1}/3: ${scenario.substring(0, 20)}...`,
              payload: { config, refImage, scenario }
           }));

           setQueue(prev => [...visualTasks, ...prev.slice(1)]);

        } else if (task.type === 'KEY_VISUAL') {
            // --- GENERATE KEY VISUAL (Gemini 2.5 Flash Image) ---
            const { config, refImage, scenario } = task.payload;
            const prompt = compileToKeyVisualPrompt(config, scenario);
            
            const parts: any[] = [];
            if (refImage) {
               parts.push({
                   inlineData: { mimeType: refImage.mimeType, data: refImage.base64 }
               });
            }
            parts.push({ text: prompt });
            
            const response = await ai.models.generateContent({
                model: 'gemini-2.5-flash-image', 
                contents: { parts },
                config: {
                  imageConfig: { aspectRatio: "16:9" } 
                }
            });

            if (response.candidates && response.candidates[0].content.parts) {
                for (const part of response.candidates[0].content.parts) {
                  if (part.inlineData) {
                     const base64EncodeString = part.inlineData.data;
                     setKeyVisuals(prev => [...prev, `data:image/png;base64,${base64EncodeString}`]);
                     break;
                  }
                }
            }
            setQueue(prev => prev.slice(1));
        }

      } catch (e: any) {
        console.error("Task failed", e);
        setError(`Task failed: ${e.message}`);
        setQueue(prev => prev.slice(1));
      } finally {
        setIsProcessing(false);
      }
    };

    processNextTask();
  }, [queue, isProcessing, apiKey, autoGenBatch]);


  // --- Helper Functions ---

  const compileToPrompt = (config: CharacterSheetRoot, hasRefImage: boolean): string => {
    const { canvas, character, style, constraints } = config;
    let prompt = `Create a high-quality professional anime character design sheet (settei). \n`;
    if (hasRefImage) {
        prompt += `IMPORTANT: Use the attached image as the primary visual reference for the character's physical appearance (face, hair, build), but STRICTLY apply the outfit, style, and layout defined below.\n\n`;
    }
    // Canvas & Style
    prompt += `Style: ${style.rendering}, ${style.line_art}, ${style.shading}. `;
    prompt += `Palette: Primary(${style.color_palette.primary.join(', ')}), Accent(${style.color_palette.accent.join(', ')}). `;
    prompt += `Background: ${canvas.background.style}, ${canvas.background.texture}. \n\n`;
    // Layout
    prompt += `Layout Composition (Strict adherence required):\n`;
    prompt += `CENTER: Full body character standing. \n`;
    prompt += `LEFT COLUMN: Outfit breakdown and layers. \n`;
    prompt += `RIGHT COLUMN: Facial expression variations (heads). \n`;
    prompt += `BOTTOM: Material close-ups and accessories. \n\n`;
    // Character Details
    const char = character.full_body;
    prompt += `CHARACTER DESIGN SPECS:\n`;
    prompt += `Name: ${character.nameplate.display_name}. \n`;
    prompt += `Appearance: ${char.face.features}, ${char.face.eye_color} eyes. \n`;
    prompt += `Hair: ${char.hair.style}, ${char.hair.color}. ${char.hair.notes}. \n`;
    prompt += `Pose: ${char.pose}, ${char.camera}. Expression: ${char.expression}. \n`;
    prompt += `Outfit: ${char.outfit_core.top}, ${char.outfit_core.skirt || ''}, ${char.outfit_core.legwear || ''}, ${char.outfit_core.shoes || ''}. \n`;
    if (char.outfit_core.tie) prompt += `Accessory: ${char.outfit_core.tie}. \n`;
    if (char.outfit_core.armwear) prompt += `Arms: ${char.outfit_core.armwear}. \n\n`;
    // Detailed Callouts
    prompt += `SHEET CONTENTS & ANNOTATIONS:\n`;
    prompt += `Include clear leader lines and text labels (English & Japanese text preferred). \n`;
    prompt += `Outfit Details (Left Side): \n`;
    character.outfit_layers.forEach(item => {
      prompt += `- ${item.label_en} (${item.label_jp}): ${item.render}. ${item.notes || ''}\n`;
    });
    prompt += `\nExpressions (Right Side): \n`;
    character.expression_variations.forEach(expr => {
      prompt += `- ${expr.label_en} (${expr.label_jp}): ${expr.notes}. \n`;
    });
    prompt += `\nAccessories (Bottom): \n`;
    character.accessories_and_bag.items.forEach(acc => {
      prompt += `- ${acc.label_en}. `;
    });
    prompt += `Bag: ${character.accessories_and_bag.bag.style}. \n`;
    // Constraints
    if (constraints && constraints.must_include) {
      prompt += `\nMUST INCLUDE: ${constraints.must_include.join(', ')}.`;
    }
    if (constraints && constraints.avoid) {
      prompt += `\nAVOID: ${constraints.avoid.join(', ')}.`;
    }
    return prompt;
  };

  const compileToKeyVisualPrompt = (config: CharacterSheetRoot, scenario: string): string => {
    const char = config.character.full_body;
    
    // Collect accessories
    const accessories = config.character.accessories_and_bag.items.map(i => i.label_en).join(', ');
    const bag = config.character.accessories_and_bag.bag.style;
    
    // Collect distinct features from outfit layers (some might be important accessories like headphones)
    const significantLayers = config.character.outfit_layers
        .filter(l => l.detail_level === 'high' || l.render === 'separate_object')
        .map(l => l.label_en)
        .join(', ');

    // We strictly use the scenario provided by the planner, but wrap it in style enforcement
    return `Create a high-quality Anime Illustration (Key Visual / Wallpaper). 
    
    SCENARIO / PROMPT: ${scenario}.
    
    STRICT CHARACTER CONSISTENCY:
    Name: ${config.character.nameplate.display_name}
    Face: ${char.face.features}, ${char.face.eye_color} eyes.
    Hair: ${char.hair.style}, ${char.hair.color}, ${char.hair.notes}.
    Outfit: ${char.outfit_core.top}, ${char.outfit_core.skirt || ''}, ${char.outfit_core.legwear || ''}, ${char.outfit_core.shoes || ''}.
    ${char.outfit_core.armwear ? `Arms: ${char.outfit_core.armwear}` : ''}
    ${char.outfit_core.tie ? `Neckwear: ${char.outfit_core.tie}` : ''}
    
    KEY ACCESSORIES & DETAILS:
    ${accessories ? `Carried Items: ${accessories}.` : ''}
    ${bag ? `Bag: ${bag}.` : ''}
    ${significantLayers ? `Notable Gear: ${significantLayers}.` : ''}
    
    ART STYLE & ATMOSPHERE:
    Rendering: ${config.style.rendering}, ${config.style.shading}, ${config.style.line_art}.
    Colors: Primary(${config.style.color_palette.primary.join(', ')}), Accents(${config.style.color_palette.accent.join(', ')}).
    Vibe hints from sheet: ${config.canvas.background.style} atmosphere.
    High production value, 4k, detailed background, dynamic lighting, masterpiece, trending on pixiv.
    
    NEGATIVE PROMPT:
    text, labels, annotations, chart, reference sheet, white background, low quality, bad anatomy, split screen, multiple views, cropped head.
    `;
  };

  // --- Handlers ---

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        setReferenceImage(result);
        setKeyVisuals([]); 
        setImageUrl(null); 
        
        if (apiKey || process.env.API_KEY) {
           const base64Data = result.split(',')[1];
           const mimeType = result.split(';')[0].split(':')[1];
           
           setQueue([
             {
               id: Date.now().toString(),
               type: 'ANALYZE',
               desc: 'Analyzing Image Structure (Gemini Flash)...',
               payload: { base64: base64Data, mimeType }
             }
           ]);
        } else {
            setError("Please set API Key first to enable auto-analysis.");
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleManualCompile = () => {
     try {
       const config = JSON.parse(jsonContent);
       let refPayload = undefined;
       if (referenceImage) {
           refPayload = {
               base64: referenceImage.split(',')[1],
               mimeType: referenceImage.split(';')[0].split(':')[1]
           };
       }
       setKeyVisuals([]);
       
       setQueue(prev => [
         ...prev,
         {
             id: Date.now().toString(),
             type: 'COMPILE',
             desc: 'Compiling Sheet (Nano Banana)...',
             payload: { config, refImage: refPayload }
         }
       ]);
     } catch(e) {
         setError("Invalid JSON");
     }
  };

  const handleRefreshKeyVisuals = () => {
      if (!apiKey && !process.env.API_KEY) {
          setError("API Key required to regenerate visuals.");
          return;
      }
      try {
          const config = JSON.parse(jsonContent);
          let refPayload = undefined;
          if (referenceImage) {
              refPayload = {
                  base64: referenceImage.split(',')[1],
                  mimeType: referenceImage.split(';')[0].split(':')[1]
              };
          }
          
          setKeyVisuals([]);
          
          // Enqueue Planner
          const planTask: QueueTask = {
               id: Date.now() + '_plan_refresh',
               type: 'PLAN_VISUALS',
               desc: 'Refreshing Visual Concepts (Gemini 3 Flash)...',
               payload: { config, refImage: refPayload }
          };
          setQueue(prev => [...prev, planTask]);
          
      } catch (e) {
          setError("Invalid JSON configuration.");
      }
  };

  const handleGenerateVariations = async () => {
      if (!apiKey && !process.env.API_KEY) {
          setError("API Key required for variations.");
          return;
      }
      setIsGeneratingVariations(true);
      setError(null);
      
      try {
          const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || apiKey });
          const currentConfig = JSON.parse(jsonContent);
          
          const prompt = `
          You are a character design assistant.
          Based on the provided character configuration, generate 3 distinct variations of this character.
          
          VARIATIONS TO GENERATE:
          1. Color Shift: Keep the core design but change the color palette drastically (e.g., from cool to warm, or pastel to dark).
          2. Outfit Tweak: Keep the character base (hair/face) but change the main outfit style (e.g., school uniform to casual street wear, or fantasy armor).
          3. Hair & Feature Shift: Keep the outfit but change the hairstyle, eye color, or accessories.

          ORIGINAL CONFIG:
          ${JSON.stringify(currentConfig)}
          
          Return strictly a JSON ARRAY of 3 objects. 
          Each object must match this interface:
          { 
             "title": "Short Title", 
             "description": "Short summary of changes", 
             "config": { ...full valid JSON config object... } 
          }
          `;

          const response = await ai.models.generateContent({
              model: 'gemini-3-flash-preview',
              contents: { text: prompt },
              config: { responseMimeType: 'application/json' }
          });
          
          const text = response.text;
          if (text) {
              const variations = JSON.parse(text);
              setVariationOptions(variations);
              setShowVariationsModal(true);
          }
      } catch (e: any) {
          setError("Failed to generate variations: " + e.message);
      } finally {
          setIsGeneratingVariations(false);
      }
  };

  const applyVariation = (config: CharacterSheetRoot) => {
      setJsonContent(JSON.stringify(config, null, 2));
      setShowVariationsModal(false);
  };

  const removeReferenceImage = () => {
    setReferenceImage(null);
    setKeyVisuals([]);
    setImageUrl(null);
    setQueue([]);
    setIsProcessing(false);
  };

  return (
    <div className="flex h-screen w-screen bg-gray-900 text-gray-100 overflow-hidden relative">
      {/* Left Panel: Editor */}
      <div className="w-1/2 flex flex-col border-r border-gray-700">
        <div className="p-4 border-b border-gray-800 bg-gray-900 flex justify-between items-center">
          <div>
            <h1 className="text-xl font-bold font-mono text-teal-400">SheetCompiler<span className="text-white">.json</span></h1>
            <p className="text-xs text-gray-500 mt-1">v3.1.0 • Intelligent Visuals • Variations</p>
          </div>
          <div className="flex gap-2">
            {!apiKey && (
                 <button 
                 onClick={handleSelectKey}
                 className="px-3 py-1 bg-yellow-600 hover:bg-yellow-500 text-white text-xs rounded font-mono uppercase tracking-wider transition-colors"
               >
                 Set API Key
               </button>
            )}
             <button 
              onClick={handleGenerateVariations}
              disabled={isGeneratingVariations || isProcessing}
              className={`px-4 py-2 rounded font-bold text-xs tracking-wide border border-indigo-500 text-indigo-400 hover:bg-indigo-900/30 transition-all ${
                 isGeneratingVariations ? 'opacity-50 cursor-wait' : ''
              }`}
            >
              {isGeneratingVariations ? 'BRAINSTORMING...' : 'GEN VARIATIONS'}
            </button>
            <button 
              onClick={handleManualCompile}
              disabled={isProcessing}
              className={`px-6 py-2 rounded font-bold text-sm tracking-wide transition-all ${
                isProcessing
                  ? 'bg-gray-700 text-gray-400 cursor-not-allowed' 
                  : 'bg-teal-600 hover:bg-teal-500 text-white shadow-lg shadow-teal-900/50'
              }`}
            >
              {isProcessing ? 'PROCESSING...' : 'COMPILE'}
            </button>
          </div>
        </div>
        
        {/* Reference Image Section */}
        <div className="bg-gray-800/50 p-3 border-b border-gray-700">
            <div className="flex justify-between items-center mb-2">
                 <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                    Visual Reference & Auto-Queue
                 </p>
                 {referenceImage && (
                     <button onClick={removeReferenceImage} className="text-[10px] text-red-400 hover:text-red-300 font-mono">RESET</button>
                 )}
            </div>
            
            {!referenceImage ? (
                <label className="flex flex-col items-center justify-center w-full h-24 border border-gray-600 border-dashed rounded cursor-pointer hover:border-teal-500 hover:bg-gray-800 transition-all group">
                    <div className="flex items-center space-x-2">
                        <svg className="w-5 h-5 text-gray-500 group-hover:text-teal-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                        <span className="text-xs text-gray-400 group-hover:text-gray-300">Upload character image</span>
                    </div>
                    <p className="text-[10px] text-gray-500 mt-1">Triggers: Analyze → Sheet → Smart Visuals (3x)</p>
                    <input type="file" className="hidden" accept="image/*" onChange={handleImageUpload} />
                </label>
            ) : (
                <div className="relative w-full h-32 bg-gray-900 rounded border border-gray-700 overflow-hidden flex items-center justify-center">
                    <img src={referenceImage} alt="Reference" className="h-full w-full object-contain opacity-80" />
                    <div className="absolute bottom-0 left-0 right-0 bg-black/60 px-2 py-1 flex justify-between items-center">
                        <p className="text-[10px] text-teal-200 font-mono">
                            {isProcessing ? 'Processing Queue...' : 'Image Loaded'}
                        </p>
                    </div>
                </div>
            )}
             <div className="mt-2 flex items-center">
                <input 
                    type="checkbox" 
                    id="autoKV"
                    checked={autoGenBatch}
                    onChange={e => setAutoGenBatch(e.target.checked)}
                    className="w-3 h-3 text-teal-600 bg-gray-700 border-gray-600 rounded focus:ring-teal-500 focus:ring-1"
                />
                <label htmlFor="autoKV" className="ml-2 text-[10px] text-gray-400 uppercase tracking-wide cursor-pointer select-none">
                    Smart-Generate Key Visuals (Creative Direction)
                </label>
            </div>
        </div>
        
        {/* Queue Indicator */}
        {queue.length > 0 && (
             <div className="bg-blue-900/30 border-b border-blue-800 px-4 py-2 flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></div>
                    <span className="text-xs font-mono text-blue-200 uppercase tracking-wider">
                        {currentTaskDesc}
                    </span>
                </div>
                <span className="text-[10px] text-blue-400 font-mono">
                    Queue: {queue.length}
                </span>
             </div>
        )}

        <div className="flex-1 relative">
            <textarea
                value={jsonContent}
                onChange={(e) => setJsonContent(e.target.value)}
                className="w-full h-full bg-[#0d1117] text-gray-300 font-mono text-sm p-6 resize-none focus:outline-none leading-relaxed"
                spellCheck={false}
            />
             {error && (
                <div className="absolute bottom-4 left-4 right-4 bg-red-900/90 border border-red-700 text-red-200 p-3 rounded font-mono text-sm shadow-xl backdrop-blur-sm animate-in fade-in slide-in-from-bottom-2">
                    <span className="font-bold">ERROR:</span> {error}
                </div>
            )}
        </div>
        
        {/* Status Bar */}
        <div className="h-8 bg-gray-800 border-t border-gray-700 flex items-center px-4 text-xs font-mono text-gray-500 justify-between">
           <span>Ln {jsonContent.split('\n').length}, Col 1</span>
           <span className="flex items-center gap-2">
             <span>UTF-8</span>
             <span>JSON</span>
           </span>
        </div>
      </div>

      {/* Right Panel: Preview */}
      <div className="w-1/2 flex flex-col bg-[#1a1b1e] relative overflow-hidden">
         <div className="flex-1 overflow-y-auto p-8 space-y-8 scroll-smooth">
            {/* Main Sheet */}
            {imageUrl ? (
                <div className="relative group shadow-2xl">
                    <div className="absolute -top-6 left-0 text-[10px] text-gray-500 font-mono uppercase tracking-widest">Character Sheet</div>
                    <img 
                        src={imageUrl} 
                        alt="Generated Character Sheet" 
                        className="w-full rounded-sm border-4 border-white bg-white"
                    />
                    <div className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 transition-opacity">
                         <a 
                            href={imageUrl} 
                            download={`character_sheet_${Date.now()}.png`}
                            className="bg-black/70 hover:bg-black text-white px-3 py-1 rounded text-xs font-mono"
                         >
                            DOWNLOAD
                         </a>
                    </div>
                </div>
            ) : (
                <div className="text-center text-gray-600 font-mono min-h-[50vh] flex flex-col justify-center items-center">
                    {isProcessing ? (
                        <div className="flex flex-col items-center">
                            <div className="w-12 h-12 border-4 border-teal-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                            <p className="animate-pulse">{currentTaskDesc}</p>
                            <div className="text-xs opacity-50 mt-4 text-left space-y-1">
                                {queue.map((t, i) => (
                                    <div key={t.id} className="flex items-center gap-2">
                                        <div className={`w-1.5 h-1.5 rounded-full ${i === 0 ? 'bg-teal-400' : 'bg-gray-600'}`}></div>
                                        <span>{t.type}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center opacity-50">
                            <svg className="w-16 h-16 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"></path></svg>
                            <p>No output generated</p>
                            <p className="text-xs mt-2">Upload image to start auto-queue</p>
                        </div>
                    )}
                </div>
            )}

            {/* Key Visuals Grid */}
            {(keyVisuals.length > 0 || imageUrl) && (
                <div className="mt-8">
                     <div className="flex items-center justify-between mb-4 gap-4">
                        <div className="h-px bg-gray-800 flex-1"></div>
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] text-gray-500 font-mono uppercase tracking-widest">Key Visuals</span>
                            <button 
                                onClick={handleRefreshKeyVisuals}
                                disabled={isProcessing}
                                className="text-gray-500 hover:text-teal-400 transition-colors p-1 rounded hover:bg-gray-800 group"
                                title="Regenerate Key Visuals"
                            >
                                <svg className={`w-3.5 h-3.5 ${isProcessing && queue.some(t => t.type.includes('VISUAL')) ? 'animate-spin text-teal-500' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path></svg>
                            </button>
                        </div>
                        <div className="h-px bg-gray-800 flex-1"></div>
                     </div>
                     
                     <div className="grid grid-cols-2 gap-4">
                        {keyVisuals.map((kv, i) => (
                            <div key={i} className="relative group shadow-lg aspect-video">
                                <img 
                                    src={kv} 
                                    alt={`Key Visual ${i}`} 
                                    className="w-full h-full object-cover rounded border border-gray-800"
                                />
                                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100">
                                    <a 
                                        href={kv} 
                                        download={`key_visual_${i}_${Date.now()}.png`}
                                        className="bg-white text-black px-3 py-1 rounded text-xs font-bold"
                                    >
                                        SAVE
                                    </a>
                                </div>
                            </div>
                        ))}
                        {/* Placeholder for pending visuals if processing */}
                        {isProcessing && queue.some(t => t.type === 'KEY_VISUAL' || t.type === 'PLAN_VISUALS') && (
                            <div className="aspect-video bg-gray-800/50 rounded border border-gray-700/50 flex flex-col items-center justify-center animate-pulse gap-2">
                                <div className="w-6 h-6 border-2 border-teal-500/50 border-t-teal-400 rounded-full animate-spin"></div>
                                <span className="text-[10px] text-gray-500 font-mono text-center px-4">
                                    {queue.some(t => t.type === 'PLAN_VISUALS') ? 'Dreaming...' : 'Rendering...'}
                                </span>
                            </div>
                        )}
                        {!isProcessing && keyVisuals.length === 0 && (
                            <div className="col-span-2 py-8 text-center border border-gray-800 border-dashed rounded text-gray-600 text-xs font-mono">
                                No visuals generated. Click refresh to create.
                            </div>
                        )}
                     </div>
                </div>
            )}
         </div>
      </div>

      {/* Variations Modal */}
      {showVariationsModal && (
          <div className="absolute inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-8 animate-in fade-in duration-200">
              <div className="bg-gray-900 border border-gray-600 w-full max-w-5xl h-[85vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden ring-1 ring-white/10">
                  <div className="p-6 border-b border-gray-800 flex justify-between items-center bg-gray-900/95">
                      <div>
                        <h2 className="text-2xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 to-teal-400">Select Variation</h2>
                        <p className="text-gray-400 text-sm mt-1">Choose a conceptual direction to update your character sheet.</p>
                      </div>
                      <button 
                        onClick={() => setShowVariationsModal(false)}
                        className="text-gray-500 hover:text-white transition-colors p-2 rounded-full hover:bg-gray-800"
                      >
                          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                      </button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-8 grid grid-cols-1 md:grid-cols-3 gap-8 bg-[#0d1117]">
                      {variationOptions.map((option, i) => (
                          <div key={i} className="bg-gray-800/50 border border-gray-700 rounded-xl p-6 flex flex-col hover:border-indigo-400/50 hover:bg-gray-800 hover:shadow-xl hover:shadow-indigo-500/10 transition-all duration-300 group">
                              <div className="mb-4">
                                  <div className="flex items-center gap-2 mb-2">
                                    <div className="w-2 h-2 rounded-full bg-indigo-500"></div>
                                    <h3 className="font-bold text-lg text-white tracking-tight">{option.title}</h3>
                                  </div>
                                  <p className="text-gray-400 text-sm leading-relaxed min-h-[3rem]">
                                      {option.description}
                                  </p>
                              </div>
                              
                              <div className="bg-black/40 border border-black/20 p-3 rounded-lg mb-6 text-[10px] font-mono text-teal-200/70 h-32 overflow-hidden relative font-medium">
                                  <div className="opacity-75">{JSON.stringify(option.config.character.full_body, null, 2)}</div>
                                  <div className="absolute inset-0 bg-gradient-to-t from-gray-900 via-transparent to-transparent pointer-events-none"></div>
                              </div>
                              
                              <div className="mt-auto">
                                <button 
                                    onClick={() => applyVariation(option.config)}
                                    className="w-full py-3 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 text-white rounded-lg text-xs font-bold uppercase tracking-widest shadow-lg hover:shadow-indigo-500/30 transition-all transform hover:-translate-y-0.5 active:translate-y-0 active:shadow-none flex items-center justify-center gap-2"
                                >
                                    <span>Apply Variation</span>
                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7l5 5m0 0l-5 5m5-5H6"></path></svg>
                                </button>
                              </div>
                          </div>
                      ))}
                  </div>
              </div>
          </div>
      )}
    </div>
  );
}