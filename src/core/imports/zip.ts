/**
 * Tamaño total descomprimido de un archivo .zip (una planilla de Excel es un zip), leído del directorio
 * central SIN descomprimir nada. Sirve para rechazar una "bomba de compresión": un archivo chico que al
 * abrirse ocupa gigas y tumba el servidor. Devuelve `null` si no se puede leer el directorio.
 */
export function zipUncompressedSize(buffer: Buffer): number | null {
  // Fin del directorio central: firma 0x06054b50, a lo sumo en los últimos 65.557 bytes.
  const start = Math.max(0, buffer.length - 22 - 0xffff);
  let eocd = -1;
  for (let index = buffer.length - 22; index >= start; index--) {
    if (buffer.readUInt32LE(index) === 0x06054b50) {
      eocd = index;
      break;
    }
  }
  if (eocd < 0) return null;
  const entries = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  let total = 0;
  for (let entry = 0; entry < entries; entry++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== 0x02014b50) return null;
    total += buffer.readUInt32LE(offset + 24); // tamaño sin comprimir
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return total;
}
