/** The local speech-to-text models offered: which engine reads them, the files they are made of, the languages heard. */

/** The engines (main/voice): whisper.cpp — a program per recording; TinyASR — WebAssembly in a process of its own. */
export type SpeechEngineId = 'tinyasr' | 'whisper'

/** A file of a model: its name on disk (in data/models), where it comes from, its size and SHA-256. */
export interface ModelFile {
  name: string
  url: string
  bytes: number
  sha256: string
}
export interface SpeechModel {
  id: string
  engine: SpeechEngineId
  label: string
  note: string
  files: readonly ModelFile[]
}

/** The revision the files are taken at (they must match the library in resources/tinyasr). */
const TINYASR_REV = '72d3693c9cebc8e41cdcf687e4d3c7f7dab0c92e'
const tinyAsrFile = (name: string, bytes: number, sha256: string): ModelFile => ({
  name: `tinyasr/${name}`,
  url: `https://huggingface.co/TelegramMessenger/TinyASR/resolve/${TINYASR_REV}/models/${name}`,
  bytes,
  sha256,
})
/** TinyASR's files by what they do (the engine asks for each). */
export const TINYASR_FILES = {
  asr: tinyAsrFile('en-ru-uk.tzf.gz', 33_400_935, '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53'),
  /** hears where the speech is */
  vad: tinyAsrFile('silero_vad.onnx.gz', 1_936_861, '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13'),
  /** tells the language */
  lid: tinyAsrFile('tinylid.bin.gz', 3_877_996, '40237963d6012b31ac8a62a3efe887f0a1a1a07ed6dd99bf0b3e48b739029876'),
} as const
export type TinyAsrPart = keyof typeof TINYASR_FILES

const whisper = (id: string, label: string, bytes: number, sha256: string, note: string): SpeechModel => ({
  id,
  engine: 'whisper',
  label: `Whisper ${label}`,
  note,
  files: [{ name: `ggml-${id}.bin`, url: `https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-${id}.bin`, bytes, sha256 }],
})

export const SPEECH_MODELS: readonly SpeechModel[] = [
  { id: 'tinyasr-ru-en', engine: 'tinyasr', label: 'TinyASR', note: 'русский и английский, быстро — удобна для диктовки', files: Object.values(TINYASR_FILES) },
  whisper('tiny', 'Tiny', 77_691_713, 'be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21', 'очень быстро, русский слабо'),
  whisper('base', 'Base', 147_951_465, '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe', 'быстро, русский так себе'),
  whisper('small', 'Small', 487_601_967, '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b', 'баланс скорости и качества'),
  whisper('large-v3-turbo-q5_0', 'Large v3 Turbo (q5)', 574_041_195, '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2', 'почти как Large, компактнее'),
  whisper('medium', 'Medium', 1_533_763_059, '6c14d5adee5f86394037b4e4e8b59f1673b6cee10e3cf0b11bbdbee79c156208', 'точнее, медленнее'),
  whisper('large-v3-turbo', 'Large v3 Turbo', 1_624_555_275, '1fc70f774d38eb169993ac391eea357ef47c88757ef72ee5943879b7e8e2bc69', 'лучшее качество'),
]
export const DEFAULT_SPEECH_MODEL = 'small'

const byId = new Map(SPEECH_MODELS.map((m) => [m.id, m]))
/** A model by its id (none — unknown: a setting of another version). */
export const speechModel = (id: unknown): SpeechModel | undefined => (typeof id === 'string' ? byId.get(id) : undefined)
/** The model a setting names, the default one when it is unknown. */
export const speechModelOr = (id: unknown): SpeechModel => speechModel(id) ?? byId.get(DEFAULT_SPEECH_MODEL)!
/** What a model takes to download. */
export const modelBytes = (m: SpeechModel): number => m.files.reduce((n, f) => n + f.bytes, 0)

/** The language spoken: told by the model itself, or set by the person. */
export const SPEECH_LANGUAGES = [
  { id: 'auto', label: 'Определять сам' },
  { id: 'ru', label: 'Русский' },
  { id: 'en', label: 'Английский' },
] as const
export type SpeechLanguage = (typeof SPEECH_LANGUAGES)[number]['id']
/** A language itself (not «auto»). */
export type SpokenLanguage = Exclude<SpeechLanguage, 'auto'>
export const SPOKEN_LANGUAGES = SPEECH_LANGUAGES.map((l) => l.id).filter((id): id is SpokenLanguage => id !== 'auto')
export const speechLanguageOr = (v: unknown): SpeechLanguage => SPEECH_LANGUAGES.find((l) => l.id === v)?.id ?? 'auto'
