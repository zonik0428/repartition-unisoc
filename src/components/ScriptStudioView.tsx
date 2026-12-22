import { useMemo, useState } from 'react';
import { Check, Copy, Download, RotateCcw, ShieldCheck, Terminal } from 'lucide-react';
import {
  DEFAULT_SCRIPT_CONFIG,
  type ChecksumMode,
  type ScriptConfig,
} from '../lib/unisocProtocol';
import { generatePythonScript, SCRIPT_FILENAME } from '../lib/pythonScriptTemplate';

interface ScriptStudioViewProps {
  config: ScriptConfig;
  onChangeConfig: (next: ScriptConfig) => void;
  onDownloadScript: () => void;
}

export function ScriptStudioView({
  config,
  onChangeConfig,
  onDownloadScript,
}: ScriptStudioViewProps) {
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedPip, setCopiedPip] = useState(false);

  const scriptContent = useMemo(() => generatePythonScript(config), [config]);
  const lineCount = useMemo(() => scriptContent.split('\n').length, [scriptContent]);

  const pipCommand =
    config.uiToolkit === 'customtkinter_fallback'
      ? 'pip install pyserial customtkinter'
      : 'pip install pyserial';

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(scriptContent);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // Fallback textarea copy if clipboard API is restricted
      const area = document.createElement('textarea');
      area.value = scriptContent;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 1800);
    }
  };

  const handleCopyPip = async () => {
    try {
      await navigator.clipboard.writeText(pipCommand);
      setCopiedPip(true);
      setTimeout(() => setCopiedPip(false), 1800);
    } catch {
      setCopiedPip(false);
    }
  };

  const update = <K extends keyof ScriptConfig>(key: K, value: ScriptConfig[K]) => {
    onChangeConfig({ ...config, [key]: value });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-6 items-start">
      {/* Configuration Sidebar */}
      <aside className="bg-[#111720] border border-[#222C3B] rounded-lg p-5 space-y-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1E2735]">
          <h2 className="text-sm font-semibold text-[#E6EDF5] tracking-wide">
            Parámetros del script
          </h2>
          <button
            type="button"
            onClick={() => onChangeConfig(DEFAULT_SCRIPT_CONFIG)}
            className="inline-flex items-center gap-1.5 text-xs text-[#8B98AB] hover:text-[#E6EDF5] transition-colors whitespace-nowrap shrink-0"
            title="Restablecer valores por defecto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restablecer
          </button>
        </div>

        <div className="space-y-3.5">
          <div>
            <label htmlFor="cfg-fdl1-addr" className="block text-xs text-[#9AA8BC] mb-1.5">
              Dirección FDL1 (SRAM)
            </label>
            <input
              id="cfg-fdl1-addr"
              type="text"
              value={config.fdl1Addr}
              onChange={(e) => update('fdl1Addr', e.target.value)}
              spellCheck={false}
              className="w-full h-9 px-3 rounded-md bg-[#0B0F14] border border-[#273244] text-sm font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6] transition-colors"
            />
          </div>

          <div>
            <label htmlFor="cfg-fdl2-addr" className="block text-xs text-[#9AA8BC] mb-1.5">
              Dirección FDL2 (DRAM)
            </label>
            <input
              id="cfg-fdl2-addr"
              type="text"
              value={config.fdl2Addr}
              onChange={(e) => update('fdl2Addr', e.target.value)}
              spellCheck={false}
              className="w-full h-9 px-3 rounded-md bg-[#0B0F14] border border-[#273244] text-sm font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6] transition-colors"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cfg-chk-fdl1" className="block text-xs text-[#9AA8BC] mb-1.5">
                Checksum FDL1
              </label>
              <select
                id="cfg-chk-fdl1"
                value={config.fdl1Checksum}
                onChange={(e) => update('fdl1Checksum', e.target.value as ChecksumMode)}
                className="w-full h-9 px-2.5 rounded-md bg-[#0B0F14] border border-[#273244] text-xs font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value="crc16_xmodem">XMODEM (0x0000)</option>
                <option value="sprd_checksum">SPRD 16-bit</option>
              </select>
            </div>
            <div>
              <label htmlFor="cfg-chk-fdl2" className="block text-xs text-[#9AA8BC] mb-1.5">
                Checksum FDL2
              </label>
              <select
                id="cfg-chk-fdl2"
                value={config.fdl2Checksum}
                onChange={(e) => update('fdl2Checksum', e.target.value as ChecksumMode)}
                className="w-full h-9 px-2.5 rounded-md bg-[#0B0F14] border border-[#273244] text-xs font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value="sprd_checksum">SPRD 16-bit</option>
                <option value="crc16_xmodem">XMODEM (0x0000)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cfg-chunk1" className="block text-xs text-[#9AA8BC] mb-1.5">
                Carga FDL1/FDL2 (B)
              </label>
              <select
                id="cfg-chunk1"
                value={config.fdl1ChunkSize}
                onChange={(e) => update('fdl1ChunkSize', Number(e.target.value))}
                className="w-full h-9 px-2.5 rounded-md bg-[#0B0F14] border border-[#273244] text-xs font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value={528}>528 (0x210)</option>
                <option value={1024}>1024 (0x400)</option>
                <option value={2048}>2048 (0x800)</option>
              </select>
            </div>
            <div>
              <label htmlFor="cfg-chunk2" className="block text-xs text-[#9AA8BC] mb-1.5">
                Particiones FDL2 (B)
              </label>
              <select
                id="cfg-chunk2"
                value={config.fdl2ChunkSize}
                onChange={(e) => update('fdl2ChunkSize', Number(e.target.value))}
                className="w-full h-9 px-2.5 rounded-md bg-[#0B0F14] border border-[#273244] text-xs font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value={4096}>4096 (0x1000)</option>
                <option value={8192}>8192 (0x2000)</option>
                <option value={16384}>16384 (0x4000)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cfg-baud" className="block text-xs text-[#9AA8BC] mb-1.5">
                Baudrate destino
              </label>
              <select
                id="cfg-baud"
                value={config.baudrate}
                onChange={(e) => update('baudrate', Number(e.target.value))}
                className="w-full h-9 px-2.5 rounded-md bg-[#0B0F14] border border-[#273244] text-xs font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value={115200}>115200</option>
                <option value={460800}>460800</option>
                <option value={921600}>921600</option>
              </select>
            </div>
            <div>
              <label htmlFor="cfg-timeout" className="block text-xs text-[#9AA8BC] mb-1.5">
                Timeout 0x7E (s)
              </label>
              <input
                id="cfg-timeout"
                type="number"
                min={5}
                max={120}
                value={config.handshakeTimeoutSec}
                onChange={(e) => update('handshakeTimeoutSec', Math.max(5, Number(e.target.value) || 30))}
                className="w-full h-9 px-3 rounded-md bg-[#0B0F14] border border-[#273244] text-xs font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cfg-toolkit" className="block text-xs text-[#9AA8BC] mb-1.5">
              Librería GUI de escritorio
            </label>
            <select
              id="cfg-toolkit"
              value={config.uiToolkit}
              onChange={(e) =>
                update('uiToolkit', e.target.value as ScriptConfig['uiToolkit'])
              }
              className="w-full h-9 px-2.5 rounded-md bg-[#0B0F14] border border-[#273244] text-xs text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6]"
            >
              <option value="customtkinter_fallback">customtkinter + fallback tkinter</option>
              <option value="tkinter_only">Solo tkinter estándar</option>
            </select>
          </div>
        </div>

        <div className="pt-3 border-t border-[#1E2735] space-y-2.5 text-xs text-[#CBD5E1]">
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.useChangeBaud}
              onChange={(e) => update('useChangeBaud', e.target.checked)}
              className="accent-[#14B8A6] w-4 h-4 rounded"
            />
            <span>Enviar CHANGE_BAUD (0x09) tras FDL1</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.autoPowerOff}
              onChange={(e) => update('autoPowerOff', e.target.checked)}
              className="accent-[#14B8A6] w-4 h-4 rounded"
            />
            <span>Apagar al terminar (POWER_OFF 0x07)</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.strictSafetyBlock}
              onChange={(e) => update('strictSafetyBlock', e.target.checked)}
              className="accent-[#14B8A6] w-4 h-4 rounded"
            />
            <span>Bloquear si NV crítica tiene tamaño 0</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.deduplicatePartitions}
              onChange={(e) => update('deduplicatePartitions', e.target.checked)}
              className="accent-[#14B8A6] w-4 h-4 rounded"
            />
            <span>Deduplicar particiones (teecfg_a/b en p352)</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={config.enableNvBackup}
              onChange={(e) => update('enableNvBackup', e.target.checked)}
              className="accent-[#14B8A6] w-4 h-4 rounded"
            />
            <span>Respaldar NV/IMEI antes de 0x0B</span>
          </label>
        </div>

        <div className="pt-3 border-t border-[#1E2735] space-y-2">
          <div className="flex items-center gap-2 text-xs text-[#4ADE80]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span className="font-medium">Protecciones activas en el código</span>
          </div>
          <p className="text-xs text-[#8B98AB] leading-relaxed">
            Send96PacConf (<span className="font-mono text-[#FBBF24]">0x96</span>) omitido y
            BSL_CMD_ERASE_FLASH (<span className="font-mono text-[#F87171]">0x0A</span>)
            bloqueado en <span className="font-mono text-[#CBD5E1]">build_hdlc_frame()</span>.
          </p>
        </div>
      </aside>

      {/* Main Code & Install Panel */}
      <div className="min-w-0 space-y-4">
        {/* Pip install command bar */}
        <div className="bg-[#111720] border border-[#222C3B] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Terminal className="w-4 h-4 text-[#14B8A6] shrink-0" />
            <span className="text-xs text-[#8B98AB] shrink-0">Dependencias:</span>
            <code className="text-sm font-mono text-[#E6EDF5] truncate">{pipCommand}</code>
          </div>
          <button
            type="button"
            onClick={handleCopyPip}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1B2432] hover:bg-[#243043] text-xs font-medium text-[#E6EDF5] transition-colors whitespace-nowrap shrink-0"
          >
            {copiedPip ? <Check className="w-3.5 h-3.5 text-[#4ADE80]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedPip ? 'Copiado' : 'Copiar comando'}
          </button>
        </div>

        {/* Script Viewer */}
        <div className="bg-[#0D1219] border border-[#222C3B] rounded-lg overflow-hidden">
          <div className="px-4 py-3 bg-[#111720] border-b border-[#222C3B] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-[#9AA8BC] min-w-0">
              <span className="font-mono text-[#E6EDF5] font-medium truncate">
                {SCRIPT_FILENAME}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums whitespace-nowrap">{lineCount} líneas</span>
              <span aria-hidden="true">·</span>
              <span className="whitespace-nowrap">Python 3.9+</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyScript}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1B2432] hover:bg-[#243043] text-xs font-medium text-[#E6EDF5] transition-colors whitespace-nowrap shrink-0"
              >
                {copiedScript ? (
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedScript ? 'Código copiado' : 'Copiar script'}
              </button>
              <button
                type="button"
                onClick={onDownloadScript}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0EA5A4] hover:bg-[#14B8A6] text-xs font-semibold text-[#061214] transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar .py
              </button>
            </div>
          </div>

          <div className="max-h-[640px] overflow-auto">
            <pre className="p-4 text-[12.5px] leading-[1.6] font-mono text-[#DCE5F2] whitespace-pre">
              {scriptContent}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
