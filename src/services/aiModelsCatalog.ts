// Puter.js AI Models Catalog
// Based on research from December 2026
// All models available through Puter.js User-Pays model

export interface AIModel {
  id: string;
  name: string;
  provider: 'openai' | 'anthropic' | 'google' | 'xai' | 'meta' | 'mistral' | 'other';
  category: 'text' | 'image' | 'speech-to-text' | 'text-to-speech' | 'vision';
  pricePer1MInput?: number; // USD
  pricePer1MOutput?: number; // USD
  description: string;
  bestFor?: string;
  isFree?: boolean; // User-Pays through Puter.js
  contextWindow?: number;
  maxOutput?: number;
  features?: string[];
}

// Text/Chat Models - OpenAI GPT-6 Family
export const OPENAI_MODELS: AIModel[] = [
  {
    id: 'gpt-6.2-astra',
    name: 'GPT-6.2 Astra',
    provider: 'openai',
    category: 'text',
    pricePer1MInput: 8.00,
    pricePer1MOutput: 40.00,
    description: 'أحدث نموذج من OpenAI، مبني للمهام المعقدة متعددة الخطوات',
    bestFor: 'البرمجة الاحترافية، البحث العلمي، المهام المعقدة',
    isFree: true,
    contextWindow: 1050000,
    maxOutput: 128000,
    features: ['reasoning', 'coding', 'vision', 'tool-use'],
  },
  {
    id: 'gpt-6.2-sol',
    name: 'GPT-6.2 Sol',
    provider: 'openai',
    category: 'text',
    pricePer1MInput: 2.00,
    pricePer1MOutput: 10.00,
    description: 'نموذج متوسط قوي للمهام العامة والبرمجة',
    bestFor: 'البرمجة، الكتابة، المهام العامة',
    isFree: true,
    contextWindow: 1050000,
    maxOutput: 128000,
    features: ['reasoning', 'coding', 'vision', 'tool-use'],
  },
  {
    id: 'gpt-6.1-terra',
    name: 'GPT-6.1 Terra',
    provider: 'openai',
    category: 'text',
    pricePer1MInput: 0.50,
    pricePer1MOutput: 2.50,
    description: 'نموذج متوازن بين الأداء والتكلفة',
    bestFor: 'المهام المتوسطة، التحليل',
    isFree: true,
    contextWindow: 1050000,
    maxOutput: 128000,
    features: ['reasoning', 'coding', 'vision'],
  },
  {
    id: 'gpt-6-luna',
    name: 'GPT-6 Luna',
    provider: 'openai',
    category: 'text',
    pricePer1MInput: 0.10,
    pricePer1MOutput: 0.50,
    description: 'أرخص نموذج من OpenAI، مثالي للمهام الكثيفة',
    bestFor: 'التلخيص، الاستخراج، الأسئلة البسيطة',
    isFree: true,
    contextWindow: 1050000,
    maxOutput: 128000,
    features: ['fast', 'economical'],
  },
];

// Text/Chat Models - Anthropic Claude
export const ANTHROPIC_MODELS: AIModel[] = [
  {
    id: 'claude-fable-5-2',
    name: 'Claude Fable 5.2',
    provider: 'anthropic',
    category: 'text',
    pricePer1MInput: 8.00,
    pricePer1MOutput: 40.00,
    description: 'أقوى نموذج من Anthropic، مبني للمهام طويلة المدى',
    bestFor: 'البرمجة المتقدم، المهام العلمية',
    isFree: true,
    contextWindow: 1000000,
    maxOutput: 128000,
    features: ['reasoning', 'coding', 'vision', 'tool-use'],
  },
  {
    id: 'claude-opus-5-5',
    name: 'Claude Opus 5.5',
    provider: 'anthropic',
    category: 'text',
    pricePer1MInput: 4.00,
    pricePer1MOutput: 20.00,
    description: 'النموذج الرائد من Anthropic للبرمجة والمهام المستقلة',
    bestFor: 'البرمجة، المهام الطويلة',
    isFree: true,
    contextWindow: 1000000,
    maxOutput: 128000,
    features: ['reasoning', 'coding', 'vision', 'tool-use'],
  },
  {
    id: 'claude-sonnet-5-5',
    name: 'Claude Sonnet 5.5',
    provider: 'anthropic',
    category: 'text',
    pricePer1MInput: 2.00,
    pricePer1MOutput: 10.00,
    description: 'نموذج متوسط قوي من Anthropic',
    bestFor: 'البرمجة، الكتابة، المهام العامة',
    isFree: true,
    contextWindow: 1000000,
    maxOutput: 128000,
    features: ['reasoning', 'coding', 'vision', 'tool-use'],
  },
  {
    id: 'claude-haiku-5-5',
    name: 'Claude Haiku 5.5',
    provider: 'anthropic',
    category: 'text',
    pricePer1MInput: 0.10,
    pricePer1MOutput: 0.50,
    description: 'أرخص وأسرع نموذج من Anthropic',
    bestFor: 'التلخيص، التصنيف، المهام السريعة',
    isFree: true,
    contextWindow: 1000000,
    maxOutput: 128000,
    features: ['fast', 'economical', 'vision'],
  },
];

// Text/Chat Models - Google Gemini
export const GOOGLE_MODELS: AIModel[] = [
  {
    id: 'gemini-4-neon',
    name: 'Gemini 4 Neon',
    provider: 'google',
    category: 'text',
    description: 'أحدث نموذج من Google Gemini',
    bestFor: 'المهام المعقدة، البرمجة',
    isFree: true,
    features: ['reasoning', 'vision', 'multimodal'],
  },
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    provider: 'google',
    category: 'text',
    description: 'نموذج Gemini 4 متقدم',
    bestFor: 'البرمجة، التحليل',
    isFree: true,
    features: ['reasoning', 'vision'],
  },
  {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    provider: 'google',
    category: 'text',
    description: 'نموذج سريع من Google',
    bestFor: 'المهام السريعة',
    isFree: true,
    features: ['fast'],
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite',
    provider: 'google',
    category: 'text',
    description: 'نموذج خفيف وسريع',
    bestFor: 'المهام البسيطة',
    isFree: true,
    features: ['fast', 'economical'],
  },
];

// Image Generation Models
export const IMAGE_MODELS: AIModel[] = [
  {
    id: 'openai/gpt-image-2.6-flare',
    name: 'GPT Image 2.6 Flare',
    provider: 'openai',
    category: 'image',
    description: 'أحدث نموذج لتوليد الصور من OpenAI',
    bestFor: 'الصور عالية الجودة',
    isFree: true,
    features: ['high-quality', 'photorealistic'],
  },
  {
    id: 'google/gemini-3-pro-image',
    name: 'Nano Banana Pro',
    provider: 'google',
    category: 'image',
    description: 'نموذج Google لتوليد الصور',
    bestFor: 'الصور الإبداعية',
    isFree: true,
    features: ['creative', 'fast'],
  },
  {
    id: 'black-forest-labs/flux-2-pro',
    name: 'FLUX.2 Pro',
    provider: 'other',
    category: 'image',
    description: 'نموذج مفتوح المصدر قوي',
    bestFor: 'الصور الفنية',
    isFree: true,
    features: ['artistic', 'high-quality'],
  },
  {
    id: 'stabilityai/stable-diffusion-xl-base-1.0',
    name: 'Stable Diffusion XL',
    provider: 'other',
    category: 'image',
    description: 'نموذج مفتوح المصدر كلاسيكي',
    bestFor: 'الصور المتنوعة',
    isFree: true,
    features: ['versatile', 'open-source'],
  },
];

// Text-to-Speech Models
export const TTS_MODELS: AIModel[] = [
  {
    id: 'eleven_multilingual_v2',
    name: 'ElevenLabs Multilingual v2',
    provider: 'other',
    category: 'text-to-speech',
    description: 'تحويل النص إلى كلام متعدد اللغات',
    bestFor: 'التعليق الصوتي، القراءة',
    isFree: true,
    features: ['multilingual', 'natural', 'arabic-support'],
  },
  {
    id: 'gemini-2.5-flash-preview-tts',
    name: 'Gemini 2.5 Flash TTS',
    provider: 'google',
    category: 'text-to-speech',
    description: 'تحويل النص إلى كلام من Google',
    bestFor: 'التعليق الصوتي',
    isFree: true,
    features: ['fast', 'natural'],
  },
  {
    id: 'gemini-3.1-flash-tts-preview',
    name: 'Gemini 3.1 Flash TTS',
    provider: 'google',
    category: 'text-to-speech',
    description: 'أحدث نموذج TTS من Google',
    bestFor: 'التعليق الصوتي المتقدم',
    isFree: true,
    features: ['natural', 'multiple-voices'],
  },
];

// Speech-to-Text Models
export const STT_MODELS: AIModel[] = [
  {
    id: 'whisper-1',
    name: 'OpenAI Whisper',
    provider: 'openai',
    category: 'speech-to-text',
    description: 'تحويل الكلام إلى نص من OpenAI',
    bestFor: 'النسخ العام',
    isFree: true,
    features: ['multilingual', 'accurate'],
  },
  {
    id: 'gpt-4o-transcribe',
    name: 'GPT-4o Transcribe',
    provider: 'openai',
    category: 'speech-to-text',
    description: 'نسخ متقدم مع دعم التحدث المتعدد',
    bestFor: 'الاجتماعات، البودكاست',
    isFree: true,
    features: ['diarization', 'high-accuracy'],
  },
];

// All models combined
export const ALL_AI_MODELS: AIModel[] = [
  ...OPENAI_MODELS,
  ...ANTHROPIC_MODELS,
  ...GOOGLE_MODELS,
  ...IMAGE_MODELS,
  ...TTS_MODELS,
  ...STT_MODELS,
];

// Recommended models for different use cases
export const RECOMMENDED_MODELS = {
  // Text models under $1 per 1M output tokens
  economicalText: ['gpt-6-luna', 'claude-haiku-5-5'],
  
  // Best overall text models
  bestText: ['gpt-6.2-astra', 'claude-fable-5-2'],
  
  // Best value text models
  bestValueText: ['gpt-6.2-sol', 'claude-sonnet-5-5'],
  
  // Image generation
  bestImage: ['openai/gpt-image-2.6-flare', 'google/gemini-3-pro-image'],
  
  // Text-to-speech
  bestTTS: ['eleven_multilingual_v2', 'gemini-3.1-flash-tts-preview'],
  
  // Speech-to-text
  bestSTT: ['gpt-4o-transcribe', 'whisper-1'],
};

// Provider information
export const PROVIDER_INFO = {
  openai: {
    name: 'OpenAI',
    description: 'صانع GPT وChatGPT',
  },
  anthropic: {
    name: 'Anthropic',
    description: 'صانع Claude AI',
  },
  google: {
    name: 'Google',
    description: 'صانع Gemini AI',
  },
  xai: {
    name: 'xAI',
    description: 'صانع Grok AI',
  },
  meta: {
    name: 'Meta',
    description: 'صانع Llama AI (مفتوح المصدر)',
  },
  mistral: {
    name: 'Mistral AI',
    description: 'شركة أوروبية للذكاء الاصطناعي',
  },
  other: {
    name: 'أخرى',
    description: 'مزودون آخرون',
  },
};
