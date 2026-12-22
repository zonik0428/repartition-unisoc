import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  FileCode2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  formatHexDump,
  parsePacXml,
  REFERENCE_MOTO_G20_XML,
} from '../lib/unisocProtocol';

interface XmlInspectorViewProps {
  onApplyAddresses: (fdl1?: string, fdl2?: string) => void;
}

type PartitionFilter = 'all' | 'protected' | 'grow';

export function XmlInspectorView({ onApplyAddresses }: XmlInspectorViewProps) {
  const [xmlText, setXmlText] = useState<string>(REFERENCE_MOTO_G20_XML);
  const [sourceLabel, setSourceLabel] = useState<string>('Perfil real Moto G20 XT2128-1 (p352)');
  const [filter, setFilter] = useState<PartitionFilter>('all');
  const [deduplicate, setDeduplicate] = useState<boolean>(true);
  const [appliedMsg, setAppliedMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const result = useMemo(
    () => parsePacXml(xmlText, { deduplicate }),
    [xmlText, deduplicate],
  );

  const filteredPartitions = useMemo(() => {
    if (filter === 'protected') return result.partitions.filter((p) => p.isProtected);
    if (filter === 'grow') return result.partitions.filter((p) => p.isGrowToFill);
    return result.partitions;
  }, [result.partitions, filter]);

  const protectedCount = useMemo(
    () => result.partitions.filter((p) => p.isProtected).length,
    [result.partitions],
  );

  const hexDump = useMemo(
    () => formatHexDump(result.binaryPayload, 76 * 12),
    [result.binaryPayload],
  );

  const handleFileUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setXmlText(reader.result);
        setSourceLabel(file.name);
        setAppliedMsg(null);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleDownloadBinary = () => {
    if (result.binaryPayload.length === 0) return;
    const safeBytes = new Uint8Array(result.binaryPayload);
    const blob = new Blob([safeBytes], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'repartition_0x0B_payload.bin';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyDetected = () => {
    onApplyAddresses(result.fdl1AddressFound, result.fdl2AddressFound);
    setAppliedMsg('Direcciones aplicadas al generador Python.');
    setTimeout(() => setAppliedMsg(null), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#222C3B]">
        <div>
          <h2 className="text-lg font-semibold text-[#E6EDF5]">
            Inspector XML y empaquetador binario (0x0B)
          </h2>
          <p className="text-xs text-[#8B98AB] mt-1">
            Origen actual: <span className="text-[#CBD5E1]">{sourceLabel}</span> · Procesamiento
            local en tu navegador, ningún archivo se sube a servidores externos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xml,text/xml"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileUpload(f);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#1B2432] hover:bg-[#243043] text-xs font-medium text-[#E6EDF5] transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            Cargar archivo XML
          </button>
          <button
            type="button"
            onClick={() => {
              setXmlText(REFERENCE_MOTO_G20_XML);
              setSourceLabel('Perfil real Moto G20 XT2128-1 (p352)');
              setAppliedMsg(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#111720] border border-[#273244] hover:bg-[#1B2432] text-xs font-medium text-[#CBD5E1] transition-colors whitespace-nowrap shrink-0"
          >
            <FileCode2 className="w-3.5 h-3.5" />
            Restaurar perfil XT2128-1 (p352)
          </button>
          <button
            type="button"
            disabled={result.binaryPayload.length === 0}
            onClick={handleDownloadBinary}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#0EA5A4] hover:bg-[#14B8A6] disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-[#061214] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar .bin (0x0B)
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-[#111720] border border-[#222C3B] rounded-lg p-4">
          <div className="text-xs text-[#8B98AB]">
            Particiones ({result.productName ?? 'XML'})
          </div>
          <div className="text-2xl font-mono font-semibold text-[#E6EDF5] mt-1 tabular-nums">
            {result.partitions.length}
            {result.rawCount !== result.partitions.length && (
              <span className="text-xs font-normal text-[#8B98AB] ml-2">
                de {result.rawCount}
              </span>
            )}
          </div>
        </div>
        <div className="bg-[#111720] border border-[#222C3B] rounded-lg p-4">
          <div className="text-xs text-[#8B98AB]">Payload binario (76 B/fila)</div>
          <div className="text-2xl font-mono font-semibold text-[#E6EDF5] mt-1 tabular-nums">
            {result.binaryPayload.length} B
          </div>
        </div>
        <div className="bg-[#111720] border border-[#222C3B] rounded-lg p-4">
          <div className="text-xs text-[#8B98AB]">Protegidas IMEI / NV</div>
          <div className="text-2xl font-mono font-semibold text-[#4ADE80] mt-1 tabular-nums">
            {protectedCount}
          </div>
        </div>
        <div className="bg-[#111720] border border-[#222C3B] rounded-lg p-4">
          <div className="text-xs text-[#8B98AB]">Direcciones FDL detectadas</div>
          <div className="text-xs font-mono text-[#E6EDF5] mt-2 space-y-1 tabular-nums">
            <div>FDL1: {result.fdl1AddressFound ?? 'No encontrada'}</div>
            <div>FDL2: {result.fdl2AddressFound ?? 'No encontrada'}</div>
          </div>
          {(result.fdl1AddressFound || result.fdl2AddressFound) && (
            <button
              type="button"
              onClick={handleApplyDetected}
              className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-[#14B8A6] hover:text-[#2DD4BF] transition-colors"
            >
              Aplicar al script
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
          {appliedMsg && (
            <p className="text-[11px] text-[#4ADE80] mt-1">{appliedMsg}</p>
          )}
        </div>
      </div>

      {/* Warnings / Errors */}
      {result.error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#2A1418] border border-[#5B212A] text-xs text-[#FCA5A5]">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F87171]" />
          <span>{result.error}</span>
        </div>
      )}

      {result.warnings.length > 0 && (
        <div className="p-3.5 rounded-lg bg-[#241C0F] border border-[#523E1A] space-y-1.5 text-xs text-[#FCD34D]">
          {result.warnings.map((w, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#FBBF24]" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Split Editor & Partition Table */}
      <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-6 items-start">
        <div className="space-y-2">
          <label htmlFor="xml-raw-input" className="block text-xs font-medium text-[#9AA8BC]">
            Contenido XML (.pac)
          </label>
          <textarea
            id="xml-raw-input"
            value={xmlText}
            onChange={(e) => {
              setXmlText(e.target.value);
              setSourceLabel('XML editado manualmente');
            }}
            spellCheck={false}
            rows={20}
            className="w-full p-3.5 rounded-lg bg-[#0D1219] border border-[#222C3B] text-xs font-mono leading-relaxed text-[#DCE5F2] focus:outline-none focus:border-[#14B8A6]"
          />
        </div>

        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4">
              <h3 className="text-sm font-semibold text-[#E6EDF5]">
                Tabla de particiones (UTF-16LE 72 B + uint32 LE 4 B)
              </h3>
              <label className="inline-flex items-center gap-2 text-xs text-[#9AA8BC] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={deduplicate}
                  onChange={(e) => setDeduplicate(e.target.checked)}
                  className="accent-[#14B8A6] w-3.5 h-3.5 rounded"
                />
                <span>Deduplicar repetidas</span>
              </label>
            </div>
            <div className="flex items-center gap-1 p-1 bg-[#111720] border border-[#222C3B] rounded-md">
              {(
                [
                  ['all', `Todas (${result.partitions.length})`],
                  ['protected', `Protegidas (${protectedCount})`],
                  ['grow', '0xFFFFFFFF'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-2.5 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    filter === key
                      ? 'bg-[#1E293B] text-[#E6EDF5]'
                      : 'text-[#8B98AB] hover:text-[#CBD5E1]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="border border-[#222C3B] rounded-lg overflow-hidden bg-[#0D1219]">
            <div className="max-h-[340px] overflow-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#111720] sticky top-0 text-[#8B98AB] border-b border-[#222C3B]">
                  <tr>
                    <th className="py-2.5 px-3 font-medium w-10 text-center">#</th>
                    <th className="py-2.5 px-3 font-medium">Partición (id)</th>
                    <th className="py-2.5 px-3 font-medium text-right">Tamaño XML</th>
                    <th className="py-2.5 px-3 font-medium">uint32 LE (Hex)</th>
                    <th className="py-2.5 px-3 font-medium">Seguridad</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#18212E] font-mono tabular-nums">
                  {filteredPartitions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center font-sans text-[#8B98AB]">
                        No hay particiones que coincidan con este filtro.
                      </td>
                    </tr>
                  ) : (
                    filteredPartitions.map((part) => {
                      const leHex = Array.from(part.structBytes.slice(72, 76))
                        .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
                        .join(' ');
                      return (
                        <tr
                          key={`${part.index}-${part.id}`}
                          className="hover:bg-[#141C27] transition-colors"
                        >
                          <td className="py-2 px-3 text-center text-[#6E7D93]">{part.index}</td>
                          <td className="py-2 px-3 text-[#E6EDF5] font-medium">{part.id}</td>
                          <td className="py-2 px-3 text-right text-[#CBD5E1]">
                            {part.isGrowToFill ? '0xFFFFFFFF (Auto)' : `${part.sizeValue} MB`}
                          </td>
                          <td className="py-2 px-3 text-[#9AA8BC]">{leHex}</td>
                          <td className="py-2 px-3 font-sans">
                            {part.isDuplicate ? (
                              <span className="inline-flex items-center gap-1.5 text-[#FBBF24]">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                                Duplicada en XML
                              </span>
                            ) : part.isProtected ? (
                              <span className="inline-flex items-center gap-1.5 text-[#4ADE80]">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                Protegida (sin borrado)
                              </span>
                            ) : (
                              <span className="text-[#8B98AB]">Estándar</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Hex dump preview */}
          <div className="bg-[#0D1219] border border-[#222C3B] rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-[#111720] border-b border-[#222C3B] flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-[#CBD5E1]">
                Volcado hexadecimal de la carga útil (BSL_CMD_REPARTITION · 0x0B)
              </span>
              <span className="font-mono text-[#8B98AB] tabular-nums">
                {result.binaryPayload.length} bytes totales
              </span>
            </div>
            <pre className="p-4 text-[11.5px] leading-[1.6] font-mono text-[#9AA8BC] overflow-auto max-h-[220px]">
              {hexDump || '(Sin datos binarios — carga o corrige el XML)'}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
