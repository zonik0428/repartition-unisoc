import type { ScriptConfig } from './unisocProtocol';

export const SCRIPT_FILENAME = 'moto_g20_tool.py';
export const BUILD_BAT_FILENAME = 'crear_exe_windows.bat';

export function generateBuildExeBat(config: ScriptConfig): string {
  const needsCtk = config.uiToolkit === 'customtkinter_fallback';
  const deps = needsCtk ? 'pyserial customtkinter pyinstaller' : 'pyserial pyinstaller';
  const collectFlag = needsCtk ? '--collect-all customtkinter ' : '';

  return `@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul
title Compilar MotoG20_Unisoc_Tool.exe
echo ================================================================
echo   Generador de Ejecutable para Windows — Moto G20 (Unisoc T700)
echo ================================================================
echo.
python --version >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Python no esta instalado o no esta en el PATH.
  echo Instala Python 3.10+ desde python.org marcando "Add Python to PATH".
  pause
  exit /b 1
)
echo [1/2] Instalando dependencias: ${deps}
pip install --upgrade ${deps}
if errorlevel 1 (
  echo [ERROR] Fallo la instalacion de paquetes con pip.
  pause
  exit /b 1
)
echo.
set "EXTRA_DATA="
if exist "fdl1-sign.bin" (
  echo [OK] Detectado fdl1-sign.bin — se incluira dentro del .exe
  set EXTRA_DATA=!EXTRA_DATA! --add-data "fdl1-sign.bin;."
)
if exist "fdl2-sign.bin" (
  echo [OK] Detectado fdl2-sign.bin — se incluira dentro del .exe
  set EXTRA_DATA=!EXTRA_DATA! --add-data "fdl2-sign.bin;."
)
echo [2/2] Compilando ${SCRIPT_FILENAME} a ejecutable (.exe)...
pyinstaller --onefile --windowed --clean --name "MotoG20_Unisoc_Tool" ${collectFlag}%EXTRA_DATA% ${SCRIPT_FILENAME}
if errorlevel 1 (
  echo [ERROR] PyInstaller encontro un problema durante la compilacion.
  pause
  exit /b 1
)
echo.
echo ================================================================
echo   LISTO! Ejecutable creado en:
echo   dist\\MotoG20_Unisoc_Tool.exe
echo ================================================================
pause
`;
}

export function generatePythonScript(config: ScriptConfig): string {
  const useCustomTk = config.uiToolkit === 'customtkinter_fallback';
  const fdl1ChkName = config.fdl1Checksum;
  const fdl2ChkName = config.fdl2Checksum;
  const changeBaudFlag = config.useChangeBaud ? 'True' : 'False';
  const autoPowerOffFlag = config.autoPowerOff ? 'True' : 'False';
  const strictSafetyFlag = config.strictSafetyBlock ? 'True' : 'False';
  const dedupFlag = config.deduplicatePartitions ? 'True' : 'False';
  const nvBackupFlag = config.enableNvBackup ? 'True' : 'False';

  return `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Moto G20 XT2128-1 (p352 / Unisoc T700) — Herramienta de Repartición y Flasheo
==============================================================================
Interfaz simplificada pensada para compilarse a .exe en Windows con PyInstaller:
  - Pestaña 1: Repartición (1 clic: importar .pac/carpeta -> Reparticionar)
  - Pestaña 2: Flasheo     (selección de particiones desde .pac/carpeta)
  - Pestaña 3: Ajustes avanzados (FDL1/FDL2 manual, direcciones, checksums, XML)

Seguridad crítica:
  - Omite Send96PacConf (0x96), incompatible con FDL2 firmado de Motorola.
  - Bloquea BSL_CMD_ERASE_FLASH (0x0A) para proteger IMEI y calibración RF.
  - Respaldo automático opcional de NV/IMEI (prodnv, miscdata, fixnv, runtimenv).
  - Deduplicación automática de teecfg_a / teecfg_b presente en el XML p352.

Direcciones por defecto verificadas (Moto G20 XT2128-1 Android 11 / p352):
  - FDL1 (SRAM): 0x00005500
  - FDL2 (DRAM): 0x9EFFFE00

Dependencias:
  pip install pyserial${useCustomTk ? ' customtkinter' : ''}
"""

from __future__ import annotations

import datetime
import os
import queue
import struct
import sys
import threading
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from typing import Callable, Dict, List, Optional, Tuple

import serial
import serial.tools.list_ports

import tkinter as tk
from tkinter import filedialog, messagebox, scrolledtext, ttk

${
  useCustomTk
    ? `try:
    import customtkinter as ctk  # type: ignore
    HAS_CTK = True
except ImportError:
    ctk = None
    HAS_CTK = False`
    : `ctk = None
HAS_CTK = False`
}

# =============================================================================
# CONSTANTES DE HARDWARE Y PROTOCOLO UNISOC (HDLC / BSL)
# =============================================================================

SPRD_VID = 0x1782
SPRD_PID = 0x4D00

DEFAULT_FDL1_ADDR = "${config.fdl1Addr}"
DEFAULT_FDL2_ADDR = "${config.fdl2Addr}"
DEFAULT_FDL1_CHUNK = ${config.fdl1ChunkSize}
# Al subir FDL2 quien recibe es FDL1 (buffer RX pequeño: 528 B / 0x210); 8192 B es solo para particiones en FDL2.
DEFAULT_FDL2_UPLOAD_CHUNK = min(DEFAULT_FDL1_CHUNK, 528)
DEFAULT_FDL2_CHUNK = ${config.fdl2ChunkSize}
DEFAULT_BAUDRATE = ${config.baudrate}
DEFAULT_USE_CHANGE_BAUD = ${changeBaudFlag}
DEFAULT_FDL1_CHECKSUM = "${fdl1ChkName}"
DEFAULT_FDL2_CHECKSUM = "${fdl2ChkName}"
DEFAULT_AUTO_POWER_OFF = ${autoPowerOffFlag}
DEFAULT_HANDSHAKE_TIMEOUT = ${config.handshakeTimeoutSec}
STRICT_SAFETY_BLOCK = ${strictSafetyFlag}
DEFAULT_DEDUPLICATE = ${dedupFlag}
DEFAULT_ENABLE_NV_BACKUP = ${nvBackupFlag}

PAC_HEADER_SIZE = 2124
PAC_FILE_ENTRY_SIZE = 2580
PAC_MAGIC = 0xFFFAFFFA

HDLC_FLAG = 0x7E
HDLC_ESC = 0x7D
HDLC_ESC_MASK = 0x20

BSL_CMD_CONNECT = 0x00
BSL_CMD_START_DATA = 0x01
BSL_CMD_MIDST_DATA = 0x02
BSL_CMD_END_DATA = 0x03
BSL_CMD_EXEC_DATA = 0x04
BSL_CMD_POWER_OFF = 0x07
BSL_CMD_CHANGE_BAUD = 0x09
BSL_CMD_ERASE_FLASH = 0x0A   # BLOQUEADO POR SEGURIDAD
BSL_CMD_REPARTITION = 0x0B

BSL_CMD_READ_FLASH_INFO = 0x0D
BSL_CMD_READ_START = 0x10
BSL_CMD_READ_MIDST = 0x11
BSL_CMD_READ_END = 0x12
BSL_CMD_KEEP_CHARGE = 0x13
BSL_CMD_DISABLE_TRANSCODE = 0x21
BSL_CMD_WRITE_RAW_DATA_ENABLE = 0x28
BSL_CMD_READ_PARTITION = 0x2D

OMITTED_CMD_SEND96_PAC_CONF = 0x96

BSL_REP_ACK = 0x80
BSL_REP_VER = 0x81
BSL_REP_READ_FLASH = 0x93

BSL_RESPONSE_NAMES = {
    0x80: "BSL_REP_ACK",
    0x81: "BSL_REP_VER",
    0x82: "BSL_REP_INVALID_CMD",
    0x83: "BSL_REP_UNKNOW_CMD",
    0x84: "BSL_REP_OPERATION_FAILED",
    0x85: "BSL_REP_NOT_SUPPORT_BAUDRATE",
    0x86: "BSL_REP_DOWN_NOT_START",
    0x87: "BSL_REP_DOWN_MULTI_START",
    0x88: "BSL_REP_DOWN_EARLY_END",
    0x89: "BSL_REP_DOWN_DEST_ERROR",
    0x8A: "BSL_REP_DOWN_SIZE_ERROR",
    0x8B: "BSL_REP_VERIFY_ERROR",
    0x8C: "BSL_REP_NOT_VERIFY",
    0x8D: "BSL_PHONE_NOT_ENOUGH_MEMORY",
    0x8E: "BSL_PHONE_WAIT_INPUT_TIMEOUT",
    0x93: "BSL_REP_READ_FLASH",
    0x96: "BSL_REP_INCOMPATIBLE_PARTITION",
    0xA0: "BSL_ERROR_CHECKSUM",
    0xA1: "BSL_CHECKSUM_DIFF",
    0xA2: "BSL_WRITE_ERROR",
    0xAA: "BSL_REP_SEC_VERIFY_ERROR",
    0xFE: "BSL_REP_UNSUPPORTED_COMMAND",
}

PROTECTED_PARTITIONS = {
    "nv_w",
    "prodnv",
    "fixnv1",
    "fixnv2",
    "runtimenv1",
    "runtimenv2",
    "miscdata",
}

NV_BACKUP_TARGETS = [
    ("prodnv", 10),
    ("miscdata", 1),
    ("l_fixnv1_a", 2),
    ("l_fixnv2_a", 2),
    ("l_fixnv1_b", 2),
    ("l_fixnv2_b", 2),
    ("l_runtimenv1", 2),
    ("l_runtimenv2", 2),
]

# Tabla oficial Moto G20 XT2128-1 (p352 · Android 11) ya deduplicada (70 particiones únicas).
# Permite reparticionar SIN necesidad de cargar el archivo .pac completo.
DEFAULT_P352_PARTITIONS: List[Tuple[str, str]] = [
    ("prodnv", "10"),
    ("miscdata", "1"),
    ("misc", "1"),
    ("trustos_a", "6"),
    ("trustos_b", "6"),
    ("sml_a", "1"),
    ("sml_b", "1"),
    ("teecfg_a", "1"),
    ("teecfg_b", "1"),
    ("uboot_a", "1"),
    ("uboot_b", "1"),
    ("uboot_log", "4"),
    ("logo", "8"),
    ("fbootlogo", "8"),
    ("misc2", "2"),
    ("l_fixnv1_a", "2"),
    ("l_fixnv2_a", "2"),
    ("l_fixnv1_b", "2"),
    ("l_fixnv2_b", "2"),
    ("l_runtimenv1", "2"),
    ("l_runtimenv2", "2"),
    ("gnssmodem_a", "1"),
    ("gnssmodem_b", "1"),
    ("wcnmodem_a", "10"),
    ("wcnmodem_b", "10"),
    ("persist", "2"),
    ("l_modem_a", "25"),
    ("l_modem_b", "25"),
    ("l_deltanv_a", "1"),
    ("l_deltanv_b", "1"),
    ("l_gdsp_a", "10"),
    ("l_gdsp_b", "10"),
    ("l_ldsp_a", "20"),
    ("l_ldsp_b", "20"),
    ("l_agdsp_a", "6"),
    ("l_agdsp_b", "6"),
    ("l_cdsp_a", "1"),
    ("l_cdsp_b", "1"),
    ("pm_sys_a", "1"),
    ("pm_sys_b", "1"),
    ("boot_a", "64"),
    ("boot_b", "64"),
    ("vendor_boot_a", "100"),
    ("vendor_boot_b", "100"),
    ("dtb_a", "8"),
    ("dtb_b", "8"),
    ("dtbo_a", "8"),
    ("dtbo_b", "8"),
    ("super", "5200"),
    ("elabel", "32"),
    ("journey_data", "32"),
    ("journey_persist", "32"),
    ("cache", "100"),
    ("socko_a", "75"),
    ("socko_b", "75"),
    ("odmko_a", "25"),
    ("odmko_b", "25"),
    ("vbmeta_a", "1"),
    ("vbmeta_b", "1"),
    ("metadata", "16"),
    ("sysdumpdb", "10"),
    ("vbmeta_system_a", "1"),
    ("vbmeta_system_b", "1"),
    ("vbmeta_vendor_a", "1"),
    ("vbmeta_vendor_b", "1"),
    ("vbmeta_system_ext_a", "1"),
    ("vbmeta_system_ext_b", "1"),
    ("vbmeta_product_a", "1"),
    ("vbmeta_product_b", "1"),
    ("userdata", "0xFFFFFFFF"),
]


class ProtocolError(RuntimeError):
    pass


class SafetyViolationError(RuntimeError):
    pass


class CancelledError(RuntimeError):
    pass


@dataclass
class PartitionEntry:
    name: str
    size_raw: str
    size_value: int
    is_protected: bool
    is_grow_to_fill: bool
    is_duplicate: bool = False


@dataclass
class FlashItem:
    file_id: str
    partition: str
    file_path: str
    size_bytes: int
    is_protected: bool
    selected: bool = True


@dataclass
class XmlImportMetadata:
    product_name: Optional[str]
    fdl1_addr: Optional[str]
    fdl2_addr: Optional[str]
    entries: List[PartitionEntry]
    raw_count: int
    duplicate_ids: List[str]
    warnings: List[str]
    file_to_partition: Dict[str, str]


# =============================================================================
# CHECKSUMS Y HDLC
# =============================================================================

def crc16_xmodem(data: bytes) -> int:
    crc = 0x0000
    for byte in data:
        crc ^= byte << 8
        for _ in range(8):
            crc = ((crc << 1) ^ 0x1021) & 0xFFFF if (crc & 0x8000) else (crc << 1) & 0xFFFF
    return crc


def sprd_checksum(data: bytes) -> int:
    chk = 0
    length = len(data)
    i = 0
    while i + 1 < length:
        chk += (data[i + 1] << 8) | data[i]
        i += 2
    if i < length:
        chk += data[i]
    chk = (chk >> 16) + (chk & 0xFFFF)
    chk += chk >> 16
    chk = (~chk) & 0xFFFF
    return ((chk >> 8) | ((chk & 0xFF) << 8)) & 0xFFFF


def compute_checksum(data: bytes, mode: str) -> int:
    if mode == "crc16_xmodem":
        return crc16_xmodem(data)
    if mode == "sprd_checksum":
        return sprd_checksum(data)
    raise ValueError(f"Modo de checksum desconocido: {mode}")


def hdlc_escape(payload: bytes) -> bytes:
    out = bytearray()
    for b in payload:
        if b in (HDLC_FLAG, HDLC_ESC):
            out.append(HDLC_ESC)
            out.append(b ^ HDLC_ESC_MASK)
        else:
            out.append(b)
    return bytes(out)


def hdlc_unescape(payload: bytes) -> bytes:
    out = bytearray()
    escaped = False
    for b in payload:
        if escaped:
            out.append(b ^ HDLC_ESC_MASK)
            escaped = False
        elif b == HDLC_ESC:
            escaped = True
        else:
            out.append(b)
    if escaped:
        raise ProtocolError("Trama HDLC truncada tras 0x7D.")
    return bytes(out)


def build_hdlc_frame(cmd: int, data: bytes, checksum_mode: str, transcode: bool = True) -> bytes:
    if cmd == BSL_CMD_ERASE_FLASH:
        raise SafetyViolationError("BLOQUEO DE SEGURIDAD: BSL_CMD_ERASE_FLASH (0x0A) prohibido.")
    if cmd == OMITTED_CMD_SEND96_PAC_CONF:
        raise SafetyViolationError("Send96PacConf (0x96) está omitido para FDL2 de Motorola.")
    body = struct.pack(">HH", cmd, len(data)) + data
    chk = compute_checksum(body, checksum_mode)
    inner = body + struct.pack(">H", chk)
    if transcode:
        return bytes([HDLC_FLAG]) + hdlc_escape(inner) + bytes([HDLC_FLAG])
    return bytes([HDLC_FLAG]) + inner + bytes([HDLC_FLAG])


def parse_newt_da_info(payload: bytes) -> str:
    """Decodifica el bloque TLV 'newt'/'twen' (0x7477656E) devuelto por FDL2 en 0x96."""
    if len(payload) < 8 or payload[:4] not in (b"newt", b"twen"):
        return ""
    pos = 4
    items: List[str] = []
    while pos + 4 <= len(payload):
        tag, length = struct.unpack_from("<HH", payload, pos)
        pos += 4
        if pos + length > len(payload):
            break
        val_bytes = payload[pos:pos + length]
        pos += length
        if length == 1:
            items.append(f"tag{tag}={val_bytes[0]}")
        elif length == 4:
            items.append(f"tag{tag}=0x{struct.unpack('<I', val_bytes)[0]:X}")
        elif length == 8:
            items.append(f"tag{tag}=0x{struct.unpack('<Q', val_bytes)[0]:X}")
        else:
            items.append(f"tag{tag}={val_bytes.hex().upper()}")
    return "Da_Info(" + ", ".join(items) + ")" if items else ""


# =============================================================================
# EXTRACTOR .PAC / CARPETA Y PARSER XML
# =============================================================================

def _decode_utf16_cstr(raw: bytes) -> str:
    return raw.decode("utf-16le", errors="ignore").split("\\x00", 1)[0].strip()


def is_protected_partition(name: str) -> bool:
    low = name.strip().lower()
    return low in PROTECTED_PARTITIONS or "fixnv" in low or "runtimenv" in low


def parse_int_auto(raw: str) -> int:
    s = raw.strip()
    return int(s, 16) if s.lower().startswith("0x") else int(s, 10)


def extract_from_pac(
    pac_path: str,
    out_dir: str,
    logger: Callable[[str, str], None],
    include_images: bool = False,
) -> Tuple[Optional[str], Optional[str], Optional[str], Dict[str, str]]:
    """Extrae FDL1, FDL2 y XML (y opcionalmente imágenes si include_images=True)."""
    os.makedirs(out_dir, exist_ok=True)
    fdl1_out: Optional[str] = None
    fdl2_out: Optional[str] = None
    xml_out: Optional[str] = None
    extracted_by_id: Dict[str, str] = {}

    with open(pac_path, "rb") as f:
        header = f.read(PAC_HEADER_SIZE)
        if len(header) < PAC_HEADER_SIZE:
            raise ValueError("El archivo es demasiado pequeño para ser un .pac válido.")
        magic = struct.unpack_from("<I", header, 2116)[0]
        if magic != PAC_MAGIC:
            raise ValueError(
                f"Firma .pac no válida (0x{magic:08X}). Usa una carpeta ya extraída."
            )

        product_name = _decode_utf16_cstr(header[52:564])
        file_count = struct.unpack_from("<I", header, 1076)[0]
        table_offset = struct.unpack_from("<I", header, 1080)[0]
        logger("INFO", f".pac válido ({product_name}) · {file_count} entradas.")

        f.seek(table_offset)
        for _ in range(file_count):
            entry = f.read(PAC_FILE_ENTRY_SIZE)
            if len(entry) < PAC_FILE_ENTRY_SIZE:
                break
            entry_size = struct.unpack_from("<I", entry, 0)[0]
            file_id = _decode_utf16_cstr(entry[4:516])
            file_name = _decode_utf16_cstr(entry[516:1028])

            size_lo = struct.unpack_from("<I", entry, 1532)[0]
            size_hi = struct.unpack_from("<I", entry, 1548)[0] if entry_size >= 1564 else 0
            off_lo = struct.unpack_from("<I", entry, 1544)[0]
            off_hi = struct.unpack_from("<I", entry, 1552)[0] if entry_size >= 1564 else 0
            data_size = (size_hi << 32) | size_lo
            data_offset = (off_hi << 32) | off_lo

            if data_size == 0 or not file_name:
                continue

            fid_up = file_id.upper()
            fname_low = file_name.lower()
            is_core = (
                fid_up in ("FDL", "FDL1", "FDL2")
                or fname_low.startswith("fdl1")
                or fname_low.startswith("fdl2")
                or fname_low.endswith(".xml")
            )
            if not is_core and not include_images:
                continue

            safe_name = os.path.basename(file_name.replace("\\\\", "/"))
            dest_path = os.path.join(out_dir, safe_name)

            cur = f.tell()
            f.seek(data_offset)
            with open(dest_path, "wb") as out_f:
                remaining = data_size
                while remaining > 0:
                    chunk = f.read(min(1024 * 1024, remaining))
                    if not chunk:
                        break
                    out_f.write(chunk)
                    remaining -= len(chunk)
            f.seek(cur)

            extracted_by_id[file_id] = dest_path
            if fid_up in ("FDL", "FDL1") or fname_low.startswith("fdl1"):
                fdl1_out = dest_path
            elif fid_up == "FDL2" or fname_low.startswith("fdl2"):
                fdl2_out = dest_path
            elif fname_low.endswith(".xml"):
                xml_out = dest_path

    return fdl1_out, fdl2_out, xml_out, extracted_by_id


def scan_firmware_folder(folder_path: str) -> Tuple[Optional[str], Optional[str], Optional[str], Dict[str, str]]:
    fdl1_found: Optional[str] = None
    fdl2_found: Optional[str] = None
    xml_found: Optional[str] = None
    files_by_stem: Dict[str, str] = {}

    for name in sorted(os.listdir(folder_path)):
        full = os.path.join(folder_path, name)
        if not os.path.isfile(full):
            continue
        low = name.lower()
        stem = os.path.splitext(low)[0]
        files_by_stem[stem] = full
        if low.startswith("fdl1") and low.endswith(".bin") and fdl1_found is None:
            fdl1_found = full
        elif low.startswith("fdl2") and low.endswith(".bin") and fdl2_found is None:
            fdl2_found = full
        elif low.endswith(".xml") and xml_found is None:
            try:
                with open(full, "r", encoding="utf-8", errors="ignore") as xf:
                    head = xf.read(16384)
                if "<Partitions" in head or "<Partition " in head:
                    xml_found = full
            except OSError:
                continue

    return fdl1_found, fdl2_found, xml_found, files_by_stem


def parse_partitions_xml(xml_path: str, deduplicate: bool = True) -> XmlImportMetadata:
    tree = ET.parse(xml_path)
    root = tree.getroot()

    product_el = root.find(".//Product")
    product_name = product_el.attrib.get("name", "").strip() if product_el is not None else None

    fdl1_addr: Optional[str] = None
    fdl2_addr: Optional[str] = None
    file_to_partition: Dict[str, str] = {}

    for file_el in root.iter("File"):
        fid = (file_el.findtext("ID") or file_el.findtext("IDAlias") or "").strip()
        fid_up = fid.upper()
        base_txt = (file_el.findtext(".//Base") or "").strip()
        block_el = file_el.find("Block")
        block_id = block_el.attrib.get("id", "").strip() if block_el is not None else ""
        if block_id and fid:
            file_to_partition[fid] = block_id
        if base_txt:
            if fid_up in ("FDL", "FDL1") and fdl1_addr is None:
                fdl1_addr = base_txt
            elif fid_up == "FDL2" and fdl2_addr is None:
                fdl2_addr = base_txt

    partition_nodes = list(root.iter("Partition"))
    if not partition_nodes:
        raise ValueError("El XML no contiene etiquetas <Partition id='...' size='...'/>.")

    entries: List[PartitionEntry] = []
    warnings: List[str] = []
    seen_ids: set[str] = set()
    duplicate_ids: List[str] = []

    for node in partition_nodes:
        part_id = (node.attrib.get("id") or "").strip()
        size_raw = (node.attrib.get("size") or "").strip()
        if not part_id or not size_raw:
            continue
        size_val = parse_int_auto(size_raw)
        low_id = part_id.lower()
        is_dup = low_id in seen_ids
        if is_dup:
            if part_id not in duplicate_ids:
                duplicate_ids.append(part_id)
            if deduplicate:
                continue
        else:
            seen_ids.add(low_id)

        entries.append(
            PartitionEntry(
                name=part_id,
                size_raw=size_raw,
                size_value=size_val,
                is_protected=is_protected_partition(part_id),
                is_grow_to_fill=(size_val == 0xFFFFFFFF),
                is_duplicate=is_dup,
            )
        )

    if duplicate_ids:
        msg = (
            f"Duplicados filtrados automáticamente: {', '.join(duplicate_ids)}."
            if deduplicate
            else f"ATENCIÓN: duplicados detectados ({', '.join(duplicate_ids)})."
        )
        warnings.append(msg)

    return XmlImportMetadata(
        product_name=product_name,
        fdl1_addr=fdl1_addr,
        fdl2_addr=fdl2_addr,
        entries=entries,
        raw_count=len(partition_nodes),
        duplicate_ids=duplicate_ids,
        warnings=warnings,
        file_to_partition=file_to_partition,
    )


def build_repartition_payload(entries: List[PartitionEntry]) -> bytes:
    payload = bytearray()
    for entry in entries:
        encoded = entry.name[:35].encode("utf-16le").ljust(72, b"\\x00")
        payload.extend(encoded)
        payload.extend(struct.pack("<I", entry.size_value))
    return bytes(payload)


def load_builtin_p352_entries() -> List[PartitionEntry]:
    entries: List[PartitionEntry] = []
    for name, size_raw in DEFAULT_P352_PARTITIONS:
        val = parse_int_auto(size_raw)
        entries.append(
            PartitionEntry(
                name=name,
                size_raw=size_raw,
                size_value=val,
                is_protected=is_protected_partition(name),
                is_grow_to_fill=(val == 0xFFFFFFFF),
                is_duplicate=False,
            )
        )
    return entries


def auto_discover_loaders() -> Tuple[Optional[str], Optional[str], Optional[str]]:
    """Busca fdl1*.bin, fdl2*.bin y XML p352 junto al .exe/.py, en _MEIPASS o subcarpetas."""
    candidates: List[str] = []
    if getattr(sys, "frozen", False):
        exe_dir = os.path.dirname(sys.executable)
        candidates.append(exe_dir)
        meipass = getattr(sys, "_MEIPASS", None)
        if meipass:
            candidates.append(meipass)
    else:
        candidates.append(os.path.dirname(os.path.abspath(__file__)))
    candidates.append(os.getcwd())

    expanded: List[str] = []
    for base in candidates:
        if base and os.path.isdir(base) and base not in expanded:
            expanded.append(base)
        for sub in ("loaders", "firmware", "extracted_pac"):
            sub_dir = os.path.join(base, sub)
            if os.path.isdir(sub_dir) and sub_dir not in expanded:
                expanded.append(sub_dir)

    fdl1_found: Optional[str] = None
    fdl2_found: Optional[str] = None
    xml_found: Optional[str] = None
    for d in expanded:
        f1, f2, xf, _ = scan_firmware_folder(d)
        if not fdl1_found and f1:
            fdl1_found = f1
        if not fdl2_found and f2:
            fdl2_found = f2
        if not xml_found and xf:
            xml_found = xf
    return fdl1_found, fdl2_found, xml_found


def find_sprd_ports() -> List[Tuple[str, str, bool]]:
    ports_info: List[Tuple[str, str, bool]] = []
    for p in serial.tools.list_ports.comports():
        is_sprd = (p.vid == SPRD_VID and p.pid == SPRD_PID) or (
            "sprd" in (p.description or "").lower()
            and "u2s" in (p.description or "").lower()
        )
        label = f"{p.device} — {p.description}"
        if is_sprd:
            label = f"[Moto G20 / SPRD] {label}"
        ports_info.append((p.device, label, is_sprd))
    ports_info.sort(key=lambda item: (not item[2], item[0]))
    return ports_info


# =============================================================================
# CLIENTE SERIAL BSL / HDLC (HILO SECUNDARIO)
# =============================================================================

class UnisocBSLClient:
    def __init__(
        self,
        port: str,
        logger: Callable[[str, str], None],
        progress_cb: Callable[[float, str], None],
        cancel_event: threading.Event,
    ) -> None:
        self.port = port
        self.logger = logger
        self.progress_cb = progress_cb
        self.cancel_event = cancel_event
        self.ser: Optional[serial.Serial] = None
        self.checksum_mode = DEFAULT_FDL1_CHECKSUM
        self.fdl2_incompat = False
        self.transcode = True

    def _check_cancel(self) -> None:
        if self.cancel_event.is_set():
            raise CancelledError("Operación cancelada por el usuario.")

    def open(self, baudrate: int = 115200, timeout: float = 0.35) -> None:
        ser = serial.Serial()
        ser.port = self.port
        ser.baudrate = baudrate
        ser.bytesize = serial.EIGHTBITS
        ser.parity = serial.PARITY_NONE
        ser.stopbits = serial.STOPBITS_ONE
        ser.timeout = timeout
        ser.write_timeout = 1.5
        ser.xonxoff = False
        ser.rtscts = False
        ser.dsrdtr = False
        try:
            ser.open()
        except serial.SerialException as exc:
            err_txt = str(exc)
            if "PermissionError" in err_txt or "31" in err_txt or "funciona" in err_txt.lower():
                raise serial.SerialException(
                    f"No se pudo abrir {self.port} ({exc}). "
                    "Desconecta el cable USB, apaga el Moto G20, mantén Volumen Abajo al reconectar y reintenta."
                ) from exc
            raise
        # Evitar transiciones inesperadas que bloquean SPRD U2S Diag en Windows
        try:
            ser.dtr = False
            ser.rts = False
        except Exception:
            pass
        try:
            ser.reset_input_buffer()
            ser.reset_output_buffer()
        except Exception:
            pass
        self.ser = ser
        self.logger("INFO", f"Puerto {self.port} abierto (115200, sin control de flujo, DTR/RTS=0).")

    def close(self) -> None:
        if self.ser and self.ser.is_open:
            try:
                self.ser.close()
                self.logger("INFO", f"Puerto {self.port} cerrado.")
            except Exception:
                pass

    def _safe_write_handshake_byte(self) -> bool:
        assert self.ser is not None
        try:
            written = self.ser.write(bytes([HDLC_FLAG]))
            if written:
                try:
                    self.ser.flush()
                except serial.SerialTimeoutException:
                    pass
                return True
            return False
        except serial.SerialTimeoutException:
            return False

    def read_frame(self, timeout_sec: float = 5.0) -> Tuple[int, bytes]:
        assert self.ser is not None
        deadline = time.monotonic() + timeout_sec
        if not self.transcode:
            # Modo sin escape HDLC (tras ACK de BSL_CMD_DISABLE_TRANSCODE 0x21)
            hdr = bytearray()
            while time.monotonic() < deadline and len(hdr) < 4:
                self._check_cancel()
                b = self.ser.read(1)
                if not b:
                    continue
                if len(hdr) == 0 and b[0] == HDLC_FLAG:
                    continue
                hdr.append(b[0])
            if len(hdr) < 4:
                raise TimeoutError(f"Sin respuesta en {timeout_sec:.1f}s.")
            resp_cmd, resp_len = struct.unpack(">HH", bytes(hdr))
            need = resp_len + 2
            rest = bytearray()
            while time.monotonic() < deadline and len(rest) < need:
                self._check_cancel()
                chunk = self.ser.read(need - len(rest))
                if chunk:
                    rest.extend(chunk)
            if len(rest) < need:
                raise ProtocolError("Trama raw incompleta.")
            return resp_cmd, bytes(rest[:resp_len])

        buf = bytearray()
        in_frame = False
        while time.monotonic() < deadline:
            self._check_cancel()
            chunk = self.ser.read(1)
            if not chunk:
                continue
            b = chunk[0]
            if b == HDLC_FLAG:
                if in_frame and len(buf) > 0:
                    unescaped = hdlc_unescape(bytes(buf))
                    if len(unescaped) < 6:
                        buf.clear()
                        continue
                    resp_cmd, resp_len = struct.unpack(">HH", unescaped[:4])
                    payload_end = 4 + resp_len
                    if len(unescaped) < payload_end + 2:
                        raise ProtocolError("Trama HDLC incompleta.")
                    payload = unescaped[4:payload_end]
                    return resp_cmd, payload
                in_frame = True
                buf.clear()
            elif in_frame:
                buf.append(b)
        raise TimeoutError(f"Sin respuesta en {timeout_sec:.1f}s.")

    def handshake(self, timeout_sec: float, phase: str) -> bytes:
        assert self.ser is not None
        self.logger("TX", f"[{phase}] Conectando (handshake 0x7E)...")
        deadline = time.monotonic() + timeout_sec
        write_timeouts = 0
        toggled_lines = False
        warned_user = False

        try:
            self.ser.reset_input_buffer()
        except Exception:
            pass

        while time.monotonic() < deadline:
            self._check_cancel()
            ok = self._safe_write_handshake_byte()
            if not ok:
                write_timeouts += 1
                if not toggled_lines and write_timeouts >= 2:
                    toggled_lines = True
                    self.logger("WARN", f"[{phase}] Write timeout en {self.port}; probando DTR/RTS=1 y limpiando buffer...")
                    try:
                        self.ser.dtr = True
                        self.ser.rts = True
                        self.ser.reset_output_buffer()
                        self.ser.reset_input_buffer()
                    except Exception:
                        pass
                elif not warned_user and write_timeouts >= 4:
                    warned_user = True
                    self.logger(
                        "WARN",
                        "El puerto no drena datos (Write timeout). Cierra Motorola Software Fix (RSA), "
                        "desconecta el USB, mantén Volumen Abajo con el equipo apagado y vuelve a conectarlo.",
                    )
                time.sleep(0.2)
                continue

            try:
                cmd, payload = self.read_frame(timeout_sec=0.35)
                if cmd == BSL_REP_VER:
                    ver = payload.rstrip(b"\\x00").decode("ascii", errors="replace")
                    self.logger("ACK", f"[{phase}] Equipo listo: {ver}")
                    # Aumentar write_timeout para transferencia de FDL1/FDL2/particiones
                    self.ser.write_timeout = 8.0
                    return payload
            except TimeoutError:
                continue

        if write_timeouts > 0:
            raise TimeoutError(
                f"[{phase}] Write timeout persistente en {self.port}. "
                "El equipo no estaba en BootROM fresco o el driver/puerto COM está ocupado."
            )
        raise TimeoutError(f"[{phase}] No respondió el teléfono. Revisa drivers SPRD y cable USB.")

    def send_and_expect_ack(
        self,
        cmd: int,
        data: bytes = b"",
        label: str = "",
        timeout_sec: float = 10.0,
        quiet: bool = False,
        allowed_resps: Tuple[int, ...] = (BSL_REP_ACK,),
    ) -> Tuple[int, bytes]:
        assert self.ser is not None
        frame = build_hdlc_frame(cmd, data, self.checksum_mode, transcode=self.transcode)
        if not quiet:
            self.logger("TX", f"{label or f'CMD 0x{cmd:02X}'} [chk={self.checksum_mode}]")
        self.ser.write(frame)
        self.ser.flush()
        resp_cmd, payload = self.read_frame(timeout_sec=timeout_sec)
        if resp_cmd in allowed_resps:
            if not quiet:
                if resp_cmd == BSL_REP_ACK:
                    self.logger("ACK", f"OK — {label or f'0x{cmd:02X}'}")
                else:
                    rname = BSL_RESPONSE_NAMES.get(resp_cmd, "INFO")
                    p_info = f" · data={payload.hex().upper()}" if payload else ""
                    self.logger("WARN", f"{label or f'0x{cmd:02X}'} respondió 0x{resp_cmd:02X} ({rname}){p_info}")
            return resp_cmd, payload
        name = BSL_RESPONSE_NAMES.get(resp_cmd, "UNKNOWN")
        p_info = f" · data={payload.hex().upper()}" if payload else ""
        raise ProtocolError(f"Error en {label or f'0x{cmd:02X}'}: 0x{resp_cmd:02X} ({name}){p_info}")

    def connect_with_auto_checksum(self, label: str, preferred_mode: str) -> None:
        """Envía BSL_CMD_CONNECT y, si recibe 0x8B/0xA0, alterna automáticamente XMODEM <-> SPRD."""
        alt_mode = "crc16_xmodem" if preferred_mode == "sprd_checksum" else "sprd_checksum"
        for idx, mode in enumerate((preferred_mode, alt_mode)):
            self.checksum_mode = mode
            try:
                self.send_and_expect_ack(BSL_CMD_CONNECT, b"", f"{label}")
                if idx > 0:
                    self.logger("ACK", f"[{label}] Checksum auto-ajustado a '{mode}'.")
                return
            except ProtocolError as exc:
                err_txt = str(exc)
                is_chk_err = ("0x8B" in err_txt) or ("0xA0" in err_txt) or ("0xA1" in err_txt)
                if idx == 0 and is_chk_err:
                    self.logger(
                        "WARN",
                        f"[{label}] Rechazado con checksum '{mode}' ({err_txt}). Probando '{alt_mode}'...",
                    )
                    continue
                raise

    def change_baudrate(self, target_baud: int) -> None:
        assert self.ser is not None
        self.send_and_expect_ack(BSL_CMD_CHANGE_BAUD, struct.pack(">I", target_baud), f"CHANGE_BAUD({target_baud})")
        time.sleep(0.15)
        self.ser.baudrate = target_baud
        self.ser.reset_input_buffer()

    def upload_ram_binary(
        self,
        path: str,
        load_addr: int,
        chunk_size: int,
        label: str,
        p0: float,
        p1: float,
        allow_incompat_on_exec: bool = False,
    ) -> int:
        with open(path, "rb") as f:
            data = f.read()
        total = len(data)
        self.logger(
            "INFO",
            f"[{label}] Tamaño: {total:,} bytes · bloque: {chunk_size} B [chk={self.checksum_mode}]",
        )
        self.send_and_expect_ack(BSL_CMD_START_DATA, struct.pack(">II", load_addr, total), f"[{label}] START @ 0x{load_addr:08X}")
        sent = 0
        blk_idx = 0
        last_pct_logged = -1
        while sent < total:
            self._check_cancel()
            chunk = data[sent:sent + chunk_size]
            blk_idx += 1
            try:
                self.send_and_expect_ack(BSL_CMD_MIDST_DATA, chunk, f"[{label}] BLOQUE #{blk_idx}", quiet=True)
            except ProtocolError as exc:
                raw_body = struct.pack(">HH", BSL_CMD_MIDST_DATA, len(chunk)) + chunk
                chk_val = compute_checksum(raw_body, self.checksum_mode)
                wire_len = len(build_hdlc_frame(BSL_CMD_MIDST_DATA, chunk, self.checksum_mode))
                raise ProtocolError(
                    f"{exc} | bloque=#{blk_idx}, offset={sent}/{total}, chunk={len(chunk)}B, "
                    f"trama={wire_len}B, chk={self.checksum_mode}:0x{chk_val:04X}"
                ) from exc
            if blk_idx == 1:
                self.logger("ACK", f"[{label}] Bloque #1 OK ({len(chunk)} B)")
            sent += len(chunk)
            pct = int(sent * 100 / max(1, total))
            if pct >= last_pct_logged + 5 or sent >= total:
                last_pct_logged = pct
                self.progress_cb(p0 + (sent / max(1, total)) * (p1 - p0) * 0.9, f"Cargando {label}: {pct}%")
        self.send_and_expect_ack(BSL_CMD_END_DATA, b"", f"[{label}] END")
        exec_allowed = (BSL_REP_ACK, OMITTED_CMD_SEND96_PAC_CONF) if allow_incompat_on_exec else (BSL_REP_ACK,)
        exec_resp, exec_payload = self.send_and_expect_ack(
            BSL_CMD_EXEC_DATA,
            b"",
            f"[{label}] EXEC",
            timeout_sec=15.0,
            allowed_resps=exec_allowed,
        )
        if exec_resp == OMITTED_CMD_SEND96_PAC_CONF:
            da_txt = parse_newt_da_info(exec_payload)
            if da_txt:
                self.logger("INFO", f"[{label}] {da_txt}")
            self.logger(
                "WARN",
                f"[{label}] 0x96 (BSL_REP_INCOMPATIBLE_PARTITION) es esperado cuando la tabla de particiones no coincide (igual que en spd_dump). FDL2 ya está activo.",
            )
        self.progress_cb(p1, f"{label} iniciado")
        return exec_resp

    def upload_partition_image(self, part_name: str, file_path: str, chunk_size: int, p0: float, p1: float) -> None:
        """Escribe una imagen de partición en FDL2 usando nombre UTF-16LE (72 B) + tamaño LE (4 B)."""
        if is_protected_partition(part_name):
            raise SafetyViolationError(f"Protección IMEI/NV: no se permite sobrescribir '{part_name}'.")
        total = os.path.getsize(file_path)
        name_bytes = part_name[:35].encode("utf-16le").ljust(72, b"\\x00")
        start_payload = name_bytes + struct.pack("<I", total)
        self.send_and_expect_ack(BSL_CMD_START_DATA, start_payload, f"WRITE_START({part_name})", timeout_sec=15.0)
        sent = 0
        with open(file_path, "rb") as f:
            while True:
                self._check_cancel()
                chunk = f.read(chunk_size)
                if not chunk:
                    break
                self.send_and_expect_ack(BSL_CMD_MIDST_DATA, chunk, f"WRITE({part_name})", timeout_sec=20.0, quiet=True)
                sent += len(chunk)
                self.progress_cb(p0 + (sent / max(1, total)) * (p1 - p0), f"Flasheando {part_name}: {int(sent * 100 / max(1, total))}%")
        self.send_and_expect_ack(BSL_CMD_END_DATA, b"", f"WRITE_END({part_name})", timeout_sec=20.0)
        self.logger("ACK", f"Partición '{part_name}' escrita ({sent:,} bytes).")

    def backup_partition(self, name: str, size_mb: int, out_dir: str, read_step: int = 0x1000) -> str:
        assert self.ser is not None
        total = size_mb * 1024 * 1024
        payload = name[:35].encode("utf-16le").ljust(72, b"\\x00") + struct.pack("<I", total)
        try:
            self.send_and_expect_ack(BSL_CMD_READ_START, payload, f"BACKUP({name})", timeout_sec=10.0)
        except ProtocolError as exc:
            err_txt = str(exc)
            if "0xFE" in err_txt:
                self.logger(
                    "WARN",
                    f"FDL2 no admite lectura/respaldo en este estado ({err_txt}). Saltando directo a repartición (0x0B).",
                )
                return "unsupported"
            self.logger("WARN", f"Omitiendo respaldo de {name}: {exc}")
            return "skip"

        os.makedirs(out_dir, exist_ok=True)
        received = 0
        out_path = os.path.join(out_dir, f"{name}.bin")
        with open(out_path, "wb") as bf:
            while received < total:
                self._check_cancel()
                req = struct.pack("<II", min(read_step, total - received), received)
                self.ser.write(build_hdlc_frame(BSL_CMD_READ_MIDST, req, self.checksum_mode))
                self.ser.flush()
                cmd, data = self.read_frame(timeout_sec=10.0)
                if cmd != BSL_REP_READ_FLASH:
                    raise ProtocolError(f"Error leyendo {name}: 0x{cmd:02X}")
                bf.write(data)
                received += len(data)
                if not data:
                    break
        self.send_and_expect_ack(BSL_CMD_READ_END, b"", f"BACKUP_END({name})")
        self.logger("ACK", f"Respaldo guardado: {name}.bin")
        return "ok"

    def _probe_fdl2_state(self) -> None:
        """Sonda segura con comandos estándar de solo lectura/control (spd_cmd.h)."""
        safe_probes = [
            (BSL_CMD_DISABLE_TRANSCODE, "DISABLE_TRANSCODE (0x21)"),
            (BSL_CMD_READ_FLASH_INFO, "READ_FLASH_INFO (0x0D)"),
            (BSL_CMD_READ_PARTITION, "READ_PARTITION (0x2D)"),
        ]
        for cmd_code, cmd_label in safe_probes:
            try:
                resp, data = self.send_and_expect_ack(
                    cmd_code,
                    b"",
                    f"[FDL2-PROBE] {cmd_label}",
                    timeout_sec=2.0,
                    allowed_resps=(BSL_REP_ACK, OMITTED_CMD_SEND96_PAC_CONF, 0x82, 0x83, 0xFE, 0x84),
                )
                if cmd_code == BSL_CMD_DISABLE_TRANSCODE and resp == BSL_REP_ACK:
                    self.transcode = False
                    self.logger("ACK", "[FDL2-PROBE] Transcode HDLC desactivado (modo raw seguro).")
                elif resp == BSL_REP_ACK and data:
                    self.logger("INFO", f"[FDL2-PROBE] {cmd_label} data={data[:64].hex().upper()}")
            except (TimeoutError, ProtocolError) as exc:
                self.logger("INFO", f"[FDL2-PROBE] {cmd_label} sin respuesta: {exc}")

    def init_fdl_session(self, params: dict, end_pct: float = 70.0) -> None:
        self.open(baudrate=115200)
        self.progress_cb(5, "Esperando Moto G20 (0x7E)...")
        self.handshake(DEFAULT_HANDSHAKE_TIMEOUT, "BootROM")
        self.connect_with_auto_checksum("BootROM CONNECT", params["fdl1_chk"])
        self.upload_ram_binary(params["fdl1_path"], params["fdl1_addr"], DEFAULT_FDL1_CHUNK, "FDL1", 10, 35)

        # FDL1 ("Spreadtrum Boot Block version 1.1") cambia a checksum aditivo Spreadtrum (spd_dump)
        time.sleep(0.25)
        self.handshake(10, "FDL1")
        self.connect_with_auto_checksum("FDL1 CONNECT", params["fdl2_chk"])

        if params["change_baud"]:
            self.change_baudrate(DEFAULT_BAUDRATE)

        fdl2_exec_resp = self.upload_ram_binary(
            params["fdl2_path"],
            params["fdl2_addr"],
            DEFAULT_FDL2_UPLOAD_CHUNK,
            "FDL2",
            38,
            end_pct,
            allow_incompat_on_exec=True,
        )
        time.sleep(0.25)
        if fdl2_exec_resp == OMITTED_CMD_SEND96_PAC_CONF:
            self.fdl2_incompat = True
        self._probe_fdl2_state()
        self.logger("INFO", "[FDL2] Listo para intentar REPARTITION (0x0B)...")

    def repartition(self, entries: List[PartitionEntry]) -> None:
        payload = build_repartition_payload(entries)
        self.logger(
            "INFO",
            f"Enviando tabla de particiones (0x0B): {len(entries)} particiones ({len(payload):,} bytes) · sin Send96PacConf (0x96)...",
        )
        self.send_and_expect_ack(BSL_CMD_REPARTITION, payload, "REPARTITION (0x0B)", timeout_sec=30.0)
        self.logger("ACK", "Repartición completada exitosamente.")

    def power_off(self) -> None:
        assert self.ser is not None
        self.logger("TX", "Apagando equipo (0x07)...")
        self.ser.write(build_hdlc_frame(BSL_CMD_POWER_OFF, b"", self.checksum_mode, transcode=self.transcode))
        self.ser.flush()
        try:
            self.read_frame(timeout_sec=3.0)
        except TimeoutError:
            pass


# =============================================================================
# INTERFAZ SIMPLIFICADA: REPARTICIÓN · FLASHEO · AJUSTES AVANZADOS
# =============================================================================

class MotoG20ToolApp:
    def __init__(self, root: tk.Tk) -> None:
        self.root = root
        self.root.title("Moto G20 Tool — Repartición y Flasheo (Unisoc T700)")
        self.root.geometry("940x680")
        self.root.minsize(820, 580)

        self.log_queue: "queue.Queue[Tuple[str, str]]" = queue.Queue()
        self.progress_queue: "queue.Queue[Tuple[float, str]]" = queue.Queue()
        self.cancel_event = threading.Event()
        self.worker_thread: Optional[threading.Thread] = None
        self.port_map: Dict[str, str] = {}
        self._known_ports: Dict[str, Tuple[str, bool]] = {}
        self.loaded_partitions: List[PartitionEntry] = []
        self.flash_items: List[FlashItem] = []

        # Estado compartido
        self.var_port = tk.StringVar()
        self.var_conn_state = tk.StringVar(value="Buscando...")
        self.var_pkg_summary = tk.StringVar(value="Ningún firmware importado todavía.")
        self.var_fdl1_path = tk.StringVar()
        self.var_fdl1_addr = tk.StringVar(value=DEFAULT_FDL1_ADDR)
        self.var_fdl2_path = tk.StringVar()
        self.var_fdl2_addr = tk.StringVar(value=DEFAULT_FDL2_ADDR)
        self.var_xml_path = tk.StringVar()
        self.var_fdl1_chk = tk.StringVar(value=DEFAULT_FDL1_CHECKSUM)
        self.var_fdl2_chk = tk.StringVar(value=DEFAULT_FDL2_CHECKSUM)
        self.var_change_baud = tk.BooleanVar(value=DEFAULT_USE_CHANGE_BAUD)
        self.var_power_off = tk.BooleanVar(value=DEFAULT_AUTO_POWER_OFF)
        self.var_dedup = tk.BooleanVar(value=DEFAULT_DEDUPLICATE)
        self.var_nv_backup = tk.BooleanVar(value=DEFAULT_ENABLE_NV_BACKUP)
        self.var_status = tk.StringVar(value="Listo.")

        self._build_ui()
        self._preload_builtin_and_loaders()
        self.refresh_ports(manual=False, initial=True)
        self._poll_queues()
        self._auto_watch_ports()

    def _preload_builtin_and_loaders(self) -> None:
        self.loaded_partitions = load_builtin_p352_entries()
        for row in self.tree.get_children():
            self.tree.delete(row)
        for i, e in enumerate(self.loaded_partitions, start=1):
            sz = "Auto (0xFFFFFFFF)" if e.is_grow_to_fill else f"{e.size_value} MB"
            sf = "PROTEGIDA" if e.is_protected else "Estándar"
            self.tree.insert("", "end", values=(i, e.name, sz, sf))

        f1, f2, xf = auto_discover_loaders()
        if f1:
            self.var_fdl1_path.set(f1)
        if f2:
            self.var_fdl2_path.set(f2)
        if xf:
            self.var_xml_path.set(xf)
            self.load_xml_preview(auto_apply_addrs=True)
        self._update_summary_label()
        if f1 and f2:
            self.log("ACK", f"Loaders auto-detectados: {os.path.basename(f1)} y {os.path.basename(f2)}")
        else:
            self.log("INFO", "Tabla oficial p352 (70 particiones) precargada. Solo necesitas fdl1-sign.bin y fdl2-sign.bin.")

    def _update_summary_label(self) -> None:
        has_f1 = os.path.isfile(self.var_fdl1_path.get().strip())
        has_f2 = os.path.isfile(self.var_fdl2_path.get().strip())
        loaders_txt = (
            "FDL1 + FDL2 listos"
            if (has_f1 and has_f2)
            else "Falta seleccionar fdl1-sign.bin / fdl2-sign.bin"
        )
        self.var_pkg_summary.set(
            f"Perfil: p352 (integrado)  ·  {len(self.loaded_partitions)} particiones  ·  "
            f"{loaders_txt}  ·  FDL1 {self.var_fdl1_addr.get()} / FDL2 {self.var_fdl2_addr.get()}"
        )

    def _build_ui(self) -> None:
        if HAS_CTK and ctk is not None:
            ctk.set_appearance_mode("dark")
            ctk.set_default_color_theme("blue")

        main = ttk.Frame(self.root, padding=12)
        main.pack(fill="both", expand=True)

        # Barra superior fija: Puerto COM + autodetección
        top = ttk.Frame(main)
        top.pack(fill="x", pady=(0, 8))
        ttk.Label(top, text="Dispositivo:").pack(side="left", padx=(0, 6))
        self.combo_ports = ttk.Combobox(top, textvariable=self.var_port, state="readonly", width=46)
        self.combo_ports.pack(side="left", fill="x", expand=True, padx=(0, 8))
        self.lbl_conn_state = ttk.Label(
            top, textvariable=self.var_conn_state, font=("Segoe UI", 9, "bold"), foreground="#B45309"
        )
        self.lbl_conn_state.pack(side="left", padx=(0, 8))
        ttk.Button(top, text="Detectar", command=lambda: self.refresh_ports(manual=True)).pack(side="left")

        # 2 categorías principales + Ajustes avanzados
        notebook = ttk.Notebook(main)
        notebook.pack(fill="both", expand=True, pady=(0, 8))

        tab_repart = ttk.Frame(notebook, padding=14)
        tab_flash = ttk.Frame(notebook, padding=14)
        tab_adv = ttk.Frame(notebook, padding=14)

        notebook.add(tab_repart, text="  Repartición  ")
        notebook.add(tab_flash, text="  Flasheo  ")
        notebook.add(tab_adv, text="  Ajustes avanzados  ")

        # --- TAB 1: REPARTICIÓN (SIMPLE) ---
        ttk.Label(
            tab_repart,
            text="Repara la tabla de particiones de tu Moto G20 (XT2128-1 / p352)",
            font=("Segoe UI", 12, "bold"),
        ).pack(anchor="w")
        ttk.Label(
            tab_repart,
            text="La tabla oficial p352 (70 particiones) ya viene integrada. No necesitas cargar el .pac completo.",
        ).pack(anchor="w", pady=(2, 14))

        import_row = ttk.Frame(tab_repart)
        import_row.pack(fill="x", pady=(0, 10))
        ttk.Button(import_row, text="Elegir fdl1 y fdl2", command=self.pick_loaders_quick).pack(side="left", padx=(0, 8))
        ttk.Button(import_row, text="Importar carpeta", command=self.import_folder).pack(side="left", padx=(0, 8))
        ttk.Button(import_row, text="Importar .pac (opcional)", command=lambda: self.import_pac(False)).pack(side="left")

        summary_box = ttk.LabelFrame(tab_repart, text="Resumen del firmware cargado", padding=10)
        summary_box.pack(fill="x", pady=(0, 12))
        ttk.Label(summary_box, textvariable=self.var_pkg_summary).pack(anchor="w")
        ttk.Checkbutton(
            summary_box,
            text="Respaldar IMEI / NV automáticamente antes de reparticionar (recomendado)",
            variable=self.var_nv_backup,
        ).pack(anchor="w", pady=(6, 0))

        action_repart = ttk.Frame(tab_repart)
        action_repart.pack(fill="x", pady=(4, 0))
        self.btn_repart = ttk.Button(action_repart, text="Reparticionar ahora", command=self.start_repartition)
        self.btn_repart.pack(side="left", padx=(0, 8))
        self.btn_cancel_1 = ttk.Button(action_repart, text="Cancelar", command=self.cancel_process, state="disabled")
        self.btn_cancel_1.pack(side="left")

        # --- TAB 2: FLASHEO (SIMPLE) ---
        ttk.Label(
            tab_flash,
            text="Flasheo de particiones desde firmware oficial (.pac o carpeta)",
            font=("Segoe UI", 12, "bold"),
        ).pack(anchor="w")
        ttk.Label(
            tab_flash,
            text="Las particiones de IMEI/NV se bloquean automáticamente. Tras reparticionar, también puedes usar Motorola Software Fix (RSA).",
        ).pack(anchor="w", pady=(2, 10))

        flash_import = ttk.Frame(tab_flash)
        flash_import.pack(fill="x", pady=(0, 8))
        ttk.Button(flash_import, text="Cargar imágenes desde carpeta", command=self.import_folder).pack(side="left", padx=(0, 8))
        ttk.Button(flash_import, text="Extraer y cargar .pac completo", command=lambda: self.import_pac(True)).pack(side="left")

        self.flash_tree = ttk.Treeview(tab_flash, columns=("part", "file", "size", "state"), show="headings", height=7)
        self.flash_tree.heading("part", text="Partición")
        self.flash_tree.heading("file", text="Archivo")
        self.flash_tree.heading("size", text="Tamaño")
        self.flash_tree.heading("state", text="Seguridad")
        self.flash_tree.column("part", width=160)
        self.flash_tree.column("file", width=260)
        self.flash_tree.column("size", width=110, anchor="e")
        self.flash_tree.column("state", width=160)
        self.flash_tree.pack(fill="both", expand=True, pady=(0, 8))

        flash_btns = ttk.Frame(tab_flash)
        flash_btns.pack(fill="x")
        self.btn_flash = ttk.Button(flash_btns, text="Flashear imágenes cargadas", command=self.start_flash)
        self.btn_flash.pack(side="left", padx=(0, 8))
        self.btn_cancel_2 = ttk.Button(flash_btns, text="Cancelar", command=self.cancel_process, state="disabled")
        self.btn_cancel_2.pack(side="left")

        # --- TAB 3: AJUSTES AVANZADOS ---
        adv_files = ttk.LabelFrame(tab_adv, text="Archivos manuales y direcciones de memoria (p352)", padding=8)
        adv_files.pack(fill="x", pady=(0, 8))
        ttk.Label(adv_files, text="FDL1:").grid(row=0, column=0, sticky="w", padx=4, pady=3)
        ttk.Entry(adv_files, textvariable=self.var_fdl1_path).grid(row=0, column=1, sticky="ew", padx=4)
        ttk.Button(adv_files, text="...", width=4, command=lambda: self._browse_file(self.var_fdl1_path, "bin")).grid(row=0, column=2, padx=2)
        ttk.Label(adv_files, text="Addr:").grid(row=0, column=3, padx=(8, 2))
        ttk.Entry(adv_files, textvariable=self.var_fdl1_addr, width=12).grid(row=0, column=4, padx=4)

        ttk.Label(adv_files, text="FDL2:").grid(row=1, column=0, sticky="w", padx=4, pady=3)
        ttk.Entry(adv_files, textvariable=self.var_fdl2_path).grid(row=1, column=1, sticky="ew", padx=4)
        ttk.Button(adv_files, text="...", width=4, command=lambda: self._browse_file(self.var_fdl2_path, "bin")).grid(row=1, column=2, padx=2)
        ttk.Label(adv_files, text="Addr:").grid(row=1, column=3, padx=(8, 2))
        ttk.Entry(adv_files, textvariable=self.var_fdl2_addr, width=12).grid(row=1, column=4, padx=4)

        ttk.Label(adv_files, text="XML:").grid(row=2, column=0, sticky="w", padx=4, pady=3)
        ttk.Entry(adv_files, textvariable=self.var_xml_path).grid(row=2, column=1, sticky="ew", padx=4)
        ttk.Button(adv_files, text="...", width=4, command=self._browse_xml).grid(row=2, column=2, padx=2)
        ttk.Button(adv_files, text="Recargar", command=self._reload_xml_if_set).grid(row=2, column=3, columnspan=2, sticky="ew", padx=4)
        adv_files.columnconfigure(1, weight=1)

        adv_opts = ttk.LabelFrame(tab_adv, text="Opciones HDLC / Seguridad (0x96 omitido | 0x0A bloqueado)", padding=8)
        adv_opts.pack(fill="x", pady=(0, 8))
        ttk.Label(adv_opts, text="Chk FDL1:").grid(row=0, column=0, padx=4, pady=2)
        ttk.Combobox(adv_opts, textvariable=self.var_fdl1_chk, values=["crc16_xmodem", "sprd_checksum"], state="readonly", width=14).grid(row=0, column=1, padx=4)
        ttk.Label(adv_opts, text="Chk FDL2:").grid(row=0, column=2, padx=(10, 4))
        ttk.Combobox(adv_opts, textvariable=self.var_fdl2_chk, values=["sprd_checksum", "crc16_xmodem"], state="readonly", width=14).grid(row=0, column=3, padx=4)
        ttk.Checkbutton(adv_opts, text=f"Baud {DEFAULT_BAUDRATE}", variable=self.var_change_baud).grid(row=0, column=4, padx=8)
        ttk.Checkbutton(adv_opts, text="Apagar al terminar", variable=self.var_power_off).grid(row=1, column=0, columnspan=2, sticky="w", padx=4, pady=4)
        ttk.Checkbutton(adv_opts, text="Deduplicar teecfg_a/b", variable=self.var_dedup, command=self._reload_xml_if_set).grid(row=1, column=2, columnspan=3, sticky="w", padx=4, pady=4)

        self.tree = ttk.Treeview(tab_adv, columns=("idx", "name", "size", "safety"), show="headings", height=6)
        self.tree.heading("idx", text="#")
        self.tree.heading("name", text="Partición")
        self.tree.heading("size", text="Tamaño")
        self.tree.heading("safety", text="Protección")
        self.tree.column("idx", width=44, anchor="center")
        self.tree.column("name", width=220)
        self.tree.column("size", width=130, anchor="e")
        self.tree.column("safety", width=190)
        self.tree.pack(fill="both", expand=True)

        # Barra de progreso + logs compartidos
        prog_row = ttk.Frame(main)
        prog_row.pack(fill="x", pady=(0, 6))
        self.progress_bar = ttk.Progressbar(prog_row, mode="determinate", maximum=100)
        self.progress_bar.pack(side="left", fill="x", expand=True, padx=(0, 10))
        ttk.Label(prog_row, textvariable=self.var_status).pack(side="right")

        log_bar = ttk.Frame(main)
        log_bar.pack(fill="x", pady=(0, 3))
        ttk.Label(log_bar, text="Registro de actividad", font=("Segoe UI", 9, "bold")).pack(side="left")
        ttk.Button(log_bar, text="Limpiar", width=9, command=self.clear_log).pack(side="right", padx=(6, 0))
        self.btn_copy_log = ttk.Button(log_bar, text="Copiar log", width=12, command=self.copy_log)
        self.btn_copy_log.pack(side="right")

        self.log_text = scrolledtext.ScrolledText(
            main, height=8, font=("Consolas", 9), bg="#0B0F14", fg="#E6EDF5", state="disabled"
        )
        self.log_text.pack(fill="both", expand=False)
        self.log_text.tag_config("TX", foreground="#38BDF8")
        self.log_text.tag_config("ACK", foreground="#4ADE80")
        self.log_text.tag_config("WARN", foreground="#FBBF24")
        self.log_text.tag_config("ERROR", foreground="#F87171")
        self.log_text.tag_config("INFO", foreground="#CBD5E1")

    def copy_log(self) -> None:
        content = self.log_text.get("1.0", "end-1c")
        self.root.clipboard_clear()
        self.root.clipboard_append(content)
        self.root.update_idletasks()
        self.btn_copy_log.configure(text="¡Copiado!")
        self.root.after(1500, lambda: self.btn_copy_log.configure(text="Copiar log"))

    def clear_log(self) -> None:
        self.log_text.configure(state="normal")
        self.log_text.delete("1.0", "end")
        self.log_text.configure(state="disabled")

    def log(self, level: str, message: str) -> None:
        ts = datetime.datetime.now().strftime("%H:%M:%S")
        self.log_queue.put((level, f"[{ts}] {message}\\n"))

    def set_progress(self, pct: float, status: str) -> None:
        self.progress_queue.put((max(0.0, min(100.0, pct)), status))

    def _poll_queues(self) -> None:
        try:
            while True:
                level, line = self.log_queue.get_nowait()
                self.log_text.configure(state="normal")
                self.log_text.insert("end", line, level)
                self.log_text.see("end")
                self.log_text.configure(state="disabled")
        except queue.Empty:
            pass
        try:
            while True:
                pct, status = self.progress_queue.get_nowait()
                self.progress_bar["value"] = pct
                self.var_status.set(status)
        except queue.Empty:
            pass
        self.root.after(80, self._poll_queues)

    def _auto_watch_ports(self) -> None:
        # Escaneo automático cada 1s cuando no hay una transferencia serial activa
        if not (self.worker_thread and self.worker_thread.is_alive()):
            try:
                self.refresh_ports(manual=False, initial=False)
            except Exception:
                pass
        self.root.after(1000, self._auto_watch_ports)

    def _update_conn_indicator(self, text: str, color: str) -> None:
        self.var_conn_state.set(text)
        try:
            self.lbl_conn_state.configure(foreground=color)
        except Exception:
            pass

    def refresh_ports(self, manual: bool = False, initial: bool = False) -> None:
        ports = find_sprd_ports()
        current: Dict[str, Tuple[str, bool]] = {dev: (label, is_sprd) for dev, label, is_sprd in ports}
        added = [dev for dev in current if dev not in self._known_ports]
        removed = [dev for dev in self._known_ports if dev not in current]
        changed = bool(added or removed)

        if not initial and not changed and not manual:
            return

        # Avisos de desconexión / conexión en tiempo real
        if not initial:
            for dev in removed:
                old_label, was_sprd = self._known_ports[dev]
                if was_sprd:
                    self.log("WARN", f"Dispositivo desconectado: {old_label}")
                else:
                    self.log("INFO", f"Puerto desconectado: {old_label}")
            for dev in added:
                new_label, is_sprd = current[dev]
                if is_sprd:
                    self.log("ACK", f"Dispositivo conectado: {new_label}")
                else:
                    self.log("INFO", f"Puerto conectado: {new_label}")

        prev_selected_dev = self.port_map.get(self.var_port.get().strip(), "")
        self._known_ports = current
        self.port_map.clear()
        labels: List[str] = []
        sprd_labels: List[str] = []
        sprd_devs: List[str] = []
        for dev, label, is_sprd in ports:
            self.port_map[label] = dev
            labels.append(label)
            if is_sprd:
                sprd_labels.append(label)
                sprd_devs.append(dev)

        self.combo_ports["values"] = labels

        if sprd_labels:
            # Conservar selección SPRD si sigue conectada; si no, elegir la primera SPRD
            if prev_selected_dev in sprd_devs:
                sel_label = current[prev_selected_dev][0]
            else:
                sel_label = sprd_labels[0]
            self.var_port.set(sel_label)
            self._update_conn_indicator("Conectado (SPRD)", "#15803D")
            if not (self.worker_thread and self.worker_thread.is_alive()):
                self.var_status.set(f"Moto G20 listo ({self.port_map[sel_label]})")
            if initial or (manual and not changed):
                self.log("ACK", f"Dispositivo detectado: {sel_label}")
        elif labels:
            if prev_selected_dev in current:
                self.var_port.set(current[prev_selected_dev][0])
            else:
                self.var_port.set(labels[0])
            self._update_conn_indicator("Otro puerto COM", "#475569")
            if not (self.worker_thread and self.worker_thread.is_alive()):
                self.var_status.set("Esperando Moto G20 (SPRD)...")
            if initial or (manual and not changed):
                self.log("WARN", "No se detectó SPRD U2S Diag. Conecta el Moto G20 apagado con Volumen Abajo.")
        else:
            self.var_port.set("")
            self._update_conn_indicator("Desconectado", "#B45309")
            if not (self.worker_thread and self.worker_thread.is_alive()):
                self.var_status.set("Desconectado — esperando Moto G20...")
            if initial or (manual and not changed):
                self.log("WARN", "Conecta el Moto G20 apagado para detectar el puerto SPRD.")

    def _populate_flash_items(self, meta: XmlImportMetadata, file_map: Dict[str, str]) -> None:
        self.flash_items.clear()
        for item in self.flash_tree.get_children():
            self.flash_tree.delete(item)

        for fid, part_name in meta.file_to_partition.items():
            matched_path = file_map.get(fid) or file_map.get(part_name.lower()) or file_map.get(fid.lower())
            if not matched_path or not os.path.isfile(matched_path):
                continue
            low_f = os.path.basename(matched_path).lower()
            if low_f.startswith("fdl1") or low_f.startswith("fdl2") or low_f.endswith(".xml"):
                continue
            protected = is_protected_partition(part_name)
            size_b = os.path.getsize(matched_path)
            fi = FlashItem(
                file_id=fid,
                partition=part_name,
                file_path=matched_path,
                size_bytes=size_b,
                is_protected=protected,
                selected=not protected,
            )
            self.flash_items.append(fi)
            mb = size_b / (1024 * 1024)
            state_txt = "PROTEGIDA (omitida)" if protected else "Lista para flashear"
            self.flash_tree.insert("", "end", values=(part_name, os.path.basename(matched_path), f"{mb:.1f} MB", state_txt))

    def import_pac(self, include_images: bool) -> None:
        pac_path = filedialog.askopenfilename(filetypes=[("Firmware Unisoc .pac", "*.pac"), ("Todos", "*.*")])
        if not pac_path:
            return
        out_dir = os.path.join(os.path.dirname(pac_path), "extracted_pac")
        try:
            fdl1, fdl2, xml_file, by_id = extract_from_pac(pac_path, out_dir, self.log, include_images=include_images)
            if fdl1:
                self.var_fdl1_path.set(fdl1)
            if fdl2:
                self.var_fdl2_path.set(fdl2)
            if xml_file:
                self.var_xml_path.set(xml_file)
                meta = self.load_xml_preview(auto_apply_addrs=True)
                if meta:
                    self._populate_flash_items(meta, by_id)
        except Exception as exc:
            self.log("ERROR", f"Error leyendo .pac: {exc}")
            messagebox.showerror("Error al importar .pac", str(exc))

    def import_folder(self) -> None:
        folder = filedialog.askdirectory(title="Seleccionar carpeta de firmware Moto G20")
        if not folder:
            return
        fdl1, fdl2, xml_file, by_stem = scan_firmware_folder(folder)
        if fdl1:
            self.var_fdl1_path.set(fdl1)
        if fdl2:
            self.var_fdl2_path.set(fdl2)
        if xml_file:
            self.var_xml_path.set(xml_file)
            meta = self.load_xml_preview(auto_apply_addrs=True)
            if meta:
                self._populate_flash_items(meta, by_stem)
            self.log("ACK", "Carpeta de firmware cargada correctamente.")
        else:
            messagebox.showwarning("XML no encontrado", "No se encontró un archivo .xml con <Partitions> en esa carpeta.")

    def _browse_file(self, var: tk.StringVar, kind: str) -> None:
        path = filedialog.askopenfilename(filetypes=[("Binario FDL", "*.bin"), ("Todos", "*.*")] if kind == "bin" else [("XML", "*.xml")])
        if path:
            var.set(path)

    def _browse_xml(self) -> None:
        path = filedialog.askopenfilename(filetypes=[("XML", "*.xml"), ("Todos", "*.*")])
        if path:
            self.var_xml_path.set(path)
            self.load_xml_preview(auto_apply_addrs=True)

    def _reload_xml_if_set(self) -> None:
        if self.var_xml_path.get().strip() and os.path.isfile(self.var_xml_path.get().strip()):
            self.load_xml_preview(auto_apply_addrs=False)

    def load_xml_preview(self, auto_apply_addrs: bool = True) -> Optional[XmlImportMetadata]:
        xml_path = self.var_xml_path.get().strip()
        if not xml_path or not os.path.isfile(xml_path):
            return None
        meta = parse_partitions_xml(xml_path, deduplicate=self.var_dedup.get())
        if auto_apply_addrs:
            if meta.fdl1_addr:
                self.var_fdl1_addr.set(meta.fdl1_addr)
            if meta.fdl2_addr:
                self.var_fdl2_addr.set(meta.fdl2_addr)
        self.loaded_partitions = meta.entries
        for row in self.tree.get_children():
            self.tree.delete(row)
        for i, e in enumerate(meta.entries, start=1):
            sz = "Auto (0xFFFFFFFF)" if e.is_grow_to_fill else f"{e.size_value} MB"
            sf = "PROTEGIDA" if e.is_protected else ("DUPLICADA" if e.is_duplicate else "Estándar")
            self.tree.insert("", "end", values=(i, e.name, sz, sf))
        prod = meta.product_name or "XML"
        self.var_pkg_summary.set(
            f"Perfil: {prod}  ·  {len(meta.entries)} particiones listas  ·  "
            f"FDL1 {self.var_fdl1_addr.get()}  ·  FDL2 {self.var_fdl2_addr.get()}"
        )
        for w in meta.warnings:
            self.log("WARN", w)
        return meta

    def _set_running_ui(self, running: bool) -> None:
        st_go = "disabled" if running else "normal"
        st_stop = "normal" if running else "disabled"
        self.btn_repart.configure(state=st_go)
        self.btn_flash.configure(state=st_go)
        self.btn_cancel_1.configure(state=st_stop)
        self.btn_cancel_2.configure(state=st_stop)

    def pick_loaders_quick(self) -> bool:
        f1 = self.var_fdl1_path.get().strip()
        if not os.path.isfile(f1):
            chosen1 = filedialog.askopenfilename(
                title="Paso 1/2: Selecciona fdl1-sign.bin (Moto G20)",
                filetypes=[("FDL1 binary", "*.bin"), ("Todos", "*.*")],
            )
            if not chosen1:
                return False
            self.var_fdl1_path.set(chosen1)
            # Buscar fdl2 automáticamente en la misma carpeta
            same_dir = os.path.dirname(chosen1)
            _, auto_f2, auto_xml, _ = scan_firmware_folder(same_dir)
            if auto_f2 and not os.path.isfile(self.var_fdl2_path.get().strip()):
                self.var_fdl2_path.set(auto_f2)
            if auto_xml and not os.path.isfile(self.var_xml_path.get().strip()):
                self.var_xml_path.set(auto_xml)
                self.load_xml_preview(auto_apply_addrs=True)

        f2 = self.var_fdl2_path.get().strip()
        if not os.path.isfile(f2):
            chosen2 = filedialog.askopenfilename(
                title="Paso 2/2: Selecciona fdl2-sign.bin (Moto G20)",
                filetypes=[("FDL2 binary", "*.bin"), ("Todos", "*.*")],
            )
            if not chosen2:
                return False
            self.var_fdl2_path.set(chosen2)

        self._update_summary_label()
        self.log("ACK", f"Loaders listos: {os.path.basename(self.var_fdl1_path.get())} y {os.path.basename(self.var_fdl2_path.get())}")
        return True

    def _collect_common_params(self) -> Optional[dict]:
        label = self.var_port.get().strip()
        port = self.port_map.get(label, label.split(" ")[0] if label else "")
        if not port:
            messagebox.showwarning("Sin puerto COM", "Conecta el Moto G20 y pulsa Detectar.")
            return None
        f1 = self.var_fdl1_path.get().strip()
        f2 = self.var_fdl2_path.get().strip()
        if not os.path.isfile(f1) or not os.path.isfile(f2):
            if not self.pick_loaders_quick():
                return None
            f1 = self.var_fdl1_path.get().strip()
            f2 = self.var_fdl2_path.get().strip()
        return {
            "port": port,
            "fdl1_path": f1,
            "fdl1_addr": parse_int_auto(self.var_fdl1_addr.get()),
            "fdl2_path": f2,
            "fdl2_addr": parse_int_auto(self.var_fdl2_addr.get()),
            "fdl1_chk": self.var_fdl1_chk.get(),
            "fdl2_chk": self.var_fdl2_chk.get(),
            "change_baud": self.var_change_baud.get(),
            "power_off": self.var_power_off.get(),
        }

    def start_repartition(self) -> None:
        if self.worker_thread and self.worker_thread.is_alive():
            return
        params = self._collect_common_params()
        if not params:
            return
        if not self.loaded_partitions:
            self.loaded_partitions = load_builtin_p352_entries()
        if STRICT_SAFETY_BLOCK and any(p.is_protected and p.size_value == 0 for p in self.loaded_partitions):
            messagebox.showerror("Bloqueo de seguridad", "Una partición IMEI/NV crítica tiene tamaño 0.")
            return
        if not messagebox.askyesno(
            "Confirmar Repartición",
            f"¿Reparticionar {params['port']} con {len(self.loaded_partitions)} particiones?\\n"
            f"(Send96PacConf 0x96 omitido · Respaldo NV: {'SÍ' if self.var_nv_backup.get() else 'NO'})",
        ):
            return
        xml_dir = os.path.dirname(self.var_xml_path.get().strip() or params["fdl1_path"])
        params["mode"] = "repartition"
        params["partitions"] = list(self.loaded_partitions)
        params["nv_backup"] = self.var_nv_backup.get()
        params["backup_dir"] = os.path.join(xml_dir, datetime.datetime.now().strftime("backup_nv_%Y%m%d_%H%M%S"))
        self.cancel_event.clear()
        self._set_running_ui(True)
        self.worker_thread = threading.Thread(target=self._worker_run, args=(params,), daemon=True)
        self.worker_thread.start()

    def start_flash(self) -> None:
        if self.worker_thread and self.worker_thread.is_alive():
            return
        params = self._collect_common_params()
        targets = [i for i in self.flash_items if i.selected and not i.is_protected]
        if not params:
            return
        if not targets:
            messagebox.showwarning("Sin imágenes", "Carga un .pac completo o carpeta con imágenes para flashear.")
            return
        if not messagebox.askyesno(
            "Confirmar Flasheo",
            f"Se escribirán {len(targets)} particiones en {params['port']} (omitiendo IMEI/NV). ¿Continuar?",
        ):
            return
        params["mode"] = "flash"
        params["flash_targets"] = targets
        self.cancel_event.clear()
        self._set_running_ui(True)
        self.worker_thread = threading.Thread(target=self._worker_run, args=(params,), daemon=True)
        self.worker_thread.start()

    def cancel_process(self) -> None:
        self.cancel_event.set()
        self.log("WARN", "Cancelando operación...")

    def _worker_run(self, params: dict) -> None:
        client = UnisocBSLClient(params["port"], self.log, self.set_progress, self.cancel_event)
        try:
            if params["mode"] == "repartition":
                client.init_fdl_session(params, end_pct=70.0)
                if params["nv_backup"]:
                    if client.fdl2_incompat:
                        self.log(
                            "WARN",
                            "FDL2 reportó tabla incompatible (0x96): omitiendo respaldo NV previo para enviar REPARTITION (0x0B) directo.",
                        )
                    else:
                        self.set_progress(75, "Respaldando IMEI/NV...")
                        for p_name, sz in NV_BACKUP_TARGETS:
                            self._check_cancel_safe()
                            res = client.backup_partition(p_name, sz, params["backup_dir"])
                            if res == "unsupported":
                                break
                self.set_progress(88, "Reparticionando memoria...")
                client.repartition(params["partitions"])
            else:
                client.init_fdl_session(params, end_pct=25.0)
                targets: List[FlashItem] = params["flash_targets"]
                span = 68.0 / max(1, len(targets))
                for idx, item in enumerate(targets):
                    p0 = 25.0 + idx * span
                    client.upload_partition_image(item.partition, item.file_path, DEFAULT_FDL2_CHUNK, p0, p0 + span)

            if params["power_off"]:
                self.set_progress(96, "Apagando equipo...")
                client.power_off()
            self.set_progress(100, "Finalizado correctamente")
            self.log("ACK", "Proceso terminado con éxito.")
        except CancelledError as exc:
            self.log("WARN", str(exc))
            self.set_progress(0, "Cancelado")
        except Exception as exc:
            self.log("ERROR", f"{type(exc).__name__}: {exc}")
            self.set_progress(0, "Error")
        finally:
            client.close()
            self.root.after(0, lambda: self._set_running_ui(False))

    def _check_cancel_safe(self) -> None:
        if self.cancel_event.is_set():
            raise CancelledError("Operación cancelada por el usuario.")


def main() -> None:
    root = ctk.CTk() if (HAS_CTK and ctk is not None) else tk.Tk()
    MotoG20ToolApp(root)
    root.mainloop()


if __name__ == "__main__":
    main()
`;
}
