import { useMemo, useState } from 'react';
import { Ban, Check, Copy, ShieldAlert } from 'lucide-react';
import {
  BSL_COMMANDS,
  buildHdlcFrame,
  bytesToHex,
  computeChecksum,
  parseHexInput,
  type ChecksumMode,
} from '../lib/unisocProtocol';

const PRESET_PAYLOADS: Record<string, { label: string; cmd: number; payloadHex: string; mode: ChecksumMode }> = {
  connect: {
    label: 'CONNECT (0x00)',
    cmd: 0x00,
    payloadHex: '',
    mode: 'crc16_xmodem',
  },
  start_fdl1: {
    label: 'START_DATA FDL1 @ 0x00005500',
    cmd: 0x01,
    payloadHex: '00 00 55 00 00 00 84 00',
    mode: 'crc16_xmodem',
  },
  start_fdl2: {
    label: 'START_DATA FDL2 @ 0x9EFFFE00',
    cmd: 0x01,
    payloadHex: '9E FF FE 00 00 0C 7E 40',
    mode: 'crc16_xmodem',
  },
  change_baud: {
    label: 'CHANGE_BAUD 921600 (0x09)',
    cmd: 0x09,
    payloadHex: '00 0E 10 00',
    mode: 'crc16_xmodem',
  },
  end_data: {
    label: 'END_DATA (0x03)',
    cmd: 0x03,
    payloadHex: '',
    mode: 'crc16_xmodem',
  },
  exec_data: {
    label: 'EXEC_DATA (0x04)',
    cmd: 0x04,
    payloadHex: '',
    mode: 'crc16_xmodem',
  },
  power_off: {
    label: 'POWER_OFF (0x07)',
    cmd: 0x07,
    payloadHex: '',
    mode: 'sprd_checksum',
  },
};

export function HdlcInspectorView() {
  const [cmdCode, setCmdCode] = useState<number>(0x01);
  const [payloadHex, setPayloadHex] = useState<string>('00 00 55 00 00 00 84 00');
  const [checksumMode, setChecksumMode] = useState<ChecksumMode>('crc16_xmodem');
  const [copiedWire, setCopiedWire] = useState(false);

  const payloadBytes = useMemo(() => parseHexInput(payloadHex), [payloadHex]);
  const frame = useMemo(
    () => buildHdlcFrame(cmdCode, payloadBytes, checksumMode),
    [cmdCode, payloadBytes, checksumMode],
  );

  const xmodemChk = useMemo(
    () => computeChecksum(frame.rawHeaderAndBody, 'crc16_xmodem'),
    [frame.rawHeaderAndBody],
  );
  const sprdChk = useMemo(
    () => computeChecksum(frame.rawHeaderAndBody, 'sprd_checksum'),
    [frame.rawHeaderAndBody],
  );

  const wireHex = useMemo(() => bytesToHex(frame.wireFrame, ' '), [frame.wireFrame]);

  const handleCopyWire = async () => {
    try {
      await navigator.clipboard.writeText(wireHex);
      setCopiedWire(true);
      setTimeout(() => setCopiedWire(false), 1800);
    } catch {
      setCopiedWire(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Interactive HDLC Frame Builder */}
      <section className="space-y-4">
        <div className="pb-3 border-b border-[#222C3B]">
          <h2 className="text-lg font-semibold text-[#E6EDF5]">
            Constructor de tramas HDLC y calculadora CRC-16
          </h2>
          <p className="text-xs text-[#8B98AB] mt-1">
            Verifica exactamente el encapsulamiento <span className="font-mono text-[#CBD5E1]">0x7E</span>,
            el escape <span className="font-mono text-[#CBD5E1]">0x7D</span> (XOR <span className="font-mono text-[#CBD5E1]">0x20</span>)
            y la diferencia entre CRC-16/XMODEM y el checksum aditivo de Spreadtrum.
          </p>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap gap-2">
          {Object.entries(PRESET_PAYLOADS).map(([key, preset]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setCmdCode(preset.cmd);
                setPayloadHex(preset.payloadHex);
                setChecksumMode(preset.mode);
              }}
              className="px-3 py-1.5 rounded-md bg-[#111720] border border-[#222C3B] hover:border-[#14B8A6] text-xs font-mono text-[#CBD5E1] hover:text-[#E6EDF5] transition-colors whitespace-nowrap shrink-0"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-6 items-start">
          {/* Controls */}
          <div className="bg-[#111720] border border-[#222C3B] rounded-lg p-5 space-y-4">
            <div>
              <label htmlFor="hdlc-cmd" className="block text-xs text-[#9AA8BC] mb-1.5">
                Comando BSL
              </label>
              <select
                id="hdlc-cmd"
                value={cmdCode}
                onChange={(e) => setCmdCode(Number(e.target.value))}
                className="w-full h-9 px-2.5 rounded-md bg-[#0B0F14] border border-[#273244] text-xs font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value={0x00}>0x00 — BSL_CMD_CONNECT</option>
                <option value={0x01}>0x01 — BSL_CMD_START_DATA</option>
                <option value={0x02}>0x02 — BSL_CMD_MIDST_DATA</option>
                <option value={0x03}>0x03 — BSL_CMD_END_DATA</option>
                <option value={0x04}>0x04 — BSL_CMD_EXEC_DATA</option>
                <option value={0x09}>0x09 — BSL_CMD_CHANGE_BAUD</option>
                <option value={0x0b}>0x0B — BSL_CMD_REPARTITION</option>
                <option value={0x07}>0x07 — BSL_CMD_POWER_OFF</option>
              </select>
            </div>

            <div>
              <label htmlFor="hdlc-chk" className="block text-xs text-[#9AA8BC] mb-1.5">
                Algoritmo de checksum en la trama
              </label>
              <select
                id="hdlc-chk"
                value={checksumMode}
                onChange={(e) => setChecksumMode(e.target.value as ChecksumMode)}
                className="w-full h-9 px-2.5 rounded-md bg-[#0B0F14] border border-[#273244] text-xs font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value="crc16_xmodem">CRC-16/XMODEM (poly 0x1021, init 0x0000)</option>
                <option value="sprd_checksum">Spreadtrum 16-bit (aditivo complemento a 1)</option>
              </select>
            </div>

            <div>
              <label htmlFor="hdlc-payload" className="block text-xs text-[#9AA8BC] mb-1.5">
                Payload hexadecimal (opcional)
              </label>
              <textarea
                id="hdlc-payload"
                value={payloadHex}
                onChange={(e) => setPayloadHex(e.target.value)}
                spellCheck={false}
                rows={4}
                placeholder="Ej: 00 00 50 00 00 00 84 00"
                className="w-full p-3 rounded-md bg-[#0B0F14] border border-[#273244] text-xs font-mono text-[#E6EDF5] focus:outline-none focus:border-[#14B8A6]"
              />
              <p className="text-[11px] text-[#6E7D93] mt-1 tabular-nums">
                {payloadBytes.length} bytes de payload interpretados
              </p>
            </div>
          </div>

          {/* Dissected Output */}
          <div className="bg-[#0D1219] border border-[#222C3B] rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-[#111720] border-b border-[#222C3B] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#E6EDF5]">
                Trama HDLC lista para transmisión serial
              </span>
              <button
                type="button"
                onClick={handleCopyWire}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#1B2432] hover:bg-[#243043] text-xs text-[#E6EDF5] transition-colors whitespace-nowrap shrink-0"
              >
                {copiedWire ? (
                  <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedWire ? 'Copiada' : 'Copiar bytes'}
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <div className="text-[11px] text-[#8B98AB] mb-1">
                  Cabecera + Payload sin escape ({frame.rawHeaderAndBody.length} B)
                </div>
                <div className="p-3 rounded bg-[#111720] font-mono text-xs text-[#CBD5E1] break-all">
                  {bytesToHex(frame.rawHeaderAndBody)}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded bg-[#111720]">
                  <div className="text-[11px] text-[#8B98AB]">CRC-16/XMODEM (BootROM)</div>
                  <div className="text-sm font-mono font-semibold text-[#E6EDF5] mt-1">
                    0x{xmodemChk.toString(16).toUpperCase().padStart(4, '0')}
                  </div>
                </div>
                <div className="p-3 rounded bg-[#111720]">
                  <div className="text-[11px] text-[#8B98AB]">SPRD 16-bit (FDL2)</div>
                  <div className="text-sm font-mono font-semibold text-[#E6EDF5] mt-1">
                    0x{sprdChk.toString(16).toUpperCase().padStart(4, '0')}
                  </div>
                </div>
                <div className="p-3 rounded bg-[#111720]">
                  <div className="text-[11px] text-[#8B98AB]">Escapes HDLC (0x7D)</div>
                  <div className="text-sm font-mono font-semibold text-[#14B8A6] mt-1 tabular-nums">
                    {frame.escapeCount} {frame.escapeCount === 1 ? 'byte' : 'bytes'}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11px] text-[#8B98AB] mb-1">
                  Trama final en el bus USB-Serial ({frame.wireFrame.length} B)
                </div>
                <div className="p-3.5 rounded bg-[#080B0F] border border-[#1E2735] font-mono text-xs text-[#5EEAD4] break-all leading-relaxed">
                  {wireHex}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Protocol Sequence Table */}
      <section className="space-y-3">
        <div className="pb-2 border-b border-[#222C3B]">
          <h3 className="text-base font-semibold text-[#E6EDF5]">
            Secuencia exacta de comandos BSL en el script Python
          </h3>
        </div>

        <div className="border border-[#222C3B] rounded-lg overflow-hidden bg-[#0D1219]">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#111720] text-[#8B98AB] border-b border-[#222C3B]">
                <tr>
                  <th className="py-2.5 px-4 font-medium w-20">Código</th>
                  <th className="py-2.5 px-4 font-medium w-56">Comando</th>
                  <th className="py-2.5 px-4 font-medium w-24">Fase</th>
                  <th className="py-2.5 px-4 font-medium">Propósito técnico</th>
                  <th className="py-2.5 px-4 font-medium w-36">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18212E]">
                {BSL_COMMANDS.map((cmd) => (
                  <tr key={cmd.name} className="hover:bg-[#141C27] transition-colors">
                    <td className="py-2.5 px-4 font-mono text-[#E6EDF5]">{cmd.hex}</td>
                    <td className="py-2.5 px-4 font-mono font-medium text-[#CBD5E1]">{cmd.name}</td>
                    <td className="py-2.5 px-4 text-[#8B98AB]">{cmd.phase}</td>
                    <td className="py-2.5 px-4 text-[#9AA8BC]">{cmd.description}</td>
                    <td className="py-2.5 px-4">
                      {cmd.status === 'incluido' && (
                        <span className="text-[#4ADE80] font-medium">Incluido</span>
                      )}
                      {cmd.status === 'opcional' && (
                        <span className="text-[#38BDF8] font-medium">Opcional</span>
                      )}
                      {cmd.status === 'omitido' && (
                        <span className="inline-flex items-center gap-1 text-[#FBBF24] font-medium">
                          <Ban className="w-3.5 h-3.5 shrink-0" />
                          Omitido
                        </span>
                      )}
                      {cmd.status === 'bloqueado' && (
                        <span className="inline-flex items-center gap-1 text-[#F87171] font-medium">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          Bloqueado
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
