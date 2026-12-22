export type ChecksumMode = 'crc16_xmodem' | 'sprd_checksum';

export interface ScriptConfig {
  fdl1Addr: string;
  fdl2Addr: string;
  fdl1ChunkSize: number;
  fdl2ChunkSize: number;
  baudrate: number;
  useChangeBaud: boolean;
  fdl1Checksum: ChecksumMode;
  fdl2Checksum: ChecksumMode;
  autoPowerOff: boolean;
  uiToolkit: 'customtkinter_fallback' | 'tkinter_only';
  strictSafetyBlock: boolean;
  deduplicatePartitions: boolean;
  enableNvBackup: boolean;
  handshakeTimeoutSec: number;
}

export const DEFAULT_SCRIPT_CONFIG: ScriptConfig = {
  fdl1Addr: '0x00005500',
  fdl2Addr: '0x9EFFFE00',
  fdl1ChunkSize: 528,
  fdl2ChunkSize: 8192,
  baudrate: 921600,
  useChangeBaud: false,
  fdl1Checksum: 'crc16_xmodem',
  fdl2Checksum: 'sprd_checksum',
  autoPowerOff: true,
  uiToolkit: 'customtkinter_fallback',
  strictSafetyBlock: true,
  deduplicatePartitions: true,
  enableNvBackup: true,
  handshakeTimeoutSec: 30,
};

export const PROTECTED_PARTITIONS = [
  'nv_w',
  'prodnv',
  'fixnv1',
  'fixnv2',
  'runtimenv1',
  'runtimenv2',
  'miscdata',
] as const;

export interface ParsedPartition {
  index: number;
  id: string;
  sizeRaw: string;
  sizeValue: number;
  isGrowToFill: boolean;
  isProtected: boolean;
  isZeroWarning: boolean;
  isDuplicate: boolean;
  nameTruncated: boolean;
  structBytes: Uint8Array;
}

export interface XmlParseResult {
  partitions: ParsedPartition[];
  rawCount: number;
  duplicateIds: string[];
  error: string | null;
  productName?: string;
  fdl1AddressFound?: string;
  fdl2AddressFound?: string;
  warnings: string[];
  binaryPayload: Uint8Array;
}

export interface BslCommandSpec {
  code: number;
  hex: string;
  name: string;
  phase: 'BootROM' | 'FDL1' | 'FDL2' | 'Seguridad';
  description: string;
  status: 'incluido' | 'opcional' | 'omitido' | 'bloqueado';
}

export const BSL_COMMANDS: BslCommandSpec[] = [
  {
    code: 0x00,
    hex: '0x00',
    name: 'BSL_CMD_CONNECT',
    phase: 'BootROM',
    description: 'Establece sesión tras recibir BSL_REP_VER (0x81).',
    status: 'incluido',
  },
  {
    code: 0x01,
    hex: '0x01',
    name: 'BSL_CMD_START_DATA',
    phase: 'FDL1',
    description: 'Inicia transferencia con dirección destino (uint32 BE) y tamaño total (uint32 BE).',
    status: 'incluido',
  },
  {
    code: 0x02,
    hex: '0x02',
    name: 'BSL_CMD_MIDST_DATA',
    phase: 'FDL1',
    description: 'Envía bloques secuenciales del binario FDL1 o FDL2.',
    status: 'incluido',
  },
  {
    code: 0x03,
    hex: '0x03',
    name: 'BSL_CMD_END_DATA',
    phase: 'FDL1',
    description: 'Cierra la transmisión y verifica la integridad del binario en RAM.',
    status: 'incluido',
  },
  {
    code: 0x04,
    hex: '0x04',
    name: 'BSL_CMD_EXEC_DATA',
    phase: 'FDL1',
    description: 'Salta a la dirección de entrada para ejecutar FDL1 (SRAM) o FDL2 (DRAM).',
    status: 'incluido',
  },
  {
    code: 0x09,
    hex: '0x09',
    name: 'BSL_CMD_CHANGE_BAUD',
    phase: 'FDL1',
    description: 'Cambia velocidad del enlace serial (ej. 921600 bps) después de iniciar FDL1.',
    status: 'opcional',
  },
  {
    code: 0x0a,
    hex: '0x0A',
    name: 'BSL_CMD_ERASE_FLASH',
    phase: 'Seguridad',
    description: 'Comando destructivo de borrado. Bloqueado explícitamente para proteger IMEI/NV.',
    status: 'bloqueado',
  },
  {
    code: 0x0b,
    hex: '0x0B',
    name: 'BSL_CMD_REPARTITION',
    phase: 'FDL2',
    description: 'Envía la tabla binaria de particiones (entradas de 76 bytes: UTF-16LE + uint32 LE).',
    status: 'incluido',
  },
  {
    code: 0x96,
    hex: '0x96',
    name: 'Send96PacConf',
    phase: 'FDL2',
    description: 'Omitido deliberadamente: genera error de incompatibilidad en FDL2 firmado de Motorola.',
    status: 'omitido',
  },
  {
    code: 0x07,
    hex: '0x07',
    name: 'BSL_CMD_POWER_OFF',
    phase: 'FDL2',
    description: 'Apagado seguro tras ACK de repartición para conectar el equipo a Motorola RSA.',
    status: 'incluido',
  },
];

export const REFERENCE_MOTO_G20_XML = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Perfil real Moto G20 XT2128-1 (p352 · Android 11) suministrado del .pac oficial.
     Nota: incluye el duplicado original de teecfg_a / teecfg_b para que el inspector lo detecte. -->
<BMAConfig>
  <ProductList>
    <Product name="p352">
      <SchemeName>p352</SchemeName>
      <FlashTypeID>1</FlashTypeID>
      <Partitions>
        <Partition id="prodnv" size="10"/>
        <Partition id="miscdata" size="1"/>
        <Partition id="misc" size="1"/>
        <Partition id="trustos_a" size="6"/>
        <Partition id="trustos_b" size="6"/>
        <Partition id="sml_a" size="1"/>
        <Partition id="sml_b" size="1"/>
        <Partition id="teecfg_a" size="1"/>
        <Partition id="teecfg_b" size="1"/>
        <Partition id="uboot_a" size="1"/>
        <Partition id="uboot_b" size="1"/>
        <Partition id="uboot_log" size="4"/>
        <Partition id="logo" size="8"/>
        <Partition id="fbootlogo" size="8"/>
        <Partition id="misc2" size="2"/>
        <Partition id="l_fixnv1_a" size="2"/>
        <Partition id="l_fixnv2_a" size="2"/>
        <Partition id="l_fixnv1_b" size="2"/>
        <Partition id="l_fixnv2_b" size="2"/>
        <Partition id="l_runtimenv1" size="2"/>
        <Partition id="l_runtimenv2" size="2"/>
        <Partition id="gnssmodem_a" size="1"/>
        <Partition id="gnssmodem_b" size="1"/>
        <Partition id="wcnmodem_a" size="10"/>
        <Partition id="wcnmodem_b" size="10"/>
        <Partition id="persist" size="2"/>
        <Partition id="l_modem_a" size="25"/>
        <Partition id="l_modem_b" size="25"/>
        <Partition id="l_deltanv_a" size="1"/>
        <Partition id="l_deltanv_b" size="1"/>
        <Partition id="l_gdsp_a" size="10"/>
        <Partition id="l_gdsp_b" size="10"/>
        <Partition id="l_ldsp_a" size="20"/>
        <Partition id="l_ldsp_b" size="20"/>
        <Partition id="l_agdsp_a" size="6"/>
        <Partition id="l_agdsp_b" size="6"/>
        <Partition id="l_cdsp_a" size="1"/>
        <Partition id="l_cdsp_b" size="1"/>
        <Partition id="pm_sys_a" size="1"/>
        <Partition id="pm_sys_b" size="1"/>
        <Partition id="teecfg_a" size="1"/>
        <Partition id="teecfg_b" size="1"/>
        <Partition id="boot_a" size="64"/>
        <Partition id="boot_b" size="64"/>
        <Partition id="vendor_boot_a" size="100"/>
        <Partition id="vendor_boot_b" size="100"/>
        <Partition id="dtb_a" size="8"/>
        <Partition id="dtb_b" size="8"/>
        <Partition id="dtbo_a" size="8"/>
        <Partition id="dtbo_b" size="8"/>
        <Partition id="super" size="5200"/>
        <Partition id="elabel" size="32"/>
        <Partition id="journey_data" size="32"/>
        <Partition id="journey_persist" size="32"/>
        <Partition id="cache" size="100"/>
        <Partition id="socko_a" size="75"/>
        <Partition id="socko_b" size="75"/>
        <Partition id="odmko_a" size="25"/>
        <Partition id="odmko_b" size="25"/>
        <Partition id="vbmeta_a" size="1"/>
        <Partition id="vbmeta_b" size="1"/>
        <Partition id="metadata" size="16"/>
        <Partition id="sysdumpdb" size="10"/>
        <Partition id="vbmeta_system_a" size="1"/>
        <Partition id="vbmeta_system_b" size="1"/>
        <Partition id="vbmeta_vendor_a" size="1"/>
        <Partition id="vbmeta_vendor_b" size="1"/>
        <Partition id="vbmeta_system_ext_a" size="1"/>
        <Partition id="vbmeta_system_ext_b" size="1"/>
        <Partition id="vbmeta_product_a" size="1"/>
        <Partition id="vbmeta_product_b" size="1"/>
        <Partition id="userdata" size="0xFFFFFFFF"/>
      </Partitions>
    </Product>
  </ProductList>
  <SchemeList>
    <Scheme name="p352">
      <File>
        <ID>FDL</ID>
        <IDAlias>FDL1</IDAlias>
        <Type>FDL</Type>
        <Block>
          <Base>0x00005500</Base>
          <Size>0x0</Size>
        </Block>
        <Flag>1</Flag>
      </File>
      <File>
        <ID>FDL2</ID>
        <IDAlias>FDL2</IDAlias>
        <Type>NAND_FDL</Type>
        <Block>
          <Base>0x9EFFFE00</Base>
          <Size>0x0</Size>
        </Block>
        <Flag>1</Flag>
      </File>
    </Scheme>
  </SchemeList>
</BMAConfig>`;

/** CRC-16/XMODEM (poly 0x1021, init 0x0000) used by Unisoc BootROM & FDL1. */
export function crc16Xmodem(data: Uint8Array): number {
  let crc = 0x0000;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i] << 8;
    for (let bit = 0; bit < 8; bit++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc;
}

/** Spreadtrum 16-bit additive one's-complement checksum used by FDL2 (spd_dump). */
export function sprdChecksum(data: Uint8Array): number {
  let chk = 0;
  let i = 0;
  while (i + 1 < data.length) {
    chk += (data[i + 1] << 8) | data[i];
    i += 2;
  }
  if (i < data.length) {
    chk += data[i];
  }
  chk = (chk >> 16) + (chk & 0xffff);
  chk += chk >> 16;
  chk = ~chk & 0xffff;
  // Byte-swap to match wire big-endian pack in HDLC frame
  return (((chk >> 8) & 0xff) | ((chk & 0xff) << 8)) & 0xffff;
}

export function computeChecksum(data: Uint8Array, mode: ChecksumMode): number {
  return mode === 'crc16_xmodem' ? crc16Xmodem(data) : sprdChecksum(data);
}

/** HDLC byte stuffing: 0x7E -> 0x7D 0x5E, 0x7D -> 0x7D 0x5D. */
export function hdlcEscape(data: Uint8Array): { bytes: Uint8Array; escapeCount: number } {
  const out: number[] = [];
  let escapeCount = 0;
  for (let i = 0; i < data.length; i++) {
    const b = data[i];
    if (b === 0x7e || b === 0x7d) {
      out.push(0x7d, b ^ 0x20);
      escapeCount++;
    } else {
      out.push(b);
    }
  }
  return { bytes: new Uint8Array(out), escapeCount };
}

export interface BuiltHdlcFrame {
  rawHeaderAndBody: Uint8Array;
  checksumValue: number;
  checksumBytes: Uint8Array;
  unescapedPacket: Uint8Array;
  escapedBody: Uint8Array;
  escapeCount: number;
  wireFrame: Uint8Array;
}

export function buildHdlcFrame(
  cmdType: number,
  payload: Uint8Array,
  checksumMode: ChecksumMode,
): BuiltHdlcFrame {
  const rawHeaderAndBody = new Uint8Array(4 + payload.length);
  rawHeaderAndBody[0] = (cmdType >> 8) & 0xff;
  rawHeaderAndBody[1] = cmdType & 0xff;
  rawHeaderAndBody[2] = (payload.length >> 8) & 0xff;
  rawHeaderAndBody[3] = payload.length & 0xff;
  rawHeaderAndBody.set(payload, 4);

  const checksumValue = computeChecksum(rawHeaderAndBody, checksumMode);
  const checksumBytes = new Uint8Array([(checksumValue >> 8) & 0xff, checksumValue & 0xff]);

  const unescapedPacket = new Uint8Array(rawHeaderAndBody.length + 2);
  unescapedPacket.set(rawHeaderAndBody, 0);
  unescapedPacket.set(checksumBytes, rawHeaderAndBody.length);

  const { bytes: escapedBody, escapeCount } = hdlcEscape(unescapedPacket);
  const wireFrame = new Uint8Array(escapedBody.length + 2);
  wireFrame[0] = 0x7e;
  wireFrame.set(escapedBody, 1);
  wireFrame[wireFrame.length - 1] = 0x7e;

  return {
    rawHeaderAndBody,
    checksumValue,
    checksumBytes,
    unescapedPacket,
    escapedBody,
    escapeCount,
    wireFrame,
  };
}

export function isProtectedPartitionName(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return PROTECTED_PARTITIONS.some(
    (p) => lower === p || lower.includes('fixnv') || lower.includes('runtimenv') || lower === 'l_deltanv_a' || lower === 'l_deltanv_b',
  );
}

export function isExactProtectedPartition(name: string): boolean {
  const lower = name.trim().toLowerCase();
  return PROTECTED_PARTITIONS.some((p) => lower === p || lower.endsWith(`_${p}`) || lower.includes('fixnv') || lower.includes('runtimenv'));
}

export function encodePartitionEntry(id: string, sizeValue: number): {
  bytes: Uint8Array;
  truncated: boolean;
} {
  const buf = new Uint8Array(76);
  // UTF-16LE max 35 chars so at least 2 null terminator bytes remain in 72-byte slot
  const maxChars = 35;
  const truncated = id.length > maxChars;
  const safeId = truncated ? id.slice(0, maxChars) : id;

  for (let i = 0; i < safeId.length; i++) {
    const codeUnit = safeId.charCodeAt(i);
    buf[i * 2] = codeUnit & 0xff;
    buf[i * 2 + 1] = (codeUnit >> 8) & 0xff;
  }

  // uint32 little-endian size at offset 72
  const view = new DataView(buf.buffer);
  view.setUint32(72, sizeValue >>> 0, true);

  return { bytes: buf, truncated };
}

export function parsePacXml(
  xmlText: string,
  options?: { deduplicate?: boolean },
): XmlParseResult {
  const deduplicate = options?.deduplicate ?? true;
  const empty: XmlParseResult = {
    partitions: [],
    rawCount: 0,
    duplicateIds: [],
    error: null,
    warnings: [],
    binaryPayload: new Uint8Array(0),
  };

  if (!xmlText.trim()) {
    return { ...empty, error: 'El contenido XML está vacío.' };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    return {
      ...empty,
      error: `Error de sintaxis XML: ${parserError.textContent?.trim().slice(0, 180) ?? 'Documento inválido'}`,
    };
  }

  const productNode = doc.getElementsByTagName('Product')[0];
  const productName = productNode?.getAttribute('name')?.trim() || undefined;

  // Detect optional FDL1/FDL2 base addresses if present in <File> entries
  let fdl1AddressFound: string | undefined;
  let fdl2AddressFound: string | undefined;
  const fileNodes = Array.from(doc.getElementsByTagName('File'));
  for (const fNode of fileNodes) {
    const idText = (
      fNode.getElementsByTagName('ID')[0]?.textContent ||
      fNode.getElementsByTagName('IDAlias')[0]?.textContent ||
      ''
    )
      .trim()
      .toUpperCase();
    const baseText = fNode.getElementsByTagName('Base')[0]?.textContent?.trim();
    if (!baseText) continue;
    if ((idText === 'FDL' || idText === 'FDL1') && !fdl1AddressFound) {
      fdl1AddressFound = baseText;
    } else if (idText === 'FDL2' && !fdl2AddressFound) {
      fdl2AddressFound = baseText;
    }
  }

  const partitionNodes = Array.from(doc.getElementsByTagName('Partition'));
  if (partitionNodes.length === 0) {
    return {
      ...empty,
      productName,
      fdl1AddressFound,
      fdl2AddressFound,
      error: 'No se encontraron etiquetas <Partition id="..." size="..."/> en el XML.',
    };
  }

  const warnings: string[] = [];
  const partitions: ParsedPartition[] = [];
  const chunks: Uint8Array[] = [];
  const seenIds = new Set<string>();
  const duplicateIds: string[] = [];

  partitionNodes.forEach((node, idx) => {
    const id = (node.getAttribute('id') ?? '').trim();
    const sizeRaw = (node.getAttribute('size') ?? '').trim();
    if (!id) {
      warnings.push(`Fila ${idx + 1}: etiqueta <Partition> sin atributo "id" omitida.`);
      return;
    }

    const parsedSize = parseNumericValue(sizeRaw);
    if (Number.isNaN(parsedSize) || parsedSize < 0 || parsedSize > 0xffffffff) {
      warnings.push(`Partición "${id}": tamaño inválido ("${sizeRaw}").`);
      return;
    }

    const lowerId = id.toLowerCase();
    const isDuplicate = seenIds.has(lowerId);
    if (isDuplicate) {
      if (!duplicateIds.includes(id)) duplicateIds.push(id);
      if (deduplicate) {
        return;
      }
    } else {
      seenIds.add(lowerId);
    }

    const isGrowToFill = parsedSize === 0xffffffff;
    const isProtected = isExactProtectedPartition(id);
    const isZeroWarning = parsedSize === 0;
    const { bytes, truncated } = encodePartitionEntry(id, parsedSize);

    if (truncated) {
      warnings.push(`Partición "${id}": el nombre supera 35 caracteres y será truncado para caber en 72 bytes UTF-16LE.`);
    }
    if (isProtected && isZeroWarning) {
      warnings.push(`ALERTA CRÍTICA: la partición protegida "${id}" tiene tamaño 0.`);
    }

    partitions.push({
      index: partitions.length + 1,
      id,
      sizeRaw: sizeRaw || String(parsedSize),
      sizeValue: parsedSize,
      isGrowToFill,
      isProtected,
      isZeroWarning,
      isDuplicate,
      nameTruncated: truncated,
      structBytes: bytes,
    });
    chunks.push(bytes);
  });

  if (duplicateIds.length > 0) {
    warnings.unshift(
      deduplicate
        ? `Duplicados detectados y filtrados automáticamente (${duplicateIds.join(', ')}): se conservó la primera aparición para evitar errores en GPT/FDL2.`
        : `ATENCIÓN: hay particiones duplicadas en el XML (${duplicateIds.join(', ')}). Activa "Deduplicar" antes de enviar 0x0B.`,
    );
  }

  // Safety check for critical partition presence
  const idsLower = partitions.map((p) => p.id.toLowerCase());
  const missingCritical: string[] = [];
  if (!idsLower.some((id) => id === 'prodnv')) missingCritical.push('prodnv');
  if (!idsLower.some((id) => id === 'miscdata')) missingCritical.push('miscdata');
  if (!idsLower.some((id) => id.includes('fixnv1'))) missingCritical.push('fixnv1 / l_fixnv1');
  if (!idsLower.some((id) => id.includes('runtimenv1'))) missingCritical.push('runtimenv1 / l_runtimenv1');

  if (missingCritical.length > 0) {
    warnings.push(
      `Verificación de IMEI/NV: no se detectaron en este XML las particiones críticas: ${missingCritical.join(', ')}. Confirma que el XML sea completo antes de reparticionar.`,
    );
  }

  const totalLength = chunks.reduce((acc, c) => acc + c.length, 0);
  const binaryPayload = new Uint8Array(totalLength);
  let offset = 0;
  for (const c of chunks) {
    binaryPayload.set(c, offset);
    offset += c.length;
  }

  return {
    partitions,
    rawCount: partitionNodes.length,
    duplicateIds,
    error: null,
    productName,
    fdl1AddressFound,
    fdl2AddressFound,
    warnings,
    binaryPayload,
  };
}

export function parseNumericValue(raw: string): number {
  const s = raw.trim();
  if (!s) return Number.NaN;
  if (/^0x[0-9a-f]+$/i.test(s)) {
    return parseInt(s, 16);
  }
  if (/^\d+$/.test(s)) {
    return parseInt(s, 10);
  }
  return Number.NaN;
}

export function bytesToHex(bytes: Uint8Array, sep = ' '): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join(sep);
}

export function formatHexDump(bytes: Uint8Array, maxBytes = 608): string {
  const slice = bytes.slice(0, maxBytes);
  const lines: string[] = [];
  for (let offset = 0; offset < slice.length; offset += 16) {
    const row = slice.slice(offset, offset + 16);
    const addr = offset.toString(16).toUpperCase().padStart(4, '0');
    const hexPart = Array.from(row)
      .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
      .join(' ')
      .padEnd(16 * 3 - 1, ' ');
    const asciiPart = Array.from(row)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    lines.push(`${addr}  ${hexPart}  |${asciiPart}|`);
  }
  if (bytes.length > maxBytes) {
    lines.push(`... (${bytes.length - maxBytes} bytes adicionales omitidos en vista previa)`);
  }
  return lines.join('\n');
}

export function parseHexInput(hexStr: string): Uint8Array {
  const cleaned = hexStr.replace(/[^0-9a-fA-F]/g, '');
  if (!cleaned.length) return new Uint8Array(0);
  const padded = cleaned.length % 2 === 1 ? `0${cleaned}` : cleaned;
  const out = new Uint8Array(padded.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(padded.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}
