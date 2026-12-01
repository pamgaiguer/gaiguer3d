import { unzipSync, strFromU8 } from "fflate";
import { XMLParser, XMLValidator } from "fast-xml-parser";

export type SlicedMaterial = { id: string; type: string; color: string; grams?: number };
export type SlicedPlate = { id: string; grams?: number; hours?: number; objects?: number; materials: SlicedMaterial[] };
const MAX_FILE = 100 * 1024 * 1024;
const MAX_METADATA = 2 * 1024 * 1024;
const list = <T,>(value: unknown): T[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]).filter(item => item !== null && typeof item === "object") as T[];
const positive = (value: unknown) => {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  if (String(value).trim() === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : undefined;
};

type XmlNode = { [key: string]: unknown };
export function parseSliceInfo(xml: string): SlicedPlate[] {
  if (xml.length > MAX_METADATA || /<!DOCTYPE|<!ENTITY/i.test(xml) || XMLValidator.validate(xml) !== true) throw new Error("Metadados de impressão inválidos.");
  const parsed = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "", parseAttributeValue: false, processEntities: false }).parse(xml);
  const plates = list<XmlNode>(parsed?.config?.plate).map((plate, index) => {
    const metadata = Object.fromEntries(list<XmlNode>(plate.metadata).map(item => [String(item.key), item.value]));
    const materials = list<XmlNode>(plate.filament).filter(item => String(item.used_g).trim() !== "0" && String(item.used_g).trim() !== "0.00").map(item => ({ id: String(item.id ?? ""), type: String(item.type ?? ""), color: String(item.color ?? ""), grams: positive(item.used_g) }));
    const grams = positive(metadata.weight) ?? (materials.length && materials.every(item => item.grams !== undefined) ? materials.reduce((sum, item) => sum + item.grams!, 0) : undefined);
    const seconds = positive(metadata.prediction);
    return { id: String(metadata.index ?? index + 1), grams, hours: seconds === undefined ? undefined : seconds / 3600, objects: list<XmlNode>(plate.object).filter(item => item.skipped !== "true").length, materials };
  });
  if (!plates.length || !plates.some(plate => plate.grams !== undefined || plate.hours !== undefined)) throw new Error("Não há estimativas de impressão. Exporte um arquivo já fatiado pelo Bambu Studio.");
  return plates;
}

export function parseGcode(text: string): SlicedPlate[] {
  const duration = text.match(/total estimated time\s*:\s*([^;\r\n]+)/i)?.[1];
  let seconds = 0;
  if (duration) for (const match of duration.matchAll(/(\d+(?:\.\d+)?)\s*([dhms])/gi)) seconds += Number(match[1]) * ({ d: 86400, h: 3600, m: 60, s: 1 }[match[2].toLowerCase()] ?? 0);
  const weights = text.match(/^;\s*total filament weight\s*\[g\]\s*[:=]\s*([^\r\n]+)/im)?.[1]?.split(/[,;]/).map(value => positive(value));
  const grams = weights?.length && weights.every(value => value !== undefined) ? weights.reduce<number>((sum, value) => sum + value!, 0) : undefined;
  if (grams === undefined && seconds <= 0) throw new Error("O cabeçalho não contém estimativas compatíveis do Bambu Studio.");
  return [{ id: "1", grams, hours: seconds > 0 ? seconds / 3600 : undefined, materials: [] }];
}

export function parseBambuArchive(bytes: Uint8Array): SlicedPlate[] {
  if (bytes.length > MAX_FILE) throw new Error("Use um arquivo de até 100 MB.");
  let selected = 0;
  const files = unzipSync(bytes, { filter: entry => {
    if (entry.name !== "Metadata/slice_info.config") return false;
    selected += entry.originalSize;
    if (selected > MAX_METADATA) throw new Error("Metadados maiores que o limite permitido.");
    return true;
  } });
  const metadata = files["Metadata/slice_info.config"];
  if (!metadata) throw new Error("Este 3MF não contém dados de fatiamento. Exporte o arquivo de impressão no Bambu Studio.");
  return parseSliceInfo(strFromU8(metadata));
}

const MAX_THUMBNAIL = 300 * 1024;
const isPng = (bytes: Uint8Array) => bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

// Preview image Bambu Studio stores with the plate (512 px; 128 px fallback), as a data URL small enough for Firestore.
export function extractThumbnail(bytes: Uint8Array): string | undefined {
  const wanted = ["Metadata/plate_1.png", "Metadata/plate_1_small.png", "Metadata/thumbnail.png", "Metadata/thumbnail_small.png"];
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(bytes, { filter: entry => wanted.includes(entry.name) && entry.originalSize <= MAX_THUMBNAIL }); }
  catch { return undefined; }
  const image = wanted.map(name => files[name]).find(item => item && isPng(item));
  return image ? `data:image/png;base64,${toBase64(image)}` : undefined;
}

export async function readBambuFileDetails(file: File): Promise<{ plates: SlicedPlate[]; thumbnail?: string }> {
  if (file.size > MAX_FILE) throw new Error("Use um arquivo de até 100 MB.");
  if (!/\.3mf$/i.test(file.name)) return { plates: await readBambuFile(file) };
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { plates: parseBambuArchive(bytes), thumbnail: extractThumbnail(bytes) };
}

// File contents never leave the browser. Only the extracted numeric summary is returned.
export async function readBambuFile(file: File): Promise<SlicedPlate[]> {
  if (file.size > MAX_FILE) throw new Error("Use um arquivo de até 100 MB.");
  if (/\.3mf$/i.test(file.name)) return parseBambuArchive(new Uint8Array(await file.arrayBuffer()));
  if (/\.gcode$/i.test(file.name)) return parseGcode(await file.slice(0, 256 * 1024).text());
  throw new Error("Selecione um arquivo .3mf, .gcode.3mf ou .gcode.");
}

// Missing estimates remain missing: never silently total an incomplete set of plates.
export function combinePlates(plates: SlicedPlate[]): SlicedPlate {
  const sum = (key: "grams" | "hours" | "objects") => plates.length && plates.every(plate => plate[key] !== undefined) ? plates.reduce((total, plate) => total + plate[key]!, 0) : undefined;
  return { id: "Todas", grams: sum("grams"), hours: sum("hours"), objects: sum("objects"), materials: plates.flatMap(plate => plate.materials.map(material => ({ ...material, id: `${plate.id}/${material.id}` }))) };
}
